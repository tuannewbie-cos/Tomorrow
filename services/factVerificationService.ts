// services/factVerificationService.ts — Tomorrow v4.22 (Day 26)
// Deterministic, 0-token (< 3ms) Finance & Science Fact Verification & Numeric Cross-Check Engine

import { isCasualEmotionalChitChat } from './personaRouter';

export type VerificationScope = 'SKIP' | 'FINANCE' | 'SCIENCE' | 'HYBRID';
export type SourceTrustTier =
  | 'LOCAL_ENGINE'
  | 'TIER_1_PRIMARY'
  | 'TIER_2_MAINSTREAM'
  | 'TIER_3_UNVERIFIED';
export type VerificationLevel =
  | 'VERIFIED_HIGH'
  | 'VERIFIED_MEDIUM'
  | 'CAUTION_UNVERIFIED';
export type VerificationBasis =
  | 'LOCAL_COMPUTE'
  | 'LIVE_SOURCE'
  | 'SCIENCE_REFERENCE'
  | 'PDF_DOCUMENT'
  | 'MODEL_ONLY';

export interface VerifiedSourceItem {
  id: string;
  title: string;
  domain: string;
  url?: string;
  tier: SourceTrustTier;
  score: number; // 0..100
  fetchedAt?: string;
}

export interface FactVerificationWarning {
  code:
    | 'NUMERIC_MISMATCH'
    | 'UNVERIFIED_LIVE_CLAIM'
    | 'MODEL_ONLY_NUMBERS'
    | 'LOW_TRUST_SOURCE'
    | 'VISION_LOW_CLARITY_WARNING';
  message: string;
}

export interface FactVerificationReport {
  scope: Exclude<VerificationScope, 'SKIP'>;
  level: VerificationLevel;
  score: number; // 0..100
  basis: VerificationBasis;
  badgeLabel: string;
  checkedClaimsCount: number;
  groundedClaimsCount: number;
  sources: VerifiedSourceItem[]; // Max 5 clean deduplicated sources
  warnings: FactVerificationWarning[]; // Max 3 concise warnings
  verifiedAt: string; // ISO string
}

export interface ClassifyVerificationScopeInput {
  userMessage: string;
  personaMode?: string;
  expertDomain?: string;
  intentMode?: string;
  hasLocalFinanceEngine?: boolean;
  hasLiveMarketData?: boolean;
  hasPdfContext?: boolean;
  hasWebResearch?: boolean;
  hasScienceContext?: boolean;
  hasLocalStemEngine?: boolean;
}

export interface NumericClaim {
  raw: string;
  value: number;
  unit?: string;
  label?: string;
  isLivePriceLike?: boolean;
  contextSnippet?: string;
}

export interface RawSourceInput {
  id?: string;
  title?: string;
  domain?: string;
  url?: string;
  source?: string;
  engineTag?: string;
  category?: string;
  tier?: SourceTrustTier | number;
  score?: number;
  fetchedAt?: string;
}

export interface VerifyAssistantResponseInput {
  scope: Exclude<VerificationScope, 'SKIP'>;
  userMessage: string;
  assistantText: string;
  evidenceText?: string;
  sources?: Array<VerifiedSourceItem | RawSourceInput>;
  basisHint?: VerificationBasis;
  visionLowClarity?: boolean;
  visionClarityAdvisory?: string;
  now?: Date;
}

const LOCAL_ENGINE_TAGS: Record<string, { title: string; domain: string; score: number }> = {
  'local:quant-calculator': {
    title: 'Quant Calculator Engine (Cục bộ)',
    domain: 'local:quant-calculator',
    score: 98,
  },
  'local:financial-analyzer': {
    title: 'Financial Statement Analyzer (Cục bộ)',
    domain: 'local:financial-analyzer',
    score: 98,
  },
  'local:chart-indicators': {
    title: 'Technical Indicator Engine MA/RSI (Cục bộ)',
    domain: 'local:chart-indicators',
    score: 98,
  },
  'local:student-budget': {
    title: 'Student Budget Engine (Cục bộ)',
    domain: 'local:student-budget',
    score: 98,
  },
  'local:pdf-reader': {
    title: 'Local PDF Reader (pdf.js)',
    domain: 'local:pdf-reader',
    score: 98,
  },
  'local:red-team-stress-test': {
    title: 'Red-Team Stress-Test Engine (Cục bộ)',
    domain: 'local:red-team-stress-test',
    score: 98,
  },
  'local:pyodide-wasm': {
    title: 'Pyodide WASM (SymPy/NumPy)',
    domain: 'local:pyodide-wasm',
    score: 98,
  },
  'local_wasm_pyodide': {
    title: 'Pyodide WASM (SymPy/NumPy)',
    domain: 'local:pyodide-wasm',
    score: 98,
  },
  'local:physics-mechanics': {
    title: 'Local Physics & Mechanics Engine (SI)',
    domain: 'local:physics-mechanics',
    score: 98,
  },
  'local_physics_engine': {
    title: 'Local Physics & Mechanics Engine (SI)',
    domain: 'local:physics-mechanics',
    score: 98,
  },
  'local:physics-plotter': {
    title: 'Local Interactive Plotter Engine (SVG)',
    domain: 'local:physics-plotter',
    score: 98,
  },
  'local_plotter_engine': {
    title: 'Local Interactive Plotter Engine (SVG)',
    domain: 'local:physics-plotter',
    score: 98,
  },
  'local:chemistry-engine': {
    title: 'Động cơ Hóa học Cục bộ',
    domain: 'local:chemistry-engine',
    score: 98,
  },
  'local_chem_engine': {
    title: 'Động cơ Hóa học Cục bộ',
    domain: 'local:chemistry-engine',
    score: 98,
  },
  'local:periodic-table': {
    title: 'Bảng Tuần Hoàn 118 Nguyên Tố (IUPAC)',
    domain: 'local:periodic-table',
    score: 98,
  },
  'local_periodic_engine': {
    title: 'Bảng Tuần Hoàn 118 Nguyên Tố (IUPAC)',
    domain: 'local:periodic-table',
    score: 98,
  },
  'local:molecule-engine': {
    title: 'Động cơ Cấu trúc Phân tử 2D/3D (Cục bộ)',
    domain: 'local:molecule-engine',
    score: 98,
  },
  'pubchem_3d_structure': {
    title: 'Cấu trúc Phân tử 3D (PubChem / Cục bộ)',
    domain: 'pubchem.ncbi.nlm.nih.gov',
    score: 98,
  },
  'local:biology-engine': {
    title: 'Động cơ Sinh học Phân tử & Di truyền (Cục bộ)',
    domain: 'local:biology-engine',
    score: 98,
  },
  'local_biology_engine': {
    title: 'Động cơ Sinh học Phân tử & Di truyền (Cục bộ)',
    domain: 'local:biology-engine',
    score: 98,
  },
  'local:electronics-calculator': {
    title: 'Electronics Circuit Engine (Local)',
    domain: 'local:electronics-calculator',
    score: 98,
  },
  'local_electronics_calc': {
    title: 'Electronics Circuit Engine (Local)',
    domain: 'local:electronics-calculator',
    score: 98,
  },
  'local:mcu-pinout': {
    title: 'MCU Pinout & Schematic Atlas (Local)',
    domain: 'local:mcu-pinout',
    score: 98,
  },
  'local_mcu_pinout': {
    title: 'MCU Pinout & Schematic Atlas (Local)',
    domain: 'local:mcu-pinout',
    score: 98,
  },
  'local:live-code-sandbox': {
    title: 'Live Code Sandbox (Pyodide WASM / Isolated Iframe)',
    domain: 'local:live-code-sandbox',
    score: 98,
  },
  'local_code_sandbox': {
    title: 'Live Code Sandbox (Pyodide WASM / Isolated Iframe)',
    domain: 'local:live-code-sandbox',
    score: 98,
  },
  'local:algorithm-lab': {
    title: 'Local Algorithm & Complexity Lab',
    domain: 'local:algorithm-lab',
    score: 98,
  },
  'local_algo_lab': {
    title: 'Local Algorithm & Complexity Lab',
    domain: 'local:algorithm-lab',
    score: 98,
  },
  'local:lab-cheatsheet': {
    title: 'Offline STEM Formula Cheatsheet (Local)',
    domain: 'local:lab-cheatsheet',
    score: 98,
  },
  'local_lab_cheatsheet': {
    title: 'Offline STEM Formula Cheatsheet (Local)',
    domain: 'local:lab-cheatsheet',
    score: 98,
  },
};

const TIER_1_DOMAIN_SCORES: Record<string, number> = {
  'arxiv.org': 95,
  'export.arxiv.org': 95,
  'semanticscholar.org': 91,
  'api.semanticscholar.org': 91,
  'ncbi.nlm.nih.gov': 95,
  'pubmed.ncbi.nlm.nih.gov': 95,
  'eutils.ncbi.nlm.nih.gov': 95,
  'pubchem.ncbi.nlm.nih.gov': 95,
  'nature.com': 94,
  'science.org': 94,
  'ieee.org': 93,
  'reuters.com': 92,
  'feeds.reuters.com': 92,
  'bbc.co.uk': 90,
  'feeds.bbci.co.uk': 90,
  'bbc.com': 90,
  'finance.yahoo.com': 90,
  'query1.finance.yahoo.com': 90,
  'query2.finance.yahoo.com': 90,
  'coingecko.com': 89,
  'api.coingecko.com': 89,
  'binance.com': 89,
  'api.binance.com': 89,
  'open.er-api.com': 88,
  'open-meteo.com': 88,
  'api.open-meteo.com': 88,
  'sjc.com.vn': 88,
  'wikipedia.org': 85,
  'vi.wikipedia.org': 85,
  'en.wikipedia.org': 85,
};

const TIER_2_DOMAIN_SCORES: Record<string, number> = {
  'bloomberg.com': 80,
  'ft.com': 80,
  'cnbc.com': 78,
  'investopedia.com': 78,
  'vnexpress.net': 76,
  'cafef.vn': 76,
  's.cafef.vn': 76,
  'vietstock.vn': 76,
  'tuoitre.vn': 75,
  'thanhnien.vn': 75,
  'github.com': 75,
  'raw.githubusercontent.com': 75,
  'news.ycombinator.com': 74,
  'hn.algolia.com': 74,
  'theguardian.com': 74,
};

function stripDiacriticsLower(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

const CASUAL_BYPASS_EXACT = new Set([
  'yo',
  'hi',
  'hello',
  'hey',
  'helo',
  'chao',
  'chao ban',
  'chao may',
  'ok',
  'okk',
  'okkk',
  'oke',
  'okee',
  'okela',
  'uk',
  'uh',
  'uhm',
  'um',
  'aye',
  'cook',
  'sybau',
  'thoi',
  'thoi nha',
  'bye',
  'bai',
  'cam on',
  'thanks',
  'thank you',
  'tks',
  'ty',
  'met qua',
  'nay met qua',
  'buon qua',
  'chan qua',
  'ngu ngon',
]);

const FINANCE_SIGNAL_REGEX =
  /\b(p\/e|p\/b|roe|roa|irr|npv|dcf|wacc|eps|bvps|ebitda|cfo|fcf|rsi|ma20|ma50|ema|sma|gdp|cpi|cpi|fomc|fed|vn-?index|vn30|hnx|hose|sjc|xau|btc|eth|sol|bnb|usdt|usd\/vnd|eur\/vnd|ty gia|gia vang|gia co phieu|co phieu|chung khoan|crypto|bitcoin|ethereum|lai suat|lam phat|bao cao tai chinh|bctc|bang can doi ke toan|ket qua kinh doanh|luu chuyen tien te|dinh gia|lai kep|tra gop|vay von|chi tieu|ngan sach|fpt|vcb|vic|vhm|hpg|mwg|vnm|tcb|mbb|ssi|acb|aapl|nvda|msft|tsla|googl|meta|amzn)\b/i;

const SCIENCE_SIGNAL_REGEX =
  /\b(hang so|planck|avogadro|boltzmann|faraday|newton|coulomb|maxwell|einstein|schrodinger|heisenberg|toc do anh sang|khoi luong mol|phan tu khoi|cong thuc hoa hoc|cong thuc phan tu|phan ung hoa hoc|oxi hoa khu|iupac|pubchem|arxiv|pubmed|datasheet|dien tro|tu dien|cuon cam|transistor|mosfet|op-?amp|vi mach|mach dien|sinh hoc|y sinh|crispr|dna|rna|protein|enzyme|huyet ap|duong huyet|nhiet do soi|nhiet do nong chay|ban kinh trai dat|khoi luong trai dat|so nguyen tu|bang tuan hoan|nam phat minh|bai bao khoa hoc|nghien cuu khoa hoc|paper|h2so4|hcl|hno3|naoh|koh|nacl|co2|nh3|ch4|c2h5oh|ch3cooh|c6h12o6|c6h6|caco3|nahco3|h2o2|ethanol|caffeine|glucose|aspirin|ammonia|benzene|axit sunfuric|axit clohidric|axit nitric)\b/i;

const SCIENCE_UNIT_REGEX =
  /(?:\b\d+(?:[.,]\d+)?\s*(?:m\/s|km\/s|g\/mol|kg\/mol|ev|mev|gev|hz|khz|mhz|ghz|ohm|ω|kω|mω|ma|μa|mv|kv|kj|kpa|mpa|atm|nm|μm|j\.?s|j·s)\b|\d+(?:[.,]\d+)?\s*(?:×|x|\*)\s*10\^?[-−+]?\d+|\d+(?:[.,]\d+)?e[-+]\d+)/i;

const SCIENCE_EXPERT_DOMAINS = new Set([
  'STEM_PHYSICS_MECH',
  'STEM_PHYSICS_MECHANICS',
  'STEM_CHEM_BIO',
  'STEM_ELECTRONICS',
  'STEM_SCIENCE',
]);

/**
 * Classifies whether a user turn needs deterministic fact verification.
 * Returns 'SKIP' immediately for casual / emotional / ping / stop turns (0ms overhead).
 */
export function classifyVerificationScope(
  input: ClassifyVerificationScopeInput
): VerificationScope {
  const rawMessage = (input.userMessage || '').trim();
  const intent = (input.intentMode || '').toUpperCase();

  if (intent === 'STOP_SIGNAL' || intent === 'PING') {
    return 'SKIP';
  }
  if (rawMessage && isCasualEmotionalChitChat(rawMessage)) {
    return 'SKIP';
  }

  const normalized = stripDiacriticsLower(rawMessage)
    .replace(/[:;3<>()!?.,~^*_'"`]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const hasExplicitEngine = Boolean(
    input.hasLocalFinanceEngine ||
      input.hasLiveMarketData ||
      input.hasScienceContext ||
      input.hasLocalStemEngine
  );

  if (!hasExplicitEngine) {
    if (!normalized || CASUAL_BYPASS_EXACT.has(normalized)) {
      return 'SKIP';
    }
  }

  const domain = (input.expertDomain || '').toUpperCase();
  const hasFinanceKeyword = FINANCE_SIGNAL_REGEX.test(normalized) || FINANCE_SIGNAL_REGEX.test(rawMessage);
  const hasScienceKeyword =
    SCIENCE_SIGNAL_REGEX.test(normalized) ||
    SCIENCE_SIGNAL_REGEX.test(rawMessage) ||
    SCIENCE_UNIT_REGEX.test(rawMessage);

  const isFinance = Boolean(
    input.hasLocalFinanceEngine ||
      input.hasLiveMarketData ||
      domain === 'FINANCE_QUANT' ||
      hasFinanceKeyword
  );

  const isScience = Boolean(
    input.hasScienceContext ||
      input.hasLocalStemEngine ||
      SCIENCE_EXPERT_DOMAINS.has(domain) ||
      hasScienceKeyword
  );

  if (!isFinance && !isScience) {
    if (input.personaMode === 'COMPANION_MIRROR') {
      return 'SKIP';
    }
    return 'SKIP';
  }

  if (isFinance && isScience) {
    return 'HYBRID';
  }
  return isFinance ? 'FINANCE' : 'SCIENCE';
}

/**
 * Validates that an external URL is clean and not a raw Google News RSS redirect or malformed link.
 */
export function isCleanSourceUrl(rawUrl?: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (lower.includes('news.google.com/rss/articles/') || lower.includes('news.google.com/rss/')) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Extracts normalized clean hostname from a URL or domain string.
 */
export function extractCleanDomain(urlOrDomain?: string): string {
  if (!urlOrDomain || typeof urlOrDomain !== 'string') return '';
  const trimmed = urlOrDomain.trim();
  if (!trimmed) return '';
  if (trimmed.toLowerCase().startsWith('local:')) {
    return trimmed.toLowerCase();
  }
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const u = new URL(withProto);
    return u.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return trimmed
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split('/')[0]
      .trim();
  }
}

/**
 * Scores source authority based on Tomorrow's deterministic domain trust tiers.
 */
export function scoreSourceAuthority(
  urlOrDomain?: string,
  engineTag?: string
): { tier: SourceTrustTier; score: number; domain: string } {
  const tagCandidate = (engineTag || '').trim().toLowerCase();
  if (tagCandidate && LOCAL_ENGINE_TAGS[tagCandidate]) {
    return {
      tier: 'LOCAL_ENGINE',
      score: LOCAL_ENGINE_TAGS[tagCandidate].score,
      domain: LOCAL_ENGINE_TAGS[tagCandidate].domain,
    };
  }

  const rawCandidate = (urlOrDomain || '').trim().toLowerCase();
  if (rawCandidate && LOCAL_ENGINE_TAGS[rawCandidate]) {
    return {
      tier: 'LOCAL_ENGINE',
      score: LOCAL_ENGINE_TAGS[rawCandidate].score,
      domain: LOCAL_ENGINE_TAGS[rawCandidate].domain,
    };
  }

  const domain = extractCleanDomain(urlOrDomain);
  if (!domain) {
    return { tier: 'TIER_3_UNVERIFIED', score: 45, domain: 'unknown' };
  }

  if (TIER_1_DOMAIN_SCORES[domain] !== undefined) {
    return { tier: 'TIER_1_PRIMARY', score: TIER_1_DOMAIN_SCORES[domain], domain };
  }
  for (const [d, s] of Object.entries(TIER_1_DOMAIN_SCORES)) {
    if (domain.endsWith(`.${d}`)) {
      return { tier: 'TIER_1_PRIMARY', score: s, domain };
    }
  }

  if (TIER_2_DOMAIN_SCORES[domain] !== undefined) {
    return { tier: 'TIER_2_MAINSTREAM', score: TIER_2_DOMAIN_SCORES[domain], domain };
  }
  for (const [d, s] of Object.entries(TIER_2_DOMAIN_SCORES)) {
    if (domain.endsWith(`.${d}`)) {
      return { tier: 'TIER_2_MAINSTREAM', score: s, domain };
    }
  }

  return { tier: 'TIER_3_UNVERIFIED', score: 45, domain };
}

/**
 * Sanitizes, scores, deduplicates, and caps sources to max 5 clean items.
 * Automatically filters out raw Google News RSS redirect URLs and malformed URLs.
 */
export function sanitizeVerifiedSources(
  rawSources: Array<VerifiedSourceItem | RawSourceInput> = [],
  fetchedAtFallback?: string
): VerifiedSourceItem[] {
  const result: VerifiedSourceItem[] = [];
  const seenKeys = new Set<string>();

  for (const item of rawSources) {
    if (!item) continue;
    const rawCategory =
      'category' in item && typeof item.category === 'string'
        ? item.category.trim().toLowerCase()
        : '';
    const rawEngineTag =
      'engineTag' in item && typeof item.engineTag === 'string'
        ? item.engineTag.trim().toLowerCase()
        : rawCategory && LOCAL_ENGINE_TAGS[rawCategory]
          ? rawCategory
          : item.domain?.toLowerCase().startsWith('local:')
            ? item.domain.toLowerCase()
            : '';

    if (rawEngineTag && LOCAL_ENGINE_TAGS[rawEngineTag]) {
      const meta = LOCAL_ENGINE_TAGS[rawEngineTag];
      if (seenKeys.has(meta.domain)) continue;
      seenKeys.add(meta.domain);
      result.push({
        id: item.id || `src-${meta.domain}`,
        title: (item.title || meta.title).trim().slice(0, 110),
        domain: meta.domain,
        tier: 'LOCAL_ENGINE',
        score: meta.score,
        fetchedAt: item.fetchedAt || fetchedAtFallback,
      });
      continue;
    }

    const rawUrl = typeof item.url === 'string' ? item.url.trim() : '';
    if (rawUrl) {
      if (!isCleanSourceUrl(rawUrl)) {
        // Strictly drop raw news.google.com/rss/articles/... or invalid URLs
        continue;
      }
      const scored = scoreSourceAuthority(rawUrl);
      const dedupeKey = rawUrl.toLowerCase().replace(/\/+$/, '');
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);
      result.push({
        id: item.id || `src-${result.length + 1}-${scored.domain}`,
        title: (item.title || ('source' in item && item.source) || scored.domain).trim().slice(0, 110),
        domain: scored.domain,
        url: rawUrl,
        tier: scored.tier,
        score: scored.score,
        fetchedAt: item.fetchedAt || fetchedAtFallback,
      });
      continue;
    }

    const domainOnly = extractCleanDomain(item.domain || ('source' in item ? item.source : ''));
    if (domainOnly && domainOnly !== 'unknown' && !domainOnly.includes('news.google.com')) {
      const scored = scoreSourceAuthority(domainOnly);
      const dedupeKey = `dom:${scored.domain}:${(item.title || '').toLowerCase()}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);
      result.push({
        id: item.id || `src-${result.length + 1}-${scored.domain}`,
        title: (item.title || scored.domain).trim().slice(0, 110),
        domain: scored.domain,
        tier: scored.tier,
        score: scored.score,
        fetchedAt: item.fetchedAt || fetchedAtFallback,
      });
    }
  }

  result.sort((a, b) => b.score - a.score);
  return result.slice(0, 5);
}

/**
 * Parses a numeric token (including Vietnamese/English thousands/decimal formats, k/tr/tỷ, scientific notation).
 */
export function parseFlexibleNumericToken(rawNum: string, suffix?: string): number | null {
  if (!rawNum) return null;
  let cleaned = rawNum.trim().replace(/\s+/g, '');
  if (!cleaned) return null;

  // Scientific notation: 6.626×10^-34 or 6.626e-34
  const sciMatch = cleaned.match(
    /^([+-]?\d+(?:[.,]\d+)?)(?:[×x*]10\^?([+-−]?\d+)|[eE]([+-]?\d+))$/
  );
  if (sciMatch) {
    const mantissa = Number(sciMatch[1].replace(',', '.'));
    const expStr = (sciMatch[2] || sciMatch[3] || '0').replace('−', '-');
    const exp = Number(expStr);
    if (Number.isFinite(mantissa) && Number.isFinite(exp)) {
      return mantissa * Math.pow(10, exp);
    }
    return null;
  }

  // Handle thousands separators vs decimal separators
  const hasDot = cleaned.includes('.');
  const hasComma = cleaned.includes(',');
  if (hasDot && hasComma) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      // European/VN style: 1.250,50
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // US style: 1,250.50
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = cleaned.split(',');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && /^\d+$/.test(parts[0].replace(/^[+-]/, '')))) {
      // Thousands comma: 92,450 or 1,250,000
      cleaned = cleaned.replace(/,/g, '');
    } else {
      // Decimal comma: 18,04
      cleaned = cleaned.replace(',', '.');
    }
  } else if (hasDot) {
    const parts = cleaned.split('.');
    if (parts.length > 2) {
      // Vietnamese thousands dots: 1.250.000
      cleaned = cleaned.replace(/\./g, '');
    } else if (
      parts.length === 2 &&
      parts[1].length === 3 &&
      parts[0].replace(/^[+-]/, '').length >= 1 &&
      parts[0].replace(/^[+-]/, '').length <= 3 &&
      Number(parts[0].replace(/^[+-]/, '')) >= 1 &&
      !suffix?.includes('%') &&
      /^(đ|d|vnd|dong)?$/i.test((suffix || '').trim())
    ) {
      // e.g. 150.000đ -> 150000
      cleaned = cleaned.replace(/\./g, '');
    }
  }

  const base = Number(cleaned);
  if (!Number.isFinite(base)) return null;

  const sfx = stripDiacriticsLower(suffix || '').trim();
  if (sfx === 'k' || sfx === 'nghin' || sfx === 'ngan') return base * 1e3;
  if (sfx === 'tr' || sfx === 'trieu' || sfx === 'm') return base * 1e6;
  if (sfx === 'ty' || sfx === 'ti' || sfx === 'b' || sfx === 'bn') return base * 1e9;
  return base;
}

const LABELED_METRIC_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: 'roe',
    regex: /\bROE\b(?:\s*\([^)]*\))?\s*(?:=|la|là|dat|đạt|o muc|ở mức|:|~|≈|khoang|khoảng)?\s*([+-]?\d+(?:[.,]\d+)?)\s*(%)?/gi,
  },
  {
    label: 'roa',
    regex: /\bROA\b(?:\s*\([^)]*\))?\s*(?:=|la|là|dat|đạt|o muc|ở mức|:|~|≈|khoang|khoảng)?\s*([+-]?\d+(?:[.,]\d+)?)\s*(%)?/gi,
  },
  {
    label: 'p/e',
    regex: /\bP\/E\b(?:\s*\([^)]*\))?\s*(?:=|la|là|dat|đạt|o muc|ở mức|:|~|≈|khoang|khoảng)?\s*([+-]?\d+(?:[.,]\d+)?)\s*(x|lần|lan)?/gi,
  },
  {
    label: 'p/b',
    regex: /\bP\/B\b(?:\s*\([^)]*\))?\s*(?:=|la|là|dat|đạt|o muc|ở mức|:|~|≈|khoang|khoảng)?\s*([+-]?\d+(?:[.,]\d+)?)\s*(x|lần|lan)?/gi,
  },
  {
    label: 'irr',
    regex: /\bIRR\b(?:\s*\([^)]*\))?\s*(?:=|la|là|dat|đạt|o muc|ở mức|:|~|≈)?\s*([+-]?\d+(?:[.,]\d+)?)\s*(%)?/gi,
  },
  {
    label: 'wacc',
    regex: /\bWACC\b(?:\s*\([^)]*\))?\s*(?:=|la|là|dat|đạt|:|~|≈)?\s*([+-]?\d+(?:[.,]\d+)?)\s*(%)?/gi,
  },
  {
    label: 'rsi',
    regex: /\bRSI(?:\(\d+\))?\b\s*(?:=|la|là|dat|đạt|o muc|ở mức|:|~|≈)?\s*([+-]?\d+(?:[.,]\d+)?)/gi,
  },
  {
    label: 'ma20',
    regex: /\bMA20\b\s*(?:=|la|là|:|~|≈)?\s*([+-]?\d+(?:[.,]\d+)*)\s*(k|tr|triệu|vnd|usd|đ)?/gi,
  },
  {
    label: 'ma50',
    regex: /\bMA50\b\s*(?:=|la|là|:|~|≈)?\s*([+-]?\d+(?:[.,]\d+)*)\s*(k|tr|triệu|vnd|usd|đ)?/gi,
  },
  {
    label: 'd/e',
    regex: /\bD\/E\b(?:\s*\([^)]*\))?\s*(?:=|la|là|dat|đạt|:|~|≈)?\s*([+-]?\d+(?:[.,]\d+)?)\s*(x|%)?/gi,
  },
  {
    label: 'eps',
    regex: /\bEPS\b(?:\s*\([^)]*\))?\s*(?:=|la|là|dat|đạt|:|~|≈)?\s*([+-]?\d+(?:[.,]\d+)*)\s*(k|vnd|usd|đ)?/gi,
  },
  {
    label: 'bvps',
    regex: /\bBVPS\b(?:\s*\([^)]*\))?\s*(?:=|la|là|dat|đạt|:|~|≈)?\s*([+-]?\d+(?:[.,]\d+)*)\s*(k|vnd|usd|đ)?/gi,
  },
  {
    label: 'npv',
    regex: /\bNPV\b(?:\s*\([^)]*\))?\s*(?:=|la|là|dat|đạt|:|~|≈)?\s*([+-]?\d+(?:[.,]\d+)*)\s*(k|tr|triệu|tỷ|ty|vnd|usd|đ)?/gi,
  },
  {
    label: 'fv',
    regex: /(?:\bFV\b|giá trị cuối|gia tri cuoi|tổng tích lũy|tong tich luy)(?:\s*\([^)]*\))?\s*(?:=|la|là|dat|đạt|:|~|≈)?\s*([+-]?\d+(?:[.,]\d+)*)\s*(k|tr|triệu|tỷ|ty|vnd|usd|đ)?/gi,
  },
  {
    label: 'liquidation_drop',
    regex: /(?:cháy tài khoản|chay tai khoan|ngưỡng cháy|nguong chay|liquidation)\s*(?:=|la|là|ở|o|khi\s*giảm|khi\s*giam|:|~|≈)?\s*([+-]?\d+(?:[.,]\d+)?)\s*(%)/gi,
  },
  {
    label: 'recovery_needed',
    regex: /(?:cần gỡ|can go|hòa vốn|hoa von)\s*(?:=|la|là|lại|lai|:|~|≈)?\s*([+-]?\d+(?:[.,]\d+)?)\s*(%)/gi,
  },
  {
    label: 'molar_mass',
    regex: /(?:khối lượng mol|khoi luong mol|phân tử khối|phan tu khoi|molecular weight|molar mass)\b[^0-9\n]{0,28}([+-]?\d+(?:[.,]\d+)?)\s*(g\/mol|amu|u|da)?/gi,
  },
  {
    label: 'ph',
    regex: /\bpH\b\s*(?:=|la|là|dat|đạt|:|~|≈)?\s*([+-]?\d+(?:[.,]\d+)?)/gi,
  },
  {
    label: 'cutoff_freq',
    regex: /(?:\bf_c\b|tần số cắt|tan so cat|cutoff frequency)\s*(?:=|la|là|:|~|≈)?\s*([+-]?\d+(?:[.,]\d+)?)\s*(?:hz|khz|mhz|ghz)?/gi,
  },
  {
    label: 'gc_content',
    regex: /(?:\bGC\b(?:\s*content|\s*%|)|tỷ lệ GC|ty le GC)\s*(?:=|la|là|:|~|≈)?\s*([+-]?\d+(?:[.,]\d+)?)\s*(%)?/gi,
  },
];

/**
 * Strips list numbering, dates, citation indices, and markdown code fences that are not factual claims.
 */
function stripNonClaimNumericNoise(text: string): string {
  return (text || '')
    .replace(/^\s*\d+[.)]\s+/gm, ' ') // List numbers 1., 2., 3)
    .replace(/\[\d+\]/g, ' ') // Citation markers [1], [2]
    .replace(/\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/g, ' ') // Dates DD/MM/YYYY
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ') // ISO dates YYYY-MM-DD
    .replace(/\b(?:trang|page|p\.)\s*\d+\b/gi, ' ') // Page numbers
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' '); // Clock times
}

/**
 * Extracts significant finance & science numeric claims (prices, percentages, ratios, constants, units).
 * Skips list indices, dates, page numbers, and bare non-target integers.
 */
export function extractNumericClaims(text: string): NumericClaim[] {
  if (!text || typeof text !== 'string') return [];
  const cleaned = stripNonClaimNumericNoise(text);
  const claims: NumericClaim[] = [];
  const seenKey = new Set<string>();

  const pushClaim = (claim: NumericClaim) => {
    if (!Number.isFinite(claim.value)) return;
    const key = `${claim.label || ''}|${claim.unit || ''}|${claim.value.toPrecision(5)}`;
    if (seenKey.has(key)) return;
    seenKey.add(key);
    claims.push(claim);
  };

  // 1. Labeled financial & scientific metrics (highest precision for drift detection)
  for (const { label, regex } of LABELED_METRIC_PATTERNS) {
    regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(cleaned)) !== null) {
      const rawNum = m[1];
      const unitOrSuffix = (m[2] || '').trim();
      const val = parseFlexibleNumericToken(rawNum, unitOrSuffix);
      if (val !== null) {
        pushClaim({
          raw: m[0].trim(),
          value: val,
          unit: unitOrSuffix || undefined,
          label,
          contextSnippet: m[0].trim(),
        });
      }
    }
  }

  // 2. Scientific notation values (e.g., 6.626×10^-34, 6.626e-34, 3×10^8 m/s)
  const sciRegex =
    /([+-]?\d+(?:[.,]\d+)?\s*(?:(?:×|x|\*)\s*10\^?[+-−]?\d+|[eE][+-]?\d+))\s*(m\/s|km\/s|j·s|j\.s|j\/k|ev|hz|n|pa|c|kg|g\/mol|mol⁻¹)?/gi;
  let sm: RegExpExecArray | null;
  while ((sm = sciRegex.exec(cleaned)) !== null) {
    const val = parseFlexibleNumericToken(sm[1]);
    if (val !== null) {
      pushClaim({
        raw: sm[0].trim(),
        value: val,
        unit: sm[2]?.trim() || 'sci',
      });
    }
  }

  // 3. Currency / price amounts (VND, USD, $, k, triệu, tỷ)
  const moneyPrefixRegex = /\$\s*(\d+(?:[.,]\d+)*)\s*(k|m|b|bn)?\b/gi;
  let mp: RegExpExecArray | null;
  while ((mp = moneyPrefixRegex.exec(cleaned)) !== null) {
    const val = parseFlexibleNumericToken(mp[1], mp[2]);
    if (val !== null) {
      pushClaim({
        raw: mp[0].trim(),
        value: val,
        unit: 'USD',
        isLivePriceLike: true,
      });
    }
  }

  const moneySuffixRegex =
    /([+-]?\d+(?:[.,]\d+)*)\s*(usd\/oz|vnd\/usd|vnd\/lượng|vnd\/chi|usd|vnd|đồng|dong|đ|triệu|trieu|tr|tỷ|ty|ngàn|nghìn|k)\b/gi;
  let ms: RegExpExecArray | null;
  while ((ms = moneySuffixRegex.exec(cleaned)) !== null) {
    const unitRaw = ms[2].trim();
    const isScaleSuffix = /^(k|tr|triệu|trieu|tỷ|ty|ngàn|nghìn)$/i.test(unitRaw);
    const val = parseFlexibleNumericToken(ms[1], isScaleSuffix ? unitRaw : undefined);
    if (val !== null) {
      pushClaim({
        raw: ms[0].trim(),
        value: val,
        unit: isScaleSuffix ? 'VND' : unitRaw.toUpperCase(),
        isLivePriceLike: /usd|vnd|đ|dong|đồng|k/i.test(unitRaw),
      });
    }
  }

  // 4. Percentages
  const pctRegex = /([+-]?\d+(?:[.,]\d+)?)\s*%/g;
  let pm: RegExpExecArray | null;
  while ((pm = pctRegex.exec(cleaned)) !== null) {
    const val = parseFlexibleNumericToken(pm[1], '%');
    if (val !== null) {
      pushClaim({
        raw: pm[0].trim(),
        value: val,
        unit: '%',
      });
    }
  }

  // 5. Physical / Chemistry / Engineering unit measurements
  const unitRegex =
    /([+-]?\d+(?:[.,]\d+)?)\s*(m\/s|km\/s|g\/mol|kg\/mol|ev|mev|gev|hz|khz|mhz|ghz|°c|k|ω|kω|mω|ohm|v|mv|kv|a|ma|μa|j|kj|n|pa|kpa|mpa|atm|w|kw|nm|μm)\b/gi;
  let um: RegExpExecArray | null;
  while ((um = unitRegex.exec(cleaned)) !== null) {
    const unitNorm = um[2].trim();
    // Skip single-letter 'k' if already handled as thousands (only keep K when uppercase Kelvin)
    if (unitNorm === 'k') continue;
    if (/^[va]$/i.test(unitNorm) && um[2] !== um[2].toUpperCase()) continue;
    const val = parseFlexibleNumericToken(um[1]);
    if (val !== null) {
      pushClaim({
        raw: um[0].trim(),
        value: val,
        unit: unitNorm,
      });
    }
  }

  return claims;
}

function numbersMatchWithinTolerance(a: number, b: number, relTolerance: number = 0.015): boolean {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  if (a === 0 && b === 0) return true;
  const denom = Math.max(Math.abs(a), Math.abs(b), 1e-38);
  return Math.abs(a - b) / denom <= relTolerance;
}

/**
 * Extracts all numeric values from evidence text (both structured claims and raw formatted numbers).
 */
function extractEvidenceNumbers(evidenceText: string): number[] {
  if (!evidenceText) return [];
  const nums: number[] = [];
  const claims = extractNumericClaims(evidenceText);
  for (const c of claims) {
    nums.push(c.value);
    if (c.unit === '%') {
      nums.push(c.value / 100);
    }
  }
  const rawTokenRegex = /([+-]?\d+(?:[.,]\d+)*(?:[eE][+-]?\d+)?)\s*(k|tr|triệu|tỷ|ty|%)?/gi;
  let m: RegExpExecArray | null;
  while ((m = rawTokenRegex.exec(evidenceText)) !== null) {
    const sfx = m[2];
    const parsed = parseFlexibleNumericToken(m[1], sfx && sfx !== '%' ? sfx : undefined);
    if (parsed !== null && Number.isFinite(parsed)) {
      nums.push(parsed);
    }
  }
  return nums;
}

const LIVE_MARKET_QUESTION_REGEX =
  /\b(gia|giá|ty gia|tỷ giá|hom nay|hôm nay|hien tai|hiện tại|live|realtime|thoi gian thuc|thời gian thực|bao nhieu tien|dang o muc|đang ở mức|btc|bitcoin|eth|ethereum|sol|bnb|vn-?index|sjc|vang|vàng|co phieu|cổ phiếu|fpt|vcb|hpg|mwg|aapl|nvda|tsla|usd\/vnd)\b/i;

const LIVE_MARKET_CLAIM_REGEX =
  /(?:đang ở mức|dang o muc|hiện tại là|hien tai la|giao dịch quanh|giao dich quanh|mức giá|muc gia|giá hiện tại|gia hien tai|giá hôm nay|gia hom nay|\$\s*\d[\d,.]+|\d[\d,.]+\s*(?:usd|vnd|đồng|đ\/lượng|triệu\/lượng))/i;

const CLASSICAL_STATIC_SCIENCE_REGEX =
  /\b(cong thuc|công thức|dinh luat|định luật|hang so|hằng số|phuong trinh|phương trình|nguyen ly|nguyên lý|khoi luong mol|khối lượng mol|toc do anh sang|tốc độ ánh sáng|planck|avogadro|newton|ohm|faraday|einstein)\b/i;

/**
 * Verifies an assistant response against collected evidence & sources (< 3ms, 0-token).
 */
export function verifyAssistantResponse(
  input: VerifyAssistantResponseInput
): FactVerificationReport {
  const nowIso = (input.now || new Date()).toISOString();
  const cleanSources = sanitizeVerifiedSources(input.sources || [], nowIso);
  const evidenceText = (input.evidenceText || '').trim();
  const assistantText = (input.assistantText || '').trim();
  const userMessage = (input.userMessage || '').trim();

  // Determine VerificationBasis
  let basis: VerificationBasis = 'MODEL_ONLY';
  if (input.basisHint && (input.basisHint === 'MODEL_ONLY' || cleanSources.length > 0 || evidenceText.length > 0)) {
    basis = input.basisHint;
  } else if (cleanSources.some((s) => s.domain === 'local:pdf-reader')) {
    basis = 'PDF_DOCUMENT';
  } else if (cleanSources.some((s) => s.tier === 'LOCAL_ENGINE')) {
    basis = 'LOCAL_COMPUTE';
  } else if (
    cleanSources.some((s) =>
      /(pubchem|arxiv|pubmed|ncbi|wikipedia|nature\.com|science\.org|ieee\.org|semanticscholar)/i.test(
        s.domain
      )
    )
  ) {
    basis = 'SCIENCE_REFERENCE';
  } else if (cleanSources.length > 0) {
    basis = 'LIVE_SOURCE';
  }

  if (cleanSources.length === 0 && !evidenceText) {
    basis = 'MODEL_ONLY';
  }

  const assistantClaims = extractNumericClaims(assistantText);
  const evidenceClaims = evidenceText ? extractNumericClaims(evidenceText) : [];
  const evidenceNumbers = evidenceText ? extractEvidenceNumbers(evidenceText) : [];

  const warnings: FactVerificationWarning[] = [];
  const pushWarning = (w: FactVerificationWarning) => {
    if (warnings.length >= 3) return;
    if (warnings.some((existing) => existing.code === w.code && existing.message === w.message)) {
      return;
    }
    warnings.push(w);
  };

  let checkedClaimsCount = assistantClaims.length;
  let groundedClaimsCount = 0;
  let mismatchCount = 0;

  if (evidenceText && assistantClaims.length > 0) {
    // Group evidence claims by semantic label for strict cross-checking
    const evidenceByLabel = new Map<string, NumericClaim[]>();
    for (const ec of evidenceClaims) {
      if (!ec.label) continue;
      const list = evidenceByLabel.get(ec.label) || [];
      list.push(ec);
      evidenceByLabel.set(ec.label, list);
    }

    for (const claim of assistantClaims) {
      if (claim.label && evidenceByLabel.has(claim.label)) {
        const expectedList = evidenceByLabel.get(claim.label)!;
        const matched = expectedList.some((exp) =>
          numbersMatchWithinTolerance(claim.value, exp.value, 0.015)
        );
        if (matched) {
          groundedClaimsCount += 1;
        } else {
          mismatchCount += 1;
          const expectedSample = expectedList[0];
          pushWarning({
            code: 'NUMERIC_MISMATCH',
            message: `Chỉ số ${claim.label.toUpperCase()} lệch nguồn (phản hồi: ${claim.raw}, nguồn: ${expectedSample.raw}).`,
          });
        }
        continue;
      }

      const matchedAny = evidenceNumbers.some((evNum) =>
        numbersMatchWithinTolerance(claim.value, evNum, 0.015)
      );
      if (matchedAny) {
        groundedClaimsCount += 1;
      }
    }
  }

  // Evaluate MODEL_ONLY & live financial claims
  const asksLiveFinance =
    (input.scope === 'FINANCE' || input.scope === 'HYBRID') &&
    (LIVE_MARKET_QUESTION_REGEX.test(userMessage) || LIVE_MARKET_CLAIM_REGEX.test(assistantText));

  const hasLivePriceClaim = assistantClaims.some((c) => c.isLivePriceLike) || LIVE_MARKET_CLAIM_REGEX.test(assistantText);

  if (cleanSources.length === 0 && basis === 'MODEL_ONLY') {
    if (asksLiveFinance && (hasLivePriceClaim || checkedClaimsCount > 0)) {
      pushWarning({
        code: 'UNVERIFIED_LIVE_CLAIM',
        message: 'Số liệu giá/thị trường thời gian thực chưa được đối chiếu với nguồn trực tiếp.',
      });
    } else if (checkedClaimsCount > 0) {
      pushWarning({
        code: 'MODEL_ONLY_NUMBERS',
        message: 'Dựa trên tri thức nền của mô hình, chưa có nguồn tra cứu đính kèm.',
      });
    } else {
      pushWarning({
        code: 'MODEL_ONLY_NUMBERS',
        message: 'Dựa trên tri thức nền của mô hình, chưa có nguồn tra cứu đính kèm.',
      });
    }
  }

  // Check low-trust sources
  const topSourceScore = cleanSources.length > 0 ? cleanSources[0].score : 0;
  if (cleanSources.length > 0 && topSourceScore < 60) {
    pushWarning({
      code: 'LOW_TRUST_SOURCE',
      message: 'Nguồn tham khảo thuộc nhóm chưa xác thực độ uy tín (Tier 3).',
    });
  }

  // Day 47: Vision Low-Clarity Warning (blurry / underexposed / overexposed photo in Vision Inspector)
  const hasVisionLowClarity = Boolean(input.visionLowClarity);
  if (hasVisionLowClarity) {
    pushWarning({
      code: 'VISION_LOW_CLARITY_WARNING',
      message:
        (input.visionClarityAdvisory || '').trim() ||
        'Ảnh soi chưa thật sự sắc nét — hãy đối chiếu kỹ chân linh kiện / mốc giá trước khi áp dụng.',
    });
  }

  // Compute deterministic confidence score (0..100)
  let score = 50;
  const hasLiveUnverified = warnings.some((w) => w.code === 'UNVERIFIED_LIVE_CLAIM');
  const hasMismatch = mismatchCount > 0;

  if (basis === 'MODEL_ONLY') {
    if (hasLiveUnverified) {
      score = 42;
    } else if (
      (input.scope === 'SCIENCE' || CLASSICAL_STATIC_SCIENCE_REGEX.test(userMessage)) &&
      !asksLiveFinance
    ) {
      score = 62;
    } else {
      score = 52;
    }
  } else {
    if (basis === 'LOCAL_COMPUTE') {
      score = 96;
    } else if (cleanSources.length >= 2) {
      score = Math.round(cleanSources[0].score * 0.72 + cleanSources[1].score * 0.28);
    } else if (cleanSources.length === 1) {
      score = cleanSources[0].score;
    } else {
      score = 78;
    }

    if (checkedClaimsCount > 0 && evidenceText) {
      const ratio = groundedClaimsCount / checkedClaimsCount;
      if (ratio >= 0.99 && !hasMismatch) {
        score = Math.min(98, score + 2);
      } else if (ratio < 0.7) {
        score -= Math.round((1 - ratio) * 16);
      }
    }

    if (hasMismatch) {
      score = Math.min(score - mismatchCount * 28, 58);
    }
  }

  if (hasVisionLowClarity) {
    score = Math.min(score - 16, 68);
  }

  score = Math.max(15, Math.min(98, Math.round(score)));

  // Determine VerificationLevel & Vietnamese Ember Badge Label
  let level: VerificationLevel;
  let badgeLabel: string;

  if (score >= 82 && !hasMismatch && !hasLiveUnverified && !hasVisionLowClarity) {
    level = 'VERIFIED_HIGH';
    badgeLabel = 'Đã kiểm chứng • Cao';
  } else if (score >= 60 && !hasLiveUnverified) {
    level = 'VERIFIED_MEDIUM';
    badgeLabel = hasVisionLowClarity ? 'Ảnh hơi mờ • Cần đối chiếu' : 'Tham khảo • Khá';
  } else {
    level = 'CAUTION_UNVERIFIED';
    badgeLabel = hasVisionLowClarity ? 'Ảnh mờ • Cần đối chiếu kỹ' : 'Chưa kiểm chứng nguồn';
  }

  return {
    scope: input.scope,
    level,
    score,
    basis,
    badgeLabel,
    checkedClaimsCount,
    groundedClaimsCount,
    sources: cleanSources,
    warnings: warnings.slice(0, 3),
    verifiedAt: nowIso,
  };
}

/**
 * Generates an ultra-compact per-turn verification directive (strictly <= 220 characters).
 * Never injected into SYSTEM_INSTRUCTION. Returns '' when scope === 'SKIP'.
 */
export function buildFactVerificationDirective(
  scope: VerificationScope,
  basis: VerificationBasis = 'LIVE_SOURCE'
): string {
  if (scope === 'SKIP') return '';
  const directive =
    basis === 'MODEL_ONLY'
      ? '[FACT_GUARD: Chưa có nguồn tra cứu trực tiếp; tuyệt đối không bịa giá thời gian thực hay URL nguồn, nêu rõ khi dùng tri thức nền.]'
      : '[FACT_GUARD: Giữ nguyên 100% số liệu đã kiểm chứng trong ngữ cảnh, không sửa lệch chỉ số và tuyệt đối không bịa nguồn hay giá ngoài dữ liệu cung cấp.]';
  return directive.slice(0, 220);
}
