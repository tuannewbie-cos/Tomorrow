// services/arxivSemanticScholarService.ts — Tomorrow v4.39 (Day 43 — Phase 3 STEM Lab)
// Pure TypeScript (0 external npm packages, Node-testable) ArXiv + Semantic Scholar Academic RAG Core.
// Features:
// 1. AcademicPaper normalized schema & identifier extraction (arXiv ID, URL, DOI, Semantic Scholar URL/ID)
// 2. Vietnamese -> English academic term normalization (~50 STEM/CS terms) + optional ArXiv category hint
// 3. Pure TS ArXiv Atom XML parser (entity decoding, whitespace normalization, multi-author/category/DOI)
// 4. Semantic Scholar JSON normalizer + cross-source deduplication & multi-mode ranking
// 5. 0-token academic citation generator (BibTeX, APA 7th, IEEE)
// 6. Bounded RAM LRU cache (40 queries, 20-min TTL) via /api/proxy?action=paper

import { fetchHubEndpoint, fetchViaEdgeProxy } from './edgeProxyService';

// ============================================================================
// 1. TYPES & INTERFACES
// ============================================================================

export type AcademicPaperSource = 'arxiv' | 'semantic_scholar';
export type PaperSortMode = 'relevance' | 'recent' | 'citations';
export type PaperCitationStyle = 'bibtex' | 'apa' | 'ieee';

export interface PaperGraphLink {
  title: string;
  year?: number;
  citationCount?: number;
  paperId?: string;
}

export interface AcademicPaper {
  id: string; // Priority: "arxiv:1706.03762" | "doi:10..." | "s2:..."
  arxivId?: string; // e.g. "1706.03762" or "2303.08774v2"
  s2PaperId?: string;
  doi?: string;
  title: string;
  authors: string[]; // Up to 8 leading authors (remainder shown as et al.)
  year: number | null;
  publishedDate?: string; // YYYY-MM-DD
  venue?: string; // e.g. "NeurIPS", "ICML", "Nature", or ArXiv primaryCategory
  categories: string[]; // e.g. ["cs.CL", "cs.LG"]
  abstract: string;
  tldr?: string; // 1-sentence summary from Semantic Scholar (if available)
  citationCount?: number;
  influentialCitationCount?: number;
  absUrl?: string; // https://arxiv.org/abs/<id>
  pdfUrl?: string; // https://arxiv.org/pdf/<id>.pdf or openAccessPdf.url
  s2Url?: string; // https://www.semanticscholar.org/paper/<s2PaperId>
  sources: Array<'arxiv' | 'semantic_scholar'>;
  topReferences?: PaperGraphLink[];
  topCitations?: PaperGraphLink[];
}

export interface ExtractedAcademicIdentifiers {
  hasIdentifier: boolean;
  idKind?: 'arxiv' | 'doi' | 's2';
  primaryId?: string;
  arxivId?: string;
  baseArxivId?: string;
  doi?: string;
  s2PaperId?: string;
  absUrl?: string;
  pdfUrl?: string;
  s2Url?: string;
}

export interface NormalizedAcademicQuery {
  rawQuery: string;
  cleanedQuery: string;
  mappedQuery: string;
  wasTranslated: boolean;
  suggestedCategory?: string;
}

export interface PaperSearchOptions {
  limit?: number;
  sort?: PaperSortMode;
  category?: string;
  source?: 'hybrid' | 'arxiv' | 'semantic_scholar';
  timeoutMs?: number;
  bypassCache?: boolean;
}

export interface PaperSearchResponse {
  ok: boolean;
  query: string;
  mappedQuery: string;
  papers: AcademicPaper[];
  arxivStatus?: string;
  s2Status?: string;
  s2RateLimited?: boolean;
  fromCache?: boolean;
  error?: string;
}

export interface PaperDetailResponse {
  ok: boolean;
  id: string;
  paper?: AcademicPaper;
  arxivStatus?: string;
  s2Status?: string;
  s2RateLimited?: boolean;
  fromCache?: boolean;
  error?: string;
}

interface PaperProxyApiResponse {
  ok: boolean;
  mode?: 'search' | 'detail';
  query?: string;
  id?: string;
  arxivStatus?: string;
  s2Status?: string;
  total?: number;
  paper?: AcademicPaper;
  papers?: AcademicPaper[];
  error?: string;
  reason?: string;
}

// ============================================================================
// 2. STRING / XML HELPERS
// ============================================================================

const MAX_ABSTRACT_CHARS = 2200;
const MAX_AUTHORS = 8;

function collapseWhitespace(text: string): string {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

function foldVietnamese(text: string): string {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

export function decodeXmlEntities(str: string): string {
  if (!str) return '';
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

export function stripArxivVersion(arxivId: string): string {
  return String(arxivId || '')
    .trim()
    .replace(/^arxiv:\s*/i, '')
    .replace(/v\d+$/i, '');
}

function normalizeTitleTokens(title: string): string[] {
  const clean = String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return [];
  return clean.split(' ').filter((w) => w.length > 1);
}

export function computeTitleTokenSimilarity(titleA: string, titleB: string): number {
  const tokA = normalizeTitleTokens(titleA);
  const tokB = normalizeTitleTokens(titleB);
  if (tokA.length === 0 || tokB.length === 0) return 0;
  const setA = new Set(tokA);
  const setB = new Set(tokB);
  let overlap = 0;
  for (const t of setA) {
    if (setB.has(t)) overlap += 1;
  }
  return (2 * overlap) / (setA.size + setB.size);
}

// ============================================================================
// 3. IDENTIFIER EXTRACTION (ARXIV ID, ARXIV URL, SEMANTIC SCHOLAR, DOI)
// ============================================================================

const ARXIV_URL_REGEX =
  /https?:\/\/(?:export\.)?arxiv\.org\/(?:abs|pdf)\/([a-z-]+(?:\.[a-z-]+)?\/\d{7}(?:v\d+)?|\d{4}\.\d{4,5}(?:v\d+)?)(?:\.pdf)?/i;

const ARXIV_PREFIXED_REGEX =
  /\barxiv[\s:]+([a-z-]+(?:\.[a-z-]+)?\/\d{7}(?:v\d+)?|\d{4}\.\d{4,5}(?:v\d+)?)\b/i;

const ARXIV_OLD_STYLE_REGEX =
  /\b((?:hep-th|hep-ph|hep-ex|hep-lat|quant-ph|cond-mat|astro-ph|gr-qc|math-ph|nucl-th|nucl-ex|cs|math|physics|stat|q-bio|q-fin)(?:\.[A-Za-z-]+)?\/\d{7}(?:v\d+)?)\b/i;

const ARXIV_BARE_NEW_REGEX = /\b(\d{4}\.\d{4,5}(?:v\d+)?)\b/;

const S2_URL_REGEX =
  /https?:\/\/(?:www\.)?semanticscholar\.org\/paper\/(?:[^\s/?#]+\/)?([a-f0-9]{40})\b/i;

const DOI_REGEX = /\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)\b/i;

function cleanExtractedDoi(raw: string): string {
  return String(raw || '').trim().replace(/[),.;\]"']+$/g, '');
}

/**
 * Extracts arXiv ID (new & legacy), arXiv abs/pdf URL, Semantic Scholar paper URL/ID, and DOI.
 */
export function extractAcademicIdentifiers(text: string): ExtractedAcademicIdentifiers {
  const raw = String(text || '').trim();
  if (!raw) return { hasIdentifier: false };

  let arxivId: string | undefined;
  let doi: string | undefined;
  let s2PaperId: string | undefined;
  let s2Url: string | undefined;

  // 1. DOI extraction
  const doiMatch = raw.match(DOI_REGEX);
  if (doiMatch && doiMatch[1]) {
    const cleaned = cleanExtractedDoi(doiMatch[1]);
    if (/^10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+$/.test(cleaned)) {
      doi = cleaned;
      // ArXiv DOI (10.48550/arXiv.1706.03762)
      const arxivDoiMatch = cleaned.match(/^10\.48550\/arxiv\.(\d{4}\.\d{4,5}(?:v\d+)?)$/i);
      if (arxivDoiMatch && arxivDoiMatch[1]) {
        arxivId = arxivDoiMatch[1];
      }
    }
  }

  // 2. ArXiv URL (abs or pdf)
  const arxivUrlMatch = raw.match(ARXIV_URL_REGEX);
  if (arxivUrlMatch && arxivUrlMatch[1]) {
    arxivId = arxivUrlMatch[1].replace(/\.pdf$/i, '');
  }

  // 3. Prefixed arXiv ID ("arXiv:1706.03762", "arxiv 2303.08774v2")
  if (!arxivId) {
    const prefixed = raw.match(ARXIV_PREFIXED_REGEX);
    if (prefixed && prefixed[1]) {
      arxivId = prefixed[1];
    }
  }

  // 4. Legacy arXiv ID ("hep-th/9901001")
  if (!arxivId) {
    const oldStyle = raw.match(ARXIV_OLD_STYLE_REGEX);
    if (oldStyle && oldStyle[1]) {
      arxivId = oldStyle[1];
    }
  }

  // 5. Bare new-style arXiv ID when input looks like an ID or paper command/reference
  if (!arxivId) {
    const bareMatch = raw.match(ARXIV_BARE_NEW_REGEX);
    if (bareMatch && bareMatch[1]) {
      const candidate = bareMatch[1];
      const yy = Number(candidate.slice(0, 2));
      const mm = Number(candidate.slice(2, 4));
      const validYearMonth = (yy >= 7 && yy <= 35) && mm >= 1 && mm <= 12;
      const hasPaperContext =
        /^\s*\d{4}\.\d{4,5}(?:v\d+)?\s*$/i.test(raw) ||
        /\b(?:paper|arxiv|cite|bibtex|apa|ieee|s2|scholar|bai\s*bao|bài\s*báo|tom\s*tat|tóm\s*tắt|giai\s*thich|giải\s*thích|nghien\s*cuu|nghiên\s*cứu)\b/i.test(
          raw
        );
      if (validYearMonth && hasPaperContext) {
        arxivId = candidate;
      }
    }
  }

  // 6. Semantic Scholar URL or standalone 40-hex S2 paper ID
  const s2UrlMatch = raw.match(S2_URL_REGEX);
  if (s2UrlMatch && s2UrlMatch[1]) {
    s2PaperId = s2UrlMatch[1].toLowerCase();
    s2Url = `https://www.semanticscholar.org/paper/${s2PaperId}`;
  } else if (/^\s*(?:s2:)?([a-f0-9]{40})\s*$/i.test(raw)) {
    const m = raw.match(/([a-f0-9]{40})/i);
    if (m && m[1]) {
      s2PaperId = m[1].toLowerCase();
      s2Url = `https://www.semanticscholar.org/paper/${s2PaperId}`;
    }
  }

  const baseArxivId = arxivId ? stripArxivVersion(arxivId) : undefined;
  const absUrl = arxivId ? `https://arxiv.org/abs/${arxivId}` : undefined;
  const pdfUrl = arxivId ? `https://arxiv.org/pdf/${arxivId}.pdf` : undefined;

  let idKind: 'arxiv' | 'doi' | 's2' | undefined;
  let primaryId: string | undefined;

  if (arxivId) {
    idKind = 'arxiv';
    primaryId = arxivId;
  } else if (doi) {
    idKind = 'doi';
    primaryId = `DOI:${doi}`;
  } else if (s2PaperId) {
    idKind = 's2';
    primaryId = s2PaperId;
  }

  return {
    hasIdentifier: Boolean(primaryId),
    ...(idKind ? { idKind } : {}),
    ...(primaryId ? { primaryId } : {}),
    ...(arxivId ? { arxivId } : {}),
    ...(baseArxivId ? { baseArxivId } : {}),
    ...(doi ? { doi } : {}),
    ...(s2PaperId ? { s2PaperId } : {}),
    ...(absUrl ? { absUrl } : {}),
    ...(pdfUrl ? { pdfUrl } : {}),
    ...(s2Url ? { s2Url } : {}),
  };
}

// ============================================================================
// 4. VIETNAMESE -> ENGLISH ACADEMIC TERM DICTIONARY (~50 STEM/CS PHRASES)
// ============================================================================

const VI_EN_ACADEMIC_DICT: ReadonlyArray<{ vi: string; en: string; cat?: string }> = [
  { vi: 'tim kiem tang cuong truy hoi', en: 'retrieval augmented generation', cat: 'cs.CL' },
  { vi: 'tinh chinh tham so hieu qua', en: 'parameter efficient fine tuning LoRA', cat: 'cs.LG' },
  { vi: 'mo hinh ngon ngu lon', en: 'large language model', cat: 'cs.CL' },
  { vi: 'mang no-ron tich chap', en: 'convolutional neural network', cat: 'cs.CV' },
  { vi: 'mang noron tich chap', en: 'convolutional neural network', cat: 'cs.CV' },
  { vi: 'mang no ron tich chap', en: 'convolutional neural network', cat: 'cs.CV' },
  { vi: 'mang doi khang sinh', en: 'generative adversarial network', cat: 'cs.LG' },
  { vi: 'mang no-ron do thi', en: 'graph neural network', cat: 'cs.LG' },
  { vi: 'mang no ron do thi', en: 'graph neural network', cat: 'cs.LG' },
  { vi: 'mang no-ron hoi quy', en: 'recurrent neural network', cat: 'cs.LG' },
  { vi: 'mang no ron nhan tao', en: 'artificial neural network', cat: 'cs.LG' },
  { vi: 'mang no-ron nhan tao', en: 'artificial neural network', cat: 'cs.LG' },
  { vi: 'co che chu y', en: 'attention mechanism', cat: 'cs.CL' },
  { vi: 'tu chu y', en: 'self-attention', cat: 'cs.CL' },
  { vi: 'mo hinh khuech tan', en: 'diffusion model', cat: 'cs.CV' },
  { vi: 'hoc tang cuong tu phan hoi con nguoi', en: 'reinforcement learning from human feedback RLHF', cat: 'cs.LG' },
  { vi: 'hoc tang cuong', en: 'reinforcement learning', cat: 'cs.LG' },
  { vi: 'hoc lien ket', en: 'federated learning', cat: 'cs.LG' },
  { vi: 'hoc tu giam sat', en: 'self-supervised learning', cat: 'cs.LG' },
  { vi: 'hoc chuyen giao', en: 'transfer learning', cat: 'cs.LG' },
  { vi: 'hoc sau', en: 'deep learning', cat: 'cs.LG' },
  { vi: 'hoc may', en: 'machine learning', cat: 'cs.LG' },
  { vi: 'tri tue nhan tao', en: 'artificial intelligence', cat: 'cs.AI' },
  { vi: 'xu ly ngon ngu tu nhien', en: 'natural language processing', cat: 'cs.CL' },
  { vi: 'thi giac may tinh', en: 'computer vision', cat: 'cs.CV' },
  { vi: 'nhan dang vat the', en: 'object detection', cat: 'cs.CV' },
  { vi: 'phan doan ngu nghia', en: 'semantic segmentation', cat: 'cs.CV' },
  { vi: 'chung cat tri thuc', en: 'knowledge distillation', cat: 'cs.LG' },
  { vi: 'luong tu hoa mo hinh', en: 'model quantization', cat: 'cs.LG' },
  { vi: 'giai ma suy doan', en: 'speculative decoding', cat: 'cs.CL' },
  { vi: 'mo hinh khong gian trang thai', en: 'state space model mamba', cat: 'cs.LG' },
  { vi: 'chuoi suy luan', en: 'chain of thought reasoning', cat: 'cs.CL' },
  { vi: 'toi uu hoa loi', en: 'convex optimization', cat: 'math.OC' },
  { vi: 'toi uu hoa ngau nhien', en: 'stochastic optimization', cat: 'math.OC' },
  { vi: 'lan truyen nguoc', en: 'backpropagation', cat: 'cs.LG' },
  { vi: 'ha gradient ngau nhien', en: 'stochastic gradient descent', cat: 'cs.LG' },
  { vi: 'mat ma hau luong tu', en: 'post-quantum cryptography', cat: 'cs.CR' },
  { vi: 'sua loi luong tu', en: 'quantum error correction', cat: 'quant-ph' },
  { vi: 'vuong viu luong tu', en: 'quantum entanglement', cat: 'quant-ph' },
  { vi: 'may tinh luong tu', en: 'quantum computing', cat: 'quant-ph' },
  { vi: 'tinh toan luong tu', en: 'quantum computing', cat: 'quant-ph' },
  { vi: 'luong tu', en: 'quantum computing', cat: 'quant-ph' },
  { vi: 'sieu dan nhiet do cao', en: 'high temperature superconductivity', cat: 'cond-mat' },
  { vi: 'sieu dan', en: 'superconductivity', cat: 'cond-mat' },
  { vi: 'song hap dan', en: 'gravitational waves', cat: 'gr-qc' },
  { vi: 'lo den', en: 'black hole', cat: 'gr-qc' },
  { vi: 'vat chat toi', en: 'dark matter', cat: 'astro-ph' },
  { vi: 'nang luong toi', en: 'dark energy', cat: 'astro-ph' },
  { vi: 'he thong phan tan', en: 'distributed systems', cat: 'cs.DC' },
  { vi: 'kien truc may tinh', en: 'computer architecture', cat: 'cs.AR' },
  { vi: 'ly thuyet do thi', en: 'graph theory', cat: 'math.CO' },
  { vi: 'ly thuyet so', en: 'number theory', cat: 'math.NT' },
  { vi: 'phuong trinh vi phan', en: 'differential equations', cat: 'math.AP' },
  { vi: 'tai chinh dinh luong', en: 'quantitative finance', cat: 'q-fin' },
];

const VI_FILLER_PHRASES = [
  /^(?:hay\s+|giup\s+(?:minh|toi|em|t)\s+|cho\s+(?:minh|toi|em|t)\s+|lam\s+on\s+)?/i,
  /\b(?:tim\s+kiem|tim|tra\s+cuu|tra|tom\s+tat|giai\s+thich|phan\s+tich|review|doc|xem|cho\s+xin|lay)\b/gi,
  /\b(?:cac\s+|nhung\s+|mot\s+so\s+)?(?:paper|bai\s+bao\s+khoa\s+hoc|bai\s+bao|nghien\s+cuu|cong\s+trinh|tai\s+lieu)\b/gi,
  /\b(?:moi\s+nhat|gan\s+day|noi\s+tieng|kinh\s+dien|hay\s+nhat|hang\s+dau)\b/gi,
  /\b(?:tren\s+arxiv|o\s+arxiv|arxiv|tren\s+semantic\s+scholar|semantic\s+scholar|scholar)\b/gi,
  /\b(?:trich\s+dan|bibtex|apa|ieee|cua|ve|chu\s+de|lien\s+quan\s+den|chi\s+tiet|sau|ky|co\s+che|kien\s+truc|cong\s+thuc|toan\s+hoc|uu\s+nhuoc\s+diem|han\s+che|dong\s+gop)\b/gi,
];

/**
 * Normalizes a Vietnamese or English academic search query into clean English search terms.
 * Suggests an optional ArXiv category hint without forcing strict filtering unless user asks.
 */
export function normalizeAcademicQuery(rawQuery: string): NormalizedAcademicQuery {
  const raw = collapseWhitespace(rawQuery);
  if (!raw) {
    return { rawQuery: '', cleanedQuery: '', mappedQuery: '', wasTranslated: false };
  }

  let folded = foldVietnamese(raw);
  // Strip explicit slash command prefixes if still present
  folded = folded.replace(/^\/(?:arxiv|paper|s2|scholar|cite)\b\s*/i, '').trim();

  let suggestedCategory: string | undefined;
  let wasTranslated = false;

  // Apply longest-first phrase dictionary replacements
  const sortedDict = [...VI_EN_ACADEMIC_DICT].sort((a, b) => b.vi.length - a.vi.length);
  let working = folded;
  for (const entry of sortedDict) {
    const escaped = entry.vi.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(`(^|\\b)${escaped}(\\b|$)`, 'gi');
    if (rx.test(working)) {
      working = working.replace(rx, `$1${entry.en}$2`);
      wasTranslated = true;
      if (!suggestedCategory && entry.cat) {
        suggestedCategory = entry.cat;
      }
    }
  }

  // Strip Vietnamese conversational filler words while keeping technical keywords
  let cleaned = working;
  for (const rx of VI_FILLER_PHRASES) {
    cleaned = cleaned.replace(rx, ' ');
  }
  cleaned = cleaned
    .replace(/\b(?:di|nhe|nha|voi|giup|ho|minh|toi|em|nay|kia|do|nay|la|gi|the|nao|sao|bang|tieng|viet|anh)\b/gi, ' ')
    .replace(/[?!,;]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Fallback to non-empty cleaned string from original if stripping removed too much
  if (!cleaned || cleaned.length < 2) {
    cleaned = raw
      .replace(/^\/(?:arxiv|paper|s2|scholar|cite)\b\s*/i, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Detect category hint for English queries too
  if (!suggestedCategory) {
    const lower = cleaned.toLowerCase();
    if (/\b(transformer|attention|llm|language model|rag|nlp|prompt|bert|gpt|lora)\b/.test(lower)) {
      suggestedCategory = 'cs.CL';
    } else if (/\b(diffusion|vision|vit|yolo|resnet|cnn|segmentation|image)\b/.test(lower)) {
      suggestedCategory = 'cs.CV';
    } else if (/\b(reinforcement|neural|deep learning|optimizer|sgd|adam|gan|gnn)\b/.test(lower)) {
      suggestedCategory = 'cs.LG';
    } else if (/\b(quantum|superconduct|black hole|gravitational|relativity|boson|fermion)\b/.test(lower)) {
      suggestedCategory = 'physics';
    } else if (/\b(theorem|manifold|topology|convex|prime|algebra|differential equation)\b/.test(lower)) {
      suggestedCategory = 'math';
    }
  }

  return {
    rawQuery: raw,
    cleanedQuery: cleaned,
    mappedQuery: cleaned,
    wasTranslated,
    ...(suggestedCategory ? { suggestedCategory } : {}),
  };
}

// ============================================================================
// 5. PURE TS ARXIV ATOM XML PARSER & SEMANTIC SCHOLAR NORMALIZER
// ============================================================================

/**
 * Pure TypeScript parser for ArXiv Atom XML feeds (<entry> elements). Zero external DOM libraries.
 */
export function parseArxivAtomXml(xmlText: string): AcademicPaper[] {
  if (!xmlText || typeof xmlText !== 'string') return [];
  const entries = xmlText.match(/<entry\b[^>]*>[\s\S]*?<\/entry>/gi) || [];
  const papers: AcademicPaper[] = [];

  for (const entry of entries) {
    const idMatch = entry.match(/<id>([\s\S]*?)<\/id>/i);
    const rawIdUrl = idMatch ? collapseWhitespace(decodeXmlEntities(idMatch[1])) : '';
    const extracted = extractAcademicIdentifiers(rawIdUrl);
    const arxivId = extracted.arxivId;
    if (!arxivId) continue;

    const baseId = stripArxivVersion(arxivId);

    const titleMatch = entry.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? collapseWhitespace(decodeXmlEntities(titleMatch[1])) : '';
    if (!title || /^error$/i.test(title)) continue;

    const summaryMatch = entry.match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/i);
    const abstract = summaryMatch
      ? collapseWhitespace(decodeXmlEntities(summaryMatch[1])).slice(0, MAX_ABSTRACT_CHARS)
      : '';

    const publishedMatch = entry.match(/<published>([\s\S]*?)<\/published>/i);
    const publishedRaw = publishedMatch ? collapseWhitespace(publishedMatch[1]) : '';
    const publishedDate = /^\d{4}-\d{2}-\d{2}/.test(publishedRaw) ? publishedRaw.slice(0, 10) : undefined;
    const yearNum = publishedDate ? Number(publishedDate.slice(0, 4)) : NaN;
    const year = Number.isFinite(yearNum) ? yearNum : null;

    const authorBlocks = entry.match(/<author>[\s\S]*?<\/author>/gi) || [];
    const authors: string[] = [];
    for (const block of authorBlocks) {
      const nameMatch = block.match(/<name>([\s\S]*?)<\/name>/i);
      if (nameMatch) {
        const name = collapseWhitespace(decodeXmlEntities(nameMatch[1]));
        if (name && authors.length < MAX_AUTHORS) {
          authors.push(name);
        }
      }
    }

    const categories: string[] = [];
    const primaryCat = entry.match(/<arxiv:primary_category\b[^>]*\bterm=["']([^"']+)["']/i);
    if (primaryCat && primaryCat[1]) {
      categories.push(primaryCat[1].trim());
    }
    const catRx = /<category\b[^>]*\bterm=["']([^"']+)["']/gi;
    let catMatch: RegExpExecArray | null;
    while ((catMatch = catRx.exec(entry)) !== null) {
      const term = (catMatch[1] || '').trim();
      if (term && !categories.includes(term) && categories.length < 6) {
        categories.push(term);
      }
    }

    const doiMatch = entry.match(/<arxiv:doi\b[^>]*>([\s\S]*?)<\/arxiv:doi>/i);
    const rawDoi = doiMatch ? cleanExtractedDoi(decodeXmlEntities(doiMatch[1])) : '';
    const doi = /^10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+$/.test(rawDoi) ? rawDoi : undefined;

    const journalMatch = entry.match(/<arxiv:journal_ref\b[^>]*>([\s\S]*?)<\/arxiv:journal_ref>/i);
    const journalRef = journalMatch ? collapseWhitespace(decodeXmlEntities(journalMatch[1])).slice(0, 80) : '';

    papers.push({
      id: `arxiv:${baseId}`,
      arxivId,
      ...(doi ? { doi } : {}),
      title,
      authors,
      year,
      ...(publishedDate ? { publishedDate } : {}),
      venue: journalRef || categories[0] || 'arXiv',
      categories,
      abstract,
      absUrl: `https://arxiv.org/abs/${arxivId}`,
      pdfUrl: `https://arxiv.org/pdf/${arxivId}.pdf`,
      sources: ['arxiv'],
    });
  }

  return papers;
}

/**
 * Normalizes a Semantic Scholar Graph API JSON record into AcademicPaper.
 */
export function normalizeS2Paper(raw: Record<string, unknown> | null | undefined): AcademicPaper | null {
  if (!raw || typeof raw !== 'object') return null;
  const title = typeof raw.title === 'string' ? collapseWhitespace(raw.title) : '';
  if (!title) return null;

  const ext = (raw.externalIds && typeof raw.externalIds === 'object'
    ? (raw.externalIds as Record<string, unknown>)
    : {}) as Record<string, unknown>;

  const rawArxivStr = typeof ext.ArXiv === 'string' ? ext.ArXiv.trim() : '';
  const extractedArxiv = rawArxivStr ? extractAcademicIdentifiers(`arXiv:${rawArxivStr}`).arxivId : undefined;
  const baseArxiv = extractedArxiv ? stripArxivVersion(extractedArxiv) : undefined;

  const rawDoiStr = typeof ext.DOI === 'string' ? cleanExtractedDoi(ext.DOI) : '';
  const doi = /^10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+$/.test(rawDoiStr) ? rawDoiStr : undefined;

  const s2PaperId = typeof raw.paperId === 'string' && raw.paperId.trim() ? raw.paperId.trim() : undefined;

  let id = '';
  if (baseArxiv) id = `arxiv:${baseArxiv}`;
  else if (doi) id = `doi:${doi.toLowerCase()}`;
  else if (s2PaperId) id = `s2:${s2PaperId}`;
  else return null;

  const authors = Array.isArray(raw.authors)
    ? (raw.authors as Array<Record<string, unknown>>)
        .map((a) => (a && typeof a.name === 'string' ? collapseWhitespace(a.name) : ''))
        .filter(Boolean)
        .slice(0, MAX_AUTHORS)
    : [];

  const year = typeof raw.year === 'number' && Number.isFinite(raw.year) ? raw.year : null;
  const venue =
    typeof raw.venue === 'string' && raw.venue.trim()
      ? collapseWhitespace(raw.venue).slice(0, 80)
      : undefined;
  const abstract =
    typeof raw.abstract === 'string'
      ? collapseWhitespace(raw.abstract).slice(0, MAX_ABSTRACT_CHARS)
      : '';

  const tldrObj = raw.tldr && typeof raw.tldr === 'object' ? (raw.tldr as Record<string, unknown>) : null;
  const tldr =
    tldrObj && typeof tldrObj.text === 'string' && tldrObj.text.trim()
      ? collapseWhitespace(tldrObj.text).slice(0, 320)
      : typeof raw.tldr === 'string' && raw.tldr.trim()
      ? collapseWhitespace(raw.tldr).slice(0, 320)
      : undefined;

  const citationCount =
    typeof raw.citationCount === 'number' && Number.isFinite(raw.citationCount)
      ? raw.citationCount
      : undefined;
  const influentialCitationCount =
    typeof raw.influentialCitationCount === 'number' && Number.isFinite(raw.influentialCitationCount)
      ? raw.influentialCitationCount
      : undefined;

  const openAccessObj =
    raw.openAccessPdf && typeof raw.openAccessPdf === 'object'
      ? (raw.openAccessPdf as Record<string, unknown>)
      : null;
  const openAccessUrl =
    openAccessObj && typeof openAccessObj.url === 'string' && /^https:\/\//i.test(openAccessObj.url)
      ? openAccessObj.url.trim()
      : undefined;

  const absUrl = extractedArxiv ? `https://arxiv.org/abs/${extractedArxiv}` : undefined;
  const pdfUrl = extractedArxiv ? `https://arxiv.org/pdf/${extractedArxiv}.pdf` : openAccessUrl;
  const s2Url =
    typeof raw.url === 'string' && /^https:\/\//i.test(raw.url)
      ? raw.url.trim()
      : s2PaperId
      ? `https://www.semanticscholar.org/paper/${s2PaperId}`
      : undefined;

  const mapGraphLinks = (items: unknown): PaperGraphLink[] | undefined => {
    if (!Array.isArray(items)) return undefined;
    const list = (items as Array<Record<string, unknown>>)
      .filter((it) => it && typeof it.title === 'string' && it.title.trim())
      .map((it) => ({
        title: collapseWhitespace(String(it.title)).slice(0, 140),
        ...(typeof it.year === 'number' && Number.isFinite(it.year) ? { year: it.year } : {}),
        ...(typeof it.citationCount === 'number' && Number.isFinite(it.citationCount)
          ? { citationCount: it.citationCount }
          : {}),
        ...(typeof it.paperId === 'string' && it.paperId.trim() ? { paperId: it.paperId.trim() } : {}),
      }))
      .sort((a, b) => (b.citationCount || 0) - (a.citationCount || 0))
      .slice(0, 5);
    return list.length > 0 ? list : undefined;
  };

  const topReferences = mapGraphLinks(raw.references);
  const topCitations = mapGraphLinks(raw.citations);

  return {
    id,
    ...(extractedArxiv ? { arxivId: extractedArxiv } : {}),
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

// ============================================================================
// 6. CROSS-SOURCE DEDUPLICATION & RANKING
// ============================================================================

function areSamePaper(a: AcademicPaper, b: AcademicPaper): boolean {
  const baseA = a.arxivId ? stripArxivVersion(a.arxivId).toLowerCase() : '';
  const baseB = b.arxivId ? stripArxivVersion(b.arxivId).toLowerCase() : '';
  if (baseA && baseB && baseA === baseB) return true;

  const doiA = a.doi ? a.doi.toLowerCase() : '';
  const doiB = b.doi ? b.doi.toLowerCase() : '';
  if (doiA && doiB && doiA === doiB) return true;

  if (a.s2PaperId && b.s2PaperId && a.s2PaperId === b.s2PaperId) return true;

  return computeTitleTokenSimilarity(a.title, b.title) >= 0.88;
}

function mergePaperRecords(a: AcademicPaper, b: AcademicPaper): AcademicPaper {
  const arxivSide = a.sources.includes('arxiv') ? a : b.sources.includes('arxiv') ? b : a;
  const s2Side = a.sources.includes('semantic_scholar')
    ? a
    : b.sources.includes('semantic_scholar')
    ? b
    : b;

  const arxivId = arxivSide.arxivId || s2Side.arxivId;
  const baseArxiv = arxivId ? stripArxivVersion(arxivId) : undefined;
  const doi = arxivSide.doi || s2Side.doi;
  const s2PaperId = s2Side.s2PaperId || arxivSide.s2PaperId;
  const id = baseArxiv ? `arxiv:${baseArxiv}` : doi ? `doi:${doi.toLowerCase()}` : a.id;

  const abstract =
    (arxivSide.abstract || '').length >= (s2Side.abstract || '').length
      ? arxivSide.abstract || ''
      : s2Side.abstract || '';

  const sources = Array.from(
    new Set<AcademicPaperSource>([...a.sources, ...b.sources])
  );
  const categories = Array.from(new Set([...(arxivSide.categories || []), ...(s2Side.categories || [])])).slice(
    0,
    6
  );

  const venue =
    s2Side.venue && s2Side.venue.toLowerCase() !== 'arxiv'
      ? s2Side.venue
      : arxivSide.venue || s2Side.venue;

  return {
    id,
    ...(arxivId ? { arxivId } : {}),
    ...(s2PaperId ? { s2PaperId } : {}),
    ...(doi ? { doi } : {}),
    title: arxivSide.title || s2Side.title,
    authors: arxivSide.authors.length >= s2Side.authors.length ? arxivSide.authors : s2Side.authors,
    year: arxivSide.year ?? s2Side.year ?? null,
    ...(arxivSide.publishedDate || s2Side.publishedDate
      ? { publishedDate: arxivSide.publishedDate || s2Side.publishedDate }
      : {}),
    ...(venue ? { venue } : {}),
    categories,
    abstract: abstract.slice(0, MAX_ABSTRACT_CHARS),
    ...(s2Side.tldr || arxivSide.tldr ? { tldr: s2Side.tldr || arxivSide.tldr } : {}),
    ...(s2Side.citationCount !== undefined
      ? { citationCount: s2Side.citationCount }
      : arxivSide.citationCount !== undefined
      ? { citationCount: arxivSide.citationCount }
      : {}),
    ...(s2Side.influentialCitationCount !== undefined
      ? { influentialCitationCount: s2Side.influentialCitationCount }
      : arxivSide.influentialCitationCount !== undefined
      ? { influentialCitationCount: arxivSide.influentialCitationCount }
      : {}),
    ...(arxivSide.absUrl || s2Side.absUrl ? { absUrl: arxivSide.absUrl || s2Side.absUrl } : {}),
    ...(arxivSide.pdfUrl || s2Side.pdfUrl ? { pdfUrl: arxivSide.pdfUrl || s2Side.pdfUrl } : {}),
    ...(s2Side.s2Url || arxivSide.s2Url ? { s2Url: s2Side.s2Url || arxivSide.s2Url } : {}),
    sources,
    ...(s2Side.topReferences || arxivSide.topReferences
      ? { topReferences: s2Side.topReferences || arxivSide.topReferences }
      : {}),
    ...(s2Side.topCitations || arxivSide.topCitations
      ? { topCitations: s2Side.topCitations || arxivSide.topCitations }
      : {}),
  };
}

/**
 * Merges and deduplicates ArXiv + Semantic Scholar papers, then ranks by relevance, recency, or citations.
 */
export function mergeAndRankPapers(
  arxivPapers: AcademicPaper[],
  s2Papers: AcademicPaper[],
  options: {
    query?: string;
    sort?: PaperSortMode;
    limit?: number;
  } = {}
): AcademicPaper[] {
  const sort: PaperSortMode = options.sort || 'relevance';
  const limit = Math.max(1, Math.min(8, options.limit || 8));

  const merged: AcademicPaper[] = [];
  for (const p of arxivPapers || []) {
    if (!p || !p.title) continue;
    const dupIdx = merged.findIndex((existing) => areSamePaper(existing, p));
    if (dupIdx !== -1) {
      merged[dupIdx] = mergePaperRecords(merged[dupIdx], p);
    } else {
      merged.push({ ...p });
    }
  }

  for (const s2 of s2Papers || []) {
    if (!s2 || !s2.title) continue;
    const dupIdx = merged.findIndex((existing) => areSamePaper(existing, s2));
    if (dupIdx !== -1) {
      merged[dupIdx] = mergePaperRecords(merged[dupIdx], s2);
    } else {
      merged.push({ ...s2 });
    }
  }

  const qTokens = normalizeTitleTokens(options.query || '');

  const scoreRelevance = (p: AcademicPaper): number => {
    const hay = `${p.title} ${p.abstract.slice(0, 450)}`.toLowerCase();
    let keywordHits = 0;
    for (const tok of qTokens) {
      if (hay.includes(tok)) keywordHits += 1;
    }
    const kwScore = qTokens.length > 0 ? (keywordHits / qTokens.length) * 3.0 : 0;

    const titleSet = new Set(normalizeTitleTokens(p.title));
    let titleHits = 0;
    for (const tok of qTokens) {
      if (titleSet.has(tok)) titleHits += 1;
    }
    const titleScore = qTokens.length > 0 ? (titleHits / qTokens.length) * 2.5 : 0;

    const citationScore = Math.log10((p.citationCount || 0) + 1) * 0.45;
    const dualSourceBonus = p.sources.length >= 2 ? 0.35 : 0;
    return kwScore + titleScore + citationScore + dualSourceBonus;
  };

  merged.sort((a, b) => {
    if (sort === 'citations') {
      const cDiff = (b.citationCount || 0) - (a.citationCount || 0);
      if (cDiff !== 0) return cDiff;
      const infDiff = (b.influentialCitationCount || 0) - (a.influentialCitationCount || 0);
      if (infDiff !== 0) return infDiff;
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

  return merged.slice(0, limit);
}

// ============================================================================
// 7. 0-TOKEN ACADEMIC CITATION GENERATOR (BibTeX | APA 7th | IEEE)
// ============================================================================

function getSurname(fullName: string): string {
  const parts = collapseWhitespace(fullName).split(' ').filter(Boolean);
  if (parts.length === 0) return 'unknown';
  return parts[parts.length - 1];
}

function formatApaAuthor(fullName: string): string {
  const parts = collapseWhitespace(fullName).split(' ').filter(Boolean);
  if (parts.length === 0) return 'Unknown';
  if (parts.length === 1) return parts[0];
  const last = parts[parts.length - 1];
  const initials = parts
    .slice(0, -1)
    .map((p) => (p[0] ? `${p[0].toUpperCase()}.` : ''))
    .filter(Boolean)
    .join(' ');
  return `${last}, ${initials}`;
}

function formatIeeeAuthor(fullName: string): string {
  const parts = collapseWhitespace(fullName).split(' ').filter(Boolean);
  if (parts.length === 0) return 'Unknown';
  if (parts.length === 1) return parts[0];
  const last = parts[parts.length - 1];
  const initials = parts
    .slice(0, -1)
    .map((p) => (p[0] ? `${p[0].toUpperCase()}.` : ''))
    .filter(Boolean)
    .join(' ');
  return `${initials} ${last}`;
}

const BIBTEX_STOP_WORDS = new Set(['a', 'an', 'the', 'on', 'of', 'in', 'for', 'to', 'with', 'via', 'and', 'is', 'are']);

function buildBibtexKey(paper: AcademicPaper): string {
  const firstAuthor = paper.authors[0] ? getSurname(paper.authors[0]) : 'paper';
  const safeSurname = firstAuthor.toLowerCase().replace(/[^a-z0-9]/g, '') || 'paper';
  const yearPart = paper.year ? String(paper.year) : 'nd';
  const titleWords = normalizeTitleTokens(paper.title).filter((w) => !BIBTEX_STOP_WORDS.has(w));
  const titleSlug = (titleWords[0] || 'study').replace(/[^a-z0-9]/g, '');
  return `${safeSurname}${yearPart}${titleSlug}`;
}

/**
 * Generates deterministic 0-token academic citations in BibTeX, APA 7th, or IEEE style.
 */
export function formatPaperCitation(paper: AcademicPaper, style: PaperCitationStyle): string {
  const title = collapseWhitespace(paper.title || 'Untitled Paper');
  const yearStr = paper.year ? String(paper.year) : 'n.d.';
  const authors = Array.isArray(paper.authors) && paper.authors.length > 0 ? paper.authors : ['Unknown Author'];
  const canonicalUrl = paper.absUrl || (paper.doi ? `https://doi.org/${paper.doi}` : paper.s2Url || '');
  const baseArxiv = paper.arxivId ? stripArxivVersion(paper.arxivId) : undefined;
  const primaryClass = paper.categories?.[0];

  if (style === 'bibtex') {
    const key = buildBibtexKey(paper);
    const hasRealVenue = Boolean(paper.venue && !/^arxiv$/i.test(paper.venue) && !/^[a-z-]+\.[A-Za-z-]+$/.test(paper.venue));
    const entryType = hasRealVenue ? 'article' : 'misc';
    const bibAuthors = authors.join(' and ');
    const lines = [
      `@${entryType}{${key},`,
      `  title={${title}},`,
      `  author={${bibAuthors}},`,
      `  year={${yearStr}},`,
    ];
    if (hasRealVenue && paper.venue) {
      lines.push(`  journal={${paper.venue}},`);
    }
    if (baseArxiv) {
      lines.push(`  eprint={${baseArxiv}},`);
      lines.push(`  archivePrefix={arXiv},`);
      if (primaryClass) {
        lines.push(`  primaryClass={${primaryClass}},`);
      }
    }
    if (paper.doi) {
      lines.push(`  doi={${paper.doi}},`);
    }
    if (canonicalUrl) {
      lines.push(`  url={${canonicalUrl}}`);
    } else {
      // Remove trailing comma on last field
      lines[lines.length - 1] = lines[lines.length - 1].replace(/,$/, '');
    }
    lines.push('}');
    return lines.join('\n');
  }

  if (style === 'apa') {
    const formattedAuthors = authors.map(formatApaAuthor);
    let authorStr = '';
    if (formattedAuthors.length === 1) {
      authorStr = formattedAuthors[0];
    } else if (formattedAuthors.length <= 6) {
      authorStr = `${formattedAuthors.slice(0, -1).join(', ')}, & ${formattedAuthors[formattedAuthors.length - 1]}`;
    } else {
      authorStr = `${formattedAuthors.slice(0, 5).join(', ')}, ... ${formattedAuthors[formattedAuthors.length - 1]}`;
    }

    const venuePart =
      paper.venue && !/^arxiv$/i.test(paper.venue) && !/^[a-z-]+\.[A-Za-z-]+$/.test(paper.venue)
        ? `${paper.venue}.`
        : baseArxiv
        ? `arXiv preprint arXiv:${baseArxiv}.`
        : 'Preprint.';

    const linkPart = paper.doi ? `https://doi.org/${paper.doi}` : canonicalUrl;
    return `${authorStr} (${yearStr}). ${title}. ${venuePart}${linkPart ? ` ${linkPart}` : ''}`.trim();
  }

  // IEEE style
  const ieeeAuthors = authors.map(formatIeeeAuthor);
  let ieeeAuthorStr = '';
  if (ieeeAuthors.length === 1) {
    ieeeAuthorStr = ieeeAuthors[0];
  } else if (ieeeAuthors.length === 2) {
    ieeeAuthorStr = `${ieeeAuthors[0]} and ${ieeeAuthors[1]}`;
  } else if (ieeeAuthors.length <= 5) {
    ieeeAuthorStr = `${ieeeAuthors.slice(0, -1).join(', ')}, and ${ieeeAuthors[ieeeAuthors.length - 1]}`;
  } else {
    ieeeAuthorStr = `${ieeeAuthors[0]} et al.`;
  }

  const venuePart =
    paper.venue && !/^arxiv$/i.test(paper.venue) && !/^[a-z-]+\.[A-Za-z-]+$/.test(paper.venue)
      ? paper.venue
      : baseArxiv
      ? `arXiv:${baseArxiv}`
      : 'Preprint';

  const suffixParts: string[] = [];
  if (paper.doi) suffixParts.push(`doi: ${paper.doi}`);
  else if (baseArxiv && !venuePart.includes(baseArxiv)) suffixParts.push(`arXiv:${baseArxiv}`);

  return `${ieeeAuthorStr}, "${title}," ${venuePart}, ${yearStr}${
    suffixParts.length > 0 ? `, ${suffixParts.join(', ')}` : ''
  }.`;
}

// ============================================================================
// 8. RAM-ONLY LRU CACHE (40 QUERIES, 20-MIN TTL) & HUB PROXY CLIENTS
// ============================================================================

const MAX_PAPER_CACHE_ENTRIES = 40;
const PAPER_CACHE_TTL_MS = 20 * 60 * 1000;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const searchCache = new Map<string, CacheEntry<PaperSearchResponse>>();
const paperByIdCache = new Map<string, CacheEntry<AcademicPaper>>();

function lruGet<T>(map: Map<string, CacheEntry<T>>, key: string): T | null {
  const entry = map.get(key);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAt) {
    map.delete(key);
    return null;
  }
  map.delete(key);
  map.set(key, entry);
  return entry.value;
}

function lruSet<T>(map: Map<string, CacheEntry<T>>, key: string, value: T): void {
  if (map.has(key)) {
    map.delete(key);
  } else if (map.size >= MAX_PAPER_CACHE_ENTRIES) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, {
    value,
    expiresAt: Date.now() + PAPER_CACHE_TTL_MS,
  });
}

export function cacheAcademicPaper(paper: AcademicPaper): void {
  if (!paper || !paper.id) return;
  lruSet(paperByIdCache, paper.id.toLowerCase(), paper);
  if (paper.arxivId) {
    lruSet(paperByIdCache, `arxiv:${stripArxivVersion(paper.arxivId).toLowerCase()}`, paper);
    lruSet(paperByIdCache, paper.arxivId.toLowerCase(), paper);
  }
  if (paper.doi) {
    lruSet(paperByIdCache, `doi:${paper.doi.toLowerCase()}`, paper);
  }
  if (paper.s2PaperId) {
    lruSet(paperByIdCache, `s2:${paper.s2PaperId.toLowerCase()}`, paper);
  }
}

export function getCachedAcademicPaper(idOrArxiv: string): AcademicPaper | null {
  const k = String(idOrArxiv || '').trim().toLowerCase();
  if (!k) return null;
  return (
    lruGet(paperByIdCache, k) ||
    lruGet(paperByIdCache, `arxiv:${stripArxivVersion(k)}`) ||
    lruGet(paperByIdCache, `doi:${k}`) ||
    lruGet(paperByIdCache, `s2:${k}`)
  );
}

export function clearAcademicPaperCache(): void {
  searchCache.clear();
  paperByIdCache.clear();
}

export function getAcademicPaperCacheStats(): { searchEntries: number; paperEntries: number } {
  return {
    searchEntries: searchCache.size,
    paperEntries: paperByIdCache.size,
  };
}

/**
 * Searches ArXiv + Semantic Scholar via /api/proxy?action=paper&mode=search (with RAM LRU Cache).
 */
export async function searchAcademicPapers(
  rawQuery: string,
  options: PaperSearchOptions = {}
): Promise<PaperSearchResponse> {
  const norm = normalizeAcademicQuery(rawQuery);
  const queryToUse = norm.mappedQuery || norm.rawQuery;
  if (!queryToUse) {
    return {
      ok: false,
      query: rawQuery,
      mappedQuery: '',
      papers: [],
      error: 'Từ khóa tìm kiếm bài báo đang trống.',
    };
  }

  const limit = Math.max(1, Math.min(8, options.limit || 5));
  const sort: PaperSortMode = options.sort || 'relevance';
  const category = (options.category || '').trim();
  const source = options.source || 'hybrid';
  const timeoutMs = options.timeoutMs ?? 6500;

  const cacheKey = `search:${queryToUse.toLowerCase()}|l=${limit}|s=${sort}|c=${category.toLowerCase()}|src=${source}`;
  if (!options.bypassCache) {
    const hit = lruGet(searchCache, cacheKey);
    if (hit) {
      return { ...hit, fromCache: true };
    }
  }

  const params = new URLSearchParams();
  params.set('action', 'paper');
  params.set('mode', 'search');
  params.set('q', queryToUse);
  params.set('limit', String(limit));
  params.set('sort', sort);
  if (category) params.set('category', category);
  if (source !== 'hybrid') params.set('source', source);

  const hubRes = await fetchHubEndpoint<PaperProxyApiResponse>(`/api/proxy?${params.toString()}`, {
    method: 'GET',
    timeoutMs,
    ttlMs: PAPER_CACHE_TTL_MS,
    bypassCache: options.bypassCache,
    namespace: 'science',
  });

  if (hubRes.ok && hubRes.data && hubRes.data.ok && Array.isArray(hubRes.data.papers)) {
    const papers = hubRes.data.papers;
    for (const p of papers) cacheAcademicPaper(p);

    const out: PaperSearchResponse = {
      ok: true,
      query: rawQuery,
      mappedQuery: queryToUse,
      papers,
      arxivStatus: hubRes.data.arxivStatus,
      s2Status: hubRes.data.s2Status,
      s2RateLimited: hubRes.data.s2Status === 'rate_limited',
      fromCache: hubRes.fromL1Cache,
    };
    lruSet(searchCache, cacheKey, out);
    return out;
  }

  // Graceful fallback via generic proxy to ArXiv Atom XML directly if action=paper is unavailable
  try {
    const arxivSort = sort === 'recent' ? 'submittedDate' : 'relevance';
    const arxivUrl = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(
      queryToUse
    )}&start=0&max_results=${limit}&sortBy=${arxivSort}&sortOrder=descending`;
    const proxyRes = await fetchViaEdgeProxy<string>(arxivUrl, {
      profile: 'SCIENCE_STATIC',
      category: 'science',
      format: 'text',
      timeoutMs: 4500,
    });
    if (proxyRes.ok && typeof proxyRes.data === 'string') {
      const parsed = parseArxivAtomXml(proxyRes.data).slice(0, limit);
      for (const p of parsed) cacheAcademicPaper(p);
      const out: PaperSearchResponse = {
        ok: true,
        query: rawQuery,
        mappedQuery: queryToUse,
        papers: parsed,
        arxivStatus: 'ok',
        s2Status: 'rate_limited',
        s2RateLimited: true,
        fromCache: proxyRes.fromL1Cache,
      };
      lruSet(searchCache, cacheKey, out);
      return out;
    }
  } catch {
    // Ignore fallback failure
  }

  return {
    ok: false,
    query: rawQuery,
    mappedQuery: queryToUse,
    papers: [],
    error: hubRes.data?.reason || hubRes.error || 'Không thể kết nối ArXiv / Semantic Scholar lúc này.',
  };
}

/**
 * Fetches rich detail (abstract + S2 citations/references) for a single ArXiv ID, DOI, or S2 Paper ID.
 */
export async function fetchAcademicPaperDetail(
  idOrUrl: string,
  options: { timeoutMs?: number; bypassCache?: boolean } = {}
): Promise<PaperDetailResponse> {
  const extracted = extractAcademicIdentifiers(idOrUrl);
  const lookupId = extracted.primaryId || collapseWhitespace(idOrUrl);
  if (!lookupId) {
    return { ok: false, id: idOrUrl, error: 'Thiếu mã ArXiv ID, DOI hoặc Semantic Scholar ID.' };
  }

  if (!options.bypassCache) {
    const cached = getCachedAcademicPaper(lookupId);
    if (cached && cached.abstract && (cached.topReferences || cached.sources.includes('semantic_scholar'))) {
      return {
        ok: true,
        id: lookupId,
        paper: cached,
        fromCache: true,
      };
    }
  }

  const params = new URLSearchParams();
  params.set('action', 'paper');
  params.set('mode', 'detail');
  params.set('id', lookupId);

  const hubRes = await fetchHubEndpoint<PaperProxyApiResponse>(`/api/proxy?${params.toString()}`, {
    method: 'GET',
    timeoutMs: options.timeoutMs ?? 6500,
    ttlMs: PAPER_CACHE_TTL_MS,
    bypassCache: options.bypassCache,
    namespace: 'science',
  });

  if (hubRes.ok && hubRes.data && hubRes.data.ok && hubRes.data.paper) {
    const paper = hubRes.data.paper;
    cacheAcademicPaper(paper);
    return {
      ok: true,
      id: lookupId,
      paper,
      arxivStatus: hubRes.data.arxivStatus,
      s2Status: hubRes.data.s2Status,
      s2RateLimited: hubRes.data.s2Status === 'rate_limited',
      fromCache: hubRes.fromL1Cache,
    };
  }

  // Fallback to direct ArXiv XML via edge proxy if we have an ArXiv ID
  if (extracted.arxivId) {
    try {
      const arxivUrl = `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(extracted.arxivId)}`;
      const proxyRes = await fetchViaEdgeProxy<string>(arxivUrl, {
        profile: 'SCIENCE_STATIC',
        category: 'science',
        format: 'text',
        timeoutMs: 4500,
      });
      if (proxyRes.ok && typeof proxyRes.data === 'string') {
        const parsed = parseArxivAtomXml(proxyRes.data)[0];
        if (parsed) {
          cacheAcademicPaper(parsed);
          return {
            ok: true,
            id: lookupId,
            paper: parsed,
            arxivStatus: 'ok',
            s2Status: 'rate_limited',
            s2RateLimited: true,
            fromCache: proxyRes.fromL1Cache,
          };
        }
      }
    } catch {
      // Ignore
    }
  }

  return {
    ok: false,
    id: lookupId,
    error: hubRes.data?.reason || hubRes.error || 'Không tìm thấy bài báo khoa học theo mã đã nhập.',
  };
}
