// api/research.js — Tomorrow v4.15 Autonomous Web Researcher (Multi-Hop Search & Deep Reader)
// Vercel Serverless Function (5/12 Hobby slots) powered by shared api/_lib/*

import { applyCorsHeaders, handlePreflight } from './_lib/cors.js';
import {
  applyCacheHeaders,
  getProfileTtlMs,
  getWarmCache,
  setWarmCache,
} from './_lib/cache.js';
import { safeUpstreamFetch } from './_lib/fetcher.js';
import {
  cleanRssText,
  extractDomain,
  normalizeMatchText,
  parseRssXml,
} from './_lib/rssParser.js';
import { checkSoftRateLimit, isPrivateOrLocalHost } from './_lib/security.js';
import {
  canonicalizeResearchUrl,
  dedupeAndRankSources,
  extractKeyPassages,
  extractResearchTokens,
  planResearchSubQueries,
  selectDeepReadTargets,
} from './_lib/researchParser.js';

function isVietnameseQuery(text) {
  return /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(
    text || ''
  );
}

async function fetchGoogleNewsHop(hopQuery, hopMeta) {
  try {
    const isVi = isVietnameseQuery(hopQuery);
    const params = isVi ? 'hl=vi&gl=VN&ceid=VN:vi' : 'hl=en-US&gl=US&ceid=US:en';
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(hopQuery)}&${params}`;
    const res = await safeUpstreamFetch(url, {
      timeoutMs: 3200,
      maxBytes: 750000,
      retries: 0,
    });
    if (!res.ok || !res.text) return [];
    const parsed = parseRssXml(res.text, { source: '' });
    return parsed.slice(0, 4).map((item) => ({
      title: item.title,
      url: item.url,
      domain: item.domain,
      source: item.source || 'Google News',
      snippet: item.summary,
      publishedAt: item.publishedAt,
      hop: hopMeta.hop,
      hopType: hopMeta.hopType,
    }));
  } catch {
    return [];
  }
}

async function fetchDuckDuckGoHop(hopQuery, hopMeta) {
  try {
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(hopQuery)}&format=json&no_html=1`;
    const res = await safeUpstreamFetch(url, {
      timeoutMs: 2800,
      maxBytes: 512000,
      retries: 0,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok || !res.text) return [];
    const data = res.json();
    const items = [];

    if (data?.AbstractText && data?.AbstractURL) {
      items.push({
        title: data.Heading || hopQuery,
        url: data.AbstractURL,
        source: data.AbstractSource || 'DuckDuckGo',
        snippet: data.AbstractText,
        hop: hopMeta.hop,
        hopType: hopMeta.hopType,
      });
    }

    if (Array.isArray(data?.RelatedTopics)) {
      for (const rel of data.RelatedTopics.slice(0, 3)) {
        if (rel?.Text && rel?.FirstURL) {
          items.push({
            title: rel.Text.slice(0, 95),
            url: rel.FirstURL,
            source: 'Web Reference',
            snippet: rel.Text,
            hop: hopMeta.hop,
            hopType: hopMeta.hopType,
          });
        }
      }
    }
    return items;
  } catch {
    return [];
  }
}

async function fetchWikipediaHop(hopQuery, hopMeta, lang = 'vi') {
  try {
    const host = lang === 'en' ? 'en.wikipedia.org' : 'vi.wikipedia.org';
    const url = `https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(hopQuery)}&utf8=&format=json&origin=*`;
    const res = await safeUpstreamFetch(url, {
      timeoutMs: 2800,
      maxBytes: 512000,
      retries: 0,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok || !res.text) return [];
    const data = res.json();
    const hits = data?.query?.search || [];
    return hits.slice(0, 2).map((item) => ({
      title: item.title,
      url: `https://${host}/wiki/${encodeURIComponent(String(item.title || '').replace(/\s+/g, '_'))}`,
      source: lang === 'en' ? 'Wikipedia EN' : 'Wikipedia VI',
      snippet: cleanRssText(item.snippet || '', 260),
      hop: hopMeta.hop,
      hopType: hopMeta.hopType,
    }));
  } catch {
    return [];
  }
}

async function fetchHackerNewsHop(hopQuery, hopMeta) {
  try {
    const url = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(hopQuery)}&tags=story&hitsPerPage=4`;
    const res = await safeUpstreamFetch(url, {
      timeoutMs: 2800,
      maxBytes: 512000,
      retries: 0,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok || !res.text) return [];
    const data = res.json();
    const hits = Array.isArray(data?.hits) ? data.hits : [];
    return hits
      .filter((h) => h && h.title && (h.url || h.objectID))
      .slice(0, 3)
      .map((h) => ({
        title: h.title,
        url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
        source: 'Hacker News',
        snippet: `${h.title} (${h.points || 0} points, ${h.num_comments || 0} comments)`,
        publishedAt: h.created_at,
        hop: hopMeta.hop,
        hopType: hopMeta.hopType,
      }));
  } catch {
    return [];
  }
}

async function fetchArxivHop(hopQuery, hopMeta) {
  try {
    const url = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(hopQuery)}&start=0&max_results=3`;
    const res = await safeUpstreamFetch(url, {
      timeoutMs: 3200,
      maxBytes: 600000,
      retries: 0,
    });
    if (!res.ok || !res.text) return [];
    const parsed = parseRssXml(res.text, { source: 'arXiv' });
    return parsed.slice(0, 3).map((item) => ({
      title: item.title,
      url: item.url,
      domain: item.domain || 'arxiv.org',
      source: 'arXiv',
      snippet: item.summary,
      publishedAt: item.publishedAt,
      hop: hopMeta.hop,
      hopType: hopMeta.hopType,
    }));
  } catch {
    return [];
  }
}

async function deepReadTarget(target, queryTokens) {
  const safeUrl = canonicalizeResearchUrl(target?.url || '');
  if (!safeUrl) return null;

  try {
    const parsed = new URL(safeUrl);
    if (isPrivateOrLocalHost(parsed.hostname)) return null;
  } catch {
    return null;
  }

  let rawText = '';

  // Primary: r.jina.ai clean markdown reader
  try {
    const readerUrl = `https://r.jina.ai/${encodeURIComponent(safeUrl)}`;
    const readerRes = await safeUpstreamFetch(readerUrl, {
      timeoutMs: 3600,
      maxBytes: 1200000,
      retries: 0,
      headers: {
        Accept: 'text/plain',
        'User-Agent': 'Mozilla/5.0 (compatible; TomorrowResearcher/4.15; +https://tomorrow.app)',
      },
    });
    if (readerRes.ok && readerRes.text && readerRes.text.length > 120) {
      rawText = readerRes.text;
    }
  } catch {
    // Fallback to direct page fetch
  }

  // Fallback: direct HTML fetch & extraction
  if (!rawText) {
    try {
      const directRes = await safeUpstreamFetch(safeUrl, {
        timeoutMs: 3200,
        maxBytes: 1200000,
        retries: 0,
        headers: {
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9',
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        },
      });
      if (directRes.ok && directRes.text) {
        rawText = directRes.text;
      }
    } catch {
      return null;
    }
  }

  if (!rawText) return null;
  const passages = extractKeyPassages(rawText, queryTokens, 1050);
  if (!passages || passages.length < 40) return null;

  return {
    title: target.title,
    url: safeUrl,
    domain: target.domain || extractDomain(safeUrl),
    source: target.source || target.domain || 'Web',
    passages,
  };
}

export default async function handler(req, res) {
  if (handlePreflight(req, res, 'GET, POST, OPTIONS')) {
    return;
  }

  applyCorsHeaders(req, res, 'GET, POST, OPTIONS');

  if (req.method !== 'GET' && req.method !== 'POST') {
    applyCacheHeaders(res, 'NO_STORE', 'BYPASS');
    return res.status(405).json({ ok: false, error: 'METHOD_NOT_ALLOWED' });
  }

  const rate = checkSoftRateLimit(req, { windowMs: 60000, max: 30 });
  if (!rate.allowed) {
    applyCacheHeaders(res, 'NO_STORE', 'BYPASS');
    return res.status(429).json({
      ok: false,
      error: 'RATE_LIMITED',
      reason: 'Too many research requests; please retry shortly',
    });
  }

  let body = {};
  if (req.method === 'POST') {
    try {
      body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    } catch {
      body = {};
    }
  } else {
    body = req.query || {};
  }

  const query = String(body.query || req.query?.query || '').trim();
  const maxHops = Math.max(1, Math.min(3, Number(body.maxHops || req.query?.maxHops || 3) || 3));
  const maxDeepPages = Math.max(1, Math.min(3, Number(body.maxDeepPages || req.query?.maxDeepPages || 3) || 3));

  if (!query) {
    applyCacheHeaders(res, 'NO_STORE', 'BYPASS');
    return res.status(400).json({
      ok: false,
      error: 'MISSING_QUERY',
      reason: 'Query parameter is required for /api/research',
    });
  }

  const startedAt = Date.now();
  const cacheKey = `research:v4.15:${maxHops}:${maxDeepPages}:${normalizeMatchText(query)}`;
  const ttlMs = getProfileTtlMs('RESEARCH_BRIEF');

  if (ttlMs > 0) {
    const cached = getWarmCache(cacheKey);
    if (cached) {
      applyCacheHeaders(res, 'RESEARCH_BRIEF', 'HIT');
      return res.status(200).json({
        ...cached,
        cached: true,
      });
    }
  }

  try {
    const subQueries = planResearchSubQueries(query, maxHops);
    const queryTokens = extractResearchTokens(query);
    const normQuery = normalizeMatchText(query);

    const isTechTopic = /\b(ai|llm|gpt|claude|gemini|deepseek|rag|agent|code|framework|chip|nvidia|gpu|benchmark|react|python|rust|software|api)\b/i.test(
      normQuery
    );
    const isScienceTopic = /\b(arxiv|paper|research|study|khoa hoc|nghien cuu|y hoc|sinh hoc|vat ly|quantum|fusion|crispr)\b/i.test(
      normQuery
    );

    // Stage 1: Parallel Multi-Hop Search Fan-Out
    const hopTasks = [];
    for (const sq of subQueries) {
      hopTasks.push(fetchGoogleNewsHop(sq.query, sq));
      if (sq.hop === 1) {
        hopTasks.push(fetchDuckDuckGoHop(sq.query, sq));
        hopTasks.push(fetchWikipediaHop(sq.query, sq, isVietnameseQuery(sq.query) ? 'vi' : 'en'));
        if (isVietnameseQuery(sq.query)) {
          hopTasks.push(fetchWikipediaHop(sq.query, sq, 'en'));
        }
      }
      if (isTechTopic && sq.hop <= 2) {
        hopTasks.push(fetchHackerNewsHop(sq.query, sq));
      }
      if (isScienceTopic && sq.hop === 1) {
        hopTasks.push(fetchArxivHop(sq.query, sq));
      }
    }

    const settledHops = await Promise.allSettled(hopTasks);
    const rawCandidates = [];
    for (const outcome of settledHops) {
      if (outcome.status === 'fulfilled' && Array.isArray(outcome.value)) {
        rawCandidates.push(...outcome.value);
      }
    }

    const rankedSources = dedupeAndRankSources(rawCandidates, queryTokens, 8);

    // Stage 2: Autonomous Deep Page Reading on top non-wrapper URLs
    const deepTargets = selectDeepReadTargets(rankedSources, maxDeepPages);
    const deepSettled = await Promise.allSettled(
      deepTargets.map((target) => deepReadTarget(target, queryTokens))
    );
    const deepPages = [];
    for (const outcome of deepSettled) {
      if (outcome.status === 'fulfilled' && outcome.value) {
        deepPages.push(outcome.value);
      }
    }

    const uniqueDomains = new Set(rankedSources.map((s) => s.domain).filter(Boolean)).size;
    const payload = {
      ok: rankedSources.length > 0 || deepPages.length > 0,
      query,
      subQueries,
      sources: rankedSources,
      deepPages,
      evidenceStats: {
        hopsExecuted: subQueries.length,
        totalCandidates: rawCandidates.length,
        rankedCount: rankedSources.length,
        uniqueDomains,
        deepReadCount: deepPages.length,
        latencyMs: Date.now() - startedAt,
      },
      fetchedAt: new Date().toISOString(),
      cached: false,
    };

    if (payload.ok && ttlMs > 0) {
      setWarmCache(cacheKey, payload, ttlMs);
      applyCacheHeaders(res, 'RESEARCH_BRIEF', 'MISS');
    } else {
      applyCacheHeaders(res, 'NO_STORE', 'BYPASS');
    }

    return res.status(200).json(payload);
  } catch (err) {
    console.warn('[Research API] Lỗi nghiên cứu đa nguồn:', err?.message || err);
    applyCacheHeaders(res, 'NO_STORE', 'BYPASS');
    return res.status(200).json({
      ok: false,
      query,
      subQueries: [],
      sources: [],
      deepPages: [],
      evidenceStats: {
        hopsExecuted: 0,
        totalCandidates: 0,
        rankedCount: 0,
        uniqueDomains: 0,
        deepReadCount: 0,
        latencyMs: Date.now() - startedAt,
      },
      fetchedAt: new Date().toISOString(),
      error: 'RESEARCH_UPSTREAM_FAILED',
    });
  }
}
