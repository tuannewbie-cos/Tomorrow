// services/paperRagRouter.ts — Tomorrow v4.39 (Day 43 — Phase 3 STEM Lab)
// Deterministic (< 2ms, 0-token) ArXiv & Semantic Scholar Academic Paper RAG Router.
// Enforces Zero-Collision Guard against Companion/Empathy/STOP/PING, Finance (Days 22–28),
// Physics/Plotter (Days 33–34), Chemistry/Molecule (Days 35–36), Biology PubMed/NCBI/DNA (Day 37),
// Electronics/Pinout (Days 38–39), Live Code / Algorithm Lab / GitHub Repo (Days 40–42), and normal web URLs (Day 20).

import {
  extractAcademicIdentifiers,
  formatPaperCitation,
  normalizeAcademicQuery,
  type AcademicPaper,
  type ExtractedAcademicIdentifiers,
  type PaperSortMode,
} from './arxivSemanticScholarService';
import { isCasualEmotionalChitChat } from './personaRouter';

// ============================================================================
// 1. COMPACT METADATA & ROUTER TYPES (STRICTLY <= 1400 BYTES IN CHAT_SESSIONS_V2)
// ============================================================================

export type PaperRagExplainMode = 'overview' | 'deep_math_method' | 'compare' | 'cite_only';
export type PaperRagSourcePreference = 'hybrid' | 'arxiv' | 'semantic_scholar';

export interface PaperRagCompactItem {
  id: string;
  arxivId?: string;
  doi?: string;
  title: string; // Truncated <= 120 chars
  authors: string[]; // Up to 4 leading authors
  year: number | null;
  venue?: string; // <= 36 chars
  citationCount?: number;
  tldr?: string; // <= 180 chars
  absUrl?: string;
  pdfUrl?: string;
  s2Url?: string;
}

export interface PaperRagCompactMeta {
  mode: 'search' | 'detail' | 'cite_only';
  query: string;
  mappedQuery?: string;
  explainMode?: PaperRagExplainMode;
  s2RateLimited?: boolean;
  papers: PaperRagCompactItem[];
}

export interface PaperRagRouterContext {
  personaMode?: string;
  psychState?: string;
  intentMode?: string;
  hasQuantMatch?: boolean;
  hasFinancialMatch?: boolean;
  hasBudgetMatch?: boolean;
  hasRedTeamMatch?: boolean;
  hasPhysicsMatch?: boolean;
  hasPlotMatch?: boolean;
  hasChemistryCalcMatch?: boolean;
  hasMoleculeViewMatch?: boolean;
  hasBiologyMatch?: boolean;
  hasElectronicsMatch?: boolean;
  hasMcuMatch?: boolean;
  hasLiveCodeMatch?: boolean;
  hasAlgoLabMatch?: boolean;
  hasRepoMatch?: boolean;
}

export interface PaperRagRouteResult {
  matched: true;
  trigger: 'command' | 'identifier_url' | 'natural_language';
  mode: 'search' | 'detail' | 'cite_only';
  sourcePreference: PaperRagSourcePreference;
  explainMode: PaperRagExplainMode;
  query: string;
  mappedQuery: string;
  sort: PaperSortMode;
  category?: string;
  identifier?: ExtractedAcademicIdentifiers;
}

// ============================================================================
// 2. HELPERS & ZERO-COLLISION GUARDS
// ============================================================================

function foldVi(text: string): string {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

function utf8ByteLength(str: string): number {
  if (typeof Buffer !== 'undefined' && typeof Buffer.byteLength === 'function') {
    return Buffer.byteLength(str, 'utf8');
  }
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).length;
  }
  return str.length * 2;
}

const SOCIAL_OR_STOP_EXACT = new Set([
  'ok', 'okk', 'oke', 'okey', 'uk', 'uhm', 'um', 'u', 'hi', 'hello', 'yo', 'hey',
  'ping', 'test', 'sybau', 'thoi', 'bye', 'tam biet', 'ngu ngon', 'met qua',
  'nay met qua', 'buon qua', 'chan qua', 'cam on', 'thanks', 'tks', 'cut', 'cook', 'pp',
]);

// Casual metaphors or non-academic news mentioning "paper" / "bài báo"
const CASUAL_PAPER_IDIOM_OR_TABLOID_PATTERN =
  /(?:met\s+nhu\s+doc\s+paper|nhu\s+doc\s+paper\s+\d+|hoc\s+met\s+nhu|bai\s+bao\s+la\s+cai|bao\s+la\s+cai|bao\s+mang\s+sang\s+nay|tin\s+tuc\s+showbiz|doc\s+bao\s+sang\s+nay|bao\s+bong\s+da|paper\s+toilet|giay\s+ve\s+sinh|met\s+moi\s+qua|buon\s+qua|chan\s+doi|overthinking|:\(|T_T)/i;

// Exclusive commands / domains from Days 22–42
const OTHER_EXPLICIT_COMMAND_PATTERN =
  /^\s*\/(?:redteam|physics|phys|mech|unit|plot|graph|py|sympy|solve|chem|balance|canbang|pubchem|ptable|element|mol|molecule|smiles|pubmed|ncbi|gene|bio|dna|rna|ohm|divider|phanap|filter|rc|rlc|led|resistor|vachmau|cap|tu|circuit|electronics|pinout|wire|wiring|noiday|schematic|block|js|run|sandbox|bigo|trace|flow|ds|algo|repo)\b/i;

const GITHUB_URL_PATTERN = /https?:\/\/(?:www\.)?(?:github\.com|raw\.githubusercontent\.com)\//i;

const BIO_PUBMED_EXCLUSION_PATTERN =
  /\b(?:pubmed|pmid\s*:?\s*\d+|ncbi\s+gene|ncbi|brca1|tp53|crispr|hardy[\s-]weinberg|trinh\s+tu\s+(?:dna|rna)|giai\s+ma\s+codon)\b/i;

const FINANCE_EXCLUSION_PATTERN =
  /(?:gia\s+vang|gia\s+xang|gia\s+dau|gia\s+bitcoin|gia\s+co\s+phieu|co\s+phieu\s+[a-z0-9]{2,5}|chung\s+khoan|vn-?index|lai\s+kep|tinh\s+p\/e|tinh\s+dcf|tinh\s+irr|tinh\s+npv|bao\s+cao\s+tai\s+chinh|so\s+chi\s+tieu|ngan\s+sach\s+sinh\s+vien|ty\s+gia\s+usd)/i;

const PHYSICS_PLOT_EXCLUSION_PATTERN =
  /(?:ve\s+do\s+thi\s+(?:ham|y\s*=|f\(|sin|cos|parabol|nem\s+xien|song|dao\s+dong)|do\s+thi\s+ham\s+so|tinh\s+nem\s+xien|mat\s+phang\s+nghieng|momen\s+xoan)/i;

const CHEM_MOL_EXCLUSION_PATTERN =
  /(?:can\s+bang\s+(?:phuong\s+trinh|pt|phan\s+ung)|bang\s+tuan\s+hoan|cau\s+hinh\s+electron|cau\s+truc\s+(?:2d|3d)\s+(?:cua\s+)?phan\s+tu|tinh\s+ph\s+dung\s+dich)/i;

const ELEC_MCU_EXCLUSION_PATTERN =
  /(?:so\s+do\s+chan\s+(?:esp32|arduino|stm32)|noi\s+day\s+(?:esp32|arduino|stm32|hc-sr04|dht11|dht22)|vach\s+mau\s+dien\s+tro|tinh\s+mach\s+phan\s+ap|loc\s+thong\s+thap\s+rc)/i;

const NON_ACADEMIC_URL_PATTERN =
  /https?:\/\/(?!(?:export\.)?arxiv\.org\/|(?:www\.)?semanticscholar\.org\/|(?:dx\.)?doi\.org\/)[^\s]+/i;

export function isExplicitPaperCommand(text: string): boolean {
  return /^\s*\/(?:arxiv|paper|s2|scholar|cite)\b/i.test(text || '');
}

/**
 * Checks if user pasted an ArXiv URL, Semantic Scholar paper URL, or explicit arXiv:ID token.
 */
export function isAcademicPaperUrlOrId(text: string): boolean {
  const raw = String(text || '').trim();
  if (!raw) return false;
  if (
    /https?:\/\/(?:export\.)?arxiv\.org\/(?:abs|pdf)\//i.test(raw) ||
    /https?:\/\/(?:www\.)?semanticscholar\.org\/paper\/(?:[^\s/?#]+\/)?[a-f0-9]{40}/i.test(raw) ||
    /\barxiv[\s:]+(?:\d{4}\.\d{4,5}(?:v\d+)?|[a-z-]+(?:\.[a-z-]+)?\/\d{7}(?:v\d+)?)\b/i.test(raw)
  ) {
    return true;
  }
  return false;
}

// ============================================================================
// 3. EXPLAIN MODE & SORT CLASSIFIERS
// ============================================================================

export function classifyPaperExplainMode(
  text: string,
  isCiteCmd = false
): PaperRagExplainMode {
  if (isCiteCmd) return 'cite_only';
  const folded = foldVi(text);

  if (
    /\b(?:bibtex|trich\s+dan\s+(?:bibtex|apa|ieee)|cho\s+(?:minh|toi|em|t)?\s*trich\s+dan|format\s+(?:apa|ieee|bibtex)|citation\s+(?:bibtex|apa|ieee)|xuat\s+bibtex)\b/i.test(
      folded
    )
  ) {
    return 'cite_only';
  }

  if (
    /\b(?:so\s+sanh|khac\s+nhau|compare|versus|\bvs\.?\b|hon\s+gi\s+so\s+voi|doi\s+chieu)\b/i.test(
      folded
    )
  ) {
    return 'compare';
  }

  if (
    /\b(?:giai\s+thich\s+(?:sau|chi\s+tiet|ky)|co\s+che|kien\s+truc|cong\s+thuc|toan\s+hoc|chung\s+minh|ham\s+mat\s+mat|loss\s+function|ablation|uu\s+nhuoc\s+diem|han\s+che|gioi\s+han|methodology|architecture|derivation|proof|phan\s+tich\s+sau|chi\s+tiet\s+kien\s+truc)\b/i.test(
      folded
    )
  ) {
    return 'deep_math_method';
  }

  return 'overview';
}

function detectSortPreference(text: string): PaperSortMode {
  const folded = foldVi(text);
  if (/\b(?:moi\s+nhat|gan\s+day|latest|recent|2024|2025|2026)\b/i.test(folded)) {
    return 'recent';
  }
  if (/\b(?:trich\s+dan\s+(?:cao|nhieu)|most\s+cited|pho\s+bien\s+nhat|anh\s+huong\s+nhat|top\s+cited)\b/i.test(folded)) {
    return 'citations';
  }
  return 'relevance';
}

// ============================================================================
// 4. MAIN ROUTER (analyzePaperRagIntent)
// ============================================================================

export function analyzePaperRagIntent(
  userText: string,
  ctx: PaperRagRouterContext = {}
): PaperRagRouteResult | null {
  const raw = String(userText || '').trim();
  if (!raw || raw.length < 4) return null;

  const folded = foldVi(raw);

  // 1) Absolute Zero-Collision Guard (unless explicit paper slash command)
  const explicitCmdMatch = raw.match(/^\s*\/(arxiv|paper|s2|scholar|cite)\b(.*)$/i);
  const hasExplicitCmd = Boolean(explicitCmdMatch);

  if (!hasExplicitCmd) {
    if (
      ctx.personaMode === 'COMPANION_MIRROR' ||
      ctx.psychState === 'MASKED_SADNESS' ||
      ctx.intentMode === 'STOP_SIGNAL' ||
      ctx.intentMode === 'PING'
    ) {
      return null;
    }

    if (
      ctx.hasQuantMatch ||
      ctx.hasFinancialMatch ||
      ctx.hasBudgetMatch ||
      ctx.hasRedTeamMatch ||
      ctx.hasPhysicsMatch ||
      ctx.hasPlotMatch ||
      ctx.hasChemistryCalcMatch ||
      ctx.hasMoleculeViewMatch ||
      ctx.hasBiologyMatch ||
      ctx.hasElectronicsMatch ||
      ctx.hasMcuMatch ||
      ctx.hasLiveCodeMatch ||
      ctx.hasAlgoLabMatch ||
      ctx.hasRepoMatch
    ) {
      return null;
    }

    if (SOCIAL_OR_STOP_EXACT.has(folded)) return null;
    if (OTHER_EXPLICIT_COMMAND_PATTERN.test(raw)) return null;
    if (GITHUB_URL_PATTERN.test(raw)) return null;
    if (CASUAL_PAPER_IDIOM_OR_TABLOID_PATTERN.test(folded)) return null;
    if (BIO_PUBMED_EXCLUSION_PATTERN.test(folded)) return null;
    if (FINANCE_EXCLUSION_PATTERN.test(folded)) return null;
    if (PHYSICS_PLOT_EXCLUSION_PATTERN.test(folded)) return null;
    if (CHEM_MOL_EXCLUSION_PATTERN.test(folded)) return null;
    if (ELEC_MCU_EXCLUSION_PATTERN.test(folded)) return null;

    // Direct academic URL/ID bypasses casual chit-chat check, but normal NL must pass emotional chit-chat guard
    const isDirectAcademic = isAcademicPaperUrlOrId(raw);
    if (!isDirectAcademic) {
      if (isCasualEmotionalChitChat(raw)) return null;
      if (NON_ACADEMIC_URL_PATTERN.test(raw)) return null;
    }
  }

  // 2) Activation Mode 1: Explicit slash command (/arxiv, /paper, /s2, /scholar, /cite)
  if (explicitCmdMatch) {
    const cmd = explicitCmdMatch[1].toLowerCase();
    const rest = (explicitCmdMatch[2] || '').trim();
    if (!rest) return null;

    const sourcePreference: PaperRagSourcePreference =
      cmd === 'arxiv'
        ? 'arxiv'
        : cmd === 's2' || cmd === 'scholar'
        ? 'semantic_scholar'
        : 'hybrid';

    const explainMode = classifyPaperExplainMode(rest, cmd === 'cite');
    const identifier = extractAcademicIdentifiers(rest);
    const norm = normalizeAcademicQuery(rest);
    const sort = detectSortPreference(rest);

    const mode: 'search' | 'detail' | 'cite_only' =
      explainMode === 'cite_only'
        ? 'cite_only'
        : identifier.hasIdentifier
        ? 'detail'
        : 'search';

    return {
      matched: true,
      trigger: 'command',
      mode,
      sourcePreference,
      explainMode,
      query: rest,
      mappedQuery: identifier.primaryId || norm.mappedQuery || rest,
      sort,
      ...(identifier.hasIdentifier ? { identifier } : {}),
    };
  }

  // 3) Activation Mode 2: Direct Academic URL or arXiv:ID paste
  if (isAcademicPaperUrlOrId(raw)) {
    const identifier = extractAcademicIdentifiers(raw);
    if (identifier.hasIdentifier) {
      const explainMode = classifyPaperExplainMode(raw, false);
      const sourcePreference: PaperRagSourcePreference =
        identifier.idKind === 's2' ? 'semantic_scholar' : 'hybrid';
      return {
        matched: true,
        trigger: 'identifier_url',
        mode: explainMode === 'cite_only' ? 'cite_only' : 'detail',
        sourcePreference,
        explainMode,
        query: raw,
        mappedQuery: identifier.primaryId || raw,
        sort: 'relevance',
        identifier,
      };
    }
  }

  // 4) Activation Mode 3: High-Confidence Academic Natural Language
  const hasExplicitAcademicPlatform = /\b(?:arxiv|semantic\s+scholar)\b/i.test(folded);
  const hasAcademicPaperNoun =
    /\b(?:paper|bai\s+bao\s+khoa\s+hoc|bai\s+bao\s+nghien\s+cuu|nghien\s+cuu\s+moi\s+nhat|cong\s+trinh\s+nghien\s+cuu|preprint)\b/i.test(
      folded
    );
  const hasNamedClassicPaper =
    /\b(?:bai\s+bao|paper)\s+(?:attention\s+is\s+all\s+you\s+need|lora|qlora|flashattention|flash\s*attention|resnet|bert|gpt-?3|gpt-?4|vit|vision\s+transformer|ddpm|diffusion|mamba|deepseek|llama|alphafold|rag|retrieval[- ]augmented|clip|whisper|yolo|dpo)\b/i.test(
      folded
    );
  const hasAcademicAction =
    /\b(?:tim|tra\s+cuu|tom\s+tat|giai\s+thich|phan\s+tich|review|doc|so\s+sanh|trich\s+dan|bibtex|apa|ieee|cho\s+(?:minh|toi|em|t))\b/i.test(
      folded
    );
  const hasBibtexAsk = /\b(?:bibtex|trich\s+dan\s+(?:apa|ieee|bibtex))\b/i.test(folded);
  const hasAcademicDoi = /\b10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+\b/.test(raw);

  const highConfNL =
    (hasExplicitAcademicPlatform && (hasAcademicAction || hasAcademicPaperNoun || folded.split(' ').length >= 3)) ||
    hasNamedClassicPaper ||
    (hasAcademicPaperNoun && hasAcademicAction) ||
    (hasBibtexAsk && (hasAcademicPaperNoun || /\b(?:paper|bai\s+bao|doi)\b/i.test(folded))) ||
    (hasAcademicDoi && (hasAcademicAction || hasAcademicPaperNoun || hasBibtexAsk));

  if (!highConfNL) return null;

  const identifier = extractAcademicIdentifiers(raw);
  const norm = normalizeAcademicQuery(raw);
  const explainMode = classifyPaperExplainMode(raw, false);
  const sort = detectSortPreference(raw);

  let sourcePreference: PaperRagSourcePreference = 'hybrid';
  if (/\bsemantic\s+scholar\b/i.test(folded) && !/\barxiv\b/i.test(folded)) {
    sourcePreference = 'semantic_scholar';
  } else if (/\barxiv\b/i.test(folded) && !/\bsemantic\s+scholar\b/i.test(folded)) {
    sourcePreference = 'arxiv';
  }

  const mode: 'search' | 'detail' | 'cite_only' =
    explainMode === 'cite_only'
      ? 'cite_only'
      : identifier.hasIdentifier
      ? 'detail'
      : 'search';

  return {
    matched: true,
    trigger: 'natural_language',
    mode,
    sourcePreference,
    explainMode,
    query: raw,
    mappedQuery: identifier.primaryId || norm.mappedQuery || raw,
    sort,
    ...(identifier.hasIdentifier ? { identifier } : {}),
  };
}

// ============================================================================
// 5. COMPACT METADATA SANITIZER (<= 1400 BYTES) & CONTEXT TAG (<= 1250 CHARS)
// ============================================================================

export function sanitizePaperRagMetaForStorage(meta: PaperRagCompactMeta): PaperRagCompactMeta {
  const clean: PaperRagCompactMeta = {
    mode: meta.mode,
    query: String(meta.query || '').replace(/\s+/g, ' ').trim().slice(0, 120),
    ...(meta.mappedQuery
      ? { mappedQuery: String(meta.mappedQuery).replace(/\s+/g, ' ').trim().slice(0, 120) }
      : {}),
    ...(meta.explainMode ? { explainMode: meta.explainMode } : {}),
    ...(meta.s2RateLimited ? { s2RateLimited: true } : {}),
    papers: (Array.isArray(meta.papers) ? meta.papers : []).slice(0, 3).map((p) => ({
      id: String(p.id || '').slice(0, 64),
      ...(p.arxivId ? { arxivId: String(p.arxivId).slice(0, 32) } : {}),
      ...(p.doi ? { doi: String(p.doi).slice(0, 64) } : {}),
      title: String(p.title || '').replace(/\s+/g, ' ').trim().slice(0, 120),
      authors: (Array.isArray(p.authors) ? p.authors : [])
        .map((a) => String(a || '').trim().slice(0, 36))
        .filter(Boolean)
        .slice(0, 4),
      year: typeof p.year === 'number' && Number.isFinite(p.year) ? p.year : null,
      ...(p.venue ? { venue: String(p.venue).replace(/\s+/g, ' ').trim().slice(0, 36) } : {}),
      ...(typeof p.citationCount === 'number' && Number.isFinite(p.citationCount)
        ? { citationCount: p.citationCount }
        : {}),
      ...(p.tldr ? { tldr: String(p.tldr).replace(/\s+/g, ' ').trim().slice(0, 180) } : {}),
      ...(p.absUrl && /^https:\/\//i.test(p.absUrl) ? { absUrl: p.absUrl.slice(0, 96) } : {}),
      ...(p.pdfUrl && /^https:\/\//i.test(p.pdfUrl) ? { pdfUrl: p.pdfUrl.slice(0, 110) } : {}),
      ...(p.s2Url && /^https:\/\//i.test(p.s2Url) ? { s2Url: p.s2Url.slice(0, 110) } : {}),
    })),
  };

  // Enforce strict <= 1400 bytes UTF-8 serialized budget for CHAT_SESSIONS_V2
  if (utf8ByteLength(JSON.stringify(clean)) > 1400) {
    clean.papers = clean.papers.map((p) => ({
      ...p,
      tldr: p.tldr ? p.tldr.slice(0, 90) : undefined,
      authors: p.authors.slice(0, 3),
    }));
  }
  if (utf8ByteLength(JSON.stringify(clean)) > 1400) {
    clean.papers = clean.papers.map((p) => {
      const next = { ...p, title: p.title.slice(0, 88), authors: p.authors.slice(0, 2) };
      delete next.tldr;
      return next;
    });
  }
  if (utf8ByteLength(JSON.stringify(clean)) > 1400 && clean.papers.length > 2) {
    clean.papers = clean.papers.slice(0, 2);
  }
  if (utf8ByteLength(JSON.stringify(clean)) > 1400) {
    clean.query = clean.query.slice(0, 64);
    if (clean.mappedQuery) clean.mappedQuery = clean.mappedQuery.slice(0, 64);
    clean.papers = clean.papers.map((p) => {
      const next = { ...p, title: p.title.slice(0, 64), authors: p.authors.slice(0, 1) };
      delete next.s2Url;
      delete next.tldr;
      return next;
    });
  }

  return clean;
}

export function buildPaperRagCompactMeta(params: {
  mode: 'search' | 'detail' | 'cite_only';
  query: string;
  mappedQuery?: string;
  explainMode?: PaperRagExplainMode;
  s2RateLimited?: boolean;
  papers: AcademicPaper[];
}): PaperRagCompactMeta {
  return sanitizePaperRagMetaForStorage({
    mode: params.mode,
    query: params.query,
    mappedQuery: params.mappedQuery,
    explainMode: params.explainMode,
    s2RateLimited: params.s2RateLimited,
    papers: (params.papers || []).slice(0, 3).map((p) => ({
      id: p.id,
      arxivId: p.arxivId,
      doi: p.doi,
      title: p.title,
      authors: p.authors.slice(0, 4),
      year: p.year,
      venue: p.venue,
      citationCount: p.citationCount,
      tldr: p.tldr,
      absUrl: p.absUrl,
      pdfUrl: p.pdfUrl,
      s2Url: p.s2Url,
    })),
  });
}

/**
 * Builds bounded [ACADEMIC_PAPER_RAG_CONTEXT: ...] strictly <= 1250 chars
 * with anti-hallucination academic directives embedded per turn (0 words added to SYSTEM_INSTRUCTION).
 */
export function buildPaperRagContextTag(params: {
  mode: 'search' | 'detail' | 'cite_only';
  query: string;
  mappedQuery?: string;
  explainMode: PaperRagExplainMode;
  s2RateLimited?: boolean;
  papers: AcademicPaper[];
}): string {
  const MAX_LEN = 1250;
  const list = (params.papers || []).slice(0, params.mode === 'detail' ? 1 : 3);

  const guardInstruction =
    params.explainMode === 'deep_math_method'
      ? 'CHỐNG ẢO GIÁC: Chỉ trích dẫn đúng arXiv ID, DOI, tác giả, năm, trích dẫn & chi tiết có trong abstract/TLDR. CẤM bịa arXiv ID, số liệu benchmark hay công thức không có trong bằng chứng (nếu dùng kiến thức nền ngoài abstract hãy ghi rõ và gợi ý mở PDF ↗ hoặc kéo-thả PDF). Trình bày 3 phần: (1) Bài toán & Điểm nghẽn cũ -> (2) Ý tưởng cốt lõi & Kiến trúc/Công thức KaTeX -> (3) Đóng góp & Giới hạn.'
      : 'CHỐNG ẢO GIÁC: Chỉ trích dẫn đúng arXiv ID, DOI, tác giả, năm, số trích dẫn & nội dung có trong abstract/TLDR đã nạp; CẤM bịa arXiv ID, benchmark hay công thức ngoài bằng chứng (gợi ý mở PDF ↗ hoặc kéo-thả PDF nếu cần phân tích toàn văn).';

  if (list.length === 0) {
    const emptyTag = `[ACADEMIC_PAPER_RAG_CONTEXT: mode=${params.mode} | status=NO_RESULTS | q="${params.mappedQuery || params.query}" | Không tìm thấy bài báo khớp trên ArXiv/Semantic Scholar. Thông báo trung thực & gợi ý từ khóa tiếng Anh hoặc dán trực tiếp arXiv ID/DOI. CẤM bịa arXiv ID.]`;
    return emptyTag.slice(0, MAX_LEN);
  }

  const header = `[ACADEMIC_PAPER_RAG_CONTEXT: mode=${params.mode} | explain=${params.explainMode}${
    params.s2RateLimited ? ' | s2=rate_limited_arxiv_only' : ''
  }`;

  const absBudgetPerPaper = list.length === 1 ? 480 : list.length === 2 ? 190 : 115;

  const paperLines = list.map((p, idx) => {
    const idTag = p.arxivId ? `arXiv:${p.arxivId}` : p.doi ? `DOI:${p.doi}` : p.id;
    const auth = p.authors.slice(0, 3).join(', ') + (p.authors.length > 3 ? ' et al.' : '');
    const citeStr = typeof p.citationCount === 'number' ? ` | cites=${p.citationCount}` : '';
    const venueStr = p.venue ? ` | ${p.venue.slice(0, 24)}` : '';
    const tldrStr = p.tldr ? ` | TLDR: ${p.tldr.slice(0, 110)}` : '';
    const absStr = p.abstract ? ` | Abs: ${p.abstract.slice(0, absBudgetPerPaper)}` : '';
    return `#${idx + 1}[${idTag}](${p.year ?? 'n.d.'}${venueStr}${citeStr}) "${p.title.slice(0, 95)}" — ${auth}${tldrStr}${absStr}`;
  });

  let full = `${header}\n${paperLines.join('\n')}\n${guardInstruction}]`;

  if (full.length > MAX_LEN) {
    const overflow = full.length - MAX_LEN + 8;
    const trimmedLines = paperLines.join('\n');
    const keepBodyLen = Math.max(120, trimmedLines.length - overflow);
    full = `${header}\n${trimmedLines.slice(0, keepBodyLen)}...\n${guardInstruction}]`;
  }

  return full.length <= MAX_LEN ? full : `${full.slice(0, MAX_LEN - 1)}]`;
}

/**
 * Generates a deterministic 0-token citation response for /cite or pure citation requests.
 */
export function buildPaperCitationDirectReply(papers: AcademicPaper[], rawQuery: string): string {
  if (!papers || papers.length === 0) {
    return `Chưa tìm thấy bài báo khớp với "${rawQuery}" trên ArXiv / Semantic Scholar. Bạn hãy dán trực tiếp mã \`arXiv:xxxx.xxxxx\`, \`DOI\` hoặc tên tiếng Anh chính xác của bài báo để xuất BibTeX / APA / IEEE.`;
  }

  const p = papers[0];
  const bibtex = formatPaperCitation(p, 'bibtex');
  const apa = formatPaperCitation(p, 'apa');
  const ieee = formatPaperCitation(p, 'ieee');
  const idLabel = p.arxivId ? `arXiv:${p.arxivId}` : p.doi ? `DOI:${p.doi}` : p.id;

  return [
    `**Trích dẫn học thuật (0-token)** — ${p.title} (\`${idLabel}\`)`,
    '',
    '**BibTeX:**',
    '```bibtex',
    bibtex,
    '```',
    '',
    `**APA 7th:**\n${apa}`,
    '',
    `**IEEE:**\n${ieee}`,
  ].join('\n');
}
