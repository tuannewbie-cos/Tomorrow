// api/proxy.js — Tomorrow v4.12 Edge Proxy Hub Gateway
// Vercel Serverless Function (Node.js runtime)
import { applyCorsHeaders, handlePreflight } from './_lib/cors.js';
import {
  ALLOWED_PROXY_DOMAINS,
  checkSoftRateLimit,
  validateProxyTarget,
} from './_lib/security.js';
import {
  CACHE_PROFILES,
  applyCacheHeaders,
  getProfileTtlMs,
  getWarmCache,
  setWarmCache,
} from './_lib/cache.js';
import { safeUpstreamFetch } from './_lib/fetcher.js';
import { isSafePublicHttpUrl, readUrlDeeply } from './_lib/urlReader.js';
import {
  fetchGitHubRepoSnapshot,
  fetchSingleGitHubRawFile,
  isSafeRepoFilePath,
  parseGitHubRepoUrl,
} from './_lib/githubReader.js';

const DEFAULT_PROFILE_BY_CATEGORY = {
  weather: 'WEATHER',
  finance: 'MARKET_LIVE',
  news: 'NEWS_FEED',
  science: 'SCIENCE_STATIC',
  reader: 'URL_READER',
  code: 'URL_READER',
};

const MAX_TEXT_DATA_CHARS = 250000;

function resolveProfile(requestedProfile, matchedCategory) {
  if (
    typeof requestedProfile === 'string' &&
    Object.prototype.hasOwnProperty.call(CACHE_PROFILES, requestedProfile)
  ) {
    return requestedProfile;
  }
  return DEFAULT_PROFILE_BY_CATEGORY[matchedCategory] || 'NEWS_FEED';
}

function parseProxyData(rawText, contentType, requestedFormat) {
  const format = typeof requestedFormat === 'string' ? requestedFormat.trim().toLowerCase() : '';
  const looksJson =
    format === 'json' ||
    (!format && typeof contentType === 'string' && contentType.toLowerCase().includes('json'));

  if (looksJson) {
    try {
      return JSON.parse(rawText);
    } catch {
      if (format === 'json') {
        throw new Error('Upstream response is not valid JSON');
      }
    }
  }

  return String(rawText || '').slice(0, MAX_TEXT_DATA_CHARS);
}

export default async function handler(req, res) {
  if (handlePreflight(req, res, 'GET, OPTIONS')) {
    return;
  }

  applyCorsHeaders(req, res, 'GET, OPTIONS');

  if (req.method !== 'GET') {
    applyCacheHeaders(res, 'NO_STORE', 'BYPASS');
    return res.status(405).json({
      ok: false,
      error: 'METHOD_NOT_ALLOWED',
      reason: 'Only GET and OPTIONS are supported on /api/proxy',
    });
  }

  const query = req.query || {};
  const action = typeof query.action === 'string' ? query.action.trim().toLowerCase() : '';

  // 1. Health Check Mode
  if (action === 'health') {
    applyCacheHeaders(res, 'NO_STORE', 'BYPASS');
    return res.status(200).json({
      ok: true,
      service: 'tomorrow-edge-proxy-hub',
      version: 'v4.12',
      actions: ['health', 'proxy', 'read', 'github', 'github_file'],
      cacheProfiles: Object.keys(CACHE_PROFILES).filter((p) => p !== 'NO_STORE'),
      allowedCategories: Object.keys(ALLOWED_PROXY_DOMAINS),
      timestamp: new Date().toISOString(),
    });
  }

  const startedAt = Date.now();

  // 2. Soft Rate Limit (protect against concurrent 4-pane bursts)
  const rate = checkSoftRateLimit(req, { windowMs: 60000, max: 45 });
  if (!rate.allowed) {
    applyCacheHeaders(res, 'NO_STORE', 'BYPASS');
    return res.status(429).json({
      ok: false,
      error: 'RATE_LIMITED',
      reason: 'Too many proxy requests; please retry shortly',
      resetAt: rate.resetAt,
    });
  }

  // 2.5 Deep URL Reader Mode (GET /api/proxy?action=read&url=<encoded>)
  if (action === 'read') {
    const rawReadUrl = typeof query.url === 'string' ? query.url.trim() : '';
    if (!isSafePublicHttpUrl(rawReadUrl)) {
      applyCacheHeaders(res, 'NO_STORE', 'BYPASS');
      return res.status(403).json({
        ok: false,
        error: 'TARGET_NOT_ALLOWED',
        reason: 'Target URL is invalid or blocked by SSRF guard',
      });
    }

    const readProfile = 'URL_READER';
    const readCacheKey = `read:${rawReadUrl}`;
    const readTtlMs = getProfileTtlMs(readProfile);

    if (readTtlMs > 0) {
      const cachedRead = getWarmCache(readCacheKey);
      if (cachedRead) {
        applyCacheHeaders(res, readProfile, 'HIT');
        return res.status(200).json({
          ...cachedRead,
          cached: true,
          latencyMs: Date.now() - startedAt,
        });
      }
    }

    const result = await readUrlDeeply(rawReadUrl, { timeoutMs: 6500 });
    if (!result.ok) {
      applyCacheHeaders(res, 'NO_STORE', 'BYPASS');
      return res.status(result.status || 502).json({
        ok: false,
        error: result.error || 'UPSTREAM_FETCH_FAILED',
        reason: result.reason || 'Failed to read URL deeply',
      });
    }

    if (readTtlMs > 0) {
      setWarmCache(readCacheKey, result, readTtlMs);
    }

    applyCacheHeaders(res, readProfile, readTtlMs > 0 ? 'MISS' : 'BYPASS');
    return res.status(200).json({
      ...result,
      cached: false,
      latencyMs: Date.now() - startedAt,
    });
  }

  // 2.6 GitHub Repo Context Reader Mode (GET /api/proxy?action=github&url=<encoded>&q=<optional>&maxFiles=10)
  if (action === 'github') {
    const rawGithubUrl = typeof query.url === 'string' ? query.url.trim() : '';
    const parsedRepo = parseGitHubRepoUrl(rawGithubUrl, true);
    if (!parsedRepo) {
      applyCacheHeaders(res, 'NO_STORE', 'BYPASS');
      return res.status(400).json({
        ok: false,
        error: 'INVALID_GITHUB_REPO_URL',
        reason: 'Target URL must be a valid public GitHub repository, tree, or blob URL',
      });
    }

    const qStr = typeof query.q === 'string' ? query.q.trim().slice(0, 180) : '';
    const parsedMax = Number(query.maxFiles);
    const maxFiles = Number.isFinite(parsedMax) && parsedMax > 0 ? Math.min(14, Math.floor(parsedMax)) : 10;

    const ghProfile = 'URL_READER';
    const ghCacheKey = `github:${parsedRepo.originalUrl}:q=${qStr.toLowerCase()}:m=${maxFiles}`;
    const ghTtlMs = getProfileTtlMs(ghProfile);

    if (ghTtlMs > 0) {
      const cachedGh = getWarmCache(ghCacheKey);
      if (cachedGh) {
        applyCacheHeaders(res, ghProfile, 'HIT');
        return res.status(200).json({
          ...cachedGh,
          cached: true,
          latencyMs: Date.now() - startedAt,
        });
      }
    }

    const snapshot = await fetchGitHubRepoSnapshot(rawGithubUrl, {
      allowShorthand: true,
      query: qStr,
      maxFiles,
      timeoutMs: 7000,
    });

    if (!snapshot.ok) {
      applyCacheHeaders(res, 'NO_STORE', 'BYPASS');
      return res.status(snapshot.status || 502).json({
        ok: false,
        error: snapshot.error || 'GITHUB_FETCH_FAILED',
        reason: snapshot.reason || 'Failed to read GitHub repository',
      });
    }

    if (ghTtlMs > 0) {
      setWarmCache(ghCacheKey, snapshot, ghTtlMs);
    }

    applyCacheHeaders(res, ghProfile, ghTtlMs > 0 ? 'MISS' : 'BYPASS');
    return res.status(200).json({
      ...snapshot,
      cached: false,
      latencyMs: Date.now() - startedAt,
    });
  }

  // 2.7 Single GitHub Raw File Mode (GET /api/proxy?action=github_file&owner=...&repo=...&branch=...&path=...)
  if (action === 'github_file') {
    const owner = typeof query.owner === 'string' ? query.owner.trim() : '';
    const repo = typeof query.repo === 'string' ? query.repo.trim() : '';
    const branch = typeof query.branch === 'string' ? query.branch.trim() : '';
    const filePath = typeof query.path === 'string' ? query.path.trim() : '';

    if (!owner || !repo || !branch || !isSafeRepoFilePath(filePath)) {
      applyCacheHeaders(res, 'NO_STORE', 'BYPASS');
      return res.status(400).json({
        ok: false,
        error: 'INVALID_GITHUB_FILE_PARAMS',
        reason: 'Missing or unsafe owner, repo, branch, or path parameter',
      });
    }

    const ghFileProfile = 'URL_READER';
    const ghFileCacheKey = `github_file:${owner}/${repo}@${branch}:${filePath}`;
    const ghFileTtlMs = getProfileTtlMs(ghFileProfile);

    if (ghFileTtlMs > 0) {
      const cachedFile = getWarmCache(ghFileCacheKey);
      if (cachedFile) {
        applyCacheHeaders(res, ghFileProfile, 'HIT');
        return res.status(200).json({
          ...cachedFile,
          cached: true,
          latencyMs: Date.now() - startedAt,
        });
      }
    }

    const fileResult = await fetchSingleGitHubRawFile({
      owner,
      repo,
      branch,
      path: filePath,
      timeoutMs: 4500,
    });

    if (!fileResult.ok) {
      applyCacheHeaders(res, 'NO_STORE', 'BYPASS');
      return res.status(fileResult.status || 502).json({
        ok: false,
        error: fileResult.error || 'RAW_FETCH_FAILED',
        reason: fileResult.reason || 'Failed to read GitHub raw file',
      });
    }

    if (ghFileTtlMs > 0) {
      setWarmCache(ghFileCacheKey, fileResult, ghFileTtlMs);
    }

    applyCacheHeaders(res, ghFileProfile, ghFileTtlMs > 0 ? 'MISS' : 'BYPASS');
    return res.status(200).json({
      ...fileResult,
      cached: false,
      latencyMs: Date.now() - startedAt,
    });
  }

  // 3. Strict SSRF + Domain Allowlist Validation
  const rawUrl = typeof query.url === 'string' ? query.url : '';
  const requestedCategory = typeof query.category === 'string' ? query.category : undefined;
  const validation = validateProxyTarget(rawUrl, requestedCategory);

  if (!validation.ok) {
    applyCacheHeaders(res, 'NO_STORE', 'BYPASS');
    return res.status(validation.status || 403).json({
      ok: false,
      error: 'TARGET_NOT_ALLOWED',
      reason: validation.reason,
    });
  }

  const profile = resolveProfile(query.profile, validation.matchedCategory);
  const requestedFormat = typeof query.format === 'string' ? query.format.trim().toLowerCase() : '';
  const cacheKey = `proxy:${profile}:${requestedFormat || 'auto'}:${validation.url}`;
  const ttlMs = getProfileTtlMs(profile);

  // 4. L2 Warm Cache Lookup
  if (ttlMs > 0) {
    const cachedEntry = getWarmCache(cacheKey);
    if (cachedEntry) {
      applyCacheHeaders(res, profile, 'HIT');
      return res.status(200).json({
        ok: true,
        meta: {
          source: validation.hostname,
          category: validation.matchedCategory,
          profile,
          cached: true,
          fetchedAt: cachedEntry.fetchedAt,
          latencyMs: Date.now() - startedAt,
        },
        contentType: cachedEntry.contentType,
        data: cachedEntry.data,
      });
    }
  }

  // 5. Upstream Fetch with Timeout & Byte Limit
  try {
    const acceptHeader =
      requestedFormat === 'json'
        ? 'application/json, text/plain;q=0.9, */*;q=0.8'
        : 'text/plain, application/json, application/xml, text/xml;q=0.9, */*;q=0.8';

    const upstream = await safeUpstreamFetch(validation.url, {
      timeoutMs: 4500,
      maxBytes: 1500000,
      retries: 1,
      headers: { Accept: acceptHeader },
    });

    if (!upstream.ok) {
      applyCacheHeaders(res, 'NO_STORE', 'BYPASS');
      return res.status(upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502).json({
        ok: false,
        error: 'UPSTREAM_ERROR',
        status: upstream.status,
        reason: `Upstream returned HTTP ${upstream.status}`,
      });
    }

    const parsedData = parseProxyData(upstream.text, upstream.contentType, requestedFormat);
    const fetchedAt = new Date().toISOString();

    if (ttlMs > 0) {
      setWarmCache(
        cacheKey,
        {
          contentType: upstream.contentType,
          data: parsedData,
          fetchedAt,
        },
        ttlMs
      );
    }

    applyCacheHeaders(res, profile, ttlMs > 0 ? 'MISS' : 'BYPASS');
    return res.status(200).json({
      ok: true,
      meta: {
        source: validation.hostname,
        category: validation.matchedCategory,
        profile,
        cached: false,
        fetchedAt,
        latencyMs: Date.now() - startedAt,
      },
      contentType: upstream.contentType,
      data: parsedData,
    });
  } catch (err) {
    applyCacheHeaders(res, 'NO_STORE', 'BYPASS');
    return res.status(502).json({
      ok: false,
      error: 'UPSTREAM_FETCH_FAILED',
      reason: err?.message || 'Upstream fetch failed',
    });
  }
}
