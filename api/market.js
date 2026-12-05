// api/market.js — Tomorrow v4.14 Free Real-Time Market Ticker Serverless Endpoint
// Vercel Serverless Function (Node.js runtime) powered by shared api/_lib/*

import { applyCorsHeaders, handlePreflight } from './_lib/cors.js';
import { applyCacheHeaders, getOrSetWarmCache } from './_lib/cache.js';
import { safeUpstreamFetch } from './_lib/fetcher.js';
import { checkSoftRateLimit } from './_lib/security.js';
import {
  computeGoldVndEstimate,
  convertCurrencyExact,
  normalizeCryptoSymbol,
  normalizeStockSymbol,
  parseSjcGoldXml,
  parseYahooChartQuote,
} from './_lib/marketParser.js';
import {
  fetchMarketChartData,
  normalizeChartRange,
  normalizeChartSymbol,
} from './_lib/marketChart.js';

const VALID_CATEGORIES = new Set(['overview', 'stocks', 'crypto', 'fx', 'gold']);
const DEFAULT_FX_TARGETS = ['VND', 'EUR', 'JPY', 'GBP', 'CNY', 'KRW', 'AUD', 'SGD'];
const MAJOR_FX_KEYS = [
  'USD', 'VND', 'EUR', 'JPY', 'GBP', 'CNY', 'KRW', 'AUD', 'SGD',
  'THB', 'TWD', 'CAD', 'CHF', 'HKD', 'MYR', 'IDR', 'INR',
];

function extractDomain(rawUrl) {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
}

function buildSourcesFromItems(items) {
  const seen = new Set();
  const sources = [];
  for (const item of items) {
    if (!item?.sourceUrl || seen.has(item.sourceUrl)) continue;
    seen.add(item.sourceUrl);
    sources.push({
      title: `${item.source} — ${item.name || item.symbol}`,
      url: item.sourceUrl,
      domain: extractDomain(item.sourceUrl),
      source: item.source,
    });
    if (sources.length >= 8) break;
  }
  return sources;
}

async function fetchYahooQuote(symbol, displayName) {
  const encoded = encodeURIComponent(symbol);
  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];

  for (const host of hosts) {
    try {
      const url = `https://${host}/v8/finance/chart/${encoded}?interval=1d&range=5d`;
      const res = await safeUpstreamFetch(url, {
        timeoutMs: 3600,
        maxBytes: 512000,
        retries: 0,
        headers: { Accept: 'application/json' },
      });
      if (res.ok && res.text) {
        const parsed = parseYahooChartQuote(res.json(), symbol, displayName);
        if (parsed) return parsed;
      }
    } catch {
      // Try next Yahoo host
    }
  }

  // Fallback proxy for VN-Index if Yahoo does not return ^VNINDEX.VN
  if (symbol === '^VNINDEX.VN') {
    for (const host of hosts) {
      try {
        const url = `https://${host}/v8/finance/chart/E1VFVN30.VN?interval=1d&range=5d`;
        const res = await safeUpstreamFetch(url, {
          timeoutMs: 3200,
          maxBytes: 512000,
          retries: 0,
          headers: { Accept: 'application/json' },
        });
        if (res.ok && res.text) {
          const parsed = parseYahooChartQuote(res.json(), 'E1VFVN30.VN', 'VN30 ETF (Proxy VN-Index)');
          if (parsed) return parsed;
        }
      } catch {
        // Ignore fallback failure
      }
    }
  }

  return null;
}

async function fetchUsdFxRates() {
  try {
    const res = await safeUpstreamFetch('https://open.er-api.com/v6/latest/USD', {
      timeoutMs: 3500,
      maxBytes: 512000,
      retries: 0,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok || !res.text) return null;
    const data = res.json();
    if (!data || data.result !== 'success' || !data.rates || typeof data.rates !== 'object') {
      return null;
    }
    const compactRates = { USD: 1 };
    for (const code of MAJOR_FX_KEYS) {
      const val = Number(data.rates[code]);
      if (Number.isFinite(val) && val > 0) {
        compactRates[code] = val;
      }
    }
    return {
      rates: compactRates,
      allRates: data.rates,
      updatedAt: data.time_last_update_unix
        ? new Date(data.time_last_update_unix * 1000).toISOString()
        : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

async function fetchBinanceSingleCrypto(info, usdVndRate) {
  if (!info?.binance) return null;
  try {
    const url = `https://api.binance.com/api/v3/ticker/24hr?symbol=${encodeURIComponent(info.binance)}`;
    const res = await safeUpstreamFetch(url, {
      timeoutMs: 3200,
      maxBytes: 256000,
      retries: 0,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok || !res.text) return null;
    const d = res.json();
    const price = Number(d?.lastPrice);
    const change = Number(d?.priceChange);
    const changePercent = Number(d?.priceChangePercent);
    if (!Number.isFinite(price) || price <= 0) return null;

    const high = Number(d?.highPrice);
    const low = Number(d?.lowPrice);
    const extraParts = [];
    if (Number.isFinite(high) && Number.isFinite(low)) {
      extraParts.push(`24h High: ${high >= 100 ? high.toFixed(2) : high.toFixed(4)} | Low: ${low >= 100 ? low.toFixed(2) : low.toFixed(4)}`);
    }
    extraParts.push('Binance Spot');

    return {
      id: info.symbol,
      symbol: info.symbol,
      name: info.name,
      assetType: 'crypto',
      price: price >= 100 ? Number(price.toFixed(2)) : Number(price.toFixed(4)),
      priceVnd: usdVndRate ? Math.round(price * usdVndRate) : undefined,
      currency: 'USD',
      change: Number.isFinite(change) ? Number(change.toFixed(4)) : 0,
      changePercent: Number.isFinite(changePercent) ? Number(changePercent.toFixed(2)) : 0,
      extra: extraParts.join(' | '),
      updatedAt: d?.closeTime ? new Date(d.closeTime).toISOString() : new Date().toISOString(),
      source: 'Binance',
      sourceUrl: `https://www.binance.com/en/trade/${info.symbol}_USDT`,
    };
  } catch {
    return null;
  }
}

async function fetchCryptoQuotes(symbolList, usdVndRate, warnings) {
  const infos = [];
  const seen = new Set();
  for (const raw of symbolList) {
    const info = normalizeCryptoSymbol(raw);
    if (info && !seen.has(info.symbol)) {
      seen.add(info.symbol);
      infos.push(info);
    }
    if (infos.length >= 8) break;
  }
  if (infos.length === 0) return [];

  const cgIds = infos.map((i) => i.cgId).join(',');
  let cgData = null;
  try {
    const cgUrl = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(cgIds)}&vs_currencies=usd,vnd&include_24hr_change=true&include_last_updated_at=true`;
    const res = await safeUpstreamFetch(cgUrl, {
      timeoutMs: 3500,
      maxBytes: 256000,
      retries: 0,
      headers: { Accept: 'application/json' },
    });
    if (res.ok && res.text) {
      cgData = res.json();
    } else if (res.status === 429) {
      warnings.push('COINGECKO_RATE_LIMITED_BINANCE_FALLBACK');
    }
  } catch {
    // Fallback to Binance below
  }

  const items = [];
  const missingForBinance = [];

  for (const info of infos) {
    const entry = cgData && cgData[info.cgId];
    if (entry && typeof entry.usd === 'number' && Number.isFinite(entry.usd)) {
      const priceUsd = entry.usd;
      const priceVnd = typeof entry.vnd === 'number' && Number.isFinite(entry.vnd)
        ? Math.round(entry.vnd)
        : (usdVndRate ? Math.round(priceUsd * usdVndRate) : undefined);
      const pct = typeof entry.usd_24h_change === 'number' && Number.isFinite(entry.usd_24h_change)
        ? Number(entry.usd_24h_change.toFixed(2))
        : 0;
      const change = Number(((priceUsd * pct) / 100).toFixed(4));
      items.push({
        id: info.symbol,
        symbol: info.symbol,
        name: info.name,
        assetType: 'crypto',
        price: priceUsd >= 100 ? Number(priceUsd.toFixed(2)) : Number(priceUsd.toFixed(4)),
        priceVnd,
        currency: 'USD',
        change,
        changePercent: pct,
        extra: priceVnd ? `~${priceVnd.toLocaleString('en-US')} VND` : 'CoinGecko 24h',
        updatedAt: entry.last_updated_at
          ? new Date(entry.last_updated_at * 1000).toISOString()
          : new Date().toISOString(),
        source: 'CoinGecko',
        sourceUrl: `https://www.coingecko.com/en/coins/${encodeURIComponent(info.cgId)}`,
      });
    } else {
      missingForBinance.push(info);
    }
  }

  if (missingForBinance.length > 0) {
    const binanceSettled = await Promise.allSettled(
      missingForBinance.map((info) => fetchBinanceSingleCrypto(info, usdVndRate))
    );
    for (const outcome of binanceSettled) {
      if (outcome.status === 'fulfilled' && outcome.value) {
        items.push(outcome.value);
      }
    }
  }

  return items;
}

async function fetchSjcGoldSafe() {
  try {
    const res = await safeUpstreamFetch('https://sjc.com.vn/xml/tygiavang.xml', {
      timeoutMs: 2500,
      maxBytes: 512000,
      retries: 0,
      headers: { Accept: 'application/xml, text/xml;q=0.9, */*;q=0.8' },
    });
    if (!res.ok || !res.text) return null;
    return parseSjcGoldXml(res.text);
  } catch {
    return null;
  }
}

async function buildGoldItems(usdVndRate, warnings, includeAllSjc = false) {
  const [worldGold, sjcParsed] = await Promise.all([
    fetchYahooQuote('GC=F', 'Vàng Thế Giới (XAU/GC=F)'),
    fetchSjcGoldSafe(),
  ]);

  const items = [];
  if (worldGold) {
    const vndPerLuong = usdVndRate ? computeGoldVndEstimate(worldGold.price, usdVndRate) : null;
    items.push({
      ...worldGold,
      assetType: 'gold',
      priceVnd: vndPerLuong ?? undefined,
      extra: vndPerLuong
        ? `Quy đổi tham khảo: ~${vndPerLuong.toLocaleString('en-US')} VND/lượng (chưa gồm thuế/chênh lệch nội địa)`
        : worldGold.extra,
    });
  }

  if (sjcParsed && Array.isArray(sjcParsed.items) && sjcParsed.items.length > 0) {
    const sliceCount = includeAllSjc ? 3 : 1;
    for (const sjc of sjcParsed.items.slice(0, sliceCount)) {
      const priceVnd = sjc.sellVnd || sjc.buyVnd || 0;
      items.push({
        id: `SJC-${sjc.type}-${sjc.city}`.slice(0, 48),
        symbol: 'SJC',
        name: `${sjc.type} (${sjc.city})`,
        assetType: 'gold',
        price: priceVnd,
        priceVnd: priceVnd || undefined,
        currency: 'VND',
        change: 0,
        changePercent: 0,
        extra: `Mua: ${sjc.buyRaw} | Bán: ${sjc.sellRaw} (nghìn đ/chỉ hoặc tr/lượng)`,
        updatedAt: new Date().toISOString(),
        source: 'SJC Vietnam',
        sourceUrl: 'https://sjc.com.vn/gia-vang-online',
      });
    }
  } else {
    warnings.push('SJC_FEED_UNAVAILABLE');
  }

  return items;
}

function buildFxItems(baseCode, targetCodes, ratesObj, updatedAt) {
  const items = [];
  const base = String(baseCode || 'USD').trim().toUpperCase() || 'USD';
  for (const rawTarget of targetCodes) {
    const target = String(rawTarget || '').trim().toUpperCase();
    if (!target || target === base) continue;
    const rate = convertCurrencyExact(1, base, target, ratesObj);
    if (rate === null) continue;
    items.push({
      id: `${base}/${target}`,
      symbol: `${base}/${target}`,
      name: `Tỷ giá ${base}/${target}`,
      assetType: 'fx',
      price: rate,
      priceVnd: target === 'VND' ? Math.round(rate) : undefined,
      currency: target,
      change: 0,
      changePercent: 0,
      extra: `1 ${base} = ${rate.toLocaleString('en-US')} ${target}`,
      updatedAt: updatedAt || new Date().toISOString(),
      source: 'ExchangeRate-API',
      sourceUrl: 'https://open.er-api.com/v6/latest/USD',
    });
  }
  return items;
}

export default async function handler(req, res) {
  if (handlePreflight(req, res, 'GET, OPTIONS')) {
    return;
  }

  applyCorsHeaders(req, res, 'GET, OPTIONS');

  if (req.method !== 'GET') {
    applyCacheHeaders(res, 'NO_STORE', 'BYPASS');
    return res.status(405).json({ ok: false, error: 'METHOD_NOT_ALLOWED', items: [], warnings: [] });
  }

  const rateLimit = checkSoftRateLimit(req, { windowMs: 60000, max: 45 });
  if (!rateLimit.allowed) {
    applyCacheHeaders(res, 'NO_STORE', 'BYPASS');
    return res.status(429).json({
      ok: false,
      error: 'RATE_LIMITED',
      items: [],
      warnings: ['RATE_LIMITED'],
    });
  }

  // Day 24 (v4.20): OHLCV historical chart branch — GET /api/market?action=chart&symbol=<SYM>&range=<1mo|3mo|6mo|1y>
  const rawAction = String(req.query?.action || '').trim().toLowerCase();
  if (rawAction === 'chart') {
    const rawChartSymbol = String(req.query?.symbol || '').trim();
    const rawChartRange = String(req.query?.range || '3mo').trim();
    const descriptor = normalizeChartSymbol(rawChartSymbol);
    if (!descriptor) {
      applyCacheHeaders(res, 'NO_STORE', 'BYPASS');
      return res.status(400).json({
        ok: false,
        error: 'INVALID_CHART_SYMBOL',
        symbol: rawChartSymbol,
        candles: [],
      });
    }

    const rangeSpec = normalizeChartRange(rawChartRange);
    const chartCacheKey = `market:chart:v4.20:${descriptor.canonical}:${rangeSpec.range}`;

    const { value: chartPayload, cacheStatus: chartCacheStatus } = await getOrSetWarmCache(
      chartCacheKey,
      'MARKET_LIVE',
      async () => {
        const data = await fetchMarketChartData(descriptor.canonical, rangeSpec.range);
        if (!data || !data.ok || !Array.isArray(data.candles) || data.candles.length < 2) {
          return null;
        }
        return data;
      }
    );

    if (!chartPayload) {
      applyCacheHeaders(res, 'NO_STORE', 'BYPASS');
      return res.status(503).json({
        ok: false,
        error: 'CHART_UPSTREAM_UNAVAILABLE',
        symbol: descriptor.canonical,
        range: rangeSpec.range,
        candles: [],
        fetchedAt: new Date().toISOString(),
      });
    }

    applyCacheHeaders(res, 'MARKET_LIVE', chartCacheStatus);
    return res.status(200).json(chartPayload);
  }

  const rawCategory = String(req.query?.category || 'overview').trim().toLowerCase();
  const category = VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'overview';
  const rawSymbols = String(req.query?.symbols || '').trim();
  const rawBase = String(req.query?.base || 'USD').trim().toUpperCase();
  const rawTargets = String(req.query?.targets || '').trim();

  const cacheKey = `market:v4.14:${category}:${rawSymbols.toUpperCase()}:${rawBase}:${rawTargets.toUpperCase()}`;

  const { value: payload, cacheStatus } = await getOrSetWarmCache(cacheKey, 'MARKET_LIVE', async () => {
    const warnings = [];
    const fetchedAt = new Date().toISOString();
    let items = [];
    let fxRatesFromUsd = undefined;

    if (category === 'stocks') {
      const requested = rawSymbols
        ? rawSymbols.split(',').map((s) => normalizeStockSymbol(s)).filter(Boolean)
        : ['^GSPC', '^IXIC', 'FPT.VN', 'VCB.VN', 'NVDA', 'AAPL'];
      const uniqueSymbols = [...new Set(requested)].slice(0, 8);

      const [fxData, ...stockSettled] = await Promise.allSettled([
        fetchUsdFxRates(),
        ...uniqueSymbols.map((sym) => fetchYahooQuote(sym)),
      ]);

      const fxResult = fxData.status === 'fulfilled' ? fxData.value : null;
      const usdVnd = fxResult?.rates?.VND;
      if (fxResult?.rates) fxRatesFromUsd = fxResult.rates;

      for (const outcome of stockSettled) {
        if (outcome.status === 'fulfilled' && outcome.value) {
          const item = outcome.value;
          if (!item.priceVnd && item.currency === 'USD' && usdVnd) {
            item.priceVnd = Math.round(item.price * usdVnd);
          }
          items.push(item);
        }
      }
    } else if (category === 'crypto') {
      const requested = rawSymbols
        ? rawSymbols.split(',').map((s) => s.trim()).filter(Boolean)
        : ['BTC', 'ETH', 'SOL'];
      const fxResult = await fetchUsdFxRates();
      const usdVnd = fxResult?.rates?.VND;
      if (fxResult?.rates) fxRatesFromUsd = fxResult.rates;
      items = await fetchCryptoQuotes(requested, usdVnd, warnings);
    } else if (category === 'fx') {
      const fxResult = await fetchUsdFxRates();
      if (fxResult?.allRates) {
        const mergedRates = { USD: 1, ...fxResult.allRates };
        const targets = rawTargets
          ? rawTargets.split(',').map((t) => t.trim().toUpperCase()).filter(Boolean).slice(0, 12)
          : DEFAULT_FX_TARGETS;
        fxRatesFromUsd = { ...fxResult.rates };
        for (const code of [rawBase, ...targets]) {
          const val = Number(mergedRates[code]);
          if (Number.isFinite(val) && val > 0) {
            fxRatesFromUsd[code] = val;
          }
        }
        items = buildFxItems(rawBase, targets, mergedRates, fxResult.updatedAt);
      }
    } else if (category === 'gold') {
      const fxResult = await fetchUsdFxRates();
      const usdVnd = fxResult?.rates?.VND;
      if (fxResult?.rates) fxRatesFromUsd = fxResult.rates;
      items = await buildGoldItems(usdVnd, warnings, true);
    } else {
      // category === 'overview'
      const [fxSettled, cryptoSettled, spSettled, ndxSettled, fptSettled, vcbSettled, vniSettled, goldSettled, sjcSettled] =
        await Promise.allSettled([
          fetchUsdFxRates(),
          fetchCryptoQuotes(['BTC', 'ETH', 'SOL'], undefined, warnings),
          fetchYahooQuote('^GSPC', 'S&P 500'),
          fetchYahooQuote('^IXIC', 'Nasdaq Composite'),
          fetchYahooQuote('FPT.VN', 'FPT Corp'),
          fetchYahooQuote('VCB.VN', 'Vietcombank'),
          fetchYahooQuote('^VNINDEX.VN', 'VN-Index'),
          fetchYahooQuote('GC=F', 'Vàng Thế Giới (XAU/GC=F)'),
          fetchSjcGoldSafe(),
        ]);

      const fxResult = fxSettled.status === 'fulfilled' ? fxSettled.value : null;
      const usdVnd = fxResult?.rates?.VND;
      if (fxResult?.rates) {
        fxRatesFromUsd = fxResult.rates;
      }

      const sjcParsed = sjcSettled.status === 'fulfilled' ? sjcSettled.value : null;

      const stockQuotes = [vniSettled, fptSettled, vcbSettled, spSettled, ndxSettled];
      for (const s of stockQuotes) {
        if (s.status === 'fulfilled' && s.value) {
          const item = s.value;
          if (!item.priceVnd && item.currency === 'USD' && usdVnd) {
            item.priceVnd = Math.round(item.price * usdVnd);
          }
          items.push(item);
        }
      }

      if (cryptoSettled.status === 'fulfilled' && Array.isArray(cryptoSettled.value)) {
        for (const c of cryptoSettled.value) {
          if (!c.priceVnd && usdVnd) {
            c.priceVnd = Math.round(c.price * usdVnd);
            c.extra = `~${c.priceVnd.toLocaleString('en-US')} VND`;
          }
          items.push(c);
        }
      }

      if (fxResult?.allRates) {
        const mergedRates = { USD: 1, ...fxResult.allRates };
        items.push(...buildFxItems('USD', ['VND'], mergedRates, fxResult.updatedAt));
        items.push(...buildFxItems('EUR', ['VND'], mergedRates, fxResult.updatedAt));
        items.push(...buildFxItems('JPY', ['VND'], mergedRates, fxResult.updatedAt));
      }

      if (goldSettled.status === 'fulfilled' && goldSettled.value) {
        const worldGold = goldSettled.value;
        const vndPerLuong = usdVnd ? computeGoldVndEstimate(worldGold.price, usdVnd) : null;
        items.push({
          ...worldGold,
          assetType: 'gold',
          priceVnd: vndPerLuong ?? undefined,
          extra: vndPerLuong
            ? `Quy đổi tham khảo: ~${vndPerLuong.toLocaleString('en-US')} VND/lượng (chưa gồm chênh lệch nội địa)`
            : worldGold.extra,
        });
      }

      if (sjcParsed && Array.isArray(sjcParsed.items) && sjcParsed.items.length > 0) {
        const sjc = sjcParsed.items[0];
        const priceVnd = sjc.sellVnd || sjc.buyVnd || 0;
        items.push({
          id: `SJC-${sjc.type}`.slice(0, 48),
          symbol: 'SJC',
          name: `${sjc.type} (${sjc.city})`,
          assetType: 'gold',
          price: priceVnd,
          priceVnd: priceVnd || undefined,
          currency: 'VND',
          change: 0,
          changePercent: 0,
          extra: `Mua: ${sjc.buyRaw} | Bán: ${sjc.sellRaw}`,
          updatedAt: fetchedAt,
          source: 'SJC Vietnam',
          sourceUrl: 'https://sjc.com.vn/gia-vang-online',
        });
      } else {
        warnings.push('SJC_FEED_UNAVAILABLE');
      }
    }

    if (items.length === 0) {
      // Return null so getOrSetWarmCache NEVER caches failed upstream results
      return null;
    }

    return {
      ok: true,
      category,
      fetchedAt,
      cacheProfile: 'MARKET_LIVE',
      items,
      fxRatesFromUsd,
      sources: buildSourcesFromItems(items),
      warnings,
    };
  });

  if (!payload || !Array.isArray(payload.items) || payload.items.length === 0) {
    applyCacheHeaders(res, 'NO_STORE', 'BYPASS');
    return res.status(503).json({
      ok: false,
      error: 'MARKET_UPSTREAM_UNAVAILABLE',
      category,
      fetchedAt: new Date().toISOString(),
      cacheProfile: 'NO_STORE',
      items: [],
      warnings: ['MARKET_UPSTREAM_UNAVAILABLE'],
    });
  }

  applyCacheHeaders(res, 'MARKET_LIVE', cacheStatus);
  return res.status(200).json(payload);
}
