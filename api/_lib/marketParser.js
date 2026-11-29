// api/_lib/marketParser.js — Tomorrow v4.14 Live Market Data Normalizer & Parsers
// 0-dependency shared helpers for /api/market Serverless Function & Unit Tests

export const VN_STOCK_DISPLAY_NAMES = Object.freeze({
  FPT: 'FPT Corp',
  VCB: 'Vietcombank',
  VIC: 'Vingroup',
  VHM: 'Vinhomes',
  HPG: 'Hòa Phát',
  MWG: 'Thế Giới Di Động',
  SSI: 'Chứng khoán SSI',
  TCB: 'Techcombank',
  MBB: 'MB Bank',
  VNM: 'Vinamilk',
  ACB: 'Ngân hàng ACB',
  BID: 'BIDV',
  CTG: 'VietinBank',
  GAS: 'PV Gas',
  VPB: 'VPBank',
  STB: 'Sacombank',
  MSN: 'Masan Group',
  VJC: 'Vietjet Air',
  SAB: 'Sabeco',
  VRE: 'Vincom Retail',
  PNJ: 'Vàng bạc PNJ',
  REE: 'Cơ điện lạnh REE',
  DGC: 'Hóa chất Đức Giang',
  GMD: 'Gemadept',
  VCI: 'Chứng khoán Vietcap',
  VND: 'Chứng khoán VNDirect',
  SHB: 'Ngân hàng SHB',
  HDB: 'HDBank',
  LPB: 'LPBank',
  E1VFVN30: 'ETF VFMVN30',
});

export const VN_STOCK_TICKERS = new Set(Object.keys(VN_STOCK_DISPLAY_NAMES));

export const US_STOCK_DISPLAY_NAMES = Object.freeze({
  NVDA: 'NVIDIA Corp',
  AAPL: 'Apple Inc',
  MSFT: 'Microsoft Corp',
  GOOGL: 'Alphabet (Google)',
  GOOG: 'Alphabet Class C',
  AMZN: 'Amazon.com',
  META: 'Meta Platforms',
  TSLA: 'Tesla Inc',
  AMD: 'AMD Inc',
  INTC: 'Intel Corp',
  NFLX: 'Netflix Inc',
  'BRK-B': 'Berkshire Hathaway',
  '^GSPC': 'S&P 500',
  '^IXIC': 'Nasdaq Composite',
  '^DJI': 'Dow Jones',
  '^VNINDEX.VN': 'VN-Index',
  'GC=F': 'Vàng Thế Giới (XAU/GC=F)',
  'CL=F': 'Dầu Thô WTI',
});

export const CRYPTO_SYMBOL_MAP = Object.freeze({
  BTC: Object.freeze({ cgId: 'bitcoin', binance: 'BTCUSDT', symbol: 'BTC', name: 'Bitcoin' }),
  BITCOIN: Object.freeze({ cgId: 'bitcoin', binance: 'BTCUSDT', symbol: 'BTC', name: 'Bitcoin' }),
  ETH: Object.freeze({ cgId: 'ethereum', binance: 'ETHUSDT', symbol: 'ETH', name: 'Ethereum' }),
  ETHEREUM: Object.freeze({ cgId: 'ethereum', binance: 'ETHUSDT', symbol: 'ETH', name: 'Ethereum' }),
  SOL: Object.freeze({ cgId: 'solana', binance: 'SOLUSDT', symbol: 'SOL', name: 'Solana' }),
  SOLANA: Object.freeze({ cgId: 'solana', binance: 'SOLUSDT', symbol: 'SOL', name: 'Solana' }),
  BNB: Object.freeze({ cgId: 'binancecoin', binance: 'BNBUSDT', symbol: 'BNB', name: 'BNB' }),
  BINANCE: Object.freeze({ cgId: 'binancecoin', binance: 'BNBUSDT', symbol: 'BNB', name: 'BNB' }),
  BINANCECOIN: Object.freeze({ cgId: 'binancecoin', binance: 'BNBUSDT', symbol: 'BNB', name: 'BNB' }),
  XRP: Object.freeze({ cgId: 'ripple', binance: 'XRPUSDT', symbol: 'XRP', name: 'XRP' }),
  RIPPLE: Object.freeze({ cgId: 'ripple', binance: 'XRPUSDT', symbol: 'XRP', name: 'XRP' }),
  TON: Object.freeze({ cgId: 'the-open-network', binance: 'TONUSDT', symbol: 'TON', name: 'Toncoin' }),
  TONCOIN: Object.freeze({ cgId: 'the-open-network', binance: 'TONUSDT', symbol: 'TON', name: 'Toncoin' }),
  DOGE: Object.freeze({ cgId: 'dogecoin', binance: 'DOGEUSDT', symbol: 'DOGE', name: 'Dogecoin' }),
  DOGECOIN: Object.freeze({ cgId: 'dogecoin', binance: 'DOGEUSDT', symbol: 'DOGE', name: 'Dogecoin' }),
  ADA: Object.freeze({ cgId: 'cardano', binance: 'ADAUSDT', symbol: 'ADA', name: 'Cardano' }),
  CARDANO: Object.freeze({ cgId: 'cardano', binance: 'ADAUSDT', symbol: 'ADA', name: 'Cardano' }),
  SUI: Object.freeze({ cgId: 'sui', binance: 'SUIUSDT', symbol: 'SUI', name: 'Sui' }),
  AVAX: Object.freeze({ cgId: 'avalanche-2', binance: 'AVAXUSDT', symbol: 'AVAX', name: 'Avalanche' }),
  AVALANCHE: Object.freeze({ cgId: 'avalanche-2', binance: 'AVAXUSDT', symbol: 'AVAX', name: 'Avalanche' }),
  LINK: Object.freeze({ cgId: 'chainlink', binance: 'LINKUSDT', symbol: 'LINK', name: 'Chainlink' }),
  CHAINLINK: Object.freeze({ cgId: 'chainlink', binance: 'LINKUSDT', symbol: 'LINK', name: 'Chainlink' }),
  USDT: Object.freeze({ cgId: 'tether', binance: null, symbol: 'USDT', name: 'Tether' }),
  TETHER: Object.freeze({ cgId: 'tether', binance: null, symbol: 'USDT', name: 'Tether' }),
});

/**
 * Normalizes a stock/index/commodity symbol to a Yahoo Finance ticker.
 * Vietnam tickers automatically receive `.VN` suffix.
 */
export function normalizeStockSymbol(rawSymbol) {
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
    if (/^[A-Z0-9]{2,10}$/.test(base)) return `${base}.VN`;
    return null;
  }

  if (VN_STOCK_TICKERS.has(upper)) {
    return `${upper}.VN`;
  }

  if (/^\^?[A-Z0-9.-]{1,12}(?:=F)?$/.test(upper)) {
    return upper;
  }

  return null;
}

/**
 * Maps a crypto ticker or coin name to CoinGecko ID + Binance USDT pair.
 */
export function normalizeCryptoSymbol(rawSymbol) {
  if (!rawSymbol || typeof rawSymbol !== 'string') return null;
  const clean = rawSymbol.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!clean) return null;
  return CRYPTO_SYMBOL_MAP[clean] || null;
}

export function getStockDisplayName(symbol, fallbackMetaName) {
  if (!symbol) return fallbackMetaName || '';
  if (US_STOCK_DISPLAY_NAMES[symbol]) return US_STOCK_DISPLAY_NAMES[symbol];
  if (symbol.endsWith('.VN')) {
    const base = symbol.slice(0, -3);
    if (VN_STOCK_DISPLAY_NAMES[base]) return VN_STOCK_DISPLAY_NAMES[base];
  }
  return fallbackMetaName || symbol;
}

function formatCompactPrice(val, currency) {
  if (!Number.isFinite(val)) return '';
  if (currency === 'VND') {
    return Math.round(val).toLocaleString('en-US');
  }
  return val >= 100 ? val.toFixed(2) : val.toFixed(4);
}

/**
 * Safely parses a Yahoo Finance Chart API v8 JSON payload into a standardized MarketItem.
 */
export function parseYahooChartQuote(rawJson, requestedSymbol, displayName) {
  const result = rawJson?.chart?.result?.[0];
  const meta = result?.meta;
  if (!meta || typeof meta.regularMarketPrice !== 'number' || !Number.isFinite(meta.regularMarketPrice)) {
    return null;
  }

  const symbol = normalizeStockSymbol(requestedSymbol || meta.symbol || '') || String(meta.symbol || requestedSymbol || '').trim();
  if (!symbol) return null;

  const price = meta.regularMarketPrice;
  let prevClose = null;
  if (typeof meta.chartPreviousClose === 'number' && Number.isFinite(meta.chartPreviousClose) && meta.chartPreviousClose > 0) {
    prevClose = meta.chartPreviousClose;
  } else if (typeof meta.previousClose === 'number' && Number.isFinite(meta.previousClose) && meta.previousClose > 0) {
    prevClose = meta.previousClose;
  } else {
    prevClose = price;
  }

  const change = price - prevClose;
  const changePercent = prevClose > 0 ? (change / prevClose) * 100 : 0;

  const currency = meta.currency || (symbol.endsWith('.VN') ? 'VND' : 'USD');
  const dayHigh = typeof meta.regularMarketDayHigh === 'number' && Number.isFinite(meta.regularMarketDayHigh)
    ? meta.regularMarketDayHigh
    : undefined;
  const dayLow = typeof meta.regularMarketDayLow === 'number' && Number.isFinite(meta.regularMarketDayLow)
    ? meta.regularMarketDayLow
    : undefined;
  const volume = typeof meta.regularMarketVolume === 'number' && Number.isFinite(meta.regularMarketVolume)
    ? meta.regularMarketVolume
    : undefined;

  let assetType = 'stock_us';
  if (symbol === 'GC=F') {
    assetType = 'gold';
  } else if (symbol.startsWith('^')) {
    assetType = 'index';
  } else if (symbol.endsWith('.VN')) {
    assetType = 'stock_vn';
  }

  const extraParts = [];
  if (dayHigh !== undefined && dayLow !== undefined) {
    extraParts.push(`High: ${formatCompactPrice(dayHigh, currency)} | Low: ${formatCompactPrice(dayLow, currency)}`);
  }
  if (volume !== undefined && volume > 0) {
    extraParts.push(`Vol: ${volume.toLocaleString('en-US')}`);
  }
  if (meta.exchangeName) {
    extraParts.push(String(meta.exchangeName));
  }

  const marketTimeSec = Number(meta.regularMarketTime);
  const updatedAt = Number.isFinite(marketTimeSec) && marketTimeSec > 0
    ? new Date(marketTimeSec * 1000).toISOString()
    : new Date().toISOString();

  const resolvedName = displayName || getStockDisplayName(symbol, meta.shortName || meta.longName);

  return {
    id: symbol,
    symbol,
    name: resolvedName,
    assetType,
    price: currency === 'VND' ? Math.round(price) : Number(price.toFixed(4)),
    priceVnd: currency === 'VND' ? Math.round(price) : undefined,
    currency,
    change: currency === 'VND' ? Math.round(change) : Number(change.toFixed(4)),
    changePercent: Number(changePercent.toFixed(2)),
    dayHigh,
    dayLow,
    volume,
    exchange: meta.exchangeName || undefined,
    extra: extraParts.join(' | ') || undefined,
    updatedAt,
    source: 'Yahoo Finance',
    sourceUrl: `https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}`,
  };
}

function extractXmlAttr(attrText, attrName) {
  if (!attrText || !attrName) return '';
  const regex = new RegExp(`\\b${attrName}\\s*=\\s*["']([^"']*)["']`, 'i');
  const m = attrText.match(regex);
  return m && m[1] ? m[1].trim() : '';
}

function parseSjcPriceToVnd(rawStr) {
  if (!rawStr || typeof rawStr !== 'string') return null;
  const cleaned = rawStr.replace(/\s+/g, '');
  if (!cleaned) return null;
  // SJC feed commonly reports in thousands of VND per luong, e.g. "82,500" or "82.500" (= 82,500,000 VND)
  if (/^\d{1,3}[.,]\d{3}$/.test(cleaned)) {
    const numThousands = Number(cleaned.replace(/[.,]/g, ''));
    return Number.isFinite(numThousands) ? numThousands * 1000 : null;
  }
  const plainDigits = Number(cleaned.replace(/[.,]/g, ''));
  if (!Number.isFinite(plainDigits) || plainDigits <= 0) return null;
  if (plainDigits < 1000) return plainDigits * 1000000;
  if (plainDigits < 1000000) return plainDigits * 1000;
  return plainDigits;
}

/**
 * Safely parses SJC XML gold feed using lightweight regex without crashing on empty/malformed feeds.
 * Prioritizes SJC 1L/10L/1KG and SJC 99.99% ring gold at Hanoi / TP.HCM.
 */
export function parseSjcGoldXml(xmlString) {
  try {
    if (!xmlString || typeof xmlString !== 'string' || !xmlString.includes('<item')) {
      return null;
    }

    const ratelistMatch = xmlString.match(/<ratelist\b([^>]*)>/i);
    const updated = ratelistMatch ? extractXmlAttr(ratelistMatch[1], 'updated') : '';

    const rawEntries = [];
    const cityBlockRegex = /<city\b([^>]*)>([\s\S]*?)<\/city>/gi;
    let cityMatch;
    let matchedInsideCity = false;

    while ((cityMatch = cityBlockRegex.exec(xmlString)) !== null) {
      matchedInsideCity = true;
      const cityName = extractXmlAttr(cityMatch[1], 'name') || 'TP.HCM';
      const inner = cityMatch[2] || '';
      const itemRegex = /<item\b([^>]*)\/?>/gi;
      let itemMatch;
      while ((itemMatch = itemRegex.exec(inner)) !== null) {
        const attrs = itemMatch[1];
        const type = extractXmlAttr(attrs, 'type');
        const buyRaw = extractXmlAttr(attrs, 'buy');
        const sellRaw = extractXmlAttr(attrs, 'sell');
        if (!type || (!buyRaw && !sellRaw)) continue;
        rawEntries.push({
          city: cityName,
          type,
          buyRaw,
          sellRaw,
          buyVnd: parseSjcPriceToVnd(buyRaw),
          sellVnd: parseSjcPriceToVnd(sellRaw),
        });
      }
    }

    if (!matchedInsideCity) {
      const itemRegex = /<item\b([^>]*)\/?>/gi;
      let itemMatch;
      while ((itemMatch = itemRegex.exec(xmlString)) !== null) {
        const attrs = itemMatch[1];
        const type = extractXmlAttr(attrs, 'type');
        const buyRaw = extractXmlAttr(attrs, 'buy');
        const sellRaw = extractXmlAttr(attrs, 'sell');
        if (!type || (!buyRaw && !sellRaw)) continue;
        rawEntries.push({
          city: extractXmlAttr(attrs, 'city') || 'Việt Nam',
          type,
          buyRaw,
          sellRaw,
          buyVnd: parseSjcPriceToVnd(buyRaw),
          sellVnd: parseSjcPriceToVnd(sellRaw),
        });
      }
    }

    if (rawEntries.length === 0) return null;

    const scoreEntry = (entry) => {
      let score = 0;
      const t = entry.type.toLowerCase();
      const c = (entry.city || '').toLowerCase();
      if (t.includes('1l') || t.includes('10l') || t.includes('1kg')) score += 100;
      else if (t.includes('nhẫn') && t.includes('99,99')) score += 90;
      else if (t.includes('sjc')) score += 50;
      if (c.includes('hồ chí minh') || c.includes('hcm') || c.includes('tp.hcm')) score += 20;
      else if (c.includes('hà nội')) score += 18;
      return score;
    };

    const sorted = [...rawEntries].sort((a, b) => scoreEntry(b) - scoreEntry(a));
    const seen = new Set();
    const prioritized = [];
    for (const entry of sorted) {
      const key = `${entry.type}|${entry.city}`;
      if (seen.has(key)) continue;
      seen.add(key);
      prioritized.push(entry);
      if (prioritized.length >= 4) break;
    }

    return {
      updated: updated || new Date().toISOString(),
      items: prioritized,
    };
  } catch {
    return null;
  }
}

/**
 * Converts world gold price (USD per troy ounce) to reference VND per luong (1 luong = 1.20565 troy oz).
 * Excludes local taxes, minting fees, and domestic spread.
 */
export function computeGoldVndEstimate(usdPerTroyOz, usdVndRate) {
  if (
    typeof usdPerTroyOz !== 'number' ||
    !Number.isFinite(usdPerTroyOz) ||
    usdPerTroyOz <= 0 ||
    typeof usdVndRate !== 'number' ||
    !Number.isFinite(usdVndRate) ||
    usdVndRate <= 0
  ) {
    return null;
  }
  return Math.round(usdPerTroyOz * 1.20565 * usdVndRate);
}

const ZERO_DECIMAL_CURRENCIES = new Set(['VND', 'JPY', 'KRW', 'IDR']);

/**
 * Computes exact cross-currency conversion through a USD-based rates table.
 * amountInUsd = amount / ratesFromUsd[fromCode]
 * converted = amountInUsd * ratesFromUsd[toCode]
 */
export function convertCurrencyExact(amount, fromCode, toCode, ratesFromUsd) {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
    return null;
  }
  if (!fromCode || !toCode || !ratesFromUsd || typeof ratesFromUsd !== 'object') {
    return null;
  }

  const from = String(fromCode).trim().toUpperCase();
  const to = String(toCode).trim().toUpperCase();
  if (!from || !to) return null;
  if (from === to) return amount;

  const fromRate = from === 'USD' && ratesFromUsd.USD === undefined ? 1 : Number(ratesFromUsd[from]);
  const toRate = to === 'USD' && ratesFromUsd.USD === undefined ? 1 : Number(ratesFromUsd[to]);

  if (!Number.isFinite(fromRate) || fromRate <= 0 || !Number.isFinite(toRate) || toRate <= 0) {
    return null;
  }

  const amountInUsd = amount / fromRate;
  const converted = amountInUsd * toRate;

  if (ZERO_DECIMAL_CURRENCIES.has(to)) {
    return Math.round(converted);
  }
  return Number(converted.toFixed(4));
}
