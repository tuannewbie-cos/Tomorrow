// api/_lib/marketChart.js — Tomorrow v4.20 Free OHLCV Historical Market Chart Fetcher
// Shared library for GET /api/market?action=chart (0 new Vercel Serverless Functions)

import { safeUpstreamFetch } from './fetcher.js';

const CHART_CRYPTO_MAP = Object.freeze({
  BTC: Object.freeze({
    canonical: 'BTC',
    coinGeckoId: 'bitcoin',
    binancePair: 'BTCUSDT',
    yahooFallback: 'BTC-USD',
    assetType: 'crypto',
    currency: 'USD',
    displayName: 'Bitcoin (BTC)',
  }),
  BITCOIN: Object.freeze({
    canonical: 'BTC',
    coinGeckoId: 'bitcoin',
    binancePair: 'BTCUSDT',
    yahooFallback: 'BTC-USD',
    assetType: 'crypto',
    currency: 'USD',
    displayName: 'Bitcoin (BTC)',
  }),
  ETH: Object.freeze({
    canonical: 'ETH',
    coinGeckoId: 'ethereum',
    binancePair: 'ETHUSDT',
    yahooFallback: 'ETH-USD',
    assetType: 'crypto',
    currency: 'USD',
    displayName: 'Ethereum (ETH)',
  }),
  ETHEREUM: Object.freeze({
    canonical: 'ETH',
    coinGeckoId: 'ethereum',
    binancePair: 'ETHUSDT',
    yahooFallback: 'ETH-USD',
    assetType: 'crypto',
    currency: 'USD',
    displayName: 'Ethereum (ETH)',
  }),
  SOL: Object.freeze({
    canonical: 'SOL',
    coinGeckoId: 'solana',
    binancePair: 'SOLUSDT',
    yahooFallback: 'SOL-USD',
    assetType: 'crypto',
    currency: 'USD',
    displayName: 'Solana (SOL)',
  }),
  SOLANA: Object.freeze({
    canonical: 'SOL',
    coinGeckoId: 'solana',
    binancePair: 'SOLUSDT',
    yahooFallback: 'SOL-USD',
    assetType: 'crypto',
    currency: 'USD',
    displayName: 'Solana (SOL)',
  }),
  BNB: Object.freeze({
    canonical: 'BNB',
    coinGeckoId: 'binancecoin',
    binancePair: 'BNBUSDT',
    yahooFallback: 'BNB-USD',
    assetType: 'crypto',
    currency: 'USD',
    displayName: 'BNB (BNB)',
  }),
  BINANCE: Object.freeze({
    canonical: 'BNB',
    coinGeckoId: 'binancecoin',
    binancePair: 'BNBUSDT',
    yahooFallback: 'BNB-USD',
    assetType: 'crypto',
    currency: 'USD',
    displayName: 'BNB (BNB)',
  }),
  BINANCECOIN: Object.freeze({
    canonical: 'BNB',
    coinGeckoId: 'binancecoin',
    binancePair: 'BNBUSDT',
    yahooFallback: 'BNB-USD',
    assetType: 'crypto',
    currency: 'USD',
    displayName: 'BNB (BNB)',
  }),
  XRP: Object.freeze({
    canonical: 'XRP',
    coinGeckoId: 'ripple',
    binancePair: 'XRPUSDT',
    yahooFallback: 'XRP-USD',
    assetType: 'crypto',
    currency: 'USD',
    displayName: 'XRP (XRP)',
  }),
  RIPPLE: Object.freeze({
    canonical: 'XRP',
    coinGeckoId: 'ripple',
    binancePair: 'XRPUSDT',
    yahooFallback: 'XRP-USD',
    assetType: 'crypto',
    currency: 'USD',
    displayName: 'XRP (XRP)',
  }),
  DOGE: Object.freeze({
    canonical: 'DOGE',
    coinGeckoId: 'dogecoin',
    binancePair: 'DOGEUSDT',
    yahooFallback: 'DOGE-USD',
    assetType: 'crypto',
    currency: 'USD',
    displayName: 'Dogecoin (DOGE)',
  }),
  DOGECOIN: Object.freeze({
    canonical: 'DOGE',
    coinGeckoId: 'dogecoin',
    binancePair: 'DOGEUSDT',
    yahooFallback: 'DOGE-USD',
    assetType: 'crypto',
    currency: 'USD',
    displayName: 'Dogecoin (DOGE)',
  }),
  TON: Object.freeze({
    canonical: 'TON',
    coinGeckoId: 'the-open-network',
    binancePair: 'TONUSDT',
    yahooFallback: 'TON11419-USD',
    assetType: 'crypto',
    currency: 'USD',
    displayName: 'Toncoin (TON)',
  }),
  TONCOIN: Object.freeze({
    canonical: 'TON',
    coinGeckoId: 'the-open-network',
    binancePair: 'TONUSDT',
    yahooFallback: 'TON11419-USD',
    assetType: 'crypto',
    currency: 'USD',
    displayName: 'Toncoin (TON)',
  }),
  ADA: Object.freeze({
    canonical: 'ADA',
    coinGeckoId: 'cardano',
    binancePair: 'ADAUSDT',
    yahooFallback: 'ADA-USD',
    assetType: 'crypto',
    currency: 'USD',
    displayName: 'Cardano (ADA)',
  }),
  CARDANO: Object.freeze({
    canonical: 'ADA',
    coinGeckoId: 'cardano',
    binancePair: 'ADAUSDT',
    yahooFallback: 'ADA-USD',
    assetType: 'crypto',
    currency: 'USD',
    displayName: 'Cardano (ADA)',
  }),
  AVAX: Object.freeze({
    canonical: 'AVAX',
    coinGeckoId: 'avalanche-2',
    binancePair: 'AVAXUSDT',
    yahooFallback: 'AVAX-USD',
    assetType: 'crypto',
    currency: 'USD',
    displayName: 'Avalanche (AVAX)',
  }),
  AVALANCHE: Object.freeze({
    canonical: 'AVAX',
    coinGeckoId: 'avalanche-2',
    binancePair: 'AVAXUSDT',
    yahooFallback: 'AVAX-USD',
    assetType: 'crypto',
    currency: 'USD',
    displayName: 'Avalanche (AVAX)',
  }),
  LINK: Object.freeze({
    canonical: 'LINK',
    coinGeckoId: 'chainlink',
    binancePair: 'LINKUSDT',
    yahooFallback: 'LINK-USD',
    assetType: 'crypto',
    currency: 'USD',
    displayName: 'Chainlink (LINK)',
  }),
  CHAINLINK: Object.freeze({
    canonical: 'LINK',
    coinGeckoId: 'chainlink',
    binancePair: 'LINKUSDT',
    yahooFallback: 'LINK-USD',
    assetType: 'crypto',
    currency: 'USD',
    displayName: 'Chainlink (LINK)',
  }),
  SUI: Object.freeze({
    canonical: 'SUI',
    coinGeckoId: 'sui',
    binancePair: 'SUIUSDT',
    yahooFallback: 'SUI20947-USD',
    assetType: 'crypto',
    currency: 'USD',
    displayName: 'Sui (SUI)',
  }),
});

const VN_STOCK_NAMES = Object.freeze({
  FPT: 'FPT Corp',
  VCB: 'Vietcombank',
  HPG: 'Hòa Phát',
  VNM: 'Vinamilk',
  MWG: 'Thế Giới Di Động',
  TCB: 'Techcombank',
  MBB: 'MB Bank',
  SSI: 'Chứng khoán SSI',
  VIC: 'Vingroup',
  VHM: 'Vinhomes',
  VPB: 'VPBank',
  ACB: 'Ngân hàng ACB',
  BID: 'BIDV',
  CTG: 'VietinBank',
  GAS: 'PV Gas',
  MSN: 'Masan Group',
  PNJ: 'Vàng bạc PNJ',
  REE: 'Cơ điện lạnh REE',
  STB: 'Sacombank',
  VJC: 'Vietjet Air',
  DGC: 'Hóa chất Đức Giang',
  GMD: 'Gemadept',
  VCI: 'Chứng khoán Vietcap',
  HCM: 'Chứng khoán HSC',
  DIG: 'DIC Corp',
  NVL: 'Novaland',
  POW: 'PV Power',
  PLX: 'Petrolimex',
  BVH: 'Tập đoàn Bảo Việt',
  SAB: 'Sabeco',
  VRE: 'Vincom Retail',
  VND: 'Chứng khoán VNDirect',
  SHB: 'Ngân hàng SHB',
  HDB: 'HDBank',
  LPB: 'LPBank',
  E1VFVN30: 'ETF VFMVN30',
});

const US_STOCK_NAMES = Object.freeze({
  NVDA: 'NVIDIA Corp',
  AAPL: 'Apple Inc',
  MSFT: 'Microsoft Corp',
  TSLA: 'Tesla Inc',
  AMZN: 'Amazon.com',
  GOOGL: 'Alphabet (Google)',
  GOOG: 'Alphabet Class C',
  META: 'Meta Platforms',
  AMD: 'AMD Inc',
  NFLX: 'Netflix Inc',
  INTC: 'Intel Corp',
  SPY: 'SPDR S&P 500 ETF',
  QQQ: 'Invesco QQQ Trust',
  'BRK-B': 'Berkshire Hathaway',
  '^GSPC': 'S&P 500',
  '^IXIC': 'Nasdaq Composite',
  '^DJI': 'Dow Jones Industrial',
});

const RANGE_SPECS = Object.freeze({
  '1mo': Object.freeze({
    range: '1mo',
    displayDays: 30,
    yahooFetchRange: '6mo',
    binanceLimit: 100,
    cgDays: 100,
    maxCandles: 120,
  }),
  '3mo': Object.freeze({
    range: '3mo',
    displayDays: 90,
    yahooFetchRange: '1y',
    binanceLimit: 155,
    cgDays: 155,
    maxCandles: 160,
  }),
  '6mo': Object.freeze({
    range: '6mo',
    displayDays: 180,
    yahooFetchRange: '1y',
    binanceLimit: 245,
    cgDays: 245,
    maxCandles: 250,
  }),
  '1y': Object.freeze({
    range: '1y',
    displayDays: 365,
    yahooFetchRange: '2y',
    binanceLimit: 430,
    cgDays: 365,
    maxCandles: 380,
  }),
});

function roundPrice(value, currency) {
  if (!Number.isFinite(value)) return 0;
  if (currency === 'VND') return Math.round(value);
  if (Math.abs(value) >= 100) return Math.round(value * 100) / 100;
  if (Math.abs(value) >= 1) return Math.round(value * 1000) / 1000;
  return Math.round(value * 100000) / 100000;
}

/**
 * Normalizes a requested chart range to one of: '1mo' | '3mo' | '6mo' | '1y'.
 * Defaults to '3mo' when omitted or unrecognized.
 */
export function normalizeChartRange(rawRange) {
  const clean = String(rawRange || '').trim().toLowerCase();
  if (clean === '1mo' || clean === '1m' || clean === '30d') return RANGE_SPECS['1mo'];
  if (clean === '6mo' || clean === '6m' || clean === '180d') return RANGE_SPECS['6mo'];
  if (clean === '1y' || clean === '1yr' || clean === '12m' || clean === '365d') return RANGE_SPECS['1y'];
  return RANGE_SPECS['3mo'];
}

/**
 * Normalizes any stock/index/crypto/commodity input into a structured chart descriptor.
 */
export function normalizeChartSymbol(rawSymbol) {
  if (!rawSymbol || typeof rawSymbol !== 'string') return null;
  const trimmed = rawSymbol.trim();
  if (!trimmed) return null;

  const upper = trimmed.toUpperCase().replace(/\s+/g, ' ');
  const compactKey = upper.replace(/[^A-Z0-9]/g, '');

  // 1. Crypto assets
  if (CHART_CRYPTO_MAP[compactKey]) {
    return { ...CHART_CRYPTO_MAP[compactKey] };
  }

  // 2. Gold & Commodities
  const foldedVi = trimmed
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
  if (
    upper === 'GOLD' ||
    upper === 'XAU' ||
    upper === 'XAUUSD' ||
    upper === 'GC=F' ||
    foldedVi === 'VANG'
  ) {
    return {
      canonical: 'GC=F',
      yahooSymbol: 'GC=F',
      assetType: 'commodity',
      currency: 'USD',
      displayName: 'Vàng Thế giới (Gold Futures)',
    };
  }
  if (upper === 'CL=F' || upper === 'WTI' || upper === 'OIL') {
    return {
      canonical: 'CL=F',
      yahooSymbol: 'CL=F',
      assetType: 'commodity',
      currency: 'USD',
      displayName: 'Dầu Thô WTI (CL=F)',
    };
  }

  // 3. VN-Index
  if (
    upper === 'VNINDEX' ||
    upper === 'VN-INDEX' ||
    upper === '^VNINDEX' ||
    upper === '^VNINDEX.VN' ||
    upper === 'VNI'
  ) {
    return {
      canonical: '^VNINDEX',
      yahooSymbol: '^VNINDEX',
      fallbackYahooSymbols: ['^VNINDEX.VN', 'E1VFVN30.VN'],
      assetType: 'vn_stock',
      currency: 'PTS',
      displayName: 'VN-Index',
    };
  }

  // 4. Vietnam stocks (.VN explicit or known ticker)
  if (upper.endsWith('.VN')) {
    const base = upper.slice(0, -3);
    if (/^[A-Z0-9]{2,10}$/.test(base)) {
      return {
        canonical: `${base}.VN`,
        yahooSymbol: `${base}.VN`,
        assetType: 'vn_stock',
        currency: 'VND',
        displayName: VN_STOCK_NAMES[base] ? `${VN_STOCK_NAMES[base]} (${base})` : `${base}.VN`,
      };
    }
    return null;
  }

  if (VN_STOCK_NAMES[upper]) {
    return {
      canonical: `${upper}.VN`,
      yahooSymbol: `${upper}.VN`,
      assetType: 'vn_stock',
      currency: 'VND',
      displayName: `${VN_STOCK_NAMES[upper]} (${upper})`,
    };
  }

  // 5. US / Global stocks & indices
  if (upper === 'SP500' || upper === 'S&P500' || upper === 'S&P 500') {
    return {
      canonical: '^GSPC',
      yahooSymbol: '^GSPC',
      assetType: 'us_stock',
      currency: 'USD',
      displayName: 'S&P 500',
    };
  }
  if (upper === 'NASDAQ') {
    return {
      canonical: '^IXIC',
      yahooSymbol: '^IXIC',
      assetType: 'us_stock',
      currency: 'USD',
      displayName: 'Nasdaq Composite',
    };
  }
  if (upper === 'BRK.B' || upper === 'BRK-B') {
    return {
      canonical: 'BRK-B',
      yahooSymbol: 'BRK-B',
      assetType: 'us_stock',
      currency: 'USD',
      displayName: 'Berkshire Hathaway',
    };
  }

  if (/^[A-Z0-9^.-]{1,12}$/.test(upper)) {
    const isIndex = upper.startsWith('^');
    return {
      canonical: upper,
      yahooSymbol: upper,
      assetType: 'us_stock',
      currency: isIndex ? 'PTS' : 'USD',
      displayName: US_STOCK_NAMES[upper] ? `${US_STOCK_NAMES[upper]} (${upper})` : upper,
    };
  }

  return null;
}

function parseYahooCandles(rawJson, currency, maxCandles) {
  const result = rawJson?.chart?.result?.[0];
  if (!result) return null;

  const timestamps = Array.isArray(result.timestamp) ? result.timestamp : [];
  const quote = result.indicators?.quote?.[0];
  if (!quote || timestamps.length === 0) return null;

  const opens = Array.isArray(quote.open) ? quote.open : [];
  const highs = Array.isArray(quote.high) ? quote.high : [];
  const lows = Array.isArray(quote.low) ? quote.low : [];
  const closes = Array.isArray(quote.close) ? quote.close : [];
  const volumes = Array.isArray(quote.volume) ? quote.volume : [];

  const candles = [];
  for (let i = 0; i < timestamps.length; i += 1) {
    const tsSec = Number(timestamps[i]);
    const c = Number(closes[i]);
    if (!Number.isFinite(tsSec) || !Number.isFinite(c) || c <= 0) continue;

    const oRaw = Number(opens[i]);
    const hRaw = Number(highs[i]);
    const lRaw = Number(lows[i]);
    const vRaw = Number(volumes[i]);

    const o = Number.isFinite(oRaw) && oRaw > 0 ? oRaw : c;
    const h = Number.isFinite(hRaw) && hRaw > 0 ? Math.max(hRaw, o, c) : Math.max(o, c);
    const l = Number.isFinite(lRaw) && lRaw > 0 ? Math.min(lRaw, o, c) : Math.min(o, c);
    const v = Number.isFinite(vRaw) && vRaw >= 0 ? Math.round(vRaw) : 0;

    candles.push({
      t: Math.round(tsSec * 1000),
      o: roundPrice(o, currency),
      h: roundPrice(h, currency),
      l: roundPrice(l, currency),
      c: roundPrice(c, currency),
      v,
    });
  }

  if (candles.length < 2) return null;
  const trimmed = candles.length > maxCandles ? candles.slice(-maxCandles) : candles;
  const meta = result.meta || {};
  const metaPrice =
    typeof meta.regularMarketPrice === 'number' && Number.isFinite(meta.regularMarketPrice) && meta.regularMarketPrice > 0
      ? roundPrice(meta.regularMarketPrice, currency)
      : trimmed[trimmed.length - 1].c;
  const prevClose = trimmed[trimmed.length - 2].c;

  return {
    candles: trimmed,
    currentPrice: metaPrice,
    previousClose: prevClose,
    metaName: meta.shortName || meta.longName || '',
  };
}

async function fetchYahooChartCandles(descriptor, rangeSpec) {
  const candidates = [descriptor.yahooSymbol, ...(descriptor.fallbackYahooSymbols || [])].filter(Boolean);
  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];

  for (const sym of candidates) {
    for (const host of hosts) {
      try {
        const url = `https://${host}/v8/finance/chart/${encodeURIComponent(sym)}?range=${encodeURIComponent(
          rangeSpec.yahooFetchRange
        )}&interval=1d`;
        const res = await safeUpstreamFetch(url, {
          timeoutMs: 5500,
          maxBytes: 1024 * 1024,
          retries: 0,
          headers: { Accept: 'application/json' },
        });
        if (!res.ok || !res.text) continue;
        const parsed = parseYahooCandles(res.json(), descriptor.currency, rangeSpec.maxCandles);
        if (parsed && parsed.candles.length >= 2) {
          const isProxy = sym !== descriptor.yahooSymbol && descriptor.canonical === '^VNINDEX';
          const effectiveCurrency = isProxy && sym.endsWith('.VN') && !sym.startsWith('^') ? 'VND' : descriptor.currency;
          const displayName =
            isProxy && sym === 'E1VFVN30.VN'
              ? 'VN30 ETF (Proxy VN-Index)'
              : descriptor.displayName || parsed.metaName || descriptor.canonical;

          return {
            ...parsed,
            currency: effectiveCurrency,
            displayName,
            source: {
              title: `Yahoo Finance (${sym})`,
              url: `https://finance.yahoo.com/quote/${encodeURIComponent(sym)}`,
              domain: 'finance.yahoo.com',
            },
          };
        }
      } catch {
        // Try next Yahoo host or fallback ticker
      }
    }
  }

  return null;
}

async function fetchBinanceKlines(descriptor, rangeSpec) {
  if (!descriptor.binancePair) return null;
  const limit = Math.min(Math.max(rangeSpec.binanceLimit, 60), 500);
  const endpoints = [
    `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(descriptor.binancePair)}&interval=1d&limit=${limit}`,
    `https://data-api.binance.vision/api/v3/klines?symbol=${encodeURIComponent(descriptor.binancePair)}&interval=1d&limit=${limit}`,
  ];

  for (const url of endpoints) {
    try {
      const res = await safeUpstreamFetch(url, {
        timeoutMs: 5500,
        maxBytes: 1024 * 1024,
        retries: 0,
        headers: { Accept: 'application/json' },
      });
      if (!res.ok || !res.text) continue;
      const rows = res.json();
      if (!Array.isArray(rows) || rows.length < 2) continue;

      const candles = [];
      for (const row of rows) {
        if (!Array.isArray(row) || row.length < 6) continue;
        const t = Number(row[0]);
        const o = Number(row[1]);
        const h = Number(row[2]);
        const l = Number(row[3]);
        const c = Number(row[4]);
        const v = Number(row[5]);
        if (!Number.isFinite(t) || !Number.isFinite(c) || c <= 0) continue;
        candles.push({
          t: Math.round(t),
          o: roundPrice(Number.isFinite(o) && o > 0 ? o : c, 'USD'),
          h: roundPrice(Number.isFinite(h) && h > 0 ? h : c, 'USD'),
          l: roundPrice(Number.isFinite(l) && l > 0 ? l : c, 'USD'),
          c: roundPrice(c, 'USD'),
          v: Number.isFinite(v) && v >= 0 ? Math.round(v) : 0,
        });
      }

      if (candles.length < 2) continue;
      const trimmed = candles.length > rangeSpec.maxCandles ? candles.slice(-rangeSpec.maxCandles) : candles;
      const currentPrice = trimmed[trimmed.length - 1].c;
      const previousClose = trimmed[trimmed.length - 2].c;

      return {
        candles: trimmed,
        currentPrice,
        previousClose,
        currency: 'USD',
        displayName: descriptor.displayName,
        source: {
          title: `Binance (${descriptor.binancePair})`,
          url: `https://www.binance.com/en/trade/${descriptor.canonical}_USDT`,
          domain: 'binance.com',
        },
      };
    } catch {
      // Try next Binance mirror or fallback to CoinGecko
    }
  }

  return null;
}

async function fetchCoinGeckoChart(descriptor, rangeSpec) {
  if (!descriptor.coinGeckoId) return null;
  try {
    const days = Math.min(Math.max(rangeSpec.cgDays, 60), 365);
    const url = `https://api.coingecko.com/api/v3/coins/${encodeURIComponent(
      descriptor.coinGeckoId
    )}/market_chart?vs_currency=usd&days=${days}&interval=daily`;
    const res = await safeUpstreamFetch(url, {
      timeoutMs: 5500,
      maxBytes: 1024 * 1024,
      retries: 0,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok || !res.text) return null;
    const data = res.json();
    const prices = Array.isArray(data?.prices) ? data.prices : [];
    const volumes = Array.isArray(data?.total_volumes) ? data.total_volumes : [];
    if (prices.length < 2) return null;

    const candles = [];
    for (let i = 0; i < prices.length; i += 1) {
      const pair = prices[i];
      if (!Array.isArray(pair) || pair.length < 2) continue;
      const t = Number(pair[0]);
      const c = Number(pair[1]);
      if (!Number.isFinite(t) || !Number.isFinite(c) || c <= 0) continue;
      const prevC = i > 0 && candles.length > 0 ? candles[candles.length - 1].c : c;
      const v = Array.isArray(volumes[i]) && Number.isFinite(Number(volumes[i][1])) ? Math.round(Number(volumes[i][1])) : 0;
      const roundedC = roundPrice(c, 'USD');
      candles.push({
        t: Math.round(t),
        o: prevC,
        h: Math.max(prevC, roundedC),
        l: Math.min(prevC, roundedC),
        c: roundedC,
        v,
      });
    }

    if (candles.length < 2) return null;
    const trimmed = candles.length > rangeSpec.maxCandles ? candles.slice(-rangeSpec.maxCandles) : candles;
    return {
      candles: trimmed,
      currentPrice: trimmed[trimmed.length - 1].c,
      previousClose: trimmed[trimmed.length - 2].c,
      currency: 'USD',
      displayName: descriptor.displayName,
      source: {
        title: `CoinGecko (${descriptor.canonical})`,
        url: `https://www.coingecko.com/en/coins/${encodeURIComponent(descriptor.coinGeckoId)}`,
        domain: 'coingecko.com',
      },
    };
  } catch {
    return null;
  }
}

/**
 * Fetches normalized historical daily OHLCV candles for any supported VN stock, US stock,
 * index, crypto, or commodity ticker.
 */
export async function fetchMarketChartData(rawSymbol, rawRange = '3mo') {
  const descriptor = normalizeChartSymbol(rawSymbol);
  if (!descriptor) {
    return null;
  }

  const rangeSpec = normalizeChartRange(rawRange);
  let rawResult = null;

  if (descriptor.assetType === 'crypto') {
    rawResult = await fetchBinanceKlines(descriptor, rangeSpec);
    if (!rawResult) {
      rawResult = await fetchCoinGeckoChart(descriptor, rangeSpec);
    }
    if (!rawResult && descriptor.yahooFallback) {
      rawResult = await fetchYahooChartCandles(
        {
          ...descriptor,
          yahooSymbol: descriptor.yahooFallback,
        },
        rangeSpec
      );
    }
  } else {
    rawResult = await fetchYahooChartCandles(descriptor, rangeSpec);
  }

  if (!rawResult || !Array.isArray(rawResult.candles) || rawResult.candles.length < 2) {
    return null;
  }

  const currentPrice = rawResult.currentPrice;
  const previousClose = rawResult.previousClose;
  const change = roundPrice(currentPrice - previousClose, rawResult.currency || descriptor.currency);
  const changePercent =
    previousClose > 0 ? Math.round(((currentPrice - previousClose) / previousClose) * 10000) / 100 : 0;

  return {
    ok: true,
    symbol: descriptor.canonical,
    displayName: rawResult.displayName || descriptor.displayName,
    assetType: descriptor.assetType,
    currency: rawResult.currency || descriptor.currency,
    range: rangeSpec.range,
    interval: '1d',
    currentPrice,
    previousClose,
    change,
    changePercent,
    candles: rawResult.candles,
    source: rawResult.source,
    fetchedAt: new Date().toISOString(),
  };
}
