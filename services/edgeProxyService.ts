// services/edgeProxyService.ts — Tomorrow v4.25 Edge Proxy Client Hub (Smart Cache Integrated)
// Unified API base URL resolution + SWR/LRU Smart Cache + In-Flight Coalescing + Stale Fallback

import {
  fetchWithSmartCache,
  getSmartCacheSnapshot,
  invalidateSmartCache,
  type SmartCacheNamespace,
  type SmartCacheStatus,
} from './smartCacheService';
import { maskOutboundQuery, maskPiiLocally } from './piiMaskerService';

export type EdgeCacheProfile =
  | 'MARKET_LIVE'
  | 'NEWS_FEED'
  | 'SEARCH_RESULT'
  | 'WEATHER'
  | 'SCIENCE_STATIC'
  | 'URL_READER'
  | 'NO_STORE';

export interface EdgeProxyMeta {
  source: string;
  category: string;
  profile: string;
  cached: boolean;
  fetchedAt: string;
  latencyMs: number;
}

export interface EdgeProxyResult<T> {
  ok: boolean;
  data?: T;
  meta?: EdgeProxyMeta;
  contentType?: string;
  fromL1Cache: boolean;
  cacheStatus?: SmartCacheStatus;
  status?: number;
  error?: string;
}

export interface HubEndpointResult<T> {
  ok: boolean;
  data?: T;
  fromL1Cache: boolean;
  cacheStatus?: SmartCacheStatus;
  status?: number;
  error?: string;
}

export interface ProxyHubHealthResponse {
  ok: boolean;
  service?: string;
  version?: string;
  cacheProfiles?: string[];
  allowedCategories?: string[];
  timestamp?: string;
  error?: string;
}

export interface FetchViaEdgeProxyOptions {
  profile?: EdgeCacheProfile;
  format?: 'json' | 'text';
  category?: string;
  timeoutMs?: number;
  ttlMs?: number;
  bypassCache?: boolean;
}

export interface FetchHubEndpointOptions {
  method?: 'GET' | 'POST';
  body?: Record<string, unknown>;
  headers?: Record<string, string>;
  timeoutMs?: number;
  ttlMs?: number;
  bypassCache?: boolean;
  cacheKey?: string;
  namespace?: SmartCacheNamespace;
}

interface ProxyEnvelope<T> {
  ok: boolean;
  meta?: EdgeProxyMeta;
  contentType?: string;
  data?: T;
  error?: string;
  reason?: string;
}

const DEFAULT_L1_TTL_BY_PROFILE: Record<EdgeCacheProfile, number> = {
  MARKET_LIVE: 60 * 1000,
  NEWS_FEED: 180 * 1000,
  SEARCH_RESULT: 180 * 1000,
  WEATHER: 600 * 1000,
  SCIENCE_STATIC: 1800 * 1000,
  URL_READER: 600 * 1000,
  NO_STORE: 0,
};

const uncachedInFlight = new Map<string, Promise<HubEndpointResult<unknown>>>();

/**
 * Infers SmartCacheNamespace from API path and optional EdgeCacheProfile.
 */
export function inferSmartCacheNamespace(
  pathWithQuery: string,
  profile?: EdgeCacheProfile
): SmartCacheNamespace {
  if (profile === 'WEATHER') return 'weather';
  if (profile === 'SCIENCE_STATIC') return 'science';
  if (profile === 'URL_READER') return 'url_reader';
  if (profile === 'MARKET_LIVE') return 'market';
  if (profile === 'NEWS_FEED') return 'news';
  if (profile === 'SEARCH_RESULT') return 'search';

  const lower = (pathWithQuery || '').toLowerCase();
  if (lower.includes('/api/market')) return 'market';
  if (lower.includes('/api/news')) return 'news';
  if (lower.includes('/api/search') || lower.includes('/api/research')) return 'search';
  if (lower.includes('profile=weather') || lower.includes('open-meteo')) return 'weather';
  if (lower.includes('profile=science_static')) return 'science';
  if (lower.includes('action=read') || lower.includes('profile=url_reader')) return 'url_reader';
  if (lower.includes('briefing')) return 'briefing';
  return 'search';
}

/**
 * Resolves the API Hub base URL cleanly across macOS WKWebView, Web Production, and local Expo dev.
 * Never returns a trailing slash.
 */
export function resolveApiBaseUrl(): string {
  const envUrl =
    typeof process !== 'undefined' && process.env
      ? (process.env.EXPO_PUBLIC_API_BASE_URL || '').trim()
      : '';
  if (envUrl) {
    return envUrl.replace(/\/+$/, '');
  }

  if (typeof window !== 'undefined' && window.location && typeof window.location.origin === 'string') {
    const origin = window.location.origin.trim().replace(/\/+$/, '');
    if (
      origin.startsWith('https://') ||
      origin.startsWith('http://localhost') ||
      origin.startsWith('http://127.0.0.1')
    ) {
      return origin;
    }
  }

  return '';
}

/**
 * Safely joins resolveApiBaseUrl() and a relative API path without double slashes.
 */
export function buildHubUrl(pathWithQuery: string): string {
  const normalizedPath = pathWithQuery.startsWith('/') ? pathWithQuery : `/${pathWithQuery}`;
  const base = resolveApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export function clearEdgeProxyCache(): void {
  invalidateSmartCache();
  uncachedInFlight.clear();
}

export function getEdgeProxyCacheStats(): { l1Size: number; inFlightCount: number } {
  const snap = getSmartCacheSnapshot();
  return {
    l1Size: snap.totalEntries,
    inFlightCount: snap.inFlightCount + uncachedInFlight.size,
  };
}

async function performRawHubFetch<T>(
  fullUrl: string,
  method: 'GET' | 'POST',
  timeoutMs: number,
  options: FetchHubEndpointOptions
): Promise<{ ok: boolean; data?: T; status?: number; error?: string }> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const fetchFn = globalThis.fetch;
    if (typeof fetchFn !== 'function') {
      return {
        ok: false,
        error: 'Global fetch is unavailable',
      };
    }

    const headers: Record<string, string> = {
      'X-Tomorrow-Client': 'tomorrow-app-v4.26',
      ...(options.headers || {}),
    };
    if (method === 'POST' && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    let safeBody = options.body;
    if (method === 'POST' && safeBody && typeof safeBody === 'object' && typeof safeBody.query === 'string') {
      safeBody = {
        ...safeBody,
        query: maskOutboundQuery(safeBody.query),
      };
    }

    const response = await fetchFn(fullUrl, {
      method,
      headers,
      body: method === 'POST' ? JSON.stringify(safeBody || {}) : undefined,
      signal: controller ? controller.signal : undefined,
    });

    const status = response.status;
    if (!response.ok) {
      return {
        ok: false,
        status,
        error: `HTTP ${status}`,
      };
    }

    const parsed = (await response.json()) as T;
    return {
      ok: true,
      data: parsed,
      status,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Hub request failed';
    return {
      ok: false,
      error: message,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function maskOutboundPathQuery(pathWithQuery: string): string {
  if (typeof pathWithQuery !== 'string' || !pathWithQuery.includes('?')) return pathWithQuery;
  const qIndex = pathWithQuery.indexOf('?');
  const basePath = pathWithQuery.slice(0, qIndex);
  const rawQuery = pathWithQuery.slice(qIndex + 1);
  try {
    const params = new URLSearchParams(rawQuery);
    let mutated = false;
    const sensitiveParamKeys = ['q', 'query', 'term', 'search', 'text'];
    for (const key of sensitiveParamKeys) {
      if (params.has(key)) {
        const val = params.get(key) || '';
        const masked = maskOutboundQuery(val);
        if (masked !== val) {
          params.set(key, masked);
          mutated = true;
        }
      }
    }
    return mutated ? `${basePath}?${params.toString()}` : pathWithQuery;
  } catch {
    return pathWithQuery;
  }
}

/**
 * Calls any Tomorrow Hub endpoint (/api/search, /api/proxy, /api/news, /api/market)
 * routed through Smart Cache (SWR + LRU + In-Flight Coalescing + Stale Fallback).
 */
export async function fetchHubEndpoint<T>(
  pathWithQuery: string,
  options: FetchHubEndpointOptions = {}
): Promise<HubEndpointResult<T>> {
  const method = options.method || 'GET';
  const timeoutMs =
    typeof options.timeoutMs === 'number' && options.timeoutMs > 0 ? options.timeoutMs : 4500;
  const ttlMs = typeof options.ttlMs === 'number' && options.ttlMs >= 0 ? options.ttlMs : 0;
  const bypassCache = Boolean(options.bypassCache);
  const safePathWithQuery = maskOutboundPathQuery(pathWithQuery);
  const fullUrl = buildHubUrl(safePathWithQuery);

  const dedupKey =
    options.cacheKey ||
    (method === 'POST'
      ? `POST:${fullUrl}:${JSON.stringify(options.body || {})}`
      : `GET:${fullUrl}`);

  // Route cacheable requests through Smart Cache (SWR + LRU + Coalescing + Stale Fallback)
  if (!bypassCache && ttlMs > 0) {
    const namespace = options.namespace || inferSmartCacheNamespace(pathWithQuery);
    let lastHttpStatus: number | undefined;

    const smartRes = await fetchWithSmartCache<T>({
      namespace,
      key: dedupKey,
      freshMs: ttlMs,
      bypassCache: false,
      label: pathWithQuery,
      validateValue: (val) => {
        if (val === null || val === undefined) return false;
        if (typeof val === 'object' && 'ok' in (val as Record<string, unknown>)) {
          return (val as Record<string, unknown>).ok !== false;
        }
        return true;
      },
      fetcher: async () => {
        const raw = await performRawHubFetch<T>(fullUrl, method, timeoutMs, options);
        lastHttpStatus = raw.status;
        if (!raw.ok || raw.data === undefined) {
          throw new Error(raw.error || 'Hub request failed');
        }
        return raw.data;
      },
    });

    if (smartRes.ok && smartRes.data !== undefined) {
      return {
        ok: true,
        data: smartRes.data,
        fromL1Cache: smartRes.fromCache,
        cacheStatus: smartRes.cacheStatus,
        status: smartRes.fromCache ? 200 : (lastHttpStatus ?? 200),
      };
    }

    return {
      ok: false,
      fromL1Cache: false,
      cacheStatus: smartRes.cacheStatus,
      status: lastHttpStatus,
      error: smartRes.error || 'Hub request failed',
    };
  }

  // Non-cached path (ttlMs === 0 or bypassCache === true): preserve in-flight dedup when not bypassing
  if (!bypassCache) {
    const existingFlight = uncachedInFlight.get(dedupKey);
    if (existingFlight) {
      return (await existingFlight) as HubEndpointResult<T>;
    }
  }

  const requestPromise = (async (): Promise<HubEndpointResult<unknown>> => {
    try {
      const raw = await performRawHubFetch<T>(fullUrl, method, timeoutMs, options);
      return {
        ok: raw.ok,
        data: raw.data,
        fromL1Cache: false,
        cacheStatus: 'MISS',
        status: raw.status,
        error: raw.error,
      };
    } finally {
      uncachedInFlight.delete(dedupKey);
    }
  })();

  if (!bypassCache) {
    uncachedInFlight.set(dedupKey, requestPromise);
  }

  return (await requestPromise) as HubEndpointResult<T>;
}

/**
 * Fetches an allowlisted upstream target through /api/proxy with normalized envelope & Smart Cache.
 */
export async function fetchViaEdgeProxy<T = unknown>(
  targetUrl: string,
  options: FetchViaEdgeProxyOptions = {}
): Promise<EdgeProxyResult<T>> {
  const profile: EdgeCacheProfile = options.profile || 'NEWS_FEED';
  const safeTargetUrl = maskPiiLocally(targetUrl, {
    enabled: true,
    maskEmails: false,
    rehydrateNonSecrets: false,
    customTerms: [],
  }).maskedText;
  const params = new URLSearchParams();
  params.set('url', safeTargetUrl);
  params.set('profile', profile);
  if (options.format) {
    params.set('format', options.format);
  }
  if (options.category) {
    params.set('category', options.category);
  }

  const effectiveTtl =
    typeof options.ttlMs === 'number' ? options.ttlMs : DEFAULT_L1_TTL_BY_PROFILE[profile];
  const namespace = inferSmartCacheNamespace(targetUrl, profile);

  const hubRes = await fetchHubEndpoint<ProxyEnvelope<T>>(
    `/api/proxy?${params.toString()}`,
    {
      method: 'GET',
      timeoutMs: options.timeoutMs ?? 5000,
      ttlMs: effectiveTtl,
      bypassCache: options.bypassCache,
      namespace,
    }
  );

  if (!hubRes.ok || !hubRes.data) {
    return {
      ok: false,
      fromL1Cache: false,
      cacheStatus: hubRes.cacheStatus,
      status: hubRes.status,
      error: hubRes.error || 'Proxy hub request failed',
    };
  }

  const envelope = hubRes.data;
  if (!envelope.ok) {
    return {
      ok: false,
      fromL1Cache: false,
      cacheStatus: hubRes.cacheStatus,
      status: hubRes.status,
      error: envelope.reason || envelope.error || 'Proxy target rejected',
    };
  }

  return {
    ok: true,
    data: envelope.data,
    meta: envelope.meta,
    contentType: envelope.contentType,
    fromL1Cache: hubRes.fromL1Cache,
    cacheStatus: hubRes.cacheStatus,
    status: hubRes.status ?? 200,
  };
}

/**
 * Queries GET /api/proxy?action=health to diagnose the Edge Proxy Hub status.
 */
export async function checkProxyHubHealth(): Promise<ProxyHubHealthResponse> {
  const res = await fetchHubEndpoint<ProxyHubHealthResponse>('/api/proxy?action=health', {
    method: 'GET',
    timeoutMs: 3500,
    bypassCache: true,
  });

  if (!res.ok || !res.data) {
    return {
      ok: false,
      error: res.error || 'Health check failed',
    };
  }

  return res.data;
}
