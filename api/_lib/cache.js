// api/_lib/cache.js — Tomorrow v4.25 Edge Proxy Hub (Smart Cache L2 Upgrade)
// Layered Edge CDN Cache-Control profiles (with stale-if-error) + bounded LRU L2 warm RAM cache

export const CACHE_PROFILES = Object.freeze({
  MARKET_LIVE: 'public, s-maxage=60, stale-while-revalidate=120',
  NEWS_FEED: 'public, s-maxage=180, stale-while-revalidate=300',
  NEWS_RADAR: 'public, s-maxage=300, stale-while-revalidate=600',
  SEARCH_RESULT: 'public, s-maxage=180, stale-while-revalidate=360',
  WEATHER: 'public, s-maxage=600, stale-while-revalidate=900',
  SCIENCE_STATIC: 'public, s-maxage=1800, stale-while-revalidate=3600',
  URL_READER: 'public, s-maxage=600, stale-while-revalidate=1200',
  RESEARCH_BRIEF: 'public, s-maxage=300, stale-while-revalidate=600',
  NO_STORE: 'no-store',
});

export const STALE_IF_ERROR_SEC = Object.freeze({
  MARKET_LIVE: 300,
  NEWS_FEED: 900,
  NEWS_RADAR: 900,
  SEARCH_RESULT: 720,
  WEATHER: 2700,
  SCIENCE_STATIC: 7200,
  URL_READER: 3600,
  RESEARCH_BRIEF: 900,
  NO_STORE: 0,
});

export const CACHE_TTL_MS = Object.freeze({
  MARKET_LIVE: 60 * 1000,
  NEWS_FEED: 180 * 1000,
  NEWS_RADAR: 300 * 1000,
  SEARCH_RESULT: 180 * 1000,
  WEATHER: 600 * 1000,
  SCIENCE_STATIC: 1800 * 1000,
  URL_READER: 600 * 1000,
  RESEARCH_BRIEF: 300 * 1000,
  NO_STORE: 0,
});

export const MAX_WARM_CACHE_ENTRIES = 100;
const LIST_PARAMS = new Set(['symbols', 'tickers', 'categories', 'sources']);
const warmCache = new Map();

/**
 * Canonicalizes L2 serverless cache keys (sorts query params & normalizes comma-separated lists).
 */
export function normalizeServerCacheKey(rawKey) {
  if (!rawKey || typeof rawKey !== 'string') return '';
  const trimmed = rawKey.trim().replace(/\s+/g, ' ');
  const qIdx = trimmed.indexOf('?');
  if (qIdx === -1) return trimmed;

  const prefix = trimmed.slice(0, qIdx);
  const query = trimmed.slice(qIdx + 1);
  try {
    const params = new URLSearchParams(query);
    const pairs = [];
    params.forEach((val, k) => {
      const normKey = k.trim().toLowerCase();
      let normVal = val.trim().replace(/\s+/g, ' ');
      if (LIST_PARAMS.has(normKey)) {
        normVal = Array.from(
          new Set(
            normVal
              .split(',')
              .map((s) => s.trim().toLowerCase())
              .filter(Boolean)
          )
        )
          .sort()
          .join(',');
      }
      pairs.push([normKey, normVal]);
    });
    pairs.sort((a, b) => (a[0] !== b[0] ? a[0].localeCompare(b[0]) : a[1].localeCompare(b[1])));
    const canonical = new URLSearchParams();
    for (const [k, v] of pairs) canonical.append(k, v);
    const qs = canonical.toString();
    return qs ? `${prefix}?${qs}` : prefix;
  } catch {
    return trimmed;
  }
}

export function getProfileTtlMs(profile) {
  if (!profile || typeof profile !== 'string') return 0;
  return CACHE_TTL_MS[profile] ?? 0;
}

export function resolveCacheHeader(profile) {
  if (!profile || typeof profile !== 'string') return CACHE_PROFILES.NO_STORE;
  return CACHE_PROFILES[profile] || CACHE_PROFILES.NO_STORE;
}

export function resolveCdnCacheHeader(profile) {
  const base = resolveCacheHeader(profile);
  if (base === CACHE_PROFILES.NO_STORE) return base;
  const sie = STALE_IF_ERROR_SEC[profile] || 0;
  return sie > 0 ? `${base}, stale-if-error=${sie}` : base;
}

/**
 * Sets Cache-Control (backward compatible), CDN-Cache-Control (with stale-if-error),
 * X-Tomorrow-Cache, and X-Tomorrow-Cache-Age diagnostic headers.
 */
export function applyCacheHeaders(res, profile = 'NO_STORE', cacheStatus = 'BYPASS', ageSec = 0) {
  const headerValue = resolveCacheHeader(profile);
  const cdnHeaderValue = resolveCdnCacheHeader(profile);
  const safeStatus = headerValue === CACHE_PROFILES.NO_STORE ? 'BYPASS' : cacheStatus;
  const safeAge =
    safeStatus === 'HIT' && typeof ageSec === 'number' && Number.isFinite(ageSec) && ageSec >= 0
      ? Math.floor(ageSec)
      : 0;
  res.setHeader('Cache-Control', headerValue);
  if (cdnHeaderValue !== CACHE_PROFILES.NO_STORE) {
    res.setHeader('CDN-Cache-Control', cdnHeaderValue);
  }
  res.setHeader('X-Tomorrow-Cache', safeStatus);
  res.setHeader('X-Tomorrow-Cache-Age', String(safeAge));
  return headerValue;
}

function pruneWarmCache(now = Date.now()) {
  for (const [key, entry] of warmCache.entries()) {
    if (now >= entry.expiresAt) {
      warmCache.delete(key);
    }
  }
}

export function getWarmCacheEntry(key) {
  const normKey = normalizeServerCacheKey(key);
  if (!normKey) return null;
  const entry = warmCache.get(normKey);
  if (!entry) return null;
  const now = Date.now();
  if (now >= entry.expiresAt) {
    warmCache.delete(normKey);
    return null;
  }
  // Refresh LRU order
  warmCache.delete(normKey);
  warmCache.set(normKey, entry);
  return {
    value: entry.value,
    ageSec: Math.max(0, Math.floor((now - entry.storedAt) / 1000)),
  };
}

export function getWarmCache(key) {
  const hit = getWarmCacheEntry(key);
  return hit ? hit.value : null;
}

export function setWarmCache(key, value, ttlMs) {
  const normKey = normalizeServerCacheKey(key);
  if (!normKey || !ttlMs || ttlMs <= 0) return;
  const now = Date.now();
  pruneWarmCache(now);

  if (warmCache.has(normKey)) {
    warmCache.delete(normKey);
  } else if (warmCache.size >= MAX_WARM_CACHE_ENTRIES) {
    const oldestKey = warmCache.keys().next().value;
    if (oldestKey !== undefined) {
      warmCache.delete(oldestKey);
    }
  }

  warmCache.set(normKey, {
    value,
    storedAt: now,
    expiresAt: now + ttlMs,
  });
}

export function clearWarmCache() {
  warmCache.clear();
}

export function getWarmCacheSize() {
  pruneWarmCache();
  return warmCache.size;
}

/**
 * Reads from L2 warm cache or computes & stores the value when profile allows caching.
 */
export async function getOrSetWarmCache(key, profile, producerFn) {
  const ttlMs = getProfileTtlMs(profile);
  if (!key || ttlMs <= 0) {
    const value = await producerFn();
    return { value, cached: false, cacheStatus: 'BYPASS', ageSec: 0 };
  }

  const hit = getWarmCacheEntry(key);
  if (hit !== null) {
    return { value: hit.value, cached: true, cacheStatus: 'HIT', ageSec: hit.ageSec };
  }

  const value = await producerFn();
  if (value !== null && value !== undefined) {
    setWarmCache(key, value, ttlMs);
  }
  return { value, cached: false, cacheStatus: 'MISS', ageSec: 0 };
}
