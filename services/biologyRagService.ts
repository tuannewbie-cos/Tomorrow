// services/biologyRagService.ts — Tomorrow v4.33 (Day 37 — Phase 3 STEM Lab)
// PubMed / NCBI E-utilities XML+JSON Engine, NCBI Gene Lookup, Wikipedia Science RAG (vi -> en fallback),
// Local VI-EN Biology Term Dictionary (0-token), and Offline Molecular Biology Tools (DNA/RNA/Protein & Hardy-Weinberg).
// Runs 100% pure TypeScript on Browser & Node with zero external XML libraries and zero AsyncStorage bloat.

import { fetchViaEdgeProxy, type EdgeProxyResult, type FetchViaEdgeProxyOptions } from './edgeProxyService';
import {
  type VerifiedSourceItem,
  sanitizeVerifiedSources,
  scoreSourceAuthority,
} from './factVerificationService';

// ============================================================================
// 1. PUBLIC TYPES & INTERFACES
// ============================================================================

export interface PubMedAbstractSection {
  label?: string; // e.g., "BACKGROUND", "METHODS", "RESULTS", "CONCLUSION"
  text: string;
}

export interface PubMedArticleSummary {
  pmid: string;            // Strictly /^\d{1,12}$/
  title: string;
  authors: string[];       // Max 3 first authors + hasMoreAuthors flag
  hasMoreAuthors: boolean;
  journal: string;
  year: string;
  doi?: string;
  url: string;             // Canonical: https://pubmed.ncbi.nlm.nih.gov/<pmid>/
  abstractSections?: PubMedAbstractSection[];
  meshTerms?: string[];    // Max 5 MeSH terms
  citationShort: string;   // e.g., "Doudna JA et al. Science. 2014. PMID: 25430774"
}

export interface NcbiGeneSummary {
  geneId: string;          // Strictly /^\d{1,12}$/
  symbol: string;
  description: string;
  organism: string;
  chromosome?: string;
  mapLocation?: string;
  summary: string;         // Truncated <= 500 chars
  url: string;             // Canonical: https://www.ncbi.nlm.nih.gov/gene/<geneId>
}

export interface BioWikiSummary {
  title: string;
  lang: 'vi' | 'en';
  extract: string;         // Truncated <= 650 chars
  url: string;
}

export interface BioRagBundle {
  ok: boolean;
  query: string;
  mappedQuery: string;
  articles: PubMedArticleSummary[];
  gene?: NcbiGeneSummary;
  wiki?: BioWikiSummary;
  sources: VerifiedSourceItem[];
  evidenceText: string;
  warning?: string;
}

export type ProxyFetcherFn = <T>(
  targetUrl: string,
  options?: FetchViaEdgeProxyOptions
) => Promise<EdgeProxyResult<T>>;

export interface BioQueryMappingHint {
  original: string;
  mapped: string;
  didMap: boolean;
  matchedPairs: Array<{ vi: string; en: string }>;
}

export interface DnaRnaAnalysisResult {
  ok: boolean;
  error?: string;
  type?: 'DNA' | 'RNA';
  sequence?: string;
  length?: number;
  counts?: {
    A: number;
    T_or_U: number;
    G: number;
    C: number;
  };
  gcPercent?: number;
  reverseComplement?: string;
  mRnaSequence?: string;
  proteinShort?: string;
  proteinThreeLetter?: string;
  orfStartIndex?: number;
  stoppedAtCodon?: string;
  estimatedTmC?: number;
  tmMethod?: string;
  isEstimate?: true;
}

export interface HardyWeinbergInput {
  p?: number;
  q?: number;
  AA?: number;
  Aa?: number;
  aa?: number;
}

export interface HardyWeinbergResult {
  ok: boolean;
  error?: string;
  mode?: 'allele_frequency' | 'observed_counts';
  p?: number;
  q?: number;
  expectedFrequencies?: {
    AA: number;
    Aa: number;
    aa: number;
  };
  totalIndividuals?: number;
  observedCounts?: {
    AA: number;
    Aa: number;
    aa: number;
  };
  expectedCounts?: {
    AA: number;
    Aa: number;
    aa: number;
  };
  chiSquare?: number;
  df?: 1;
  isInEquilibrium?: boolean;
}

// ============================================================================
// 2. RAM-ONLY LRU CACHE (<= 40 ITEMS — NEVER PERSISTED TO ASYNCSTORAGE)
// ============================================================================

const MAX_RAM_LRU_ENTRIES = 40;
const pubMedArticleRamCache = new Map<string, PubMedArticleSummary>();
const ncbiGeneRamCache = new Map<string, NcbiGeneSummary>();
const bioWikiRamCache = new Map<string, BioWikiSummary>();

function lruGet<T>(map: Map<string, T>, key: string): T | undefined {
  const val = map.get(key);
  if (val !== undefined) {
    map.delete(key);
    map.set(key, val);
  }
  return val;
}

function lruSet<T>(map: Map<string, T>, key: string, value: T): void {
  if (map.has(key)) {
    map.delete(key);
  } else if (map.size >= MAX_RAM_LRU_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) {
      map.delete(oldestKey);
    }
  }
  map.set(key, value);
}

export function getCachedPubMedArticle(pmid: string): PubMedArticleSummary | undefined {
  if (!isValidNcbiId(pmid)) return undefined;
  return lruGet(pubMedArticleRamCache, pmid.trim());
}

export function cachePubMedArticle(article: PubMedArticleSummary): void {
  if (!article || !isValidNcbiId(article.pmid)) return;
  lruSet(pubMedArticleRamCache, article.pmid.trim(), article);
}

export function getCachedNcbiGene(symbolOrId: string): NcbiGeneSummary | undefined {
  const k = (symbolOrId || '').trim().toUpperCase();
  if (!k) return undefined;
  return lruGet(ncbiGeneRamCache, k);
}

export function getCachedBioWiki(key: string): BioWikiSummary | undefined {
  const k = (key || '').trim().toLowerCase();
  if (!k) return undefined;
  return lruGet(bioWikiRamCache, k);
}

export function clearBioRagRamCache(): void {
  pubMedArticleRamCache.clear();
  ncbiGeneRamCache.clear();
  bioWikiRamCache.clear();
}

export function getBioRagRamCacheStats(): {
  articles: number;
  genes: number;
  wiki: number;
  maxPerBucket: number;
} {
  return {
    articles: pubMedArticleRamCache.size,
    genes: ncbiGeneRamCache.size,
    wiki: bioWikiRamCache.size,
    maxPerBucket: MAX_RAM_LRU_ENTRIES,
  };
}

// ============================================================================
// 3. VIETNAMESE -> ENGLISH BIOLOGY DICTIONARY (60 CORE TERMS, 0-TOKEN)
// ============================================================================

function foldDiacritics(input: string): string {
  return (input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

export const VI_EN_BIO_TERMS: ReadonlyArray<{ vi: string; en: string }> = [
  // Molecular Biology & Genetics (longest phrases first to avoid partial collisions)
  { vi: 'chết tế bào theo chương trình', en: 'apoptosis' },
  { vi: 'chuỗi vận chuyển electron', en: 'electron transport chain' },
  { vi: 'phosphoryl hóa oxy hóa', en: 'oxidative phosphorylation' },
  { vi: 'tế bào gốc đa năng', en: 'pluripotent stem cell' },
  { vi: 'hệ vi sinh đường ruột', en: 'gut microbiota' },
  { vi: 'vi sinh vật đường ruột', en: 'gut microbiota' },
  { vi: 'di truyền biểu sinh', en: 'epigenetics' },
  { vi: 'kháng kháng sinh', en: 'antibiotic resistance' },
  { vi: 'điện thế hoạt động', en: 'action potential' },
  { vi: 'hệ thần kinh trung ương', en: 'central nervous system' },
  { vi: 'xơ vữa động mạch', en: 'atherosclerosis' },
  { vi: 'chu trình krebs', en: 'citric acid cycle' },
  { vi: 'phiên mã ngược', en: 'reverse transcription' },
  { vi: 'nhân đôi dna', en: 'DNA replication' },
  { vi: 'nhân đôi adn', en: 'DNA replication' },
  { vi: 'biểu hiện gen', en: 'gene expression' },
  { vi: 'chỉnh sửa gen', en: 'gene editing' },
  { vi: 'đột biến gen', en: 'gene mutation' },
  { vi: 'hô hấp tế bào', en: 'cellular respiration' },
  { vi: 'nhiễm sắc thể', en: 'chromosome' },
  { vi: 'lưới nội chất', en: 'endoplasmic reticulum' },
  { vi: 'bộ máy golgi', en: 'Golgi apparatus' },
  { vi: 'màng tế bào', en: 'cell membrane' },
  { vi: 'nhân tế bào', en: 'cell nucleus' },
  { vi: 'túi tiêu thể', en: 'lysosome' },
  { vi: 'tế bào gốc', en: 'stem cell' },
  { vi: 'khớp thần kinh', en: 'synapse' },
  { vi: 'vắc xin mrna', en: 'mRNA vaccine' },
  { vi: 'vaccine mrna', en: 'mRNA vaccine' },
  { vi: 'đại thực bào', en: 'macrophage' },
  { vi: 'hệ tuần hoàn', en: 'circulatory system' },
  { vi: 'hệ hô hấp', en: 'respiratory system' },
  { vi: 'hệ miễn dịch', en: 'immune system' },
  { vi: 'gan nhiễm mỡ', en: 'fatty liver' },
  { vi: 'sốt xuất huyết', en: 'dengue fever' },
  { vi: 'ung thư phổi', en: 'lung cancer' },
  { vi: 'ung thư vú', en: 'breast cancer' },
  { vi: 'viêm gan b', en: 'hepatitis B' },
  { vi: 'hồi hải mã', en: 'hippocampus' },
  { vi: 'tuyến giáp', en: 'thyroid gland' },
  { vi: 'tuyến tụy', en: 'pancreas' },
  { vi: 'nguyên phân', en: 'mitosis' },
  { vi: 'giảm phân', en: 'meiosis' },
  { vi: 'phiên mã', en: 'transcription' },
  { vi: 'dịch mã', en: 'translation' },
  { vi: 'đường phân', en: 'glycolysis' },
  { vi: 'quang hợp', en: 'photosynthesis' },
  { vi: 'ty thể', en: 'mitochondria' },
  { vi: 'ti thể', en: 'mitochondria' },
  { vi: 'lục lạp', en: 'chloroplast' },
  { vi: 'kháng thể', en: 'antibody' },
  { vi: 'kháng nguyên', en: 'antigen' },
  { vi: 'miễn dịch', en: 'immune system' },
  { vi: 'bạch cầu', en: 'leukocyte' },
  { vi: 'hồng cầu', en: 'erythrocyte' },
  { vi: 'tiểu cầu', en: 'platelet' },
  { vi: 'cầu thận', en: 'nephron' },
  { vi: 'phế nang', en: 'alveoli' },
  { vi: 'vỏ não', en: 'cerebral cortex' },
  { vi: 'tiểu đường', en: 'diabetes mellitus' },
  { vi: 'huyết áp', en: 'blood pressure' },
  { vi: 'suy tim', en: 'heart failure' },
  { vi: 'đột quỵ', en: 'stroke' },
];

const SORTED_VI_EN_BIO_TERMS = [...VI_EN_BIO_TERMS]
  .map((entry) => ({
    vi: entry.vi,
    viFolded: foldDiacritics(entry.vi),
    en: entry.en,
  }))
  .sort((a, b) => b.viFolded.length - a.viFolded.length);

const VI_QUERY_FILLER_PHRASES = [
  'tim bai bao pubmed ve',
  'tim bai bao khoa hoc ve',
  'bai bao pubmed ve',
  'nghien cuu khoa hoc ve',
  'bang chung nghien cuu ve',
  'nghien cuu ve',
  'tra cuu pubmed',
  'tra cuu ncbi',
  'tra cuu sinh hoc',
  'giai thich co che',
  'co che hoat dong cua',
  'co che cua',
  'co che',
  'vai tro cua',
  'chuc nang cua',
  'cau truc giai phau cua',
  'cau truc giai phau',
  'qua trinh',
  'cho minh hoi',
  'cho biet',
  'la gi',
  'nhu the nao',
  'nam tren nhiem sac the nao',
];

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function sanitizeBioQueryInput(rawQuery: string): string {
  return (rawQuery || '')
    .replace(/[\x00-\x1F\x7F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);
}

/**
 * Maps Vietnamese biology/biomedical terms to concise canonical English PubMed queries (0-token).
 * Supports both diacritic and accent-folded Vietnamese input.
 */
export function getBioQueryMappingHint(rawQuery: string): BioQueryMappingHint {
  const cleanOriginal = sanitizeBioQueryInput(rawQuery);
  if (!cleanOriginal) {
    return { original: '', mapped: '', didMap: false, matchedPairs: [] };
  }

  let working = foldDiacritics(cleanOriginal);
  // Strip leading slash commands if passed directly
  working = working.replace(/^\/(?:pubmed|ncbi|bio|gene)\s+/i, '').trim();
  // Remove leading/trailing punctuation
  working = working.replace(/[?!.,;:"'“”‘’]+$/g, '').trim();

  for (const filler of VI_QUERY_FILLER_PHRASES) {
    const re = new RegExp(`(?:^|\\s)${escapeRegex(filler)}(?=$|\\s)`, 'gi');
    working = working.replace(re, ' ');
  }
  working = working.replace(/\s+/g, ' ').trim();

  const matchedPairs: Array<{ vi: string; en: string }> = [];
  const usedEn = new Set<string>();

  for (const entry of SORTED_VI_EN_BIO_TERMS) {
    const boundaryRe = new RegExp(
      `(?:^|[^a-z0-9])${escapeRegex(entry.viFolded)}(?=$|[^a-z0-9])`,
      'gi'
    );
    if (boundaryRe.test(working)) {
      working = working.replace(
        new RegExp(`(^|[^a-z0-9])${escapeRegex(entry.viFolded)}(?=$|[^a-z0-9])`, 'gi'),
        (_m, lead) => `${lead}${entry.en}`
      );
      if (!usedEn.has(entry.en.toLowerCase())) {
        usedEn.add(entry.en.toLowerCase());
        matchedPairs.push({ vi: entry.vi, en: entry.en });
      }
    }
  }

  // If we mapped Vietnamese terms, remove leftover Vietnamese glue words so PubMed queries stay sharp
  if (matchedPairs.length > 0) {
    working = working
      .replace(/\b(?:trong|cua|va|voi|ve|tai|o|khi|la|gi|the|nao|co|cac|mot|nhung|nguoi|co the)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  } else {
    // Preserve original casing for English/alphanumeric queries (e.g., CRISPR-Cas9, BRCA1, mRNA)
    let strippedOriginal = cleanOriginal
      .replace(/^\/(?:pubmed|ncbi|bio|gene)\s+/i, '')
      .replace(/[?!.,;:"'“”‘’]+$/g, '')
      .trim();
    // Strip Vietnamese filler prefixes while preserving English token casing
    const strippedFolded = foldDiacritics(strippedOriginal);
    if (strippedFolded !== working && working.length >= 2) {
      // Recover original case for tokens still present in working
      const origTokens = strippedOriginal.split(/\s+/);
      const keepSet = new Set(working.split(/\s+/).map((t) => t.toLowerCase()));
      const kept = origTokens.filter((t) => keepSet.has(foldDiacritics(t)));
      strippedOriginal = kept.length > 0 ? kept.join(' ') : working;
    }
    working = strippedOriginal;
  }

  const finalMapped = sanitizeBioQueryInput(working || cleanOriginal);
  const didMap = matchedPairs.length > 0;
  return {
    original: cleanOriginal,
    mapped: finalMapped,
    didMap,
    matchedPairs,
  };
}

export function normalizeBioSearchQuery(rawQuery: string): string {
  return getBioQueryMappingHint(rawQuery).mapped;
}

// ============================================================================
// 4. PURE TYPESCRIPT NCBI / PUBMED VALIDATORS & XML/JSON PARSERS (NODE-SAFE)
// ============================================================================

export function isValidNcbiId(id: string): boolean {
  if (typeof id !== 'string') return false;
  return /^\d{1,12}$/.test(id.trim());
}

export function decodeXmlEntities(str: string): string {
  if (typeof str !== 'string' || !str) return '';
  return str.replace(
    /&(?:#x([0-9a-fA-F]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos|nbsp));/gi,
    (match, hex, dec, named) => {
      if (hex) {
        const cp = parseInt(hex, 16);
        if (Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff)) {
          try {
            return String.fromCodePoint(cp);
          } catch {
            return match;
          }
        }
        return '';
      }
      if (dec) {
        const cp = parseInt(dec, 10);
        if (Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff)) {
          try {
            return String.fromCodePoint(cp);
          } catch {
            return match;
          }
        }
        return '';
      }
      switch ((named || '').toLowerCase()) {
        case 'amp':
          return '&';
        case 'lt':
          return '<';
        case 'gt':
          return '>';
        case 'quot':
          return '"';
        case 'apos':
          return "'";
        case 'nbsp':
          return ' ';
        default:
          return match;
      }
    }
  );
}

export function stripInlineTags(str: string): string {
  if (typeof str !== 'string' || !str) return '';
  const withoutDangerous = str
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ');
  const withoutTags = withoutDangerous.replace(/<[^>]+>/g, '');
  return decodeXmlEntities(withoutTags).replace(/\s+/g, ' ').trim();
}

export function formatPubMedCitation(
  article: Pick<PubMedArticleSummary, 'pmid' | 'authors' | 'hasMoreAuthors' | 'journal' | 'year' | 'doi'>
): string {
  const parts: string[] = [];
  if (Array.isArray(article.authors) && article.authors.length > 0) {
    if (article.hasMoreAuthors || article.authors.length > 3) {
      parts.push(`${article.authors[0]} et al.`);
    } else if (article.authors.length === 1) {
      parts.push(`${article.authors[0]}.`);
    } else {
      parts.push(`${article.authors.join(', ')}.`);
    }
  }
  if (article.journal) {
    const cleanJournal = article.journal.replace(/\.+$/, '');
    parts.push(`${cleanJournal}.`);
  }
  if (article.year) {
    parts.push(`${article.year}.`);
  }
  parts.push(`PMID: ${article.pmid}`);
  if (article.doi) {
    parts.push(`doi: ${article.doi}`);
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

export function parsePubMedESearchJson(json: unknown): string[] {
  if (!json || typeof json !== 'object') return [];
  const root = json as Record<string, unknown>;
  const esearch = root.esearchresult as Record<string, unknown> | undefined;
  const rawList = Array.isArray(esearch?.idlist) ? esearch.idlist : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of rawList) {
    const s = String(item ?? '').trim();
    if (isValidNcbiId(s) && !seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }
  return out;
}

function extractYear(rawDate: string): string {
  const m = (rawDate || '').match(/\b(18|19|20)\d{2}\b/);
  return m ? m[0] : '';
}

export function parsePubMedESummaryJson(json: unknown): PubMedArticleSummary[] {
  if (!json || typeof json !== 'object') return [];
  const root = json as Record<string, unknown>;
  const result = root.result as Record<string, unknown> | undefined;
  if (!result || typeof result !== 'object') return [];

  const uidList: string[] = Array.isArray(result.uids)
    ? result.uids.map((u) => String(u ?? '').trim())
    : Object.keys(result).filter((k) => k !== 'uids');

  const articles: PubMedArticleSummary[] = [];

  for (const uid of uidList) {
    if (!isValidNcbiId(uid)) continue;
    const rec = result[uid] as Record<string, unknown> | undefined;
    if (!rec || typeof rec !== 'object') continue;

    const title = stripInlineTags(String(rec.title ?? ''));
    if (!title) continue;

    const rawAuthors = Array.isArray(rec.authors) ? rec.authors : [];
    const authorNames: string[] = [];
    for (const a of rawAuthors) {
      if (a && typeof a === 'object' && typeof (a as Record<string, unknown>).name === 'string') {
        const cleanName = stripInlineTags((a as Record<string, string>).name);
        if (cleanName) authorNames.push(cleanName);
      } else if (typeof a === 'string') {
        const cleanName = stripInlineTags(a);
        if (cleanName) authorNames.push(cleanName);
      }
    }

    const hasMoreAuthors = authorNames.length > 3;
    const authors = authorNames.slice(0, 3);

    const journal = stripInlineTags(
      String(rec.source || rec.fulljournalname || 'PubMed')
    );
    const year = extractYear(String(rec.pubdate || rec.epubdate || rec.sortpubdate || ''));

    let doi: string | undefined;
    if (Array.isArray(rec.articleids)) {
      for (const aid of rec.articleids) {
        if (aid && typeof aid === 'object') {
          const obj = aid as Record<string, unknown>;
          if (String(obj.idtype || '').toLowerCase() === 'doi' && typeof obj.value === 'string') {
            const cleanedDoi = obj.value.trim();
            if (cleanedDoi && /^10\.\d{4,9}\/\S+$/.test(cleanedDoi)) {
              doi = cleanedDoi;
              break;
            }
          }
        }
      }
    }

    const url = `https://pubmed.ncbi.nlm.nih.gov/${uid}/`;
    const summary: PubMedArticleSummary = {
      pmid: uid,
      title,
      authors,
      hasMoreAuthors,
      journal,
      year,
      ...(doi ? { doi } : {}),
      url,
      citationShort: formatPubMedCitation({
        pmid: uid,
        authors,
        hasMoreAuthors,
        journal,
        year,
        doi,
      }),
    };
    articles.push(summary);
  }

  return articles;
}

function splitTagBlocks(xml: string, tagName: string): string[] {
  const blocks: string[] = [];
  const openToken = `<${tagName}`;
  const closeToken = `</${tagName}>`;
  let cursor = 0;

  while (cursor < xml.length) {
    const start = xml.indexOf(openToken, cursor);
    if (start === -1) break;
    const nextChar = xml[start + openToken.length];
    if (nextChar !== '>' && nextChar !== ' ' && nextChar !== '\n' && nextChar !== '\r' && nextChar !== '\t') {
      cursor = start + openToken.length;
      continue;
    }
    const openEnd = xml.indexOf('>', start);
    if (openEnd === -1) break;
    const end = xml.indexOf(closeToken, openEnd + 1);
    if (end === -1) break;
    blocks.push(xml.slice(openEnd + 1, end));
    cursor = end + closeToken.length;
  }

  return blocks;
}

function extractFirstTagText(block: string, tagName: string): string {
  const inner = splitTagBlocks(block, tagName)[0];
  return inner !== undefined ? stripInlineTags(inner) : '';
}

function extractAbstractSections(block: string): PubMedAbstractSection[] {
  const sections: PubMedAbstractSection[] = [];
  const openToken = '<AbstractText';
  const closeToken = '</AbstractText>';
  let cursor = 0;

  while (cursor < block.length && sections.length < 10) {
    const start = block.indexOf(openToken, cursor);
    if (start === -1) break;
    const openEnd = block.indexOf('>', start);
    if (openEnd === -1) break;
    const end = block.indexOf(closeToken, openEnd + 1);
    if (end === -1) break;

    const attrs = block.slice(start + openToken.length, openEnd);
    const labelMatch = attrs.match(/\bLabel\s*=\s*["']([^"']{1,60})["']/i);
    const label = labelMatch ? stripInlineTags(labelMatch[1]).toUpperCase() : undefined;
    const text = stripInlineTags(block.slice(openEnd + 1, end));
    if (text) {
      sections.push(label ? { label, text } : { text });
    }
    cursor = end + closeToken.length;
  }

  return sections;
}

function extractDoiFromXmlBlock(block: string): string | undefined {
  const openToken = '<ArticleId';
  const closeToken = '</ArticleId>';
  let cursor = 0;

  while (cursor < block.length) {
    const start = block.indexOf(openToken, cursor);
    if (start === -1) break;
    const openEnd = block.indexOf('>', start);
    if (openEnd === -1) break;
    const end = block.indexOf(closeToken, openEnd + 1);
    if (end === -1) break;

    const attrs = block.slice(start + openToken.length, openEnd);
    if (/\bIdType\s*=\s*["']doi["']/i.test(attrs)) {
      const val = stripInlineTags(block.slice(openEnd + 1, end));
      if (val && /^10\.\d{4,9}\/\S+$/.test(val)) {
        return val;
      }
    }
    cursor = end + closeToken.length;
  }

  return undefined;
}

/**
 * Safe linear-time (no catastrophic backtracking) parser for PubMed EFetch XML.
 */
export function parsePubMedEFetchXml(xml: string): PubMedArticleSummary[] {
  if (typeof xml !== 'string' || !xml.trim()) return [];
  const articleBlocks = splitTagBlocks(xml, 'PubmedArticle');
  const results: PubMedArticleSummary[] = [];

  for (const block of articleBlocks) {
    // Take first <PMID> inside <MedlineCitation>
    const medlineBlock = splitTagBlocks(block, 'MedlineCitation')[0] || block;
    const pmid = extractFirstTagText(medlineBlock, 'PMID');
    if (!isValidNcbiId(pmid)) continue;

    const title = extractFirstTagText(medlineBlock, 'ArticleTitle');
    const abstractSections = extractAbstractSections(medlineBlock);

    // Authors
    const authorBlocks = splitTagBlocks(medlineBlock, 'Author');
    const allAuthors: string[] = [];
    for (const ab of authorBlocks) {
      const lastName = extractFirstTagText(ab, 'LastName');
      const initials = extractFirstTagText(ab, 'Initials');
      const collective = extractFirstTagText(ab, 'CollectiveName');
      if (lastName) {
        allAuthors.push(initials ? `${lastName} ${initials}` : lastName);
      } else if (collective) {
        allAuthors.push(collective);
      }
    }
    const hasMoreAuthors = allAuthors.length > 3;
    const authors = allAuthors.slice(0, 3);

    // Journal & Year
    const journalBlock = splitTagBlocks(medlineBlock, 'Journal')[0] || '';
    const journal =
      extractFirstTagText(journalBlock, 'ISOAbbreviation') ||
      extractFirstTagText(journalBlock, 'Title') ||
      'PubMed';
    const pubDateBlock = splitTagBlocks(journalBlock, 'PubDate')[0] || medlineBlock;
    const year =
      extractFirstTagText(pubDateBlock, 'Year') ||
      extractYear(extractFirstTagText(pubDateBlock, 'MedlineDate'));

    // MeSH terms (max 5)
    const meshListBlock = splitTagBlocks(medlineBlock, 'MeshHeadingList')[0] || '';
    const meshHeadings = splitTagBlocks(meshListBlock, 'MeshHeading');
    const meshTerms: string[] = [];
    for (const mh of meshHeadings) {
      if (meshTerms.length >= 5) break;
      const desc = extractFirstTagText(mh, 'DescriptorName');
      if (desc && !meshTerms.includes(desc)) {
        meshTerms.push(desc);
      }
    }

    const doi = extractDoiFromXmlBlock(block);
    const url = `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`;

    results.push({
      pmid,
      title: title || `PubMed PMID: ${pmid}`,
      authors,
      hasMoreAuthors,
      journal,
      year,
      ...(doi ? { doi } : {}),
      url,
      ...(abstractSections.length > 0 ? { abstractSections } : {}),
      ...(meshTerms.length > 0 ? { meshTerms } : {}),
      citationShort: formatPubMedCitation({
        pmid,
        authors,
        hasMoreAuthors,
        journal,
        year,
        doi,
      }),
    });
  }

  return results;
}

export function parseNcbiGeneESummaryJson(json: unknown): NcbiGeneSummary | null {
  if (!json || typeof json !== 'object') return null;
  const root = json as Record<string, unknown>;
  const result = root.result as Record<string, unknown> | undefined;
  if (!result || typeof result !== 'object') return null;

  const uidList: string[] = Array.isArray(result.uids)
    ? result.uids.map((u) => String(u ?? '').trim())
    : Object.keys(result).filter((k) => k !== 'uids');

  for (const uid of uidList) {
    if (!isValidNcbiId(uid)) continue;
    const rec = result[uid] as Record<string, unknown> | undefined;
    if (!rec || typeof rec !== 'object') continue;

    const symbol = stripInlineTags(String(rec.name || '')).toUpperCase();
    if (!symbol) continue;

    const description = stripInlineTags(String(rec.description || ''));
    const orgObj = rec.organism as Record<string, unknown> | undefined;
    const organism = stripInlineTags(
      String(orgObj?.scientificname || orgObj?.commonname || 'Homo sapiens')
    );
    const chromosome = stripInlineTags(String(rec.chromosome || '')) || undefined;
    const mapLocation = stripInlineTags(String(rec.maplocation || '')) || undefined;
    const summary = stripInlineTags(String(rec.summary || '')).slice(0, 500);

    return {
      geneId: uid,
      symbol,
      description,
      organism,
      ...(chromosome ? { chromosome } : {}),
      ...(mapLocation ? { mapLocation } : {}),
      summary,
      url: `https://www.ncbi.nlm.nih.gov/gene/${uid}`,
    };
  }

  return null;
}

// ============================================================================
// 5. FREE API CONNECTORS VIA /api/proxy (SCIENCE_STATIC, <= 3 REQ/S NCBI PACE)
// ============================================================================

let lastNcbiCallAt = 0;
const NCBI_MIN_INTERVAL_MS = 340; // Strictly <= 3 req/s NCBI E-utilities guideline

async function paceNcbiRequest(isMocked: boolean): Promise<void> {
  if (isMocked) return;
  const now = Date.now();
  const elapsed = now - lastNcbiCallAt;
  if (elapsed < NCBI_MIN_INTERVAL_MS && lastNcbiCallAt > 0) {
    await new Promise((resolve) => setTimeout(resolve, NCBI_MIN_INTERVAL_MS - elapsed));
  }
  lastNcbiCallAt = Date.now();
}

export async function searchPubMedArticles(
  query: string,
  options: {
    maxResults?: number;
    fetchAbstracts?: boolean;
    pmidOverride?: string;
    timeoutMs?: number;
    proxyFetch?: ProxyFetcherFn;
  } = {}
): Promise<{ ok: boolean; articles: PubMedArticleSummary[]; mappedQuery: string; warning?: string }> {
  const maxResults = Math.min(Math.max(options.maxResults ?? 4, 1), 6);
  const fetchAbstracts = options.fetchAbstracts ?? true;
  const timeoutMs = options.timeoutMs ?? 4500;
  const doFetch: ProxyFetcherFn = options.proxyFetch || fetchViaEdgeProxy;
  const isMocked = Boolean(options.proxyFetch);

  const mappedQuery = normalizeBioSearchQuery(query);
  let pmids: string[] = [];

  if (options.pmidOverride && isValidNcbiId(options.pmidOverride)) {
    pmids = [options.pmidOverride.trim()];
    // Fast-path RAM LRU hit if full abstract already cached
    const cached = getCachedPubMedArticle(pmids[0]);
    if (cached && (!fetchAbstracts || (cached.abstractSections && cached.abstractSections.length > 0))) {
      return { ok: true, articles: [cached], mappedQuery };
    }
  } else {
    if (!mappedQuery) {
      return { ok: false, articles: [], mappedQuery: '', warning: 'Truy vấn PubMed trống.' };
    }

    await paceNcbiRequest(isMocked);
    const esearchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(
      mappedQuery
    )}&retmode=json&retmax=${maxResults}&sort=relevance&tool=tomorrow_app`;

    const esearchRes = await doFetch<unknown>(esearchUrl, {
      profile: 'SCIENCE_STATIC',
      category: 'science',
      format: 'json',
      timeoutMs,
    });

    if (!esearchRes.ok || !esearchRes.data) {
      return {
        ok: false,
        articles: [],
        mappedQuery,
        warning: 'Không thể kết nối PubMed E-utilities lúc này (offline hoặc quá thời gian chờ).',
      };
    }

    pmids = parsePubMedESearchJson(esearchRes.data).slice(0, maxResults);
    if (pmids.length === 0) {
      return {
        ok: false,
        articles: [],
        mappedQuery,
        warning: `Không tìm thấy bài báo PubMed khớp với "${mappedQuery}".`,
      };
    }
  }

  // Step 2: ESummary
  await paceNcbiRequest(isMocked);
  const esummaryUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${encodeURIComponent(
    pmids.join(',')
  )}&retmode=json&tool=tomorrow_app`;

  const esummaryRes = await doFetch<unknown>(esummaryUrl, {
    profile: 'SCIENCE_STATIC',
    category: 'science',
    format: 'json',
    timeoutMs,
  });

  let articles = esummaryRes.ok && esummaryRes.data ? parsePubMedESummaryJson(esummaryRes.data) : [];

  // Step 3: EFetch XML for up to top 3 PMIDs (non-blocking graceful degradation)
  if (fetchAbstracts && pmids.length > 0) {
    const topIds = pmids.slice(0, 3);
    try {
      await paceNcbiRequest(isMocked);
      const efetchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=${encodeURIComponent(
        topIds.join(',')
      )}&retmode=xml&rettype=abstract&tool=tomorrow_app`;

      const efetchRes = await doFetch<string>(efetchUrl, {
        profile: 'SCIENCE_STATIC',
        category: 'science',
        format: 'text',
        timeoutMs,
      });

      if (efetchRes.ok && typeof efetchRes.data === 'string') {
        const fetched = parsePubMedEFetchXml(efetchRes.data);
        const byPmid = new Map(fetched.map((a) => [a.pmid, a]));

        if (articles.length === 0) {
          articles = fetched;
        } else {
          articles = articles.map((sum) => {
            const rich = byPmid.get(sum.pmid);
            if (!rich) return sum;
            const merged: PubMedArticleSummary = {
              ...sum,
              title: sum.title || rich.title,
              doi: sum.doi || rich.doi,
              abstractSections: rich.abstractSections || sum.abstractSections,
              meshTerms: rich.meshTerms || sum.meshTerms,
            };
            merged.citationShort = formatPubMedCitation(merged);
            return merged;
          });
        }
      }
    } catch {
      // Gracefully keep ESummary articles when EFetch times out
    }
  }

  for (const art of articles) {
    cachePubMedArticle(art);
  }

  return {
    ok: articles.length > 0,
    articles,
    mappedQuery,
    ...(articles.length === 0 ? { warning: 'Không đọc được tóm tắt bài báo từ PubMed.' } : {}),
  };
}

export async function fetchNcbiGene(
  symbol: string,
  options: { timeoutMs?: number; proxyFetch?: ProxyFetcherFn } = {}
): Promise<NcbiGeneSummary | null> {
  const cleanSymbol = sanitizeBioQueryInput(symbol)
    .replace(/^\/gene\s+/i, '')
    .replace(/[^A-Za-z0-9_-]/g, '')
    .toUpperCase()
    .slice(0, 32);
  if (!cleanSymbol) return null;

  const cached = getCachedNcbiGene(cleanSymbol);
  if (cached && !options.proxyFetch) return cached;

  const timeoutMs = options.timeoutMs ?? 4500;
  const doFetch: ProxyFetcherFn = options.proxyFetch || fetchViaEdgeProxy;
  const isMocked = Boolean(options.proxyFetch);

  // First try Homo sapiens
  const runGeneSearch = async (term: string): Promise<string[]> => {
    await paceNcbiRequest(isMocked);
    const url = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=gene&term=${encodeURIComponent(
      term
    )}&retmode=json&retmax=2&tool=tomorrow_app`;
    const res = await doFetch<unknown>(url, {
      profile: 'SCIENCE_STATIC',
      category: 'science',
      format: 'json',
      timeoutMs,
    });
    return res.ok && res.data ? parsePubMedESearchJson(res.data) : [];
  };

  let geneIds = await runGeneSearch(`${cleanSymbol}[Gene Name] AND Homo sapiens[Organism]`);
  if (geneIds.length === 0) {
    geneIds = await runGeneSearch(`${cleanSymbol}[Gene Name]`);
  }
  if (geneIds.length === 0) return null;

  await paceNcbiRequest(isMocked);
  const summaryUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=gene&id=${encodeURIComponent(
    geneIds[0]
  )}&retmode=json&tool=tomorrow_app`;
  const summaryRes = await doFetch<unknown>(summaryUrl, {
    profile: 'SCIENCE_STATIC',
    category: 'science',
    format: 'json',
    timeoutMs,
  });

  if (!summaryRes.ok || !summaryRes.data) return null;
  const parsed = parseNcbiGeneESummaryJson(summaryRes.data);
  if (parsed) {
    lruSet(ncbiGeneRamCache, cleanSymbol, parsed);
    lruSet(ncbiGeneRamCache, parsed.geneId, parsed);
  }
  return parsed;
}

interface WikiRestSummaryPayload {
  type?: string;
  title?: string;
  extract?: string;
  content_urls?: {
    desktop?: {
      page?: string;
    };
  };
}

export async function fetchBioWikiSummary(
  query: string,
  mappedQuery?: string,
  options: { timeoutMs?: number; proxyFetch?: ProxyFetcherFn } = {}
): Promise<BioWikiSummary | null> {
  const cleanVi = sanitizeBioQueryInput(query)
    .replace(/^\/(?:bio|pubmed|ncbi|gene)\s+/i, '')
    .replace(/[?!.,;:"'“”‘’]+$/g, '')
    .trim();
  const cleanEn = sanitizeBioQueryInput(mappedQuery || normalizeBioSearchQuery(cleanVi));
  if (!cleanVi && !cleanEn) return null;

  const cacheKey = `${cleanVi.toLowerCase()}|${cleanEn.toLowerCase()}`;
  const cached = getCachedBioWiki(cacheKey);
  if (cached && !options.proxyFetch) return cached;

  const timeoutMs = options.timeoutMs ?? 4500;
  const doFetch: ProxyFetcherFn = options.proxyFetch || fetchViaEdgeProxy;

  const fetchOneLang = async (lang: 'vi' | 'en', term: string): Promise<BioWikiSummary | null> => {
    if (!term) return null;
    const slug = encodeURIComponent(term.replace(/\s+/g, '_'));
    const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${slug}`;
    const res = await doFetch<WikiRestSummaryPayload>(url, {
      profile: 'SCIENCE_STATIC',
      category: 'science',
      format: 'json',
      timeoutMs,
    });
    if (!res.ok || !res.data) return null;
    if (String(res.data.type || '').toLowerCase() === 'disambiguation') return null;
    const rawExtract = stripInlineTags(res.data.extract || '');
    if (!rawExtract || rawExtract.length < 25) return null;

    const title = stripInlineTags(res.data.title || term);
    const pageUrl =
      res.data.content_urls?.desktop?.page ||
      `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/\s+/g, '_'))}`;

    return {
      title,
      lang,
      extract: rawExtract.slice(0, 650),
      url: pageUrl,
    };
  };

  // Try Vietnamese Wikipedia first, then auto-fallback to English Wikipedia
  let summary = await fetchOneLang('vi', cleanVi);
  if (!summary && cleanEn) {
    summary = await fetchOneLang('en', cleanEn);
  }
  if (!summary && cleanVi && cleanVi.toLowerCase() !== cleanEn.toLowerCase()) {
    summary = await fetchOneLang('en', cleanVi);
  }

  if (summary) {
    lruSet(bioWikiRamCache, cacheKey, summary);
  }
  return summary;
}

/**
 * Unified Biology RAG coordinator supporting 'pubmed', 'gene', and 'hybrid' modes.
 * Degrades cleanly offline ({ ok: false, warning }) without ever throwing into chat UI.
 */
export async function runBiologyRagQuery(
  rawQuery: string,
  options: {
    mode?: 'pubmed' | 'gene' | 'hybrid';
    maxResults?: number;
    pmidOverride?: string;
    geneSymbol?: string;
    timeoutMs?: number;
    proxyFetch?: ProxyFetcherFn;
  } = {}
): Promise<BioRagBundle> {
  const cleanQuery = sanitizeBioQueryInput(rawQuery);
  const mappedQuery = normalizeBioSearchQuery(cleanQuery);
  const mode = options.mode || 'hybrid';
  const nowIso = new Date().toISOString();

  let articles: PubMedArticleSummary[] = [];
  let gene: NcbiGeneSummary | undefined;
  let wiki: BioWikiSummary | undefined;
  let warning: string | undefined;

  try {
    if (mode === 'pubmed') {
      const pmRes = await searchPubMedArticles(cleanQuery, {
        maxResults: options.maxResults ?? 4,
        fetchAbstracts: true,
        pmidOverride: options.pmidOverride,
        timeoutMs: options.timeoutMs ?? 4500,
        proxyFetch: options.proxyFetch,
      });
      articles = pmRes.articles;
      warning = pmRes.warning;
    } else if (mode === 'gene') {
      const sym = options.geneSymbol || mappedQuery || cleanQuery;
      const g = await fetchNcbiGene(sym, {
        timeoutMs: options.timeoutMs ?? 4500,
        proxyFetch: options.proxyFetch,
      });
      if (g) {
        gene = g;
      } else {
        warning = `Không tìm thấy thông tin gen "${sym}" trên NCBI Gene.`;
      }
      // Also attach up to 2 related PubMed papers if gene found (graceful)
      if (g) {
        const pmRes = await searchPubMedArticles(`${g.symbol} human gene`, {
          maxResults: 2,
          fetchAbstracts: false,
          timeoutMs: options.timeoutMs ?? 4500,
          proxyFetch: options.proxyFetch,
        });
        articles = pmRes.articles;
      }
    } else {
      // Hybrid: Wikipedia Science + top PubMed articles in parallel
      const [wikiRes, pmRes] = await Promise.allSettled([
        fetchBioWikiSummary(cleanQuery, mappedQuery, {
          timeoutMs: options.timeoutMs ?? 4500,
          proxyFetch: options.proxyFetch,
        }),
        searchPubMedArticles(cleanQuery, {
          maxResults: options.maxResults ?? 3,
          fetchAbstracts: true,
          pmidOverride: options.pmidOverride,
          timeoutMs: options.timeoutMs ?? 4500,
          proxyFetch: options.proxyFetch,
        }),
      ]);

      if (wikiRes.status === 'fulfilled' && wikiRes.value) {
        wiki = wikiRes.value;
      }
      if (pmRes.status === 'fulfilled' && pmRes.value.articles.length > 0) {
        articles = pmRes.value.articles;
      } else if (pmRes.status === 'fulfilled' && pmRes.value.warning && !wiki) {
        warning = pmRes.value.warning;
      }
    }
  } catch {
    warning = 'Không thể truy cập nguồn sinh học trực tuyến lúc này (chế độ ngoại tuyến).';
  }

  // Build verified Tier-1 sources
  const rawSources: VerifiedSourceItem[] = [];
  if (gene) {
    const scored = scoreSourceAuthority(gene.url);
    rawSources.push({
      id: `ncbi-gene-${gene.geneId}`,
      title: `NCBI Gene — ${gene.symbol} (${gene.organism})`,
      domain: scored.domain,
      url: gene.url,
      tier: scored.tier,
      score: scored.score,
      fetchedAt: nowIso,
    });
  }
  for (const art of articles.slice(0, 4)) {
    const scored = scoreSourceAuthority(art.url);
    rawSources.push({
      id: `pubmed-${art.pmid}`,
      title: `PubMed PMID:${art.pmid} — ${art.title.slice(0, 75)}`,
      domain: scored.domain,
      url: art.url,
      tier: scored.tier,
      score: scored.score,
      fetchedAt: nowIso,
    });
  }
  if (wiki) {
    const scored = scoreSourceAuthority(wiki.url);
    rawSources.push({
      id: `wiki-${wiki.lang}-${wiki.title.toLowerCase().slice(0, 28)}`,
      title: `Wikipedia (${wiki.lang.toUpperCase()}) — ${wiki.title}`,
      domain: scored.domain,
      url: wiki.url,
      tier: scored.tier,
      score: scored.score,
      fetchedAt: nowIso,
    });
  }

  const sources = sanitizeVerifiedSources(rawSources, nowIso);

  // Build evidence text
  const evidenceParts: string[] = [];
  if (gene) {
    evidenceParts.push(
      `NCBI Gene ${gene.symbol} (GeneID: ${gene.geneId}, ${gene.organism}, Chr ${gene.chromosome || 'N/A'} ${gene.mapLocation || ''}): ${gene.description}. ${gene.summary}`
    );
  }
  if (wiki) {
    evidenceParts.push(`Wikipedia (${wiki.lang.toUpperCase()} — ${wiki.title}): ${wiki.extract}`);
  }
  for (const art of articles.slice(0, 3)) {
    const absSnippet = art.abstractSections?.[0]?.text?.slice(0, 220) || '';
    evidenceParts.push(
      `${art.citationShort} | ${art.title}${absSnippet ? ` — ${absSnippet}` : ''}`
    );
  }

  const ok = Boolean(gene || wiki || articles.length > 0);
  return {
    ok,
    query: cleanQuery,
    mappedQuery,
    articles,
    ...(gene ? { gene } : {}),
    ...(wiki ? { wiki } : {}),
    sources,
    evidenceText: evidenceParts.join('\n'),
    ...(!ok && !warning ? { warning: 'Chưa tìm thấy dữ liệu khớp từ PubMed/NCBI/Wikipedia.' } : warning ? { warning } : {}),
  };
}

// ============================================================================
// 6. OFFLINE MOLECULAR BIOLOGY & GENETICS TOOLS (0ms, PURE TYPESCRIPT)
// ============================================================================

const CODON_TABLE: Readonly<Record<string, { short: string; three: string }>> = {
  UUU: { short: 'F', three: 'Phe' }, UUC: { short: 'F', three: 'Phe' },
  UUA: { short: 'L', three: 'Leu' }, UUG: { short: 'L', three: 'Leu' },
  CUU: { short: 'L', three: 'Leu' }, CUC: { short: 'L', three: 'Leu' },
  CUA: { short: 'L', three: 'Leu' }, CUG: { short: 'L', three: 'Leu' },
  AUU: { short: 'I', three: 'Ile' }, AUC: { short: 'I', three: 'Ile' },
  AUA: { short: 'I', three: 'Ile' }, AUG: { short: 'M', three: 'Met' },
  GUU: { short: 'V', three: 'Val' }, GUC: { short: 'V', three: 'Val' },
  GUA: { short: 'V', three: 'Val' }, GUG: { short: 'V', three: 'Val' },

  UCU: { short: 'S', three: 'Ser' }, UCC: { short: 'S', three: 'Ser' },
  UCA: { short: 'S', three: 'Ser' }, UCG: { short: 'S', three: 'Ser' },
  CCU: { short: 'P', three: 'Pro' }, CCC: { short: 'P', three: 'Pro' },
  CCA: { short: 'P', three: 'Pro' }, CCG: { short: 'P', three: 'Pro' },
  ACU: { short: 'T', three: 'Thr' }, ACC: { short: 'T', three: 'Thr' },
  ACA: { short: 'T', three: 'Thr' }, ACG: { short: 'T', three: 'Thr' },
  GCU: { short: 'A', three: 'Ala' }, GCC: { short: 'A', three: 'Ala' },
  GCA: { short: 'A', three: 'Ala' }, GCG: { short: 'A', three: 'Ala' },

  UAU: { short: 'Y', three: 'Tyr' }, UAC: { short: 'Y', three: 'Tyr' },
  UAA: { short: '*', three: 'Stop' }, UAG: { short: '*', three: 'Stop' },
  CAU: { short: 'H', three: 'His' }, CAC: { short: 'H', three: 'His' },
  CAA: { short: 'Q', three: 'Gln' }, CAG: { short: 'Q', three: 'Gln' },
  AAU: { short: 'N', three: 'Asn' }, AAC: { short: 'N', three: 'Asn' },
  AAA: { short: 'K', three: 'Lys' }, AAG: { short: 'K', three: 'Lys' },
  GAU: { short: 'D', three: 'Asp' }, GAC: { short: 'D', three: 'Asp' },
  GAA: { short: 'E', three: 'Glu' }, GAG: { short: 'E', three: 'Glu' },

  UGU: { short: 'C', three: 'Cys' }, UGC: { short: 'C', three: 'Cys' },
  UGA: { short: '*', three: 'Stop' }, UGG: { short: 'W', three: 'Trp' },
  CGU: { short: 'R', three: 'Arg' }, CGC: { short: 'R', three: 'Arg' },
  CGA: { short: 'R', three: 'Arg' }, CGG: { short: 'R', three: 'Arg' },
  AGU: { short: 'S', three: 'Ser' }, AGC: { short: 'S', three: 'Ser' },
  AGA: { short: 'R', three: 'Arg' }, AGG: { short: 'R', three: 'Arg' },
  GGU: { short: 'G', three: 'Gly' }, GGC: { short: 'G', three: 'Gly' },
  GGA: { short: 'G', three: 'Gly' }, GGG: { short: 'G', three: 'Gly' },
};

const MAX_SEQUENCE_LENGTH = 2000;

/**
 * Pure TypeScript 0ms offline DNA / RNA analyzer:
 * Supports FASTA header stripping, strict alphabet guard (A/T/G/C or A/U/G/C, <= 2000 nt),
 * GC%, reverse complement (5'->3'), mRNA, 64-codon protein translation (ORF from AUG or index 0), and Tm estimate.
 */
export function analyzeDnaRnaSequence(
  rawInput: string,
  options: { translateFromStartCodon?: boolean } = {}
): DnaRnaAnalysisResult {
  if (typeof rawInput !== 'string' || !rawInput.trim()) {
    return { ok: false, error: 'Trình tự DNA/RNA đang trống.' };
  }

  // Strip FASTA header lines (>...) and whitespace only
  const cleanedLines = rawInput
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => !line.trim().startsWith('>'));

  const seq = cleanedLines.join('').replace(/\s+/g, '').toUpperCase();
  if (!seq) {
    return { ok: false, error: 'Không tìm thấy nucleotide hợp lệ sau dòng tiêu đề FASTA.' };
  }

  if (seq.length > MAX_SEQUENCE_LENGTH) {
    return {
      ok: false,
      error: `Trình tự dài ${seq.length} nt, vượt giới hạn an toàn ${MAX_SEQUENCE_LENGTH} nt.`,
    };
  }

  const invalidMatch = seq.match(/[^ATUGC]/);
  if (invalidMatch) {
    return {
      ok: false,
      error: `Trình tự chứa ký tự không hợp lệ "${invalidMatch[0]}". Chỉ chấp nhận A, T, G, C (DNA) hoặc A, U, G, C (RNA).`,
    };
  }

  const hasT = seq.includes('T');
  const hasU = seq.includes('U');
  if (hasT && hasU) {
    return {
      ok: false,
      error: 'Trình tự không hợp lệ: không được trộn lẫn cả T (DNA) và U (RNA).',
    };
  }

  const type: 'DNA' | 'RNA' = hasU ? 'RNA' : 'DNA';
  let A = 0;
  let T_or_U = 0;
  let G = 0;
  let C = 0;
  for (let i = 0; i < seq.length; i++) {
    const ch = seq[i];
    if (ch === 'A') A++;
    else if (ch === 'T' || ch === 'U') T_or_U++;
    else if (ch === 'G') G++;
    else if (ch === 'C') C++;
  }

  const length = seq.length;
  const gcPercent = Number((((G + C) / length) * 100).toFixed(2));

  // Reverse complement (5' -> 3')
  const compChars: string[] = new Array(length);
  for (let i = 0; i < length; i++) {
    const ch = seq[length - 1 - i];
    if (ch === 'A') compChars[i] = type === 'DNA' ? 'T' : 'U';
    else if (ch === 'T' || ch === 'U') compChars[i] = 'A';
    else if (ch === 'G') compChars[i] = 'C';
    else compChars[i] = 'G';
  }
  const reverseComplement = compChars.join('');

  // Coding strand 5'->3' to mRNA
  const mRnaSequence = type === 'DNA' ? seq.replace(/T/g, 'U') : seq;

  // Translate using standard 64-codon genetic code
  const useStartCodon = options.translateFromStartCodon ?? true;
  const augIdx = useStartCodon ? mRnaSequence.indexOf('AUG') : -1;
  const startIdx = augIdx >= 0 ? augIdx : 0;

  const shortAA: string[] = [];
  const threeAA: string[] = [];
  let stoppedAtCodon: string | undefined;

  for (let i = startIdx; i + 2 < mRnaSequence.length; i += 3) {
    const codon = mRnaSequence.slice(i, i + 3);
    const aa = CODON_TABLE[codon];
    if (!aa) break;
    if (aa.short === '*') {
      stoppedAtCodon = codon;
      break;
    }
    shortAA.push(aa.short);
    threeAA.push(aa.three);
  }

  // Melting temperature estimate (Wallace rule for < 14 nt; empirical estimate for >= 14 nt)
  let estimatedTmC: number;
  let tmMethod: string;
  if (length < 14) {
    estimatedTmC = Number((2 * (A + T_or_U) + 4 * (G + C)).toFixed(2));
    tmMethod = 'Wallace (2(A+T)+4(G+C))';
  } else {
    estimatedTmC = Number((64.9 + (41 * (G + C - 16.4)) / length).toFixed(2));
    tmMethod = 'Ước tính thực nghiệm (≥14 nt)';
  }

  return {
    ok: true,
    type,
    sequence: seq,
    length,
    counts: { A, T_or_U, G, C },
    gcPercent,
    reverseComplement,
    mRnaSequence,
    proteinShort: shortAA.join(''),
    proteinThreeLetter: threeAA.join('-'),
    orfStartIndex: startIdx,
    ...(stoppedAtCodon ? { stoppedAtCodon } : {}),
    estimatedTmC,
    tmMethod,
    isEstimate: true,
  };
}

function roundClean(num: number, decimals = 6): number {
  const factor = Math.pow(10, decimals);
  return Math.round((num + Number.EPSILON) * factor) / factor;
}

/**
 * Pure TypeScript 0ms Hardy-Weinberg Equilibrium calculator.
 * Supports either allele frequency (p or q in [0, 1]) or observed genotype counts (AA, Aa, aa >= 0, sum > 0).
 */
export function computeHardyWeinberg(input: HardyWeinbergInput): HardyWeinbergResult {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Thiếu dữ liệu đầu vào Hardy-Weinberg.' };
  }

  const hasCounts =
    typeof input.AA === 'number' &&
    typeof input.Aa === 'number' &&
    typeof input.aa === 'number';

  if (hasCounts) {
    const AA = input.AA!;
    const Aa = input.Aa!;
    const aa = input.aa!;
    if (
      !Number.isFinite(AA) ||
      !Number.isFinite(Aa) ||
      !Number.isFinite(aa) ||
      AA < 0 ||
      Aa < 0 ||
      aa < 0
    ) {
      return { ok: false, error: 'Số lượng cá thể AA, Aa, aa phải là số không âm hợp lệ.' };
    }
    const total = AA + Aa + aa;
    if (total <= 0) {
      return { ok: false, error: 'Tổng số cá thể (AA + Aa + aa) phải lớn hơn 0.' };
    }

    const p = roundClean((2 * AA + Aa) / (2 * total), 6);
    const q = roundClean(1 - p, 6);
    const freqAA = roundClean(p * p, 6);
    const freqAa = roundClean(2 * p * q, 6);
    const freqaa = roundClean(q * q, 6);

    const expAA = roundClean(total * freqAA, 4);
    const expAa = roundClean(total * freqAa, 4);
    const expaa = roundClean(total * freqaa, 4);

    let chiSq = 0;
    if (expAA > 0) chiSq += ((AA - expAA) * (AA - expAA)) / expAA;
    if (expAa > 0) chiSq += ((Aa - expAa) * (Aa - expAa)) / expAa;
    if (expaa > 0) chiSq += ((aa - expaa) * (aa - expaa)) / expaa;
    const chiSquare = roundClean(chiSq, 4);

    return {
      ok: true,
      mode: 'observed_counts',
      p,
      q,
      expectedFrequencies: { AA: freqAA, Aa: freqAa, aa: freqaa },
      totalIndividuals: total,
      observedCounts: { AA, Aa, aa },
      expectedCounts: { AA: expAA, Aa: expAa, aa: expaa },
      chiSquare,
      df: 1,
      isInEquilibrium: chiSquare <= 3.841,
    };
  }

  // Allele frequency mode (p or q)
  const hasP = typeof input.p === 'number' && Number.isFinite(input.p);
  const hasQ = typeof input.q === 'number' && Number.isFinite(input.q);
  if (!hasP && !hasQ) {
    return {
      ok: false,
      error: 'Nhập tần số alen p (hoặc q trong [0, 1]) hoặc số cá thể quan sát (AA, Aa, aa).',
    };
  }

  let pVal: number;
  let qVal: number;
  if (hasP && hasQ) {
    if (input.p! < 0 || input.p! > 1 || input.q! < 0 || input.q! > 1) {
      return { ok: false, error: 'Tần số alen p và q phải nằm trong đoạn [0, 1].' };
    }
    if (Math.abs(input.p! + input.q! - 1) > 0.015) {
      return { ok: false, error: 'Tổng tần số alen p + q phải bằng 1.' };
    }
    pVal = roundClean(input.p!, 6);
    qVal = roundClean(1 - pVal, 6);
  } else if (hasP) {
    if (input.p! < 0 || input.p! > 1) {
      return { ok: false, error: 'Tần số alen p phải nằm trong đoạn [0, 1].' };
    }
    pVal = roundClean(input.p!, 6);
    qVal = roundClean(1 - pVal, 6);
  } else {
    if (input.q! < 0 || input.q! > 1) {
      return { ok: false, error: 'Tần số alen q phải nằm trong đoạn [0, 1].' };
    }
    qVal = roundClean(input.q!, 6);
    pVal = roundClean(1 - qVal, 6);
  }

  return {
    ok: true,
    mode: 'allele_frequency',
    p: pVal,
    q: qVal,
    expectedFrequencies: {
      AA: roundClean(pVal * pVal, 6),
      Aa: roundClean(2 * pVal * qVal, 6),
      aa: roundClean(qVal * qVal, 6),
    },
  };
}
