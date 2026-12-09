// services/smartCacheService.ts — Tomorrow v4.25 (Day 29)
// Client-side Smart Cache: SWR (Stale-While-Revalidate) + In-Flight Coalescing +
// LRU RAM Bounding (<= 120 entries, <= 4MB) + Stale Fallback + Optional Web sessionStorage mirror.
// NEVER touches AsyncStorage (preserves the 5 immutable AsyncStorage keys).

export type SmartCacheNamespace =
  | 'market'
  | 'news'
  | 'weather'
  | 'briefing'
  | 'science'
  | 'url_reader'
  | 'search';

export type SmartCacheStatus = 'FRESH_HIT' | 'STALE_HIT' | 'STALE_FALLBACK' | 'MISS';

export interface SmartCachePolicy {
  freshMs: number;
  staleMs: number;
}

export const SMART_CACHE_POLICIES: Readonly<Record<SmartCacheNamespace, SmartCachePolicy>> =
  Object.freeze({
    market: { freshMs: 60_000, staleMs: 300_000 },         // 1m fresh / 5m stale
    news: { freshMs: 180_000, staleMs: 900_000 },          // 3m fresh / 15m stale
    weather: { freshMs: 600_000, staleMs: 2_700_000 },     // 10m fresh / 45m stale
    briefing: { freshMs: 600_000, staleMs: 1_800_000 },    // 10m fresh / 30m stale
    science: { freshMs: 1_800_000, staleMs: 7_200_000 },   // 30m fresh / 2h stale
    url_reader: { freshMs: 600_000, staleMs: 3_600_000 },  // 10m fresh / 1h stale
    search: { freshMs: 180_000, staleMs: 720_000 },        // 3m fresh / 12m stale
  });

export const SMART_CACHE_DEFAULT_MAX_ENTRIES = 120;
export const SMART_CACHE_DEFAULT_MAX_BYTES = 4 * 1024 * 1024; // 4MB

const SESSION_MIRROR_PREFIX = 'tmr_sc_v1::';
const SESSION_MIRROR_NAMESPACES = new Set<SmartCacheNamespace>(['market', 'news']);
const LIST_QUERY_PARAMS = new Set(['symbols', 'tickers', 'categories', 'sources', 'ids']);

interface SmartCacheRecord<T = unknown> {
  key: string;
  namespace: SmartCacheNamespace;
  label: string;
  value: T;
  storedAt: number;
  freshMs: number;
  staleMs: number;
  estimatedBytes: number;
}

export interface SmartCacheEntrySummary {
  key: string;
  namespace: SmartCacheNamespace;
  label: string;
  status: 'FRESH' | 'STALE';
  remainingSec: number;
  estimatedKb: number;
  storedAt: number;
}

export interface SmartCacheSnapshot {
  hits: number;
  staleHits: number;
  misses: number;
  coalesced: number;
  staleFallbacks: number;
  evictions: number;
  networkSaved: number;
  hitRatePercent: number;
  totalEntries: number;
  estimatedKb: number;
  inFlightCount: number;
  entries: SmartCacheEntrySummary[];
}

export interface FetchWithSmartCacheOptions<T> {
  namespace: SmartCacheNamespace;
  key: string;
  fetcher: () => Promise<T>;
  freshMs?: number;
  staleMs?: number;
  bypassCache?: boolean;
  label?: string;
  /** Return true when data is valid and safe to cache (Negative-Cache Shield) */
  validateValue?: (value: T) => boolean;
  /** Optional clock provider for deterministic tests */
  nowProvider?: () => number;
}

export interface SmartCacheFetchResult<T> {
  ok: boolean;
  data?: T;
  cacheStatus: SmartCacheStatus;
  fromCache: boolean;
  ageMs: number;
  key: string;
  error?: string;
}

let maxEntriesLimit = SMART_CACHE_DEFAULT_MAX_ENTRIES;
let maxBytesLimit = SMART_CACHE_DEFAULT_MAX_BYTES;
let totalEstimatedBytes = 0;

const cacheMap = new Map<string, SmartCacheRecord<unknown>>();
const inFlightMap = new Map<string, Promise<{ ok: boolean; data?: unknown; error?: string }>>();

let stats = {
  hits: 0,
  staleHits: 0,
  misses: 0,
  coalesced: 0,
  staleFallbacks: 0,
  evictions: 0,
};

function estimateByteSize(value: unknown): number {
  try {
    const serialized = JSON.stringify(value);
    return serialized ? serialized.length * 2 : 64;
  } catch {
    return 1024;
  }
}

function defaultValidateValue(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') {
    const rec = value as Record<string, unknown>;
    if ('ok' in rec && rec.ok === false) return false;
    return Object.keys(rec).length > 0;
  }
  return true;
}

/**
 * Canonicalizes query strings & paths so equivalent requests share the exact same cache key.
 * Example: "/api/market?symbols=FPT,BTC" === "/api/market?symbols=btc, fpt"
 */
export function normalizeSmartCacheKey(
  namespace: SmartCacheNamespace,
  rawKey: string
): string {
  const input = (rawKey || '').trim().replace(/\s+/g, ' ');
  if (!input) return `${namespace}::empty`;

  // Preserve optional HTTP method prefix (e.g. GET: or POST:)
  let methodPrefix = '';
  let body = input;
  const methodMatch = body.match(/^(GET|POST|PUT|DELETE):(.*)$/i);
  if (methodMatch) {
    methodPrefix = `${methodMatch[1].toUpperCase()}:`;
    body = methodMatch[2].trim();
  }

  // Extract optional origin/protocol while normalizing path + query
  const qIdx = body.indexOf('?');
  if (qIdx === -1) {
    const cleanNoQuery = body.replace(/\/+$/, '') || '/';
    return `${namespace}::${methodPrefix}${cleanNoQuery}`;
  }

  const basePart = body.slice(0, qIdx).replace(/\/+$/, '') || '/';
  const rawQuery = body.slice(qIdx + 1);

  try {
    const params = new URLSearchParams(rawQuery);
    const pairs: Array<[string, string]> = [];

    params.forEach((rawVal, rawParamKey) => {
      const k = rawParamKey.trim().toLowerCase();
      let v = rawVal.trim().replace(/\s+/g, ' ');
      if (LIST_QUERY_PARAMS.has(k)) {
        const items = v
          .split(',')
          .map((item) => item.trim().toLowerCase())
          .filter(Boolean);
        const uniqueSorted = Array.from(new Set(items)).sort();
        v = uniqueSorted.join(',');
      } else if (k === 'symbol' || k === 'category' || k === 'range' || k === 'interval' || k === 'action') {
        v = v.toLowerCase();
      }
      pairs.push([k, v]);
    });

    pairs.sort((a, b) => {
      if (a[0] !== b[0]) return a[0].localeCompare(b[0]);
      return a[1].localeCompare(b[1]);
    });

    const canonicalParams = new URLSearchParams();
    for (const [k, v] of pairs) {
      canonicalParams.append(k, v);
    }

    const sortedQuery = canonicalParams.toString();
    return `${namespace}::${methodPrefix}${basePart}${sortedQuery ? `?${sortedQuery}` : ''}`;
  } catch {
    return `${namespace}::${methodPrefix}${body}`;
  }
}

function buildReadableLabel(namespace: SmartCacheNamespace, rawKey: string): string {
  const clean = (rawKey || '')
    .replace(/^(GET|POST):/i, '')
    .replace(/^https?:\/\/[^/]+/i, '')
    .trim();
  if (!clean) return namespace;
  return clean.length > 64 ? `${clean.slice(0, 61)}...` : clean;
}

function canUseSessionStorage(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.sessionStorage !== 'undefined' &&
      typeof window.sessionStorage.getItem === 'function'
    );
  } catch {
    return false;
  }
}

function readFromSessionMirror<T>(
  namespace: SmartCacheNamespace,
  canonicalKey: string
): SmartCacheRecord<T> | null {
  if (!SESSION_MIRROR_NAMESPACES.has(namespace) || !canUseSessionStorage()) {
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(`${SESSION_MIRROR_PREFIX}${canonicalKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SmartCacheRecord<T>;
    if (!parsed || typeof parsed.storedAt !== 'number' || !('value' in parsed)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeToSessionMirror(record: SmartCacheRecord<unknown>): void {
  if (!SESSION_MIRROR_NAMESPACES.has(record.namespace) || !canUseSessionStorage()) {
    return;
  }
  // Skip mirroring oversized payloads (> 256KB) into sessionStorage
  if (record.estimatedBytes > 256 * 1024) return;
  try {
    window.sessionStorage.setItem(
      `${SESSION_MIRROR_PREFIX}${record.key}`,
      JSON.stringify(record)
    );
  } catch {
    // Ignore sessionStorage quota or private-mode errors safely
  }
}

function clearSessionMirror(namespace?: SmartCacheNamespace): void {
  if (!canUseSessionStorage()) return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i);
      if (!k || !k.startsWith(SESSION_MIRROR_PREFIX)) continue;
      if (!namespace || k.startsWith(`${SESSION_MIRROR_PREFIX}${namespace}::`)) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.sessionStorage.removeItem(k);
    }
  } catch {
    // Safe no-op
  }
}

function deleteEntry(key: string): void {
  const existing = cacheMap.get(key);
  if (!existing) return;
  totalEstimatedBytes = Math.max(0, totalEstimatedBytes - existing.estimatedBytes);
  cacheMap.delete(key);
}

function touchEntry(record: SmartCacheRecord<unknown>): void {
  cacheMap.delete(record.key);
  cacheMap.set(record.key, record);
}

function writeEntry<T>(
  canonicalKey: string,
  namespace: SmartCacheNamespace,
  label: string,
  value: T,
  freshMs: number,
  staleMs: number,
  now: number
): void {
  const estimatedBytes = estimateByteSize(value);
  if (estimatedBytes > maxBytesLimit) {
    // Single item exceeds entire cache budget; skip caching
    return;
  }

  if (cacheMap.has(canonicalKey)) {
    deleteEntry(canonicalKey);
  }

  // Evict LRU entries until both entry-count and byte limits are satisfied
  while (
    cacheMap.size > 0 &&
    (cacheMap.size >= maxEntriesLimit || totalEstimatedBytes + estimatedBytes > maxBytesLimit)
  ) {
    const oldestKey = cacheMap.keys().next().value;
    if (oldestKey === undefined) break;
    deleteEntry(oldestKey);
    stats.evictions += 1;
  }

  const record: SmartCacheRecord<T> = {
    key: canonicalKey,
    namespace,
    label,
    value,
    storedAt: now,
    freshMs,
    staleMs: Math.max(freshMs, staleMs),
    estimatedBytes,
  };

  cacheMap.set(canonicalKey, record);
  totalEstimatedBytes += estimatedBytes;
  writeToSessionMirror(record);
}

function getOrHydrateRecord<T>(
  namespace: SmartCacheNamespace,
  canonicalKey: string
): SmartCacheRecord<T> | undefined {
  const existing = cacheMap.get(canonicalKey) as SmartCacheRecord<T> | undefined;
  if (existing) return existing;

  const mirrored = readFromSessionMirror<T>(namespace, canonicalKey);
  if (mirrored) {
    // Re-hydrate into RAM LRU map
    writeEntry(
      canonicalKey,
      namespace,
      mirrored.label || namespace,
      mirrored.value,
      mirrored.freshMs,
      mirrored.staleMs,
      mirrored.storedAt
    );
    return cacheMap.get(canonicalKey) as SmartCacheRecord<T> | undefined;
  }
  return undefined;
}

/**
 * Core SWR + In-Flight Coalescing + LRU + Stale Fallback fetcher.
 */
export async function fetchWithSmartCache<T>(
  options: FetchWithSmartCacheOptions<T>
): Promise<SmartCacheFetchResult<T>> {
  const {
    namespace,
    key,
    fetcher,
    bypassCache = false,
    validateValue = defaultValidateValue,
    nowProvider = () => Date.now(),
  } = options;

  const policy = SMART_CACHE_POLICIES[namespace];
  const freshMs =
    typeof options.freshMs === 'number' && options.freshMs > 0
      ? options.freshMs
      : policy.freshMs;
  const staleMs =
    typeof options.staleMs === 'number' && options.staleMs >= freshMs
      ? options.staleMs
      : Math.max(freshMs, policy.staleMs);

  const canonicalKey = normalizeSmartCacheKey(namespace, key);
  const label = options.label || buildReadableLabel(namespace, key);
  const now = nowProvider();

  const existing = getOrHydrateRecord<T>(namespace, canonicalKey);

  // Helper to execute network fetch with in-flight coalescing & negative-cache shield
  const executeFetchCoalesced = (): Promise<{ ok: boolean; data?: T; error?: string }> => {
    if (!bypassCache) {
      const running = inFlightMap.get(canonicalKey);
      if (running) {
        stats.coalesced += 1;
        return running as Promise<{ ok: boolean; data?: T; error?: string }>;
      }
    }

    const promise = (async (): Promise<{ ok: boolean; data?: unknown; error?: string }> => {
      try {
        const result = await fetcher();
        if (validateValue(result)) {
          writeEntry(
            canonicalKey,
            namespace,
            label,
            result,
            freshMs,
            staleMs,
            nowProvider()
          );
          return { ok: true, data: result };
        }
        return { ok: false, data: result, error: 'Upstream returned empty or error payload' };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err || 'Fetch failed');
        return { ok: false, error: message };
      } finally {
        inFlightMap.delete(canonicalKey);
      }
    })();

    if (!bypassCache) {
      inFlightMap.set(canonicalKey, promise);
    }

    return promise as Promise<{ ok: boolean; data?: T; error?: string }>;
  };

  if (!bypassCache && existing) {
    const ageMs = Math.max(0, now - existing.storedAt);

    // 1. FRESH_HIT: return immediately < 1ms, 0 network calls
    if (ageMs <= existing.freshMs) {
      touchEntry(existing);
      stats.hits += 1;
      return {
        ok: true,
        data: existing.value,
        cacheStatus: 'FRESH_HIT',
        fromCache: true,
        ageMs,
        key: canonicalKey,
      };
    }

    // 2. STALE_HIT: return stale data immediately, trigger single coalesced background revalidate
    if (ageMs <= existing.staleMs) {
      touchEntry(existing);
      stats.staleHits += 1;
      // Fire-and-forget coalesced background refresh; swallow errors safely
      if (!inFlightMap.has(canonicalKey)) {
        executeFetchCoalesced().catch(() => {});
      }
      return {
        ok: true,
        data: existing.value,
        cacheStatus: 'STALE_HIT',
        fromCache: true,
        ageMs,
        key: canonicalKey,
      };
    }
  }

  // 3. MISS / EXPIRED / BYPASS: execute fetch (coalesced if concurrent)
  stats.misses += 1;
  const fetchRes = await executeFetchCoalesced();

  if (fetchRes.ok && fetchRes.data !== undefined) {
    return {
      ok: true,
      data: fetchRes.data,
      cacheStatus: 'MISS',
      fromCache: false,
      ageMs: 0,
      key: canonicalKey,
    };
  }

  // 4. STALE_FALLBACK: upstream failed, serve previous cached value if available
  if (existing && !bypassCache) {
    const ageMs = Math.max(0, nowProvider() - existing.storedAt);
    touchEntry(existing);
    stats.staleFallbacks += 1;
    return {
      ok: true,
      data: existing.value,
      cacheStatus: 'STALE_FALLBACK',
      fromCache: true,
      ageMs,
      key: canonicalKey,
      error: fetchRes.error,
    };
  }

  return {
    ok: false,
    data: fetchRes.data,
    cacheStatus: 'MISS',
    fromCache: false,
    ageMs: 0,
    key: canonicalKey,
    error: fetchRes.error || 'Smart cache fetch failed',
  };
}

/**
 * Returns live telemetry and up to 15 most-recent warm entries for Cmd+K PrivacyCacheModal.
 */
export function getSmartCacheSnapshot(now: number = Date.now()): SmartCacheSnapshot {
  const activeEntries: SmartCacheEntrySummary[] = [];

  for (const record of cacheMap.values()) {
    const ageMs = Math.max(0, now - record.storedAt);
    const isFresh = ageMs <= record.freshMs;
    const isWithinStale = ageMs <= record.staleMs;
    if (!isWithinStale) continue;

    const remainingMs = isFresh
      ? Math.max(0, record.freshMs - ageMs)
      : Math.max(0, record.staleMs - ageMs);

    activeEntries.push({
      key: record.key,
      namespace: record.namespace,
      label: record.label,
      status: isFresh ? 'FRESH' : 'STALE',
      remainingSec: Math.ceil(remainingMs / 1000),
      estimatedKb: Math.max(0.1, Math.round((record.estimatedBytes / 1024) * 10) / 10),
      storedAt: record.storedAt,
    });
  }

  activeEntries.sort((a, b) => b.storedAt - a.storedAt);

  const networkSaved = stats.hits + stats.staleHits + stats.coalesced + stats.staleFallbacks;
  const totalLookups = stats.hits + stats.staleHits + stats.misses;
  const hitRatePercent =
    totalLookups > 0
      ? Math.round(((stats.hits + stats.staleHits) / totalLookups) * 1000) / 10
      : 0;

  return {
    hits: stats.hits,
    staleHits: stats.staleHits,
    misses: stats.misses,
    coalesced: stats.coalesced,
    staleFallbacks: stats.staleFallbacks,
    evictions: stats.evictions,
    networkSaved,
    hitRatePercent,
    totalEntries: cacheMap.size,
    estimatedKb: Math.round((totalEstimatedBytes / 1024) * 10) / 10,
    inFlightCount: inFlightMap.size,
    entries: activeEntries.slice(0, 15),
  };
}

/**
 * Invalidates either a single namespace or the entire L1 Smart Cache + sessionStorage mirror.
 */
export function invalidateSmartCache(namespace?: SmartCacheNamespace): number {
  let removed = 0;
  if (!namespace) {
    removed = cacheMap.size;
    cacheMap.clear();
    inFlightMap.clear();
    totalEstimatedBytes = 0;
    clearSessionMirror();
    return removed;
  }

  const keysToDelete: string[] = [];
  for (const [k, rec] of cacheMap.entries()) {
    if (rec.namespace === namespace) {
      keysToDelete.push(k);
    }
  }
  for (const k of keysToDelete) {
    deleteEntry(k);
    inFlightMap.delete(k);
    removed += 1;
  }
  clearSessionMirror(namespace);
  return removed;
}

export function resetSmartCacheStats(): void {
  stats = {
    hits: 0,
    staleHits: 0,
    misses: 0,
    coalesced: 0,
    staleFallbacks: 0,
    evictions: 0,
  };
}

/**
 * Configures cache bounds (primarily for unit tests verifying LRU eviction).
 */
export function configureSmartCacheLimits(opts: {
  maxEntries?: number;
  maxBytes?: number;
}): void {
  if (typeof opts.maxEntries === 'number' && opts.maxEntries >= 1) {
    maxEntriesLimit = Math.floor(opts.maxEntries);
  }
  if (typeof opts.maxBytes === 'number' && opts.maxBytes >= 1024) {
    maxBytesLimit = Math.floor(opts.maxBytes);
  }
}

export function resetSmartCacheLimits(): void {
  maxEntriesLimit = SMART_CACHE_DEFAULT_MAX_ENTRIES;
  maxBytesLimit = SMART_CACHE_DEFAULT_MAX_BYTES;
}
