// services/deepReaderService.ts — Tomorrow v4.16 Deep URL & Local PDF Reader Orchestrator
// Bounded RAM sessionDocStore (<= 20 sessions, <= 3 docs/session), URL extractor, Hub reader, and context builder

import { WebSource } from '../types/chat';
import { fetchHubEndpoint } from './edgeProxyService';
import {
  ParsedPdfDocument,
  selectRelevantPdfContext,
  extractMentionedPageNumbers,
} from './pdfReaderService';

export interface DeepUrlDocument {
  kind: 'url';
  id: string;
  url: string;
  domain: string;
  sourceType: 'github' | 'arxiv' | 'article' | 'docs';
  title: string;
  content: string;
  wordCount: number;
  readingTimeMin: number;
  truncated: boolean;
  via: 'jina' | 'github-raw' | 'html-fallback' | 'direct-fallback';
  fetchedAt: string;
}

export interface DeepPdfDocument {
  kind: 'pdf';
  id: string;
  doc: ParsedPdfDocument;
}

export type SessionDocument = DeepUrlDocument | DeepPdfDocument;

export interface DeepReaderRouteDecision {
  route: 'DEEP_READER' | 'NONE';
  reason?: 'attached_pdf' | 'explicit_url' | 'session_followup';
  explicitUrls: string[];
  sessionDocs: SessionDocument[];
  alsoNeedsExternalWeb: boolean;
}

export interface DeepReaderContextSlice {
  formattedContext: string;
  sources: WebSource[];
  includedPages: number[];
}

interface ProxyReadApiResponse {
  ok: boolean;
  url?: string;
  domain?: string;
  sourceType?: 'github' | 'arxiv' | 'article' | 'docs';
  title?: string;
  content?: string;
  wordCount?: number;
  readingTimeMin?: number;
  truncated?: boolean;
  via?: 'jina' | 'github-raw' | 'html-fallback';
  fetchedAt?: string;
  error?: string;
  reason?: string;
}

const MAX_SESSIONS_IN_RAM = 20;
const MAX_DOCS_PER_SESSION = 3;
const DEEP_URL_L1_TTL_MS = 180_000;

// RAM-only Document Store keyed by sessionId (NEVER persisted to AsyncStorage/localStorage)
const sessionDocStore = new Map<string, SessionDocument[]>();

export function saveSessionDocument(sessionId: string, doc: SessionDocument): void {
  const sid = (sessionId || '').trim();
  if (!sid || !doc) return;

  const existing = sessionDocStore.get(sid) || [];
  const filtered = existing.filter((item) => {
    if (item.kind === 'url' && doc.kind === 'url') {
      return item.url !== doc.url;
    }
    if (item.kind === 'pdf' && doc.kind === 'pdf') {
      return item.id !== doc.id && item.doc.fileName !== doc.doc.fileName;
    }
    return true;
  });

  const nextList = [doc, ...filtered].slice(0, MAX_DOCS_PER_SESSION);

  // Refresh LRU order
  sessionDocStore.delete(sid);
  if (sessionDocStore.size >= MAX_SESSIONS_IN_RAM) {
    const oldestKey = sessionDocStore.keys().next().value;
    if (oldestKey !== undefined) {
      sessionDocStore.delete(oldestKey);
    }
  }
  sessionDocStore.set(sid, nextList);
}

export function getSessionDocuments(sessionId?: string): SessionDocument[] {
  const sid = (sessionId || '').trim();
  if (!sid) return [];
  const docs = sessionDocStore.get(sid);
  if (!docs || docs.length === 0) return [];
  // Refresh LRU
  sessionDocStore.delete(sid);
  sessionDocStore.set(sid, docs);
  return docs;
}

export function clearSessionDocuments(sessionId?: string): void {
  if (!sessionId) {
    sessionDocStore.clear();
    return;
  }
  sessionDocStore.delete(sessionId.trim());
}

export function getSessionDocStoreStats(): { sessions: number; totalDocs: number } {
  let totalDocs = 0;
  for (const docs of sessionDocStore.values()) {
    totalDocs += docs.length;
  }
  return { sessions: sessionDocStore.size, totalDocs };
}

/**
 * Extracts up to 2 valid explicit http/https URLs from user text, stripping trailing punctuation.
 */
export function extractExplicitUrls(text: string): string[] {
  const raw = String(text || '');
  const matches = raw.match(/https?:\/\/[^\s<>"{}|\\^`]+/gi) || [];
  const results: string[] = [];
  const seen = new Set<string>();

  for (const candidate of matches) {
    let cleaned = candidate.trim();
    // Strip trailing punctuation often attached in prose
    while (cleaned.length > 0 && /[),.\]"';:!?…]$/.test(cleaned)) {
      cleaned = cleaned.slice(0, -1);
    }
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        const normalized = parsed.toString();
        if (!seen.has(normalized)) {
          seen.add(normalized);
          results.push(normalized);
          if (results.length >= 2) break;
        }
      }
    } catch {
      // Ignore malformed URLs
    }
  }

  return results;
}

const EXTERNAL_WEB_COMPARE_REGEX =
  /\b(so sánh với dữ liệu thị trường hôm nay|so sanh voi du lieu thi truong hom nay|tìm thêm nguồn ngoài|tim them nguon ngoai|đối chiếu ngoài web|doi chieu ngoai web|check thêm trên mạng|check them tren mang|tìm thêm trên web|so sánh với thị trường hiện tại)\b/i;

const DOC_FOLLOWUP_REGEX =
  /\b(trong file|file trên|file này|tệp trên|tệp này|tài liệu trên|tài liệu này|tài liệu vừa|báo cáo trên|báo cáo này|bài viết trên|bài viết vừa rồi|bài viết này|link trên|link vừa rồi|trang web trên|pdf trên|pdf này|mục\s+\d+|chương\s+\d+|phần\s+\d+|phụ lục|tóm tắt lại|rủi ro|số liệu|luận điểm|viết code minh họa từ bài|trích dẫn từ tài liệu)\b/i;

/**
 * Decides whether a turn should route directly to DEEP_READER instead of Autonomous Web Researcher.
 */
export function detectDeepReaderRouting(params: {
  userText: string;
  attachedPdf?: ParsedPdfDocument | null;
  sessionId?: string;
  hasQuotedSelection?: boolean;
}): DeepReaderRouteDecision {
  const userText = String(params.userText || '').trim();
  const explicitUrls = extractExplicitUrls(userText);
  const sessionDocs = getSessionDocuments(params.sessionId);
  const alsoNeedsExternalWeb = EXTERNAL_WEB_COMPARE_REGEX.test(userText);

  if (params.attachedPdf) {
    return {
      route: 'DEEP_READER',
      reason: 'attached_pdf',
      explicitUrls,
      sessionDocs,
      alsoNeedsExternalWeb,
    };
  }

  if (explicitUrls.length > 0) {
    return {
      route: 'DEEP_READER',
      reason: 'explicit_url',
      explicitUrls,
      sessionDocs,
      alsoNeedsExternalWeb,
    };
  }

  if (sessionDocs.length > 0) {
    const hasExplicitPageMention = extractMentionedPageNumbers(userText, 999).length > 0;
    const isFollowupPhrase = DOC_FOLLOWUP_REGEX.test(userText);
    if (hasExplicitPageMention || isFollowupPhrase || Boolean(params.hasQuotedSelection)) {
      return {
        route: 'DEEP_READER',
        reason: 'session_followup',
        explicitUrls,
        sessionDocs,
        alsoNeedsExternalWeb,
      };
    }
  }

  return {
    route: 'NONE',
    explicitUrls,
    sessionDocs,
    alsoNeedsExternalWeb,
  };
}

/**
 * Fetches deep readable content for a public URL via /api/proxy?action=read&url=...
 * Uses EdgeProxy L1 cache + in-flight deduplication, with a light direct r.jina.ai fallback for local dev.
 */
export async function fetchDeepUrlViaHub(url: string): Promise<DeepUrlDocument | null> {
  const cleanUrl = String(url || '').trim();
  if (!cleanUrl) return null;

  let domain = 'web';
  try {
    domain = new URL(cleanUrl).hostname.replace(/^www\./i, '');
  } catch {
    return null;
  }

  // 1. Primary: /api/proxy?action=read&url=...
  try {
    const res = await fetchHubEndpoint<ProxyReadApiResponse>(
      `/api/proxy?action=read&url=${encodeURIComponent(cleanUrl)}`,
      {
        method: 'GET',
        timeoutMs: 8000,
        ttlMs: DEEP_URL_L1_TTL_MS,
      }
    );

    if (res.ok && res.data && res.data.ok && res.data.content) {
      return {
        kind: 'url',
        id: `url_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        url: res.data.url || cleanUrl,
        domain: res.data.domain || domain,
        sourceType: res.data.sourceType || 'article',
        title: res.data.title || domain,
        content: res.data.content,
        wordCount: res.data.wordCount || res.data.content.split(/\s+/).filter(Boolean).length,
        readingTimeMin: res.data.readingTimeMin || 1,
        truncated: Boolean(res.data.truncated),
        via: res.data.via || 'jina',
        fetchedAt: res.data.fetchedAt || new Date().toISOString(),
      };
    }
  } catch {
    // Fall through to local fallback
  }

  // 2. Light direct fallback for local dev when Vercel /api/proxy is not running
  try {
    if (typeof globalThis.fetch === 'function') {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 5500) : null;
      try {
        const directRes = await globalThis.fetch(`https://r.jina.ai/${cleanUrl}`, {
          headers: { Accept: 'text/plain' },
          signal: controller ? controller.signal : undefined,
        });
        if (directRes.ok) {
          const raw = (await directRes.text()).trim();
          if (raw.length >= 80) {
            const clipped = raw.slice(0, 14000);
            const titleLine = clipped.match(/^Title:\s*(.+)$/m)?.[1]?.trim() || domain;
            const wc = clipped.split(/\s+/).filter(Boolean).length;
            return {
              kind: 'url',
              id: `url_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              url: cleanUrl,
              domain,
              sourceType: 'article',
              title: titleLine,
              content: clipped,
              wordCount: wc,
              readingTimeMin: Math.max(1, Math.ceil(wc / 220)),
              truncated: raw.length > 14000,
              via: 'direct-fallback',
              fetchedAt: new Date().toISOString(),
            };
          }
        }
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
  } catch {
    // Graceful null return
  }

  return null;
}

/**
 * Packages PDF / URL documents into a bounded [DEEP_READER_CONTEXT: ...] prompt block (<= maxTotalChars).
 */
export function buildDeepReaderPromptSlice(
  docs: SessionDocument[],
  userQuery: string,
  maxTotalChars: number = 15000
): DeepReaderContextSlice {
  const safeMax = Math.max(2000, Math.min(15000, maxTotalChars));
  if (!Array.isArray(docs) || docs.length === 0) {
    return { formattedContext: '', sources: [], includedPages: [] };
  }

  const sources: WebSource[] = [];
  const allIncludedPages: number[] = [];
  const ruleFooter =
    '\n[DEEP_READER_RULE: Trả lời bám sát chính xác nội dung tài liệu trên trong 1 bong bóng mạch lạc, ghi rõ số trang [Trang N] (với PDF) hoặc mục tương ứng (với URL). Nếu tài liệu không đề cập chi tiết người dùng hỏi, hãy nói rõ thay vì tự suy diễn/bịa.]';

  const bodyBudget = Math.max(1200, safeMax - ruleFooter.length - 120);
  const perDocBudget = Math.floor(bodyBudget / Math.min(docs.length, 2));
  const blocks: string[] = [];

  for (const item of docs.slice(0, 2)) {
    if (item.kind === 'pdf') {
      const pdfDoc = item.doc;
      if (pdfDoc.isLikelyScanned) {
        blocks.push(
          `[DEEP_READER_CONTEXT: source="PDF cục bộ (pdf.js)" | file="${pdfDoc.fileName}" | pages=${pdfDoc.totalPages} | status="LIKELY_SCANNED_IMAGE_PDF"]\nTài liệu PDF này gần như không có lớp chữ (dạng ảnh scan). Hãy thông báo ngắn gọn cho người dùng và gợi ý chụp màn hình trang cần hỏi rồi dán bằng Cmd + V để Vision Lab phân tích.`
        );
        continue;
      }

      const selected = selectRelevantPdfContext(
        pdfDoc,
        userQuery,
        Math.min(14000, perDocBudget)
      );
      allIncludedPages.push(...selected.includedPages);
      const pageListStr = selected.includedPages.join(', ');
      const truncNote = selected.truncated ? ' | truncated=true' : '';
      blocks.push(
        `[DEEP_READER_CONTEXT: source="PDF cục bộ (pdf.js)" | file="${pdfDoc.fileName}" | totalPages=${pdfDoc.totalPages} | includedPages="[${pageListStr}]"${truncNote}]\n${selected.formattedText}`
      );
    } else if (item.kind === 'url') {
      sources.push({
        title: item.title,
        url: item.url,
        domain: item.domain,
        source: item.domain,
        snippet: item.content.replace(/\s+/g, ' ').slice(0, 220),
      });

      const contentBudget = Math.max(600, perDocBudget - 220);
      const snippetBody =
        item.content.length > contentBudget
          ? `${item.content.slice(0, contentBudget - 3).trim()}...`
          : item.content;
      const truncNote = item.truncated || item.content.length > contentBudget ? ' | truncated=true' : '';
      blocks.push(
        `[DEEP_READER_CONTEXT: source="Trang web (${item.sourceType})" | title="${item.title.replace(/"/g, "'")}" | domain="${item.domain}" | words=${item.wordCount} | readMin=${item.readingTimeMin}${truncNote}]\n${snippetBody}`
      );
    }
  }

  let formattedContext = `${blocks.join('\n\n')}${ruleFooter}`.trim();
  if (formattedContext.length > safeMax) {
    const allowedBody = safeMax - ruleFooter.length - 4;
    formattedContext = `${blocks.join('\n\n').slice(0, Math.max(400, allowedBody)).trim()}...${ruleFooter}`;
  }

  return {
    formattedContext,
    sources,
    includedPages: Array.from(new Set(allIncludedPages)).sort((a, b) => a - b),
  };
}
