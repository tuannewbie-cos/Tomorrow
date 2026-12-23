// api/_lib/paperProxy.js — Tomorrow v4.39 (Day 43 — ArXiv & Semantic Scholar Hybrid Proxy)
// Pure JavaScript (0 external npm packages). Runs inside /api/proxy?action=paper (0 new Vercel slots).
// Implements parallel ArXiv Atom XML + Semantic Scholar Graph API queries with 4500ms hard timeout,
// friendly User-Agent, zero-crash 429 graceful degradation, cross-source deduplication, and bounded JSON output.

import { safeUpstreamFetch } from './fetcher.js';

const PAPER_USER_AGENT = 'Tomorrow-Academic-RAG/4.39 (+https://tomorrow.app)';
const DEFAULT_UPSTREAM_TIMEOUT_MS = 4500;
const MAX_ABSTRACT_CHARS = 2200;
const MAX_LIMIT = 8;
const MAX_AUTHORS = 8;

const S2_SEARCH_FIELDS =
  'paperId,title,abstract,year,authors,venue,citationCount,influentialCitationCount,externalIds,url,openAccessPdf,tldr';
const S2_DETAIL_FIELDS =
  'paperId,title,abstract,year,authors,venue,citationCount,influentialCitationCount,externalIds,url,openAccessPdf,tldr,references.paperId,references.title,references.year,references.citationCount,citations.paperId,citations.title,citations.year,citations.citationCount';

const CATEGORY_QUERY_MAP = Object.freeze({
  ai: '(cat:cs.AI OR cat:cs.LG OR cat:cs.CL OR cat:cs.CV OR cat:stat.ML)',
  ml: '(cat:cs.LG OR cat:stat.ML OR cat:cs.AI)',
  physics: '(cat:physics.* OR cat:quant-ph OR cat:hep-th OR cat:hep-ph OR cat:cond-mat.* OR cat:astro-ph.* OR cat:gr-qc)',
  math: 'cat:math.*',
  systems: '(cat:cs.OS OR cat:cs.DC OR cat:cs.NI OR cat:cs.AR OR cat:cs.SE OR cat:cs.DB OR cat:cs.CR)',
  cs: 'cat:cs.*',
});

function decodeXmlEntities(str) {
  if (!str || typeof str !== 'string') return '';
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    });
}

function collapseWs(str) {
  return String(str || '').replace(/\s+/g, ' ').trim();
}

function stripArxivVersion(id) {
  return String(id || '').trim().replace(/^arxiv:/i, '').replace(/v\d+$/i, '');
}

function cleanArxivId(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let s = raw.trim();
  s = s.replace(/^https?:\/\/(?:export\.)?arxiv\.org\/(?:abs|pdf)\//i, '');
  s = s.replace(/\.pdf$/i, '');
  s = s.replace(/^arxiv:\s*/i, '');
  s = s.split(/[?#]/)[0].trim();
  if (/^\d{4}\.\d{4,5}(?:v\d+)?$/i.test(s) || /^[a-z-]+(?:\.[a-z-]+)?\/\d{7}(?:v\d+)?$/i.test(s)) {
    return s;
  }
  return '';
}

function cleanDoi(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let s = raw.trim();
  s = s.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '');
  s = s.replace(/^doi:\s*/i, '');
  s = s.replace(/[),.;]+$/g, '').trim();
  if (/^10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+$/.test(s)) {
    return s;
  }
  return '';
}

function normalizeTitleTokens(title) {
  const clean = String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return [];
  return clean.split(' ').filter((w) => w.length > 1);
}

function titleTokenSimilarity(a, b) {
  const tokA = normalizeTitleTokens(a);
  const tokB = normalizeTitleTokens(b);
  if (tokA.length === 0 || tokB.length === 0) return 0;
  const setA = new Set(tokA);
  const setB = new Set(tokB);
  let overlap = 0;
  for (const t of setA) {
    if (setB.has(t)) overlap += 1;
  }
  return (2 * overlap) / (setA.size + setB.size);
}

/**
 * Pure JS parser for ArXiv Atom XML feed (<entry> blocks).
 */
export function parseArxivAtomXmlServer(xmlText) {
  if (!xmlText || typeof xmlText !== 'string') return [];
  const entries = xmlText.match(/<entry\b[^>]*>[\s\S]*?<\/entry>/gi) || [];
  const papers = [];

  for (const entry of entries) {
    const idMatch = entry.match(/<id>([\s\S]*?)<\/id>/i);
    const rawIdUrl = idMatch ? collapseWs(decodeXmlEntities(idMatch[1])) : '';
    const arxivId = cleanArxivId(rawIdUrl);
    if (!arxivId) continue;

    const baseId = stripArxivVersion(arxivId);
    const titleMatch = entry.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? collapseWs(decodeXmlEntities(titleMatch[1])) : '';
    if (!title || /^error$/i.test(title)) continue;

    const summaryMatch = entry.match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/i);
    const abstract = summaryMatch
      ? collapseWs(decodeXmlEntities(summaryMatch[1])).slice(0, MAX_ABSTRACT_CHARS)
      : '';

    const publishedMatch = entry.match(/<published>([\s\S]*?)<\/published>/i);
    const publishedRaw = publishedMatch ? collapseWs(publishedMatch[1]) : '';
    const publishedDate = /^\d{4}-\d{2}-\d{2}/.test(publishedRaw) ? publishedRaw.slice(0, 10) : undefined;
    const year = publishedDate ? Number(publishedDate.slice(0, 4)) : null;

    const authorMatches = entry.match(/<author>[\s\S]*?<\/author>/gi) || [];
    const authors = [];
    for (const ab of authorMatches) {
      const nameMatch = ab.match(/<name>([\s\S]*?)<\/name>/i);
      if (nameMatch) {
        const name = collapseWs(decodeXmlEntities(nameMatch[1]));
        if (name && authors.length < MAX_AUTHORS) authors.push(name);
      }
    }

    const categories = [];
    const primaryCatMatch = entry.match(/<arxiv:primary_category\b[^>]*\bterm=["']([^"']+)["']/i);
    if (primaryCatMatch && primaryCatMatch[1]) {
      categories.push(primaryCatMatch[1].trim());
    }
    const catRegex = /<category\b[^>]*\bterm=["']([^"']+)["']/gi;
    let catMatch;
    while ((catMatch = catRegex.exec(entry)) !== null) {
      const term = (catMatch[1] || '').trim();
      if (term && !categories.includes(term) && categories.length < 6) {
        categories.push(term);
      }
    }

    const doiMatch = entry.match(/<arxiv:doi\b[^>]*>([\s\S]*?)<\/arxiv:doi>/i);
    const doi = doiMatch ? cleanDoi(decodeXmlEntities(doiMatch[1])) : '';

    const journalMatch = entry.match(/<arxiv:journal_ref\b[^>]*>([\s\S]*?)<\/arxiv:journal_ref>/i);
    const journalRef = journalMatch ? collapseWs(decodeXmlEntities(journalMatch[1])).slice(0, 80) : '';

    const absUrl = `https://arxiv.org/abs/${arxivId}`;
    const pdfUrl = `https://arxiv.org/pdf/${arxivId}.pdf`;

    papers.push({
      id: `arxiv:${baseId}`,
      arxivId,
      ...(doi ? { doi } : {}),
      title,
      authors,
      year: Number.isFinite(year) ? year : null,
      ...(publishedDate ? { publishedDate } : {}),
      venue: journalRef || categories[0] || 'arXiv',
      categories,
      abstract,
      absUrl,
      pdfUrl,
      sources: ['arxiv'],
    });
  }

  return papers;
}

/**
 * Normalizes a Semantic Scholar Graph API paper object into AcademicPaper shape.
 */
export function normalizeS2PaperServer(raw) {
  if (!raw || typeof raw !== 'object' || !raw.title) return null;
  const title = collapseWs(raw.title);
  if (!title) return null;

  const ext = raw.externalIds && typeof raw.externalIds === 'object' ? raw.externalIds : {};
  const rawArxiv = typeof ext.ArXiv === 'string' ? cleanArxivId(ext.ArXiv) : '';
  const baseArxiv = rawArxiv ? stripArxivVersion(rawArxiv) : '';
  const doi = typeof ext.DOI === 'string' ? cleanDoi(ext.DOI) : '';
  const s2PaperId = typeof raw.paperId === 'string' && raw.paperId.trim() ? raw.paperId.trim() : '';

  let id = '';
  if (baseArxiv) id = `arxiv:${baseArxiv}`;
  else if (doi) id = `doi:${doi.toLowerCase()}`;
  else if (s2PaperId) id = `s2:${s2PaperId}`;
  else return null;

  const authors = Array.isArray(raw.authors)
    ? raw.authors
        .map((a) => (a && typeof a.name === 'string' ? collapseWs(a.name) : ''))
        .filter(Boolean)
        .slice(0, MAX_AUTHORS)
    : [];

  const year = typeof raw.year === 'number' && Number.isFinite(raw.year) ? raw.year : null;
  const venue = typeof raw.venue === 'string' && raw.venue.trim() ? collapseWs(raw.venue).slice(0, 80) : undefined;
  const abstract =
    typeof raw.abstract === 'string' ? collapseWs(raw.abstract).slice(0, MAX_ABSTRACT_CHARS) : '';
  const tldr =
    raw.tldr && typeof raw.tldr.text === 'string' && raw.tldr.text.trim()
      ? collapseWs(raw.tldr.text).slice(0, 320)
      : undefined;

  const citationCount =
    typeof raw.citationCount === 'number' && Number.isFinite(raw.citationCount)
      ? raw.citationCount
      : undefined;
  const influentialCitationCount =
    typeof raw.influentialCitationCount === 'number' && Number.isFinite(raw.influentialCitationCount)
      ? raw.influentialCitationCount
      : undefined;

  const absUrl = rawArxiv ? `https://arxiv.org/abs/${rawArxiv}` : undefined;
  const openPdf =
    raw.openAccessPdf && typeof raw.openAccessPdf.url === 'string' && /^https:\/\//i.test(raw.openAccessPdf.url)
      ? raw.openAccessPdf.url.trim()
      : undefined;
  const pdfUrl = rawArxiv ? `https://arxiv.org/pdf/${rawArxiv}.pdf` : openPdf;
  const s2Url =
    typeof raw.url === 'string' && /^https:\/\//i.test(raw.url)
      ? raw.url.trim()
      : s2PaperId
      ? `https://www.semanticscholar.org/paper/${s2PaperId}`
      : undefined;

  const normalizeGraphLinks = (list) => {
    if (!Array.isArray(list)) return undefined;
    const cleaned = list
      .filter((item) => item && typeof item.title === 'string' && item.title.trim())
      .map((item) => ({
        title: collapseWs(item.title).slice(0, 140),
        ...(typeof item.year === 'number' && Number.isFinite(item.year) ? { year: item.year } : {}),
        ...(typeof item.citationCount === 'number' && Number.isFinite(item.citationCount)
          ? { citationCount: item.citationCount }
          : {}),
        ...(typeof item.paperId === 'string' && item.paperId.trim() ? { paperId: item.paperId.trim() } : {}),
      }))
      .sort((a, b) => (b.citationCount || 0) - (a.citationCount || 0))
      .slice(0, 5);
    return cleaned.length > 0 ? cleaned : undefined;
  };

  const topReferences = normalizeGraphLinks(raw.references);
  const topCitations = normalizeGraphLinks(raw.citations);

  return {
    id,
    ...(rawArxiv ? { arxivId: rawArxiv } : {}),
    ...(s2PaperId ? { s2PaperId } : {}),
    ...(doi ? { doi } : {}),
    title,
    authors,
    year,
    ...(venue ? { venue } : {}),
    categories: [],
    abstract,
    ...(tldr ? { tldr } : {}),
    ...(citationCount !== undefined ? { citationCount } : {}),
    ...(influentialCitationCount !== undefined ? { influentialCitationCount } : {}),
    ...(absUrl ? { absUrl } : {}),
    ...(pdfUrl ? { pdfUrl } : {}),
    ...(s2Url ? { s2Url } : {}),
    sources: ['semantic_scholar'],
    ...(topReferences ? { topReferences } : {}),
    ...(topCitations ? { topCitations } : {}),
  };
}

function mergeTwoPapers(primary, secondary) {
  const arxivPaper = primary.sources.includes('arxiv')
    ? primary
    : secondary.sources.includes('arxiv')
    ? secondary
    : primary;
  const s2Paper = primary.sources.includes('semantic_scholar')
    ? primary
    : secondary.sources.includes('semantic_scholar')
    ? secondary
    : secondary;

  const arxivId = arxivPaper.arxivId || s2Paper.arxivId;
  const baseArxiv = arxivId ? stripArxivVersion(arxivId) : '';
  const doi = arxivPaper.doi || s2Paper.doi;
  const s2PaperId = s2Paper.s2PaperId || arxivPaper.s2PaperId;
  const id = baseArxiv ? `arxiv:${baseArxiv}` : doi ? `doi:${doi.toLowerCase()}` : primary.id;

  const abstract =
    (arxivPaper.abstract || '').length >= (s2Paper.abstract || '').length
      ? arxivPaper.abstract || ''
      : s2Paper.abstract || '';

  const sources = Array.from(new Set([...(primary.sources || []), ...(secondary.sources || [])]));
  const categories = Array.from(new Set([...(arxivPaper.categories || []), ...(s2Paper.categories || [])])).slice(0, 6);

  return {
    id,
    ...(arxivId ? { arxivId } : {}),
    ...(s2PaperId ? { s2PaperId } : {}),
    ...(doi ? { doi } : {}),
    title: arxivPaper.title || s2Paper.title,
    authors: arxivPaper.authors.length >= s2Paper.authors.length ? arxivPaper.authors : s2Paper.authors,
    year: arxivPaper.year ?? s2Paper.year ?? null,
    ...(arxivPaper.publishedDate || s2Paper.publishedDate
      ? { publishedDate: arxivPaper.publishedDate || s2Paper.publishedDate }
      : {}),
    venue:
      s2Paper.venue && s2Paper.venue.toLowerCase() !== 'arxiv'
        ? s2Paper.venue
        : arxivPaper.venue || s2Paper.venue,
    categories,
    abstract: abstract.slice(0, MAX_ABSTRACT_CHARS),
    ...(s2Paper.tldr || arxivPaper.tldr ? { tldr: s2Paper.tldr || arxivPaper.tldr } : {}),
    ...(s2Paper.citationCount !== undefined ? { citationCount: s2Paper.citationCount } : {}),
    ...(s2Paper.influentialCitationCount !== undefined
      ? { influentialCitationCount: s2Paper.influentialCitationCount }
      : {}),
    ...(arxivPaper.absUrl || s2Paper.absUrl ? { absUrl: arxivPaper.absUrl || s2Paper.absUrl } : {}),
    ...(arxivPaper.pdfUrl || s2Paper.pdfUrl ? { pdfUrl: arxivPaper.pdfUrl || s2Paper.pdfUrl } : {}),
    ...(s2Paper.s2Url || arxivPaper.s2Url ? { s2Url: s2Paper.s2Url || arxivPaper.s2Url } : {}),
    sources,
    ...(s2Paper.topReferences ? { topReferences: s2Paper.topReferences } : {}),
    ...(s2Paper.topCitations ? { topCitations: s2Paper.topCitations } : {}),
  };
}

function isSamePaper(a, b) {
  const baseA = a.arxivId ? stripArxivVersion(a.arxivId).toLowerCase() : '';
  const baseB = b.arxivId ? stripArxivVersion(b.arxivId).toLowerCase() : '';
  if (baseA && baseB && baseA === baseB) return true;

  const doiA = a.doi ? a.doi.toLowerCase() : '';
  const doiB = b.doi ? b.doi.toLowerCase() : '';
  if (doiA && doiB && doiA === doiB) return true;

  if (a.s2PaperId && b.s2PaperId && a.s2PaperId === b.s2PaperId) return true;

  return titleTokenSimilarity(a.title, b.title) >= 0.88;
}

function mergeAndRankServer(arxivPapers, s2Papers, query, sort, limit) {
  const merged = [];
  for (const p of arxivPapers) {
    merged.push({ ...p });
  }
  for (const s2 of s2Papers) {
    const idx = merged.findIndex((existing) => isSamePaper(existing, s2));
    if (idx !== -1) {
      merged[idx] = mergeTwoPapers(merged[idx], s2);
    } else {
      merged.push({ ...s2 });
    }
  }

  const qTokens = normalizeTitleTokens(query);

  const scoreRelevance = (p) => {
    const hay = `${p.title} ${p.abstract.slice(0, 400)}`.toLowerCase();
    let keywordHits = 0;
    for (const tok of qTokens) {
      if (hay.includes(tok)) keywordHits += 1;
    }
    const kwScore = qTokens.length > 0 ? (keywordHits / qTokens.length) * 3.0 : 0;
    const titleTokens = new Set(normalizeTitleTokens(p.title));
    let titleHits = 0;
    for (const tok of qTokens) {
      if (titleTokens.has(tok)) titleHits += 1;
    }
    const titleScore = qTokens.length > 0 ? (titleHits / qTokens.length) * 2.5 : 0;
    const citeScore = Math.log10((p.citationCount || 0) + 1) * 0.45;
    const dualBonus = p.sources.length >= 2 ? 0.35 : 0;
    return kwScore + titleScore + citeScore + dualBonus;
  };

  merged.sort((a, b) => {
    if (sort === 'citations') {
      const diff = (b.citationCount || 0) - (a.citationCount || 0);
      if (diff !== 0) return diff;
      return (b.year || 0) - (a.year || 0);
    }
    if (sort === 'recent') {
      const dateA = a.publishedDate || (a.year ? `${a.year}-01-01` : '0000-00-00');
      const dateB = b.publishedDate || (b.year ? `${b.year}-01-01` : '0000-00-00');
      if (dateA !== dateB) return dateB.localeCompare(dateA);
      return (b.citationCount || 0) - (a.citationCount || 0);
    }
    return scoreRelevance(b) - scoreRelevance(a);
  });

  return merged.slice(0, Math.max(1, Math.min(MAX_LIMIT, limit)));
}

function buildArxivSearchQuery(q, category) {
  const cleanQ = String(q || '')
    .replace(/[:"()\[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const terms = cleanQ.split(' ').filter((w) => w.length > 1).slice(0, 10);
  const queryExpr =
    terms.length <= 1
      ? `all:${terms[0] || cleanQ}`
      : terms.map((t) => `all:${t}`).join(' AND ');

  if (!category) return queryExpr;
  const safeCat = String(category).trim();
  if (!/^[a-zA-Z0-9._-]{2,24}$/.test(safeCat)) return queryExpr;

  const mapped = CATEGORY_QUERY_MAP[safeCat.toLowerCase()];
  const catExpr = mapped || `cat:${safeCat}`;
  return `(${catExpr}) AND (${queryExpr})`;
}

async function fetchArxivFeed(url, timeoutMs) {
  try {
    const res = await safeUpstreamFetch(url, {
      timeoutMs,
      maxBytes: 1200000,
      retries: 0,
      headers: {
        'User-Agent': PAPER_USER_AGENT,
        Accept: 'application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      },
    });
    if (!res.ok) {
      return {
        ok: false,
        status: res.status === 429 ? 'rate_limited' : 'error',
        httpStatus: res.status,
        papers: [],
      };
    }
    const papers = parseArxivAtomXmlServer(res.text);
    return {
      ok: true,
      status: 'ok',
      httpStatus: 200,
      papers,
    };
  } catch (err) {
    const isAbort = err?.name === 'AbortError' || /abort|timeout/i.test(err?.message || '');
    return {
      ok: false,
      status: isAbort ? 'timeout' : 'error',
      papers: [],
    };
  }
}

async function fetchS2Json(url, timeoutMs) {
  try {
    const res = await safeUpstreamFetch(url, {
      timeoutMs,
      maxBytes: 1200000,
      retries: 0,
      headers: {
        'User-Agent': PAPER_USER_AGENT,
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      return {
        ok: false,
        status: res.status === 429 ? 'rate_limited' : res.status === 404 ? 'not_found' : 'error',
        httpStatus: res.status,
        data: null,
      };
    }
    const data = res.json();
    return {
      ok: true,
      status: 'ok',
      httpStatus: 200,
      data,
    };
  } catch (err) {
    const isAbort = err?.name === 'AbortError' || /abort|timeout/i.test(err?.message || '');
    return {
      ok: false,
      status: isAbort ? 'timeout' : 'error',
      data: null,
    };
  }
}

/**
 * Handles GET /api/proxy?action=paper&mode=search&q=...&limit=...&sort=...&category=...&source=...
 */
export async function handlePaperSearch(params = {}) {
  const q = collapseWs(params.q || '').slice(0, 220);
  if (!q) {
    return {
      ok: false,
      status: 400,
      error: 'MISSING_PAPER_QUERY',
      reason: 'Query parameter "q" is required for paper search',
    };
  }

  const parsedLimit = Number(params.limit);
  const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(MAX_LIMIT, Math.floor(parsedLimit)) : 5;
  const rawSort = typeof params.sort === 'string' ? params.sort.trim().toLowerCase() : 'relevance';
  const sort = ['relevance', 'recent', 'citations'].includes(rawSort) ? rawSort : 'relevance';
  const category = typeof params.category === 'string' ? params.category.trim().slice(0, 24) : '';
  const rawSource = typeof params.source === 'string' ? params.source.trim().toLowerCase() : 'hybrid';
  const sourcePref = ['hybrid', 'arxiv', 'semantic_scholar'].includes(rawSource) ? rawSource : 'hybrid';
  const timeoutMs =
    typeof params.timeoutMs === 'number' && params.timeoutMs > 0
      ? Math.min(4500, params.timeoutMs)
      : DEFAULT_UPSTREAM_TIMEOUT_MS;

  const arxivSortBy = sort === 'recent' ? 'submittedDate' : 'relevance';
  const arxivSearchQuery = buildArxivSearchQuery(q, category);
  const arxivUrl = `https://export.arxiv.org/api/query?search_query=${encodeURIComponent(
    arxivSearchQuery
  )}&start=0&max_results=${limit}&sortBy=${arxivSortBy}&sortOrder=descending`;

  const s2Url = `https://api.semanticscholar.org/graph/v1/paper/search?query=${encodeURIComponent(
    q
  )}&limit=${limit}&fields=${encodeURIComponent(S2_SEARCH_FIELDS)}`;

  const wantArxiv = sourcePref !== 'semantic_scholar';
  const wantS2 = sourcePref !== 'arxiv';

  const [arxivSettled, s2Settled] = await Promise.allSettled([
    wantArxiv ? fetchArxivFeed(arxivUrl, timeoutMs) : Promise.resolve({ ok: false, status: 'skipped', papers: [] }),
    wantS2 ? fetchS2Json(s2Url, timeoutMs) : Promise.resolve({ ok: false, status: 'skipped', data: null }),
  ]);

  const arxivRes =
    arxivSettled.status === 'fulfilled'
      ? arxivSettled.value
      : { ok: false, status: 'error', papers: [] };
  const s2Res =
    s2Settled.status === 'fulfilled'
      ? s2Settled.value
      : { ok: false, status: 'error', data: null };

  const arxivPapers = arxivRes.ok ? arxivRes.papers : [];
  const s2Papers =
    s2Res.ok && s2Res.data && Array.isArray(s2Res.data.data)
      ? s2Res.data.data.map(normalizeS2PaperServer).filter(Boolean)
      : [];

  // Fallback: if user explicitly requested semantic_scholar and S2 got 429/timeout, quietly fallback to ArXiv
  let finalArxivPapers = arxivPapers;
  let finalArxivStatus = arxivRes.status;
  if (!wantArxiv && !s2Res.ok && (s2Res.status === 'rate_limited' || s2Res.status === 'timeout')) {
    const fallbackArxiv = await fetchArxivFeed(arxivUrl, timeoutMs);
    if (fallbackArxiv.ok) {
      finalArxivPapers = fallbackArxiv.papers;
      finalArxivStatus = 'ok';
    } else {
      finalArxivStatus = fallbackArxiv.status;
    }
  }

  const papers = mergeAndRankServer(finalArxivPapers, s2Papers, q, sort, limit);
  const anySucceeded = finalArxivStatus === 'ok' || s2Res.status === 'ok';

  if (!anySucceeded) {
    return {
      ok: false,
      status: 502,
      error: 'PAPER_UPSTREAM_UNAVAILABLE',
      reason: 'Both ArXiv and Semantic Scholar are temporarily unreachable',
      arxivStatus: finalArxivStatus,
      s2Status: s2Res.status,
    };
  }

  return {
    ok: true,
    mode: 'search',
    query: q,
    sort,
    ...(category ? { category } : {}),
    arxivStatus: finalArxivStatus,
    s2Status: s2Res.status,
    total: papers.length,
    papers,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Handles GET /api/proxy?action=paper&mode=detail&id=<arxivId|DOI:...|s2PaperId>
 */
export async function handlePaperDetail(params = {}) {
  const rawId = collapseWs(params.id || '').slice(0, 180);
  if (!rawId) {
    return {
      ok: false,
      status: 400,
      error: 'MISSING_PAPER_ID',
      reason: 'Parameter "id" (arXiv ID, DOI, or Semantic Scholar Paper ID) is required',
    };
  }

  const timeoutMs =
    typeof params.timeoutMs === 'number' && params.timeoutMs > 0
      ? Math.min(4500, params.timeoutMs)
      : DEFAULT_UPSTREAM_TIMEOUT_MS;

  let arxivId = cleanArxivId(rawId);
  const doi = cleanDoi(rawId);

  // ArXiv DOI (e.g., 10.48550/arXiv.1706.03762) also yields an arXiv ID for resilient parallel fetch
  if (!arxivId && doi) {
    const m = doi.match(/^10\.48550\/arxiv\.(\d{4}\.\d{4,5}(?:v\d+)?)$/i);
    if (m && m[1]) arxivId = m[1];
  }

  const s2CleanId = rawId
    .replace(/^https?:\/\/(?:www\.)?semanticscholar\.org\/paper\/(?:[^/]+\/)?/i, '')
    .replace(/^s2:/i, '')
    .split(/[?#]/)[0]
    .trim();

  let arxivUrl = '';
  let s2Url = '';

  if (arxivId) {
    const baseId = stripArxivVersion(arxivId);
    arxivUrl = `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(arxivId)}`;
    s2Url = `https://api.semanticscholar.org/graph/v1/paper/ARXIV:${encodeURIComponent(
      baseId
    )}?fields=${encodeURIComponent(S2_DETAIL_FIELDS)}`;
  } else if (doi) {
    s2Url = `https://api.semanticscholar.org/graph/v1/paper/DOI:${encodeURIComponent(
      doi
    )}?fields=${encodeURIComponent(S2_DETAIL_FIELDS)}`;
  } else if (/^[a-f0-9]{40}$/i.test(s2CleanId) || /^CorpusId:\d+$/i.test(s2CleanId)) {
    s2Url = `https://api.semanticscholar.org/graph/v1/paper/${encodeURIComponent(
      s2CleanId
    )}?fields=${encodeURIComponent(S2_DETAIL_FIELDS)}`;
  } else {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_PAPER_ID',
      reason: 'Identifier must be a valid arXiv ID, DOI, or Semantic Scholar Paper ID',
    };
  }

  const [arxivSettled, s2Settled] = await Promise.allSettled([
    arxivUrl ? fetchArxivFeed(arxivUrl, timeoutMs) : Promise.resolve({ ok: false, status: 'skipped', papers: [] }),
    s2Url ? fetchS2Json(s2Url, timeoutMs) : Promise.resolve({ ok: false, status: 'skipped', data: null }),
  ]);

  const arxivRes =
    arxivSettled.status === 'fulfilled'
      ? arxivSettled.value
      : { ok: false, status: 'error', papers: [] };
  const s2Res =
    s2Settled.status === 'fulfilled'
      ? s2Settled.value
      : { ok: false, status: 'error', data: null };

  const arxivPaper = arxivRes.ok && arxivRes.papers.length > 0 ? arxivRes.papers[0] : null;
  const s2Paper = s2Res.ok && s2Res.data ? normalizeS2PaperServer(s2Res.data) : null;

  let mergedPaper = null;
  if (arxivPaper && s2Paper) {
    mergedPaper = mergeTwoPapers(arxivPaper, s2Paper);
  } else if (arxivPaper) {
    mergedPaper = arxivPaper;
  } else if (s2Paper) {
    mergedPaper = s2Paper;
  }

  if (!mergedPaper) {
    const isNotFound = s2Res.status === 'not_found' && (!arxivUrl || arxivRes.status === 'ok');
    return {
      ok: false,
      status: isNotFound ? 404 : 502,
      error: isNotFound ? 'PAPER_NOT_FOUND' : 'PAPER_UPSTREAM_UNAVAILABLE',
      reason: isNotFound
        ? 'No paper matched the provided identifier'
        : 'Could not retrieve paper metadata from ArXiv or Semantic Scholar',
      arxivStatus: arxivRes.status,
      s2Status: s2Res.status,
    };
  }

  return {
    ok: true,
    mode: 'detail',
    id: rawId,
    arxivStatus: arxivRes.status,
    s2Status: s2Res.status,
    paper: mergedPaper,
    papers: [mergedPaper],
    fetchedAt: new Date().toISOString(),
  };
}
