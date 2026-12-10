// services/webResearcherService.ts — Tomorrow v4.15 Autonomous Web Researcher Client Service
// Multi-hop query orchestration, L1 RAM cache (180s) + in-flight dedup via edgeProxyService, and compact AI Dossier formatting

import { WebSource } from '../types/chat';
import { fetchHubEndpoint } from './edgeProxyService';
import { maskOutboundQuery } from './piiMaskerService';

export interface ResearchSubQuery {
  hop: number;
  hopType: string;
  query: string;
}

export interface ResearchRankedSource {
  title: string;
  url: string;
  domain: string;
  source: string;
  snippet: string;
  publishedAt?: string;
  hop?: number;
  hopType?: string;
  score?: number;
}

export interface ResearchDeepPage {
  title: string;
  url: string;
  domain: string;
  source: string;
  passages: string;
}

export interface ResearchEvidenceStats {
  hopsExecuted: number;
  totalCandidates: number;
  rankedCount: number;
  uniqueDomains: number;
  deepReadCount: number;
  latencyMs: number;
}

export interface ResearchApiResponse {
  ok: boolean;
  query: string;
  subQueries: ResearchSubQuery[];
  sources: ResearchRankedSource[];
  deepPages: ResearchDeepPage[];
  evidenceStats: ResearchEvidenceStats;
  fetchedAt: string;
  cached?: boolean;
  error?: string;
}

export interface AutonomousResearchResult {
  ok: boolean;
  query: string;
  formattedContext: string;
  sources: WebSource[];
  subQueries: ResearchSubQuery[];
  deepPages: ResearchDeepPage[];
  evidenceStats: ResearchEvidenceStats;
  fromFallback: boolean;
}

const RESEARCH_L1_TTL_MS = 180_000;

const STOP_OR_PING_REGEX =
  /^(yo|ê|e|alo|hi|hello|hí|halo|okk+|ok+|oki+|ừ|ừa|uk|sybau|cook|cút|im|im đi|bye|pp|ngủ đây|thôi|mệt vl|chán vl)[!.? ]*$/i;

const EXPLICIT_DEEP_RESEARCH_MARKERS = [
  'deep research',
  'nghiên cứu sâu',
  'nghien cuu sau',
  'nghiên cứu chuyên sâu',
  'nghien cuu chuyen sau',
  'tổng hợp đa nguồn',
  'tong hop da nguon',
  'tìm hiểu toàn diện',
  'tim hieu toan dien',
  'phân tích chuyên sâu',
  'phan tich chuyen sau',
  'phân tích đa chiều',
  'phan tich da chieu',
  'báo cáo nghiên cứu',
  'bao cao nghien cuu',
  'kiểm chứng chéo',
  'kiem chung cheo',
  'tra cứu đa bước',
  'quét sâu web',
  'toàn cảnh về',
  'toan canh ve',
  'multi-hop',
];

const PURE_ACADEMIC_OR_CODE_REGEX =
  /\b(tính đạo hàm|tinh dao ham|tính tích phân|tinh tich phan|giải phương trình|giai phuong trinh|chứng minh định lý|chung minh dinh ly|bubble sort|quicksort|mergesort|binary search|viết code|viet code|debug code|lỗi cú pháp|big o)\b/i;

const LIVE_MARKET_ONLY_REGEX =
  /\b(giá vàng|gia vang|sjc|bitcoin|btc|eth|solana|tỷ giá|ty gia|usd\/vnd|chứng khoán|cổ phiếu|vn-index)\b/i;

/**
 * Local 0ms detector for Deep Research Mode (multi-hop autonomous web research).
 * Prevents false positives on STOP/PING, casual chat, pure math/code, and simple price lookups.
 */
export function detectDeepResearchIntent(userText: string): boolean {
  const text = (userText || '').trim();
  if (text.length < 8) return false;
  if (STOP_OR_PING_REGEX.test(text)) return false;

  const lower = text.toLowerCase();
  const hasExplicitDeepMarker = EXPLICIT_DEEP_RESEARCH_MARKERS.some((m) => lower.includes(m));
  if (hasExplicitDeepMarker) {
    return true;
  }

  if (PURE_ACADEMIC_OR_CODE_REGEX.test(lower)) {
    return false;
  }

  // Deep comparative analysis across real-world topics / tech / products
  const hasDeepCompare =
    /\b(so sánh chi tiết|so sanh chi tiet|so sánh chuyên sâu|đánh giá toàn diện|danh gia toan dien|phân tích ưu nhược điểm|tổng hợp thông tin về|tổng hợp và phân tích)\b/i.test(
      lower
    );
  if (hasDeepCompare) {
    return true;
  }

  const hasVsCompare =
    (/\b(so sánh|so sanh|compare|đối chiếu)\b/i.test(lower) || /\s+vs\.?\s+/i.test(lower)) &&
    /\b(2025|2026|benchmark|kiến trúc|hiệu năng|toàn diện|chi tiết|đa nguồn|thực tế|ưu nhược)\b/i.test(
      lower
    );
  if (hasVsCompare) {
    return true;
  }

  // Avoid hijacking simple market price checks into slow multi-hop unless explicit research was asked
  if (LIVE_MARKET_ONLY_REGEX.test(lower)) {
    return /\b(tác động|triển vọng|nguyên nhân sâu|phân tích vĩ mô|xu hướng dài hạn)\b/i.test(lower);
  }

  return false;
}

/**
 * Formats multi-hop sources and deep-read passages into a bounded dossier block (<= 3200 chars)
 * so the LLM can synthesize cited answers [1], [2], [3] without bloating SYSTEM_INSTRUCTION.
 */
export function formatResearchDossierForAI(
  data: Pick<ResearchApiResponse, 'query' | 'subQueries' | 'sources' | 'deepPages' | 'evidenceStats'>,
  maxChars: number = 3200
): { formattedContext: string; sources: WebSource[] } {
  const safeMax = Math.max(800, Math.min(4000, maxChars));
  const rawSources = Array.isArray(data.sources) ? data.sources.slice(0, 8) : [];
  const deepPages = Array.isArray(data.deepPages) ? data.deepPages.slice(0, 3) : [];
  const subQueries = Array.isArray(data.subQueries) ? data.subQueries : [];
  const stats = data.evidenceStats || {
    hopsExecuted: subQueries.length || 1,
    totalCandidates: rawSources.length,
    rankedCount: rawSources.length,
    uniqueDomains: new Set(rawSources.map((s) => s.domain)).size,
    deepReadCount: deepPages.length,
    latencyMs: 0,
  };

  if (rawSources.length === 0 && deepPages.length === 0) {
    return { formattedContext: '', sources: [] };
  }

  const webSources: WebSource[] = rawSources.map((s) => ({
    title: s.title,
    url: s.url,
    domain: s.domain,
    source: s.source || s.domain || 'Web',
    snippet: s.snippet,
    publishedAt: s.publishedAt,
  }));

  const urlToIndex = new Map<string, number>();
  webSources.forEach((s, idx) => {
    if (s.url) urlToIndex.set(s.url, idx + 1);
  });

  // Ensure any deep page not in ranked list still gets a citation index
  for (const dp of deepPages) {
    if (dp.url && !urlToIndex.has(dp.url)) {
      webSources.push({
        title: dp.title,
        url: dp.url,
        domain: dp.domain,
        source: dp.source || dp.domain || 'Web',
        snippet: dp.passages.slice(0, 220),
      });
      urlToIndex.set(dp.url, webSources.length);
    }
  }

  const headerLines = [
    `[AUTONOMOUS_RESEARCH_DOSSIER: query="${(data.query || '').replace(/"/g, "'").slice(0, 100)}" | hops=${stats.hopsExecuted} | domains=${stats.uniqueDomains} | deepRead=${stats.deepReadCount}]`,
  ];

  if (subQueries.length > 0) {
    const hopLine = subQueries.map((sq) => `H${sq.hop}:${sq.query}`).join(' | ');
    headerLines.push(`[RESEARCH_HOPS]: ${hopLine}`);
  }

  const sourceLines: string[] = ['[RANKED_SOURCES]:'];
  webSources.slice(0, 8).forEach((s, idx) => {
    const snippetClean = (s.snippet || s.title || '').replace(/\s+/g, ' ').slice(0, 175);
    sourceLines.push(`[${idx + 1}] [${s.source || s.domain}] ${s.title} — ${snippetClean}`);
  });

  const deepLines: string[] = [];
  if (deepPages.length > 0) {
    deepLines.push('[DEEP_PAGE_EXCERPTS]:');
    for (const dp of deepPages) {
      const refNum = urlToIndex.get(dp.url) || 1;
      const cleanPassage = dp.passages.replace(/\s+/g, ' ').slice(0, 620);
      deepLines.push(`• Nguồn [${refNum}] (${dp.domain}): ${cleanPassage}`);
    }
  }

  let combined = [...headerLines, '', ...sourceLines, ...(deepLines.length > 0 ? ['', ...deepLines] : [])]
    .join('\n')
    .trim();

  if (combined.length > safeMax) {
    combined = `${combined.slice(0, safeMax - 3).trim()}...`;
  }

  return {
    formattedContext: combined,
    sources: webSources.slice(0, 8),
  };
}

/**
 * Executes Autonomous Multi-Hop Web Research via /api/research (L1 cache 180s + dedup)
 * with graceful fallback to /api/search if needed.
 */
export async function runAutonomousWebResearch(
  query: string,
  options: { maxHops?: number; maxDeepPages?: number; bypassCache?: boolean } = {}
): Promise<AutonomousResearchResult> {
  const cleanQuery = maskOutboundQuery((query || '').trim());
  const maxHops = options.maxHops ?? 3;
  const maxDeepPages = options.maxDeepPages ?? 3;

  const emptyResult: AutonomousResearchResult = {
    ok: false,
    query: cleanQuery,
    formattedContext: '',
    sources: [],
    subQueries: [],
    deepPages: [],
    evidenceStats: {
      hopsExecuted: 0,
      totalCandidates: 0,
      rankedCount: 0,
      uniqueDomains: 0,
      deepReadCount: 0,
      latencyMs: 0,
    },
    fromFallback: false,
  };

  if (!cleanQuery) return emptyResult;

  // 1. Primary path: /api/research multi-hop + deep reader
  try {
    const res = await fetchHubEndpoint<ResearchApiResponse>('/api/research', {
      method: 'POST',
      body: { query: cleanQuery, maxHops, maxDeepPages },
      timeoutMs: 8500,
      ttlMs: RESEARCH_L1_TTL_MS,
      bypassCache: options.bypassCache,
    });

    if (res.ok && res.data && res.data.ok && (res.data.sources?.length > 0 || res.data.deepPages?.length > 0)) {
      const formatted = formatResearchDossierForAI(res.data, 3200);
      return {
        ok: true,
        query: res.data.query || cleanQuery,
        formattedContext: formatted.formattedContext,
        sources: formatted.sources,
        subQueries: res.data.subQueries || [],
        deepPages: res.data.deepPages || [],
        evidenceStats: res.data.evidenceStats || emptyResult.evidenceStats,
        fromFallback: false,
      };
    }
  } catch (err) {
    console.warn('[WebResearcher] /api/research lỗi, chuyển sang fallback /api/search:', err);
  }

  // 2. Graceful fallback: /api/search
  try {
    const searchFallback = await fetchHubEndpoint<{
      results?: Array<{
        title?: string;
        url?: string;
        source?: string;
        snippet?: string;
        publishedAt?: string;
      }>;
    }>('/api/search', {
      method: 'POST',
      body: { query: cleanQuery, topic: 'TECH_DEV' },
      timeoutMs: 4500,
      ttlMs: 60_000,
    });

    const items = searchFallback.data?.results || [];
    if (searchFallback.ok && items.length > 0) {
      const mapped: ResearchRankedSource[] = items.slice(0, 6).map((r, idx) => {
        let domain = 'web';
        try {
          if (r.url) domain = new URL(r.url).hostname.replace(/^www\./i, '');
        } catch {
          domain = 'web';
        }
        return {
          title: r.title || 'Nguồn web',
          url: r.url || '',
          domain,
          source: r.source || domain,
          snippet: r.snippet || r.title || '',
          publishedAt: r.publishedAt,
          hop: 1,
          score: 50 - idx,
        };
      });

      const syntheticDossier: ResearchApiResponse = {
        ok: true,
        query: cleanQuery,
        subQueries: [{ hop: 1, hopType: 'CORE_OVERVIEW', query: cleanQuery }],
        sources: mapped,
        deepPages: [],
        evidenceStats: {
          hopsExecuted: 1,
          totalCandidates: mapped.length,
          rankedCount: mapped.length,
          uniqueDomains: new Set(mapped.map((m) => m.domain)).size,
          deepReadCount: 0,
          latencyMs: 0,
        },
        fetchedAt: new Date().toISOString(),
      };
      const formatted = formatResearchDossierForAI(syntheticDossier, 2600);
      return {
        ok: true,
        query: cleanQuery,
        formattedContext: formatted.formattedContext,
        sources: formatted.sources,
        subQueries: syntheticDossier.subQueries,
        deepPages: [],
        evidenceStats: syntheticDossier.evidenceStats,
        fromFallback: true,
      };
    }
  } catch {
    // Let webSearchService handle client direct fallback
  }

  return emptyResult;
}
