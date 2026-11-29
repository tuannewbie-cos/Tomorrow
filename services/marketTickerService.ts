// services/marketTickerService.ts — Tomorrow v4.14 Client Live Market Ticker Service
// Uses fetchHubEndpoint (L1 RAM cache 60s + concurrent request dedup across Split Panes)

import { WebSource } from '../types/chat';
import { fetchHubEndpoint } from './edgeProxyService';

export type MarketCategory = 'overview' | 'stocks' | 'crypto' | 'fx' | 'gold';

export interface MarketItem {
  id: string;
  symbol: string;
  name: string;
  assetType: 'stock_vn' | 'stock_us' | 'index' | 'crypto' | 'fx' | 'gold';
  price: number;
  priceVnd?: number;
  currency: string;
  change: number;
  changePercent: number;
  extra?: string;
  updatedAt: string;
  source: string;
  sourceUrl: string;
}

export interface MarketApiResponse {
  ok: boolean;
  category: MarketCategory;
  fetchedAt: string;
  cacheProfile?: string;
  items: MarketItem[];
  fxRatesFromUsd?: Record<string, number>;
  sources?: Array<{ title: string; url: string; domain?: string; source?: string }>;
  warnings?: string[];
  error?: string;
}

export interface FxConversionIntent {
  amount?: number;
  fromCurrency: string;
  toCurrency: string;
}

export interface MarketQueryIntent {
  category: MarketCategory;
  symbols?: string[];
  fxConversion?: FxConversionIntent;
  needsNewsReason?: boolean;
}

export interface LiveMarketIntelResult {
  ok: boolean;
  category: MarketCategory;
  fetchedAtVN: string;
  formattedContext: string;
  sources: WebSource[];
  warnings: string[];
  needsNewsReason: boolean;
  exactFxResult?: {
    amount: number;
    fromCurrency: string;
    toCurrency: string;
    converted: number;
  };
  data?: MarketApiResponse;
}

const MARKET_L1_TTL_MS = 60_000;

export const VN_STOCK_SET = new Set([
  'FPT', 'VCB', 'VIC', 'VHM', 'HPG', 'MWG', 'SSI', 'TCB', 'MBB', 'VNM',
  'ACB', 'BID', 'CTG', 'GAS', 'VPB', 'STB', 'MSN', 'VJC', 'SAB', 'VRE',
  'PNJ', 'REE', 'DGC', 'GMD', 'VCI', 'VND', 'SHB', 'HDB', 'LPB', 'E1VFVN30',
]);

export const US_STOCK_SET = new Set([
  'NVDA', 'AAPL', 'MSFT', 'GOOGL', 'GOOG', 'AMZN', 'META', 'TSLA', 'AMD', 'INTC', 'NFLX', 'BRK-B',
]);

const CRYPTO_KEYWORDS: Array<{ regex: RegExp; symbol: string }> = [
  { regex: /\b(btc|bitcoin)\b/i, symbol: 'BTC' },
  { regex: /\b(eth|ethereum)\b/i, symbol: 'ETH' },
  { regex: /\b(sol|solana)\b/i, symbol: 'SOL' },
  { regex: /\b(bnb|binance\s*coin)\b/i, symbol: 'BNB' },
  { regex: /\b(xrp|ripple)\b/i, symbol: 'XRP' },
  { regex: /\b(ton|toncoin)\b/i, symbol: 'TON' },
  { regex: /\b(doge|dogecoin)\b/i, symbol: 'DOGE' },
  { regex: /\b(ada|cardano)\b/i, symbol: 'ADA' },
  { regex: /\b(sui)\b/i, symbol: 'SUI' },
  { regex: /\b(avax|avalanche)\b/i, symbol: 'AVAX' },
  { regex: /\b(link|chainlink)\b/i, symbol: 'LINK' },
  { regex: /\b(usdt|tether)\b/i, symbol: 'USDT' },
];

const CURRENCY_ALIASES: Array<{ code: string; pattern: string }> = [
  { code: 'USD', pattern: 'usd|do la my|do la|do my|dola|\\$' },
  { code: 'VND', pattern: 'vnd|vnđ|tien viet|viet nam dong|dong' },
  { code: 'EUR', pattern: 'eur|euro|o ro' },
  { code: 'JPY', pattern: 'jpy|yen nhat|yen' },
  { code: 'GBP', pattern: 'gbp|bang anh' },
  { code: 'CNY', pattern: 'cny|rmb|nhan dan te' },
  { code: 'KRW', pattern: 'krw|won han|won' },
  { code: 'AUD', pattern: 'aud|do uc' },
  { code: 'SGD', pattern: 'sgd|do sing' },
  { code: 'THB', pattern: 'thb|baht thai|baht' },
];

function normalizeVi(input: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

export function normalizeStockSymbol(rawSymbol: string): string | null {
  if (!rawSymbol || typeof rawSymbol !== 'string') return null;
  const upper = rawSymbol.trim().toUpperCase().replace(/\s+/g, ' ');
  if (!upper) return null;

  if (upper === 'VNINDEX' || upper === 'VN-INDEX' || upper === '^VNINDEX' || upper === '^VNINDEX.VN') {
    return '^VNINDEX.VN';
  }
  if (upper === 'SP500' || upper === 'S&P500' || upper === 'S&P 500' || upper === '^GSPC') {
    return '^GSPC';
  }
  if (upper === 'NASDAQ' || upper === '^IXIC') {
    return '^IXIC';
  }
  if (upper === 'DOW' || upper === 'DOW JONES' || upper === 'DOWJONES' || upper === 'DJI' || upper === '^DJI') {
    return '^DJI';
  }
  if (upper === 'GOLD' || upper === 'XAU' || upper === 'XAUUSD' || upper === 'GC=F') {
    return 'GC=F';
  }
  if (upper === 'OIL' || upper === 'WTI' || upper === 'CL=F') {
    return 'CL=F';
  }
  if (upper === 'BRK.B' || upper === 'BRK-B') {
    return 'BRK-B';
  }
  if (upper.endsWith('.VN')) {
    const base = upper.slice(0, -3);
    return /^[A-Z0-9]{2,10}$/.test(base) ? `${base}.VN` : null;
  }
  if (VN_STOCK_SET.has(upper)) {
    return `${upper}.VN`;
  }
  if (/^\^?[A-Z0-9.-]{1,12}(?:=F)?$/.test(upper)) {
    return upper;
  }
  return null;
}

const ZERO_DECIMAL_CURRENCIES = new Set(['VND', 'JPY', 'KRW', 'IDR']);

export function convertCurrencyExact(
  amount: number,
  fromCode: string,
  toCode: string,
  ratesFromUsd: Record<string, number>
): number | null {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
    return null;
  }
  if (!fromCode || !toCode || !ratesFromUsd || typeof ratesFromUsd !== 'object') {
    return null;
  }

  const from = fromCode.trim().toUpperCase();
  const to = toCode.trim().toUpperCase();
  if (!from || !to) return null;
  if (from === to) return amount;

  const fromRate = from === 'USD' && ratesFromUsd.USD === undefined ? 1 : Number(ratesFromUsd[from]);
  const toRate = to === 'USD' && ratesFromUsd.USD === undefined ? 1 : Number(ratesFromUsd[to]);
  if (!Number.isFinite(fromRate) || fromRate <= 0 || !Number.isFinite(toRate) || toRate <= 0) {
    return null;
  }

  const converted = (amount / fromRate) * toRate;
  if (ZERO_DECIMAL_CURRENCIES.has(to)) {
    return Math.round(converted);
  }
  return Number(converted.toFixed(4));
}

function parseNumericAmount(raw: string): number | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return undefined;
  // Handle thousand separators like 10,000 or 10.000
  let normalized = cleaned;
  if (/^\d{1,3}(?:,\d{3})+$/.test(cleaned)) {
    normalized = cleaned.replace(/,/g, '');
  } else if (/^\d{1,3}(?:\.\d{3})+$/.test(cleaned)) {
    normalized = cleaned.replace(/\./g, '');
  } else {
    normalized = cleaned.replace(/,/g, '.');
  }
  const num = Number(normalized);
  return Number.isFinite(num) && num > 0 ? num : undefined;
}

function matchCurrencyCode(fragment: string): string | null {
  const norm = normalizeVi(fragment);
  if (!norm) return null;
  for (const item of CURRENCY_ALIASES) {
    const rgx = new RegExp(`(?:^|\\b)(${item.pattern})(?:\\b|$)`, 'i');
    if (rgx.test(norm)) {
      return item.code;
    }
  }
  return null;
}

function parseFxIntent(normText: string): FxConversionIntent | null {
  const allCurrencyPatterns = CURRENCY_ALIASES.map((c) => c.pattern).join('|');

  // 1. "<amount> <from> sang/ra/doi sang <to>"
  const convRegex = new RegExp(
    `(\\d[\\d.,]*)\\s*(${allCurrencyPatterns})\\s*(?:sang|ra|thanh|doi\\s+sang|doi\\s+ra|->|to|=)\\s*(${allCurrencyPatterns})`,
    'i'
  );
  const convMatch = normText.match(convRegex);
  if (convMatch) {
    const amount = parseNumericAmount(convMatch[1]);
    const fromCurrency = matchCurrencyCode(convMatch[2]);
    const toCurrency = matchCurrencyCode(convMatch[3]);
    if (fromCurrency && toCurrency) {
      return { amount, fromCurrency, toCurrency };
    }
  }

  // 2. Pair like USD/VND or EUR/VND
  const pairMatch = normText.match(/\b(usd|eur|jpy|gbp|cny|krw|aud|sgd|thb)\s*\/\s*(vnd|usd|eur|jpy)\b/i);
  if (pairMatch) {
    return {
      fromCurrency: pairMatch[1].toUpperCase(),
      toCurrency: pairMatch[2].toUpperCase(),
    };
  }

  // 3. Explicit FX rate request
  if (/\b(ty gia|ti gia|ngoai te|exchange rate|forex)\b/i.test(normText)) {
    const foundCodes: string[] = [];
    for (const item of CURRENCY_ALIASES) {
      const rgx = new RegExp(`(?:^|\\b)(${item.pattern})(?:\\b|$)`, 'i');
      if (rgx.test(normText)) {
        foundCodes.push(item.code);
      }
    }
    const fromCurrency = foundCodes.find((c) => c !== 'VND') || 'USD';
    const toCurrency = foundCodes.includes('VND') || fromCurrency !== 'VND' ? 'VND' : 'EUR';
    return { fromCurrency, toCurrency };
  }

  return null;
}

function extractStockSymbols(rawText: string, normText: string): string[] {
  const symbols: string[] = [];
  const pushUnique = (sym: string | null) => {
    if (sym && !symbols.includes(sym) && symbols.length < 8) {
      symbols.push(sym);
    }
  };

  if (/\bvn[-\s]?index\b/i.test(normText)) pushUnique('^VNINDEX.VN');
  if (/\bs&p\s*500\b|\bsp500\b/i.test(normText)) pushUnique('^GSPC');
  if (/\bnasdaq\b/i.test(normText)) pushUnique('^IXIC');
  if (/\bdow\s*jones\b/i.test(normText)) pushUnique('^DJI');

  const hasStockContext =
    /\b(co phieu|chung khoan|ma|gia|bieu do|stock|ticker|hom nay|thi truong|tang|giam)\b/i.test(normText);

  const tokens = rawText
    .replace(/[?!.,:;()[\]"']/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  for (const tok of tokens) {
    const clean = tok.toUpperCase().replace(/\.VN$/, '');
    if (clean === 'VND' && !/\b(co phieu|ma|chung khoan|vndirect)\b/i.test(normText)) {
      continue;
    }
    if (VN_STOCK_SET.has(clean)) {
      pushUnique(`${clean}.VN`);
    } else if (US_STOCK_SET.has(clean) || (tok === tok.toUpperCase() && /^[A-Z]{2,5}$/.test(clean) && hasStockContext && !['USD', 'EUR', 'JPY', 'GBP', 'BTC', 'ETH', 'SOL', 'BNB', 'XAU', 'SJC', 'VN'].includes(clean))) {
      pushUnique(normalizeStockSymbol(clean));
    }
  }

  return symbols;
}

/**
 * Classifies live market query intent in < 1ms on-device.
 * Returns null for purely theoretical/definitional questions so LLM answers directly.
 */
export function detectMarketQuery(userText: string): MarketQueryIntent | null {
  const raw = (userText || '').trim();
  if (!raw) return null;
  const norm = normalizeVi(raw);

  // Exclude pure theory / concept questions unless asking for current/live prices or FX conversion
  const isDefinitional =
    /\b(la gi|dinh nghia|khai niem|hoat dong the nao|hoat dong ra sao|nguyen ly|co che|cong thuc|cach tinh|phan biet)\b/i.test(
      norm
    );
  const asksLiveNumber =
    /\b(hom nay|hien tai|luc nay|bao nhieu|quy doi|doi sang|cap nhat|bang gia|sang vnd|ra tien viet|live)\b/i.test(
      norm
    );
  if (isDefinitional && !asksLiveNumber) {
    return null;
  }

  const needsNewsReason =
    /\b(tai sao|vi sao|nguyen nhan|ly do|tin tuc|bien dong|giam manh|tang manh|rot gia|tang vot)\b/i.test(norm);

  const fxIntent = parseFxIntent(norm);
  const hasGold = /\b(gia vang|vang sjc|vang nhan|vang the gioi|vang 9999|xau|xauusd|gc=f)\b/i.test(norm);

  const cryptoSymbols: string[] = [];
  for (const c of CRYPTO_KEYWORDS) {
    if (c.regex.test(norm) && !cryptoSymbols.includes(c.symbol)) {
      cryptoSymbols.push(c.symbol);
    }
  }
  const hasGenericCrypto = /\b(crypto|tien dien tu|tien ao|gia coin|thi truong coin)\b/i.test(norm);
  const hasCrypto = cryptoSymbols.length > 0 || hasGenericCrypto;

  const stockSymbols = extractStockSymbols(raw, norm);
  const hasGenericStocks = /\b(co phieu|chung khoan|vn[-\s]?index|s&p\s*500|sp500|nasdaq|dow jones)\b/i.test(norm);
  const hasStocks = stockSymbols.length > 0 || hasGenericStocks;

  const isExplicitOverview =
    /\b(thi truong hom nay|cap nhat.*thi truong|tinh hinh tai chinh hom nay|bang gia thi truong|quet thi truong)\b/i.test(
      norm
    );

  // If query asks for multiple asset classes together (e.g., Cmd+K overview prompt) -> overview
  const activeBucketsCount = [Boolean(fxIntent), hasGold, hasCrypto, hasStocks].filter(Boolean).length;
  if (isExplicitOverview || activeBucketsCount >= 2) {
    return {
      category: 'overview',
      needsNewsReason,
    };
  }

  if (fxIntent) {
    return {
      category: 'fx',
      fxConversion: fxIntent,
      needsNewsReason,
    };
  }

  if (hasGold) {
    return {
      category: 'gold',
      needsNewsReason,
    };
  }

  if (hasCrypto) {
    return {
      category: 'crypto',
      symbols: cryptoSymbols.length > 0 ? cryptoSymbols.slice(0, 8) : ['BTC', 'ETH', 'SOL'],
      needsNewsReason,
    };
  }

  if (hasStocks) {
    return {
      category: 'stocks',
      symbols: stockSymbols.length > 0 ? stockSymbols : ['^VNINDEX.VN', 'FPT.VN', 'VCB.VN', '^GSPC', 'NVDA'],
      needsNewsReason,
    };
  }

  return null;
}

export function formatVietnamTime(isoString?: string): string {
  const baseDate = isoString ? new Date(isoString) : new Date();
  const validMs = Number.isFinite(baseDate.getTime()) ? baseDate.getTime() : Date.now();
  const vnDate = new Date(validMs + 7 * 60 * 60 * 1000);
  const hh = String(vnDate.getUTCHours()).padStart(2, '0');
  const mm = String(vnDate.getUTCMinutes()).padStart(2, '0');
  const dd = String(vnDate.getUTCDate()).padStart(2, '0');
  const mo = String(vnDate.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = vnDate.getUTCFullYear();
  return `${hh}:${mm} ${dd}/${mo}/${yyyy} GMT+7`;
}

function formatMarketNumber(val: number, currency: string): string {
  if (!Number.isFinite(val)) return 'N/A';
  if (currency === 'VND' || currency === 'JPY' || currency === 'KRW') {
    return Math.round(val).toLocaleString('en-US');
  }
  return val >= 100
    ? val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

export function formatMarketContextForAI(
  data: MarketApiResponse,
  intent: MarketQueryIntent,
  exactFxResult?: LiveMarketIntelResult['exactFxResult'],
  maxChars: number = 1400
): { formattedContext: string; sources: WebSource[]; fetchedAtVN: string } {
  const fetchedAtVN = formatVietnamTime(data.fetchedAt);
  const items = Array.isArray(data.items) ? data.items : [];
  const warnings = Array.isArray(data.warnings) ? data.warnings : [];

  const lines: string[] = [];
  if (exactFxResult) {
    const formattedConverted = formatMarketNumber(exactFxResult.converted, exactFxResult.toCurrency);
    lines.push(
      `EXACT_FX_CONVERSION: ${exactFxResult.amount.toLocaleString('en-US')} ${exactFxResult.fromCurrency} = ${formattedConverted} ${exactFxResult.toCurrency}`
    );
  }

  for (const item of items.slice(0, 12)) {
    const priceStr = `${formatMarketNumber(item.price, item.currency)} ${item.currency}`;
    const vndSuffix =
      item.priceVnd && item.currency !== 'VND'
        ? ` (~${Math.round(item.priceVnd).toLocaleString('en-US')} VND)`
        : '';
    const pctStr =
      item.assetType === 'fx' || (item.change === 0 && item.changePercent === 0 && item.source === 'SJC Vietnam')
        ? ''
        : ` (${item.changePercent >= 0 ? '+' : ''}${item.changePercent.toFixed(2)}%)`;
    const extraSuffix = item.extra ? ` [${item.extra}]` : '';
    lines.push(`${item.symbol} (${item.name}): ${priceStr}${vndSuffix}${pctStr} • ${item.source}${extraSuffix}`);
  }

  if (warnings.length > 0) {
    lines.push(`Warnings: ${warnings.join(', ')}`);
  }

  const ruleText =
    'Trình bày bảng Markdown gọn sắc (Mã/Tài sản | Giá hiện tại | Biến động | Nguồn), ghi rõ giờ cập nhật GMT+7. Nếu có phép quy đổi tiền tệ đã tính sẵn, dùng đúng con số đó. Nếu SJC_FEED_UNAVAILABLE, ghi rõ chỉ có giá vàng thế giới & mức quy đổi tham khảo, CẤM tự bịa giá SJC.';

  const header = `[LIVE_MARKET_DATA: category=${intent.category} | fetchedAtVN=${fetchedAtVN} | data=`;
  const footer = ` | rule=${ruleText}]`;
  const budgetForData = Math.max(180, maxChars - header.length - footer.length);

  let dataBody = lines.join(' ; ');
  if (dataBody.length > budgetForData) {
    dataBody = `${dataBody.slice(0, Math.max(20, budgetForData - 3)).trim()}...`;
  }

  const formattedContext = `${header}${dataBody}${footer}`;

  const rawSources: Array<{ title: string; url: string; domain?: string; source?: string }> =
    Array.isArray(data.sources) && data.sources.length > 0
      ? data.sources
      : items
          .filter((it) => it.sourceUrl)
          .map((it) => ({
            title: `${it.source} — ${it.name || it.symbol}`,
            url: it.sourceUrl,
            domain: undefined,
            source: it.source,
          }));

  const seenUrls = new Set<string>();
  const sources: WebSource[] = [];
  for (const s of rawSources) {
    if (!s?.url || seenUrls.has(s.url)) continue;
    seenUrls.add(s.url);
    sources.push({
      title: s.title || 'Market Data',
      url: s.url,
      domain: s.domain,
      source: s.source || 'Market',
    });
    if (sources.length >= 6) break;
  }

  return { formattedContext, sources, fetchedAtVN };
}

/**
 * Fetches live market data from /api/market (cached 60s on L1 + deduped across Split Panes).
 * Returns null gracefully if the query is not a market query or upstream is unavailable.
 */
export async function fetchLiveMarketIntel(userText: string): Promise<LiveMarketIntelResult | null> {
  const intent = detectMarketQuery(userText);
  if (!intent) return null;

  const params = new URLSearchParams();
  params.set('category', intent.category);

  if ((intent.category === 'stocks' || intent.category === 'crypto') && intent.symbols && intent.symbols.length > 0) {
    params.set('symbols', intent.symbols.slice(0, 8).join(','));
  } else if (intent.category === 'fx' && intent.fxConversion) {
    params.set('base', intent.fxConversion.fromCurrency);
    const targets = new Set(['VND', 'EUR', 'JPY', 'GBP', 'CNY', 'KRW', 'AUD', 'SGD', intent.fxConversion.toCurrency]);
    targets.delete(intent.fxConversion.fromCurrency);
    params.set('targets', Array.from(targets).join(','));
  }

  const endpoint = `/api/market?${params.toString()}`;
  const res = await fetchHubEndpoint<MarketApiResponse>(endpoint, {
    method: 'GET',
    timeoutMs: 5500,
    ttlMs: MARKET_L1_TTL_MS,
  });

  if (!res.ok || !res.data || !res.data.ok || !Array.isArray(res.data.items) || res.data.items.length === 0) {
    return null;
  }

  let exactFxResult: LiveMarketIntelResult['exactFxResult'] = undefined;
  if (
    intent.category === 'fx' &&
    intent.fxConversion &&
    typeof intent.fxConversion.amount === 'number' &&
    res.data.fxRatesFromUsd
  ) {
    const converted = convertCurrencyExact(
      intent.fxConversion.amount,
      intent.fxConversion.fromCurrency,
      intent.fxConversion.toCurrency,
      res.data.fxRatesFromUsd
    );
    if (converted !== null) {
      exactFxResult = {
        amount: intent.fxConversion.amount,
        fromCurrency: intent.fxConversion.fromCurrency,
        toCurrency: intent.fxConversion.toCurrency,
        converted,
      };
    }
  }

  const { formattedContext, sources, fetchedAtVN } = formatMarketContextForAI(
    res.data,
    intent,
    exactFxResult,
    1400
  );

  return {
    ok: true,
    category: intent.category,
    fetchedAtVN,
    formattedContext,
    sources,
    warnings: Array.isArray(res.data.warnings) ? res.data.warnings : [],
    needsNewsReason: Boolean(intent.needsNewsReason),
    exactFxResult,
    data: res.data,
  };
}
