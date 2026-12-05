// services/marketChartService.ts — Tomorrow v4.20 Interactive Chart Card Intent Router & Hub Fetcher
// Connects /api/market?action=chart via edgeProxyService (L1 RAM cache + Split-Pane dedup)

import type { UserMemoryProfile } from '../types/chat';
import { fetchHubEndpoint } from './edgeProxyService';
import {
  buildChartHudPayload,
  type ChartAssetType,
  type ChartCurrency,
  type ChartRange,
  type MarketChartHudPayload,
  type RawOhlcvCandle,
} from './technicalIndicatorService';

export interface ChartIntentMatch {
  symbol: string;
  range: ChartRange;
  wantsCommentary: boolean;
}

interface MarketChartApiResponse {
  ok: boolean;
  symbol: string;
  displayName?: string;
  assetType?: ChartAssetType;
  currency?: ChartCurrency;
  range?: ChartRange;
  interval?: string;
  currentPrice?: number;
  previousClose?: number;
  change?: number;
  changePercent?: number;
  candles?: RawOhlcvCandle[];
  source?: { title: string; url: string; domain: string };
  fetchedAt?: string;
  error?: string;
}

const CHART_L1_TTL_MS = 60_000;

function normalizeVi(input: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

const STOP_OR_PING_REGEX =
  /^(okk+|ok+|oke+|okay|uh+|u+|ừ+|um+|ờ+|done|xong|thoi|thôi|bye+|sybau|k|khong|không|thanks?|cam on|cảm ơn|alo+|hi+|hello+|hey+|yo+|ê+|ơi+|bro|test|ping)[\s!?.~]*$/i;

// Strict exclusions so Chart Card router NEVER steals Day 21, Day 22, Day 23, or concept questions
const DAY21_BRIEFING_REGEX =
  /\b(bao cao sang|morning briefing|diem tin sang|ban tin sang)\b/i;

const DAY22_QUANT_REGEX =
  /\b(lai kep|gui tiet kiem|tiet kiem|dca|npv|irr|dcf|lai vay|tra gop|vay mua|dau tu dinh ky|dong tien|chiet khau|wacc)\b|(\bgop\s+\d+)|(\blai\s+\d+[\.,]?\d*\s*%)/i;

const DAY23_BCTC_REGEX =
  /\b(bctc|bao cao tai chinh|bang can doi|ket qua kinh doanh|luu chuyen tien te|dupont|vcsh|von chu so huu|tong tai san|no phai tra)\b|(doanh thu\s+\d|lnst\s+\d|loi nhuan sau thue\s+\d)/i;

const CONCEPT_ONLY_REGEX =
  /\b(la gi|nghia la gi|dung the nao|cach tinh|cong thuc|khai niem|dinh nghia|huong dan doc|hoc ve)\b/i;

const CHART_TRIGGER_REGEX =
  /\b(bieu do|do thi|chart|nen|bieu do nen|duong ma|ma20|ma50|sma|ema|rsi|chi bao ky thuat|phan tich ky thuat|xu huong ky thuat|bien dong gia|dien bien gia|lich su gia)\b/i;

const COMMENTARY_TRIGGER_REGEX =
  /\b(nhan dinh|co nen mua|co nen ban|nen vao|nen mua|nen ban|phan tich ky thuat|phan tich xu huong|danh gia|tu van|binh luan|kich ban|khuyen nghi|co hoi|rui ro|vao lenh|diem mua|diem ban)\b/i;

const ASSET_ALIASES: Array<{ regex: RegExp; symbol: string; rawOnly?: boolean }> = [
  // Crypto
  { regex: /\b(bitcoin|btc)\b/i, symbol: 'BTC' },
  { regex: /\b(ethereum|eth)\b/i, symbol: 'ETH' },
  { regex: /\b(solana|sol)\b/i, symbol: 'SOL' },
  { regex: /\b(binance\s*coin|bnb)\b/i, symbol: 'BNB' },
  { regex: /\b(ripple|xrp)\b/i, symbol: 'XRP' },
  { regex: /\b(dogecoin|doge)\b/i, symbol: 'DOGE' },
  { regex: /\b(toncoin)\b/i, symbol: 'TON' },
  { regex: /\bTON\b/, symbol: 'TON', rawOnly: true },
  { regex: /\b(cardano)\b/i, symbol: 'ADA' },
  { regex: /\bADA\b/, symbol: 'ADA', rawOnly: true },
  { regex: /\b(avalanche|avax)\b/i, symbol: 'AVAX' },
  { regex: /\b(chainlink)\b/i, symbol: 'LINK' },
  { regex: /\bLINK\b/, symbol: 'LINK', rawOnly: true },
  { regex: /\bSUI\b/, symbol: 'SUI', rawOnly: true },

  // Gold & Commodity
  { regex: /\b(vang|gold|xau|xauusd|gc=f)\b/i, symbol: 'GC=F' },
  { regex: /\b(dau tho|wti|cl=f)\b/i, symbol: 'CL=F' },

  // VN-Index
  { regex: /\b(vn-?index|vnindex|\^vnindex|vni)\b/i, symbol: '^VNINDEX' },

  // Vietnam Stocks (Vietnamese names + tickers)
  { regex: /\b(fpt(?:\.vn)?)\b/i, symbol: 'FPT.VN' },
  { regex: /\b(vietcombank|vcb(?:\.vn)?)\b/i, symbol: 'VCB.VN' },
  { regex: /\b(hoa phat|hpg(?:\.vn)?)\b/i, symbol: 'HPG.VN' },
  { regex: /\b(vinamilk|vnm(?:\.vn)?)\b/i, symbol: 'VNM.VN' },
  { regex: /\b(the gioi di dong|mwg(?:\.vn)?)\b/i, symbol: 'MWG.VN' },
  { regex: /\b(techcombank|tcb(?:\.vn)?)\b/i, symbol: 'TCB.VN' },
  { regex: /\b(mb\s*bank|mbbank|mbb(?:\.vn)?)\b/i, symbol: 'MBB.VN' },
  { regex: /\b(ssi(?:\.vn)?)\b/i, symbol: 'SSI.VN' },
  { regex: /\b(vingroup|vic(?:\.vn)?)\b/i, symbol: 'VIC.VN' },
  { regex: /\b(vinhomes|vhm(?:\.vn)?)\b/i, symbol: 'VHM.VN' },
  { regex: /\b(vpbank|vpb(?:\.vn)?)\b/i, symbol: 'VPB.VN' },
  { regex: /\b(acb(?:\.vn)?)\b/i, symbol: 'ACB.VN' },
  { regex: /\b(bidv)\b/i, symbol: 'BID.VN' },
  { regex: /\bBID(?:\.VN)?\b/, symbol: 'BID.VN', rawOnly: true },
  { regex: /\b(vietinbank|ctg(?:\.vn)?)\b/i, symbol: 'CTG.VN' },
  { regex: /\b(pv\s*gas)\b/i, symbol: 'GAS.VN' },
  { regex: /\bGAS(?:\.VN)?\b/, symbol: 'GAS.VN', rawOnly: true },
  { regex: /\b(masan|msn(?:\.vn)?)\b/i, symbol: 'MSN.VN' },
  { regex: /\b(pnj(?:\.vn)?)\b/i, symbol: 'PNJ.VN' },
  { regex: /\b(ree(?:\.vn)?)\b/i, symbol: 'REE.VN' },
  { regex: /\b(sacombank|stb(?:\.vn)?)\b/i, symbol: 'STB.VN' },
  { regex: /\b(vietjet|vjc(?:\.vn)?)\b/i, symbol: 'VJC.VN' },
  { regex: /\b(duc giang|dgc(?:\.vn)?)\b/i, symbol: 'DGC.VN' },
  { regex: /\b(gemadept|gmd(?:\.vn)?)\b/i, symbol: 'GMD.VN' },
  { regex: /\b(vietcap|vci(?:\.vn)?)\b/i, symbol: 'VCI.VN' },
  { regex: /\b(hcm(?:\.vn)?)\b/i, symbol: 'HCM.VN' },
  { regex: /\bDIG(?:\.VN)?\b/, symbol: 'DIG.VN', rawOnly: true },
  { regex: /\b(novaland|nvl(?:\.vn)?)\b/i, symbol: 'NVL.VN' },
  { regex: /\bPOW(?:\.VN)?\b/, symbol: 'POW.VN', rawOnly: true },
  { regex: /\b(petrolimex|plx(?:\.vn)?)\b/i, symbol: 'PLX.VN' },
  { regex: /\b(bao viet|bvh(?:\.vn)?)\b/i, symbol: 'BVH.VN' },
  { regex: /\b(sabeco|sab(?:\.vn)?)\b/i, symbol: 'SAB.VN' },

  // US Stocks & Global Indices
  { regex: /\b(nvidia|nvda)\b/i, symbol: 'NVDA' },
  { regex: /\b(apple|aapl)\b/i, symbol: 'AAPL' },
  { regex: /\b(microsoft|msft)\b/i, symbol: 'MSFT' },
  { regex: /\b(tesla|tsla)\b/i, symbol: 'TSLA' },
  { regex: /\b(amazon|amzn)\b/i, symbol: 'AMZN' },
  { regex: /\b(google|alphabet|googl)\b/i, symbol: 'GOOGL' },
  { regex: /\b(meta)\b/i, symbol: 'META' },
  { regex: /\b(amd)\b/i, symbol: 'AMD' },
  { regex: /\b(netflix|nflx)\b/i, symbol: 'NFLX' },
  { regex: /\b(spy)\b/i, symbol: 'SPY' },
  { regex: /\b(qqq)\b/i, symbol: 'QQQ' },
  { regex: /\b(s&p\s*500|sp500|\^gspc)\b/i, symbol: '^GSPC' },
  { regex: /\b(nasdaq|\^ixic)\b/i, symbol: '^IXIC' },
];

function extractAssetSymbol(rawText: string, foldedText: string): string | null {
  // Explicit .VN ticker first (e.g., HDB.VN)
  const explicitVn = rawText.match(/\b([A-Za-z0-9]{2,6}\.VN)\b/i);
  if (explicitVn) {
    return explicitVn[1].toUpperCase();
  }

  for (const entry of ASSET_ALIASES) {
    const target = entry.rawOnly ? rawText : foldedText;
    if (entry.regex.test(target)) {
      return entry.symbol;
    }
  }
  return null;
}

function extractChartRange(foldedText: string): ChartRange {
  if (/\b(1\s*thang|30\s*ngay|1mo|1m)\b/i.test(foldedText)) return '1mo';
  if (/\b(6\s*thang|nua\s*nam|180\s*ngay|6mo|6m)\b/i.test(foldedText)) return '6mo';
  if (/\b(1\s*nam|12\s*thang|365\s*ngay|1y|1yr)\b/i.test(foldedText)) return '1y';
  if (/\b(3\s*thang|1\s*quy|90\s*ngay|3mo|3m)\b/i.test(foldedText)) return '3mo';
  return '3mo';
}

/**
 * Detects whether the user wants an interactive SVG price/indicator chart card for a specific asset.
 * Returns null for concept questions, Day 21 Morning Briefing, Day 22 Quant, Day 23 BCTC, and STOP/PING.
 */
export function detectChartCardIntent(userText: string): ChartIntentMatch | null {
  const raw = (userText || '').trim();
  if (raw.length < 3) return null;
  if (STOP_OR_PING_REGEX.test(raw)) return null;

  const folded = normalizeVi(raw);
  if (STOP_OR_PING_REGEX.test(folded)) return null;

  // Hard exclusions for existing modules
  if (DAY21_BRIEFING_REGEX.test(folded)) return null;
  if (DAY22_QUANT_REGEX.test(folded)) return null;
  if (DAY23_BCTC_REGEX.test(folded)) return null;

  // Must mention a chart or technical indicator trigger
  if (!CHART_TRIGGER_REGEX.test(folded)) return null;

  // Must reference a concrete tradable asset
  const symbol = extractAssetSymbol(raw, folded);
  if (!symbol) return null;

  // If asking a pure concept question without draw/view verb, ignore
  const hasActionVerb = /\b(ve|xem|mo|hien|cho|kiem tra|check|phan tich|bieu do|do thi|chart)\b/i.test(folded);
  if (CONCEPT_ONLY_REGEX.test(folded) && !hasActionVerb) {
    return null;
  }

  const range = extractChartRange(folded);
  const wantsCommentary = COMMENTARY_TRIGGER_REGEX.test(folded);

  return {
    symbol,
    range,
    wantsCommentary,
  };
}

/**
 * Picks the user's most recently relevant asset from USER_MEMORY_PROFILE_V1 for the Cmd+K shortcut.
 * Falls back cleanly to 'FPT.VN'.
 */
export function pickDefaultChartSymbolFromMemory(userMemory?: UserMemoryProfile): string {
  if (!userMemory) return 'FPT.VN';
  const vault = userMemory.vault;
  const fragments: string[] = [];

  if (vault) {
    if (Array.isArray(vault.financeGoals)) {
      for (const g of vault.financeGoals) {
        if (g?.goal) fragments.push(g.goal);
        if (g?.note) fragments.push(g.note);
      }
    }
    if (Array.isArray(vault.favorites)) fragments.push(...vault.favorites);
    if (Array.isArray(vault.activeProjects)) fragments.push(...vault.activeProjects);
    if (Array.isArray(vault.recentContext)) {
      fragments.push(...vault.recentContext);
    } else if (typeof vault.recentContext === 'string') {
      fragments.push(vault.recentContext);
    }
  }
  if (Array.isArray(userMemory.financeGoals)) {
    for (const g of userMemory.financeGoals) {
      if (g?.goal) fragments.push(g.goal);
    }
  }
  if (userMemory.summary) fragments.push(userMemory.summary);

  for (const frag of fragments) {
    const folded = normalizeVi(frag);
    const matched = extractAssetSymbol(frag, folded);
    if (matched) return matched;
  }

  return 'FPT.VN';
}

/**
 * Fetches OHLCV data from /api/market?action=chart via edgeProxyService and builds a compact
 * local technical indicator HUD payload (MA20, MA50, RSI14, <= 90 points, < 6KB).
 */
export async function fetchMarketChartHud(
  symbol: string,
  range: ChartRange = '3mo',
  options: { forceRefresh?: boolean } = {}
): Promise<MarketChartHudPayload> {
  const cleanSymbol = (symbol || '').trim();
  if (!cleanSymbol) {
    throw new Error('Mã tài sản không hợp lệ.');
  }

  const query = `/api/market?action=chart&symbol=${encodeURIComponent(cleanSymbol)}&range=${encodeURIComponent(
    range
  )}`;
  const res = await fetchHubEndpoint<MarketChartApiResponse>(query, {
    method: 'GET',
    timeoutMs: 7500,
    ttlMs: CHART_L1_TTL_MS,
    bypassCache: Boolean(options.forceRefresh),
  });

  if (!res.ok || !res.data || !res.data.ok || !Array.isArray(res.data.candles) || res.data.candles.length < 2) {
    throw new Error(
      res.data?.error ||
        res.error ||
        `Không thể tải dữ liệu biểu đồ cho mã ${cleanSymbol}.`
    );
  }

  const d = res.data;
  const candles = d.candles || [];
  return buildChartHudPayload({
    symbol: d.symbol || cleanSymbol,
    displayName: d.displayName || d.symbol || cleanSymbol,
    assetType: d.assetType || 'us_stock',
    currency: d.currency || 'USD',
    range: d.range || range,
    currentPrice: d.currentPrice,
    previousClose: d.previousClose,
    change: d.change,
    changePercent: d.changePercent,
    candles,
    source: d.source,
    fetchedAt: d.fetchedAt,
  });
}
