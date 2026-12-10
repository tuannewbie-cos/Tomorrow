// services/redTeamStrategyService.ts — Tomorrow v4.24 (Day 28)
// Red-Team Strategy Engine: Intent & Empathy Guard, Cognitive Bias Detector,
// Local Deterministic Stress-Test Math, Multi-Source Real Evidence Gatherer,
// Context Slice Builder (<= 2200 chars), and Report Meta Parser (<= 2048 bytes).

import type { StructuredMemoryVault, WebSource } from '../types/chat';
import {
  VN_STOCK_SET,
  US_STOCK_SET,
  fetchLiveMarketIntel,
  type MarketItem,
} from './marketTickerService';
import { fetchNewsRadar, type NewsRadarItem } from './newsRadarService';
import { performSmartWebSearch } from './webSearchService';
import { maskOutboundQuery } from './piiMaskerService';
import { getSessionDocuments } from './deepReaderService';
import {
  extractKnowledgeEntities,
  buildKnowledgeGraphSlice,
} from './knowledgeGraphService';
import { computeMonthlyBudgetSummary } from './studentBudgetService';

export type RedTeamDomain =
  | 'INVESTMENT_ALLOCATION'
  | 'PERSONAL_FINANCE_BUDGET'
  | 'PROJECT_STARTUP_CAREER'
  | 'DECISION_LOGIC_GENERAL';

export type RedTeamTriggerMode = 'EXPLICIT_STRICT' | 'AUTO_BALANCED';

export type CognitiveBiasCode =
  | 'FOMO_URGENCY'
  | 'SUNK_COST'
  | 'CONFIRMATION_BIAS'
  | 'OVERCONFIDENCE'
  | 'LEVERAGE_TRAP'
  | 'ANCHORING';

export interface CognitiveBiasFlag {
  code: CognitiveBiasCode;
  label: string;       // VD: "Bẫy FOMO / Vội vàng", "Chi phí chìm", "Đòn bẩy rủi ro cao"
  matchedCue: string;  // Cụm từ gốc kích hoạt
}

export interface RedTeamScenarioRow {
  label: 'Tích cực' | 'Cơ sở' | 'Kịch bản xấu';
  returnPct: number;
  endingAmountVnd?: number;
  recoveryNeededPct?: number; // VD: lỗ -50% cần +100% để hòa vốn
}

export interface RedTeamStressTest {
  capitalVnd?: number;
  leverageMultiple?: number;
  liquidationDropPct?: number;        // 100 / leverageMultiple (làm tròn 1 chữ số)
  studentRunwayMonthsAtRisk?: number; // capitalVnd / monthlyBudgetVnd (nếu có ngân sách SV)
  scenarios: RedTeamScenarioRow[];
  summaryNote: string;
}

export interface RedTeamIntentResult {
  shouldActivate: boolean;
  triggerMode?: RedTeamTriggerMode;
  domain?: RedTeamDomain;
  cleanedThesis: string;         // Luận điểm đã gọt tiền tố /redteam nếu có
  detectedBiases: CognitiveBiasFlag[];
  extractedTickers: string[];    // VD: ['FPT', 'NVDA', 'BTC']
  extractedCapitalVnd?: number;  // Số vốn trích xuất bằng bộ chuẩn hóa tiền Việt/USD
  extractedLeverage?: number;    // VD: x5, 10x, đòn bẩy 3 lần
  exclusionReason?: string;      // Lý do bỏ qua (để test & debug)
}

export interface RedTeamMessageMeta {
  domain: RedTeamDomain;
  triggerMode: RedTeamTriggerMode;
  riskLevel: 'HIGH' | 'MEDIUM' | 'CONTROLLED';
  thesis: string;
  detectedBiases: CognitiveBiasFlag[];
  bullPoints: string[];          // 2–3 luận điểm cơ hội cốt lõi (<= 140 ký tự/ý)
  bearPoints: string[];          // 2–3 luận điểm phản biện/rủi ro cốt lõi (<= 140 ký tự/ý)
  killCriteria?: string;         // 1 dòng điều kiện dừng lỗ / hủy kèo
  stressTest?: RedTeamStressTest;
  evidenceCount: number;         // Số nguồn số liệu thực đã nạp
  generatedAt: string;
}

export interface RedTeamOptions {
  forceRedTeam?: boolean;
  forcedDomain?: RedTeamDomain;
  capitalVnd?: number;
  leverageMultiple?: number;
}

export interface RedTeamMarketSnapshot {
  symbol: string;
  name?: string;
  price: number;
  currency?: string;
  changePct?: number | null;
  source?: string;
  sourceUrl?: string;
}

export interface RedTeamNewsEvidence {
  title: string;
  source: string;
  url?: string;
  publishedAt?: string;
  polarity?: 'POSITIVE' | 'RISK' | 'NEUTRAL';
}

export interface RedTeamEvidenceBundle {
  marketSnapshots: RedTeamMarketSnapshot[];
  newsItems: RedTeamNewsEvidence[];
  internalNotes: string[];
  sources: WebSource[];
  stressTest?: RedTeamStressTest;
  evidenceCount: number;
}

export interface GatherRedTeamEvidenceDeps {
  memoryVault?: StructuredMemoryVault;
  sessionId?: string;
  capitalVndOverride?: number;
  leverageOverride?: number;
  usdVndRate?: number;
  timeoutMs?: number;
  fetchMarketFn?: (query: string) => Promise<{ items?: MarketItem[]; sources?: WebSource[] } | null>;
  fetchNewsFn?: (params: { category?: 'all' | 'world' | 'vietnam' | 'tech' | 'finance'; query?: string; limit?: number }) => Promise<{ items?: NewsRadarItem[] } | null>;
  webSearchFn?: (query: string) => Promise<{ sources?: WebSource[]; formattedContext?: string } | null>;
}

export interface DetectRedTeamContext {
  forceRedTeam?: boolean;
  forcedDomain?: RedTeamDomain;
  psychMode?: string;
  hasMaskedSadness?: boolean;
  isBudgetEntry?: boolean;
  isPureQuantCalc?: boolean;
  usdVndRate?: number;
}

const DEFAULT_USD_VND_RATE = 25400;

export const RED_TEAM_DOMAIN_LABELS: Record<RedTeamDomain, string> = {
  INVESTMENT_ALLOCATION: 'Đầu tư',
  PERSONAL_FINANCE_BUDGET: 'Tài chính SV',
  PROJECT_STARTUP_CAREER: 'Dự án / Sự nghiệp',
  DECISION_LOGIC_GENERAL: 'Chiến lược',
};

function stripDiacritics(input: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

function normalizeForMatch(input: string): string {
  return stripDiacritics(input || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function roundTo1(n: number): number {
  return Math.round(n * 10) / 10;
}

function utf8ByteLength(str: string): number {
  let bytes = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i++;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

export function formatVndCompact(amount?: number): string {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return '—';
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    const ty = Math.round((abs / 1_000_000_000) * 100) / 100;
    return `${sign}${ty} tỷ đ`;
  }
  if (abs >= 1_000_000) {
    const tr = Math.round((abs / 1_000_000) * 100) / 100;
    return `${sign}${tr}tr đ`;
  }
  if (abs >= 1_000) {
    const k = Math.round(abs / 1_000);
    return `${sign}${k}k đ`;
  }
  return `${sign}${Math.round(abs).toLocaleString('vi-VN')}đ`;
}

/**
 * Tính % cần tăng trở lại để hòa vốn sau khi giảm r% (với -100 < r < 0).
 * Công thức: recoveryNeededPct = (|r| / (100 - |r|)) * 100 (làm tròn 1 chữ số thập phân)
 */
export function computeRecoveryNeededPct(returnPct: number): number | undefined {
  if (!Number.isFinite(returnPct) || returnPct >= 0 || returnPct <= -100) {
    return undefined;
  }
  const absR = Math.abs(returnPct);
  const raw = (absR / (100 - absR)) * 100;
  return roundTo1(raw);
}

// ============================================================================
// 1. COGNITIVE BIAS DETECTOR (6 NHÓM THIÊN KIẾN — CÓ DẤU & KHÔNG DẤU)
// ============================================================================
interface BiasRule {
  code: CognitiveBiasCode;
  label: string;
  patterns: RegExp[];
}

const COGNITIVE_BIAS_RULES: BiasRule[] = [
  {
    code: 'FOMO_URGENCY',
    label: 'Bẫy FOMO / Vội vàng',
    patterns: [
      /\bfomo\b/i,
      /\ball[\s-]*in\b/i,
      /\btat\s+tay\b/i,
      /\blo\s+tau\b/i,
      /\bso\s+lo\b/i,
      /\bso\s+mat\s+co\s+hoi\b/i,
      /\bphai\s+(?:vao|mua)\s+(?:ngay|gap|lien)\b/i,
      /\b(?:vao|mua)\s+(?:ngay|gap|lien)\b/i,
      /\bkhong\s+mua\s+kip\b/i,
      /\bdang\s+bay\s+(?:manh|qua|roi)\b/i,
      /\bsap\s+tang\s+manh\b/i,
      /\bto\s+the\s+moon\b/i,
      /\bmua\s+duoi\b/i,
      /\bchay\s+mat\s+co\s+hoi\b/i,
    ],
  },
  {
    code: 'SUNK_COST',
    label: 'Chi phí chìm',
    patterns: [
      /\bsunk\s+cost\b/i,
      /\bchi\s+phi\s+chim\b/i,
      /\blo\s+(?:om|mua|dau\s+tu|theo|bo\s+vao)\b/i,
      /\bgong\s+lo\b/i,
      /\btrung\s+binh\s+gia\b/i,
      /\bbo\s+thi\s+tiec\b/i,
      /\btiec\s+(?:cong|tien|thoi\s+gian)\b/i,
      /\bda\s+(?:bo\s+vao|lo\s+nang|am\s+\d)/i,
      /\bgo\s+(?:lai|gac|lo)\b/i,
      /\bcho\s+ve\s+bo\b/i,
      /\bve\s+bo\b/i,
      /\blam\s+bao\s+lau\s+roi\b/i,
    ],
  },
  {
    code: 'CONFIRMATION_BIAS',
    label: 'Thiên kiến Xác nhận',
    patterns: [
      /\bconfirmation\s+bias\b/i,
      /\bchung\s+minh\s+(?:giup|dum|ho)\b/i,
      /\bchi\s+(?:can|muon)\s+(?:nghe|xem)\s+(?:ly\s+do\s+nen|mat\s+tot|uu\s+diem)\b/i,
      /\bai\s+cung\s+(?:bao|noi|khen)\s+(?:ngon|tot|nen)\b/i,
      /\b(?:group|nhom|mang|tiktok|youtube)\s+(?:bao|khen|ho)\b/i,
      /\bdong\s+y\s+voi\s+(?:minh|t|toi)\b/i,
      /\bkeo\s+nay\s+(?:ngon|thom)\s+(?:dung\s+khong|phai\s+khong|nhi)\b/i,
    ],
  },
  {
    code: 'OVERCONFIDENCE',
    label: 'Quá tự tin',
    patterns: [
      /\bchac\s+chan\s+(?:thang|len|tang|thanh\s+cong|lai|an)\b/i,
      /\bchac\s+(?:an|keo|cu)\b/i,
      /\bkhong\s+the\s+(?:lo|thua|sai|that\s+bai)\b/i,
      /\bkhong\s+co\s+rui\s+ro\b/i,
      /\bauto\s+(?:thang|lai|an|ngon)\b/i,
      /\bde\s+an\b/i,
      /\b100%\s*(?:thang|thanh\s+cong|lai|an|len)\b/i,
      /\bkhong\s+truot\s+duoc\b/i,
    ],
  },
  {
    code: 'LEVERAGE_TRAP',
    label: 'Đòn bẩy rủi ro cao',
    patterns: [
      /\b(?:full\s+)?margin\b/i,
      /\bdon\s+bay\b/i,
      /\bleverage\b/i,
      /\bfutures?\b/i,
      /\bphai\s+sinh\b/i,
      /\bvay\s+(?:tien|no|ngan\s+hang|nong|app|tieu\s+dung)\b/i,
      /\bcam\s+co\b/i,
      /\btra\s+gop\b/i,
      /\bthe\s+tin\s+dung\b/i,
      /(?:^|[\s(])(?:x(?:[2-9]|[1-9]\d|1\d\d)|(?:[2-9]|[1-9]\d|1\d\d)x)(?:$|[\s),.!?;])/i,
      /\b1\s*:\s*(?:[2-9]|[1-9]\d)\b/i,
    ],
  },
  {
    code: 'ANCHORING',
    label: 'Hiệu ứng Mỏ neo',
    patterns: [
      /\banchoring\b/i,
      /\bdinh\s+cu\b/i,
      /\bath\b/i,
      /\bgia\s+tung\s+len\b/i,
      /\bso\s+voi\s+dinh\b/i,
      /\bre\s+hon\s+dinh\b/i,
      /\bchia\s+(?:doi|ba|2|3|4|5)\s+roi\b/i,
      /\bgiam\s+\d+%\s+(?:la\s+re|roi\s+nen\s+re)\b/i,
      /\bhoi\s+xua\s+gia\b/i,
    ],
  },
];

export function detectCognitiveBiases(text: string): CognitiveBiasFlag[] {
  const norm = normalizeForMatch(text);
  if (!norm) return [];
  const flags: CognitiveBiasFlag[] = [];
  const seen = new Set<CognitiveBiasCode>();

  for (const rule of COGNITIVE_BIAS_RULES) {
    if (seen.has(rule.code)) continue;
    for (const pat of rule.patterns) {
      const m = norm.match(pat);
      if (m && m[0]) {
        seen.add(rule.code);
        flags.push({
          code: rule.code,
          label: rule.label,
          matchedCue: m[0].trim(),
        });
        break;
      }
    }
  }
  return flags;
}

// ============================================================================
// 2. CAPITAL & LEVERAGE EXTRACTOR
// ============================================================================
export interface CapitalLeverageExtraction {
  capitalVnd?: number;
  capitalFromUsd?: boolean;
  leverageMultiple?: number;
}

function parseLocaleNumber(numStr: string): number {
  const s = numStr.trim();
  if (!s) return NaN;
  // Pattern like 200.000 or 1.500.000 (Vietnamese thousand dot separator)
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    return Number(s.replace(/\./g, ''));
  }
  // Pattern like 1,500 or 1,500,000 (English thousand comma separator)
  if (/^\d{1,3}(,\d{3})+$/.test(s)) {
    return Number(s.replace(/,/g, ''));
  }
  // Decimal with comma (e.g. 1,5 -> 1.5)
  return Number(s.replace(',', '.'));
}

export function extractCapitalAndLeverage(
  text: string,
  usdVndRate: number = DEFAULT_USD_VND_RATE
): CapitalLeverageExtraction {
  const raw = text || '';
  const norm = normalizeForMatch(raw);
  let capitalVnd: number | undefined;
  let capitalFromUsd = false;
  let leverageMultiple: number | undefined;

  // --- A. Extract leverage ---
  const levPatterns: RegExp[] = [
    /\b(?:don\s+bay|leverage|margin)\s*(?:x)?\s*(\d+(?:[.,]\d+)?)\s*(?:lan|x)?\b/i,
    /\bmargin\s*1\s*:\s*(\d+(?:[.,]\d+)?)\b/i,
    /\b1\s*:\s*(\d+(?:[.,]\d+)?)\b/i,
    /(?:^|[\s(,])x(\d+(?:[.,]\d+)?)(?:$|[\s),.!?;])/i,
    /(?:^|[\s(,])(\d+(?:[.,]\d+)?)x(?:$|[\s),.!?;])/i,
  ];
  for (const pat of levPatterns) {
    const m = norm.match(pat);
    if (m && m[1]) {
      const parsed = parseLocaleNumber(m[1]);
      if (Number.isFinite(parsed) && parsed > 1 && parsed <= 125) {
        leverageMultiple = roundTo1(parsed);
        break;
      }
    }
  }

  // --- B. Extract capital (VND or USD) ---
  // 1) Compact Vietnamese shorthand: 1tr5, 2ty3, 500k5
  const compactTy = norm.match(/\b(\d+)\s*(?:ty|ti)\s*(\d)\b/i);
  const compactTr = norm.match(/\b(\d+)\s*(?:tr|trieu|cu)\s*(\d)\b/i);
  const stdTy = norm.match(/\b(\d+(?:[.,]\d+)?)\s*(?:ty|ti)\b/i);
  const stdTr = norm.match(/\b(\d+(?:[.,]\d+)?)\s*(?:tr|trieu|cu)\b/i);
  const stdK = norm.match(/\b(\d+(?:[.,]\d+)?)\s*(?:k|nghin|ngan)\b/i);
  const stdVnd = norm.match(/\b(\d{1,3}(?:[.,]\d{3})+|\d{5,})\s*(?:d|vnd|dong)\b/i);
  const usdPrefix = raw.match(/\$\s*(\d{1,3}(?:,\d{3})+|\d+(?:[.,]\d+)?)\s*(k|m)?\b/i);
  const usdSuffix = norm.match(/\b(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(k)?\s*(?:usd|usdt|do\s+la|do)\b/i);

  if (compactTy) {
    const major = Number(compactTy[1]);
    const minor = Number(compactTy[2]);
    capitalVnd = Math.round((major + minor / 10) * 1_000_000_000);
  } else if (stdTy) {
    const val = parseLocaleNumber(stdTy[1]);
    if (Number.isFinite(val) && val > 0) capitalVnd = Math.round(val * 1_000_000_000);
  } else if (compactTr) {
    const major = Number(compactTr[1]);
    const minor = Number(compactTr[2]);
    capitalVnd = Math.round((major + minor / 10) * 1_000_000);
  } else if (stdTr) {
    const val = parseLocaleNumber(stdTr[1]);
    if (Number.isFinite(val) && val > 0) capitalVnd = Math.round(val * 1_000_000);
  } else if (usdPrefix) {
    const base = parseLocaleNumber(usdPrefix[1]);
    const mult = usdPrefix[2]?.toLowerCase() === 'm' ? 1_000_000 : usdPrefix[2]?.toLowerCase() === 'k' ? 1_000 : 1;
    if (Number.isFinite(base) && base > 0) {
      capitalVnd = Math.round(base * mult * usdVndRate);
      capitalFromUsd = true;
    }
  } else if (usdSuffix) {
    const base = parseLocaleNumber(usdSuffix[1]);
    const mult = usdSuffix[2]?.toLowerCase() === 'k' ? 1_000 : 1;
    if (Number.isFinite(base) && base > 0) {
      capitalVnd = Math.round(base * mult * usdVndRate);
      capitalFromUsd = true;
    }
  } else if (stdVnd) {
    const val = parseLocaleNumber(stdVnd[1]);
    if (Number.isFinite(val) && val >= 10_000) capitalVnd = Math.round(val);
  } else if (stdK) {
    const val = parseLocaleNumber(stdK[1]);
    if (Number.isFinite(val) && val >= 10) capitalVnd = Math.round(val * 1_000);
  }

  return {
    capitalVnd,
    capitalFromUsd: capitalFromUsd || undefined,
    leverageMultiple,
  };
}

// ============================================================================
// 3. TICKER EXTRACTOR (AN TOÀN CHỐNG BẮT NHẦM TỪ TIẾNG VIỆT)
// ============================================================================
const CRYPTO_TICKERS = new Set([
  'BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'DOGE', 'AVAX', 'TON', 'LINK', 'SUI', 'ARB', 'OP',
]);

const LOWERCASE_SAFE_TICKERS = new Set([
  'fpt', 'nvda', 'btc', 'eth', 'sol', 'bnb', 'aapl', 'tsla', 'msft', 'googl', 'amzn', 'meta', 'amd',
  'hpg', 'vcb', 'vnm', 'ssi', 'mwg', 'vic', 'vhm', 'tcb', 'mbb', 'acb', 'stb', 'vnd', 'dgc', 'pnj', 'ree',
]);

const NAME_TO_TICKER: Array<[RegExp, string]> = [
  [/\bbitcoin\b/i, 'BTC'],
  [/\bethereum\b/i, 'ETH'],
  [/\bsolana\b/i, 'SOL'],
  [/\bnvidia\b/i, 'NVDA'],
  [/\bapple\b/i, 'AAPL'],
  [/\btesla\b/i, 'TSLA'],
  [/\bmicrosoft\b/i, 'MSFT'],
  [/\b(?:vang\s+sjc|gia\s+vang|mua\s+vang|dau\s+tu\s+vang|xau|gold)\b/i, 'GC=F'],
];

const AMBIGUOUS_UPPER_EXCLUDE = new Set([
  'AI', 'IT', 'VN', 'US', 'UK', 'EU', 'CEO', 'CTO', 'MVP', 'ROI', 'KPI', 'OK', 'OKK',
  'USD', 'VND', 'EUR', 'JPY', 'PDF', 'URL', 'API', 'SQL', 'CSS', 'RAM', 'CPU', 'GPU',
  'APP', 'WEB', 'HUD', 'SVG', 'FOMO', 'ATH', 'DCA', 'NPV', 'IRR', 'DCF', 'WACC', 'EPS', 'BVPS',
]);

export function extractRedTeamTickers(text: string): string[] {
  const raw = text || '';
  const norm = normalizeForMatch(raw);
  const found: string[] = [];
  const pushUnique = (sym: string) => {
    if (!found.includes(sym)) found.push(sym);
  };

  // 1) Explicit uppercase ticker tokens in original text
  const upperMatches = raw.match(/\b[A-Z]{2,5}(?:\.VN)?\b/g) || [];
  for (const tok of upperMatches) {
    const clean = tok.replace(/\.VN$/, '');
    if (AMBIGUOUS_UPPER_EXCLUDE.has(clean)) continue;
    if (VN_STOCK_SET.has(clean) || US_STOCK_SET.has(clean) || CRYPTO_TICKERS.has(clean)) {
      pushUnique(clean);
    }
  }

  // 2) Lowercase well-known unambiguous tickers
  const wordMatches = norm.match(/\b[a-z]{2,5}\b/g) || [];
  for (const w of wordMatches) {
    if (LOWERCASE_SAFE_TICKERS.has(w)) {
      pushUnique(w.toUpperCase());
    }
  }

  // 3) Full asset names (Bitcoin, Nvidia, Vàng...)
  for (const [pat, sym] of NAME_TO_TICKER) {
    if (pat.test(norm)) {
      pushUnique(sym);
    }
  }

  return found.slice(0, 5);
}

// ============================================================================
// 4. INTENT DETECTION + EMPATHY GUARD + DEDICATED TOOL ROUTE GUARD
// ============================================================================
const EXPLICIT_PREFIX_REGEX = /^\s*\/(?:redteam|red-team|phanbien)\b[:\s-]*/i;

const EXPLICIT_PHRASE_PATTERNS: RegExp[] = [
  /\bred[\s-]?team\b/i,
  /\bphan\s+bien\s+(?:chien\s+luoc|keo|y\s+tuong|quyet\s+dinh|giup|dum|ho|lai|nguoc)\b/i,
  /\bdong\s+vai\s+phe\s+phan\s+doi\b/i,
  /\bdevil'?s\s+advocate\b/i,
  /\bsoi\s+lo\s+hong\b/i,
  /\bmo\s+xe\s+rui\s+ro\b/i,
  /\bstress[\s-]?test\s+(?:quyet\s+dinh|keo|chien\s+luoc|danh\s+muc|y\s+tuong)\b/i,
  /\bdao\s+chieu\s+phan\s+bien\b/i,
];

const STOP_SIGNAL_REGEX = /^(ok+|oki+|okie|okela|oke|uhm?|umk?|uk|u|ua|bye|pp|g9|thanks?|tks|cam\s+on|sybau|cook|cut|thoi|tam\s+biet|da\s+hieu|ro\s+roi)[.!?\s~]*$/i;
const PING_SIGNAL_REGEX = /^(yo+|e+|alo+|hu+|helo+|hello+|hi+|halo|oi|hey+)[.!?\s~]*$/i;

const EMOTIONAL_ONLY_REGEX =
  /\b(on\s+ma|k\s+sao\s+dau|ko\s+sao\s+dau|khong\s+sao\s+dau|nay\s+buon\s+qua|buon\s+qua|met\s+moi\s+qua|nay\s+met\s+qua|chan\s+doi|chan\s+qua|kiet\s+suc\s+qua|ap\s+luc\s+qua|tui\s+than|khoc\s+mat)\b/i;

const PURE_BUDGET_ENTRY_REGEX =
  /^(?:sang|trua|chieu|toi|hom\s+nay|vua|moi)?\s*(?:an|uong|mua|chi|do\s+xang|di\s+xe|gui\s+xe|cat\s+toc|cafe|tra\s+sua|pho|bun|com)\b.{0,35}\b\d+(?:[.,]\d+)?\s*(?:k|tr|trieu|d|vnd|nghin|ngan)\b/i;

const PURE_QUANT_CALC_REGEX =
  /^(?:tinh|cho\s+minh\s+tinh|tinh\s+giup)\s+(?:lai\s+kep|dca|npv|irr|dcf|lai\s+vay|tra\s+gop\s+moi\s+thang|quy\s+doi)\b/i;

const PURE_PRICE_OR_NEWS_REGEX =
  /^(?:gia\s+(?:vang|btc|bitcoin|eth|co\s+phieu|fpt|nvda|usd)|ty\s+gia\s+(?:usd|eur|jpy)|tin\s+tuc\s+(?:the\s+gioi|viet\s+nam|hom\s+nay|tai\s+chinh)|cap\s+nhat\s+thi\s+truong|xem\s+bieu\s+do|ve\s+bieu\s+do)\b/i;

const AUTO_DECISION_SIGNAL_REGEX =
  /\b(co\s+nen|nen\s+hay\s+khong|nen\s+bo|nen\s+mua|nen\s+ban|nen\s+vao|nen\s+giu|nen\s+chon|all[\s-]*in|tat\s+tay|vay\s+tien|tra\s+gop|khoi\s+nghiep|startup|bo\s+hoc|nghi\s+viec|chuyen\s+nganh|co\s+kha\s+thi\s+khong|danh\s+doi|phan\s+bo\s+von|quyet\s+dinh\s+dau\s+tu)\b/i;

const AUTO_STAKES_TARGET_REGEX =
  /\b(co\s+phieu|chung\s+khoan|crypto|bitcoin|btc|eth|sol|vang|fpt|nvda|aapl|tsla|hpg|vcb|ssi|von|dau\s+tu|margin|don\s+bay|futures|etf|trai\s+phieu|tra\s+gop|vay|laptop|macbook|iphone|xe\s+may|ngan\s+sach|tiet\s+kiem|sinh\s+vien|startup|khoi\s+nghiep|du\s+an|y\s+tuong|app|saas|nganh|viec|hoc|offer|job|freelance|du\s+hoc|thac\s+si|\d+\s*(?:tr|trieu|ty|usd|\$))\b/i;

function classifyRedTeamDomain(
  text: string,
  extractedTickers: string[],
  forcedDomain?: RedTeamDomain
): RedTeamDomain {
  if (forcedDomain) return forcedDomain;
  const norm = normalizeForMatch(text);

  const hasInvestmentSignals =
    extractedTickers.length > 0 ||
    /\b(co\s+phieu|chung\s+khoan|crypto|bitcoin|eth|sol|dau\s+tu|phan\s+bo\s+von|all[\s-]*in|tat\s+tay|margin|don\s+bay|leverage|futures|phai\s+sinh|etf|trai\s+phieu|keo\s+mua|giu\s+\d+\s+nam|luot\s+song|danh\s+muc|mua\s+vang)\b/i.test(
      norm
    );

  const hasPersonalFinanceSignals =
    /\b(tra\s+gop|mua\s+(?:laptop|macbook|dien\s+thoai|iphone|xe)|ngan\s+sach|chi\s+tieu|tiet\s+kiem|thue\s+tro|hoc\s+phi|tien\s+sinh\s+hoat|vay\s+tieu\s+dung|the\s+tin\s+dung|luong\s+thang|tai\s+chinh\s+ca\s+nhan|tai\s+chinh\s+sinh\s+vien)\b/i.test(
      norm
    );

  const hasProjectCareerSignals =
    /\b(startup|khoi\s+nghiep|du\s+an|y\s+tuong|app\s+ai|app|saas|san\s+pham|mvp|bo\s+hoc|nghi\s+viec|chuyen\s+nganh|thuc\s+tap|job|offer|cong\s+ty|freelance|du\s+hoc|cao\s+hoc|thac\s+si|do\s+an)\b/i.test(
      norm
    );

  if (hasInvestmentSignals) return 'INVESTMENT_ALLOCATION';
  if (hasPersonalFinanceSignals) return 'PERSONAL_FINANCE_BUDGET';
  if (hasProjectCareerSignals) return 'PROJECT_STARTUP_CAREER';
  return 'DECISION_LOGIC_GENERAL';
}

export function detectRedTeamIntent(
  userText: string,
  context?: DetectRedTeamContext
): RedTeamIntentResult {
  const raw = (userText || '').trim();
  const norm = normalizeForMatch(raw);
  const forceRedTeam = Boolean(context?.forceRedTeam);
  const hasExplicitPrefix = EXPLICIT_PREFIX_REGEX.test(raw);
  const cleanedThesis = raw.replace(EXPLICIT_PREFIX_REGEX, '').trim() || raw;

  const detectedBiases = detectCognitiveBiases(cleanedThesis);
  const extractedTickers = extractRedTeamTickers(cleanedThesis);
  const capLev = extractCapitalAndLeverage(cleanedThesis, context?.usdVndRate || DEFAULT_USD_VND_RATE);

  if (!raw) {
    return {
      shouldActivate: false,
      cleanedThesis: '',
      detectedBiases: [],
      extractedTickers: [],
      exclusionReason: 'EMPTY_INPUT',
    };
  }

  // LỚP 1 — RÀO CHẮN ĐỒNG CẢM & CHỐNG KÍCH HOẠT NHẦM (Ưu tiên cao nhất, trừ khi forceRedTeam === true)
  if (!forceRedTeam) {
    if (
      context?.psychMode === 'STOP_SIGNAL' ||
      context?.psychMode === 'PING' ||
      STOP_SIGNAL_REGEX.test(norm) ||
      PING_SIGNAL_REGEX.test(norm)
    ) {
      return {
        shouldActivate: false,
        cleanedThesis,
        detectedBiases,
        extractedTickers,
        extractedCapitalVnd: capLev.capitalVnd,
        extractedLeverage: capLev.leverageMultiple,
        exclusionReason: 'EMPATHY_GUARD',
      };
    }

    if (!hasExplicitPrefix) {
      const hasDecisionKeywords =
        AUTO_DECISION_SIGNAL_REGEX.test(norm) ||
        EXPLICIT_PHRASE_PATTERNS.some((p) => p.test(norm));
      if (
        context?.hasMaskedSadness === true ||
        (EMOTIONAL_ONLY_REGEX.test(norm) && !hasDecisionKeywords)
      ) {
        return {
          shouldActivate: false,
          cleanedThesis,
          detectedBiases,
          extractedTickers,
          extractedCapitalVnd: capLev.capitalVnd,
          extractedLeverage: capLev.leverageMultiple,
          exclusionReason: 'EMPATHY_GUARD',
        };
      }

      if (
        context?.isBudgetEntry === true ||
        context?.isPureQuantCalc === true ||
        PURE_BUDGET_ENTRY_REGEX.test(norm) ||
        PURE_QUANT_CALC_REGEX.test(norm) ||
        (PURE_PRICE_OR_NEWS_REGEX.test(norm) && !hasDecisionKeywords)
      ) {
        return {
          shouldActivate: false,
          cleanedThesis,
          detectedBiases,
          extractedTickers,
          extractedCapitalVnd: capLev.capitalVnd,
          extractedLeverage: capLev.leverageMultiple,
          exclusionReason: 'DEDICATED_TOOL_ROUTE',
        };
      }
    }
  }

  // LỚP 2 — NHẬN DIỆN KÍCH HOẠT TƯỜNG MINH (EXPLICIT_STRICT)
  const hasExplicitPhrase = EXPLICIT_PHRASE_PATTERNS.some((pat) => pat.test(norm));
  if (forceRedTeam || hasExplicitPrefix || hasExplicitPhrase) {
    const domain = classifyRedTeamDomain(cleanedThesis, extractedTickers, context?.forcedDomain);
    return {
      shouldActivate: true,
      triggerMode: 'EXPLICIT_STRICT',
      domain,
      cleanedThesis,
      detectedBiases,
      extractedTickers,
      extractedCapitalVnd: capLev.capitalVnd,
      extractedLeverage: capLev.leverageMultiple,
    };
  }

  // LỚP 3 — NHẬN DIỆN QUYẾT ĐỊNH ĐÁNH ĐỔI RỦI RO CAO (AUTO_BALANCED)
  if (
    raw.length >= 18 &&
    AUTO_DECISION_SIGNAL_REGEX.test(norm) &&
    (AUTO_STAKES_TARGET_REGEX.test(norm) ||
      extractedTickers.length > 0 ||
      Boolean(capLev.capitalVnd) ||
      Boolean(capLev.leverageMultiple) ||
      detectedBiases.length > 0)
  ) {
    const domain = classifyRedTeamDomain(cleanedThesis, extractedTickers, context?.forcedDomain);
    return {
      shouldActivate: true,
      triggerMode: 'AUTO_BALANCED',
      domain,
      cleanedThesis,
      detectedBiases,
      extractedTickers,
      extractedCapitalVnd: capLev.capitalVnd,
      extractedLeverage: capLev.leverageMultiple,
    };
  }

  return {
    shouldActivate: false,
    cleanedThesis,
    detectedBiases,
    extractedTickers,
    extractedCapitalVnd: capLev.capitalVnd,
    extractedLeverage: capLev.leverageMultiple,
    exclusionReason: 'NO_DECISION_TRIGGER',
  };
}

// ============================================================================
// 5. LOCAL DETERMINISTIC STRESS-TEST ENGINE (< 1ms, 100% CHÍNH XÁC TOÁN HỌC)
// ============================================================================
export interface RunLocalStressTestParams {
  domain: RedTeamDomain;
  capitalVnd?: number;
  leverageMultiple?: number;
  monthlyStudentBudgetVnd?: number;
}

export function runLocalRedTeamStressTest(
  params: RunLocalStressTestParams
): RedTeamStressTest {
  const { domain } = params;
  const capitalVnd =
    typeof params.capitalVnd === 'number' && Number.isFinite(params.capitalVnd) && params.capitalVnd > 0
      ? Math.round(params.capitalVnd)
      : undefined;
  const leverageMultiple =
    typeof params.leverageMultiple === 'number' &&
    Number.isFinite(params.leverageMultiple) &&
    params.leverageMultiple > 1
      ? roundTo1(params.leverageMultiple)
      : undefined;

  const effectiveL = leverageMultiple ?? 1;
  const liquidationDropPct = leverageMultiple ? roundTo1(100 / leverageMultiple) : undefined;
  const studentRunwayMonthsAtRisk =
    capitalVnd &&
    typeof params.monthlyStudentBudgetVnd === 'number' &&
    Number.isFinite(params.monthlyStudentBudgetVnd) &&
    params.monthlyStudentBudgetVnd > 0
      ? roundTo1(capitalVnd / params.monthlyStudentBudgetVnd)
      : undefined;

  let baseReturns: Array<{ label: 'Tích cực' | 'Cơ sở' | 'Kịch bản xấu'; basePct: number }>;
  if (domain === 'INVESTMENT_ALLOCATION') {
    baseReturns = [
      { label: 'Tích cực', basePct: 25 },
      { label: 'Cơ sở', basePct: 8 },
      { label: 'Kịch bản xấu', basePct: -35 },
    ];
  } else if (domain === 'PERSONAL_FINANCE_BUDGET') {
    baseReturns = [
      { label: 'Tích cực', basePct: 10 },
      { label: 'Cơ sở', basePct: -15 },
      { label: 'Kịch bản xấu', basePct: -35 },
    ];
  } else {
    // PROJECT_STARTUP_CAREER & DECISION_LOGIC_GENERAL
    baseReturns = [
      { label: 'Tích cực', basePct: 40 },
      { label: 'Cơ sở', basePct: 5 },
      { label: 'Kịch bản xấu', basePct: -50 },
    ];
  }

  const scenarios: RedTeamScenarioRow[] = baseReturns.map(({ label, basePct }) => {
    const scaled =
      basePct < 0
        ? Math.max(-100, roundTo1(basePct * effectiveL))
        : roundTo1(basePct * effectiveL);
    const endingAmountVnd = capitalVnd
      ? Math.max(0, Math.round(capitalVnd * (1 + scaled / 100)))
      : undefined;
    const recoveryNeededPct = computeRecoveryNeededPct(scaled);
    return {
      label,
      returnPct: scaled,
      ...(endingAmountVnd !== undefined ? { endingAmountVnd } : {}),
      ...(recoveryNeededPct !== undefined ? { recoveryNeededPct } : {}),
    };
  });

  const worst = scenarios[2];
  const noteParts: string[] = [];
  if (worst.returnPct <= -100) {
    noteParts.push('Kịch bản xấu chạm mốc -100% (cháy toàn bộ vốn)');
  } else if (worst.recoveryNeededPct !== undefined) {
    noteParts.push(`Lỗ ${worst.returnPct}% cần tăng +${worst.recoveryNeededPct}% để hòa vốn`);
  }
  if (liquidationDropPct !== undefined && leverageMultiple) {
    noteParts.push(`Đòn bẩy ${leverageMultiple}x: tài sản giảm -${liquidationDropPct}% là cháy TK`);
  }
  if (studentRunwayMonthsAtRisk !== undefined) {
    noteParts.push(`Tương đương ${studentRunwayMonthsAtRisk} tháng sinh hoạt phí SV`);
  }
  if (noteParts.length === 0) {
    noteParts.push('Đã chạy mô phỏng 3 kịch bản định lượng cục bộ');
  }

  return {
    ...(capitalVnd !== undefined ? { capitalVnd } : {}),
    ...(leverageMultiple !== undefined ? { leverageMultiple } : {}),
    ...(liquidationDropPct !== undefined ? { liquidationDropPct } : {}),
    ...(studentRunwayMonthsAtRisk !== undefined ? { studentRunwayMonthsAtRisk } : {}),
    scenarios,
    summaryNote: noteParts.join(' • '),
  };
}

// ============================================================================
// 6. MULTI-SOURCE REAL EVIDENCE GATHERER (0 NEW ENDPOINTS, <= 4200ms TIMEOUT)
// ============================================================================
const POSITIVE_NEWS_REGEX = /\b(tang|vuot|ky\s+luc|lai\s+rong|khoi\s+sac|dot\s+pha|mo\s+rong|hop\s+tac|surge|beat|growth|rally|record)\b/i;
const RISK_NEWS_REGEX = /\b(giam|lo|rui\s+ro|canh\s+bao|dieu\s+tra|phat|suy\s+thoai|lam\s+phat|that\s+chat|drop|risk|warn|fall|probe|decline|lawsuit|debt)\b/i;

function classifyHeadlinePolarity(title: string): 'POSITIVE' | 'RISK' | 'NEUTRAL' {
  const norm = normalizeForMatch(title);
  if (RISK_NEWS_REGEX.test(norm)) return 'RISK';
  if (POSITIVE_NEWS_REGEX.test(norm)) return 'POSITIVE';
  return 'NEUTRAL';
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
    promise
      .then((val) => {
        if (timer) clearTimeout(timer);
        resolve(val);
      })
      .catch(() => {
        if (timer) clearTimeout(timer);
        resolve(fallback);
      });
  });
}

export async function gatherRedTeamRealEvidence(
  intent: RedTeamIntentResult,
  userText: string,
  deps?: GatherRedTeamEvidenceDeps
): Promise<RedTeamEvidenceBundle> {
  const timeoutMs = Math.min(4200, Math.max(800, deps?.timeoutMs ?? 4000));
  const domain = intent.domain || 'DECISION_LOGIC_GENERAL';

  // 1) Combine tickers from intent + Knowledge Graph entities (Day 27)
  const kgExtracted = extractKnowledgeEntities(userText || intent.cleanedThesis);
  const combinedTickers = [...intent.extractedTickers];
  for (const ent of kgExtracted) {
    if (ent.type === 'TICKER' && ent.symbol) {
      const sym = ent.symbol.replace(/\.VN$/i, '').toUpperCase();
      if (!combinedTickers.includes(sym)) combinedTickers.push(sym);
    }
  }

  // 2) Read internal zero-network context (PDF/URL docs, Student Budget, Finance Goals, KG)
  const internalNotes: string[] = [];
  const sources: WebSource[] = [];
  const seenUrls = new Set<string>();
  const addSource = (src: WebSource) => {
    if (!src.url) return;
    const key = src.url.trim().toLowerCase().replace(/\/+$/, '');
    if (!key || seenUrls.has(key)) return;
    seenUrls.add(key);
    sources.push(src);
  };

  if (deps?.sessionId) {
    try {
      const sessionDocs = getSessionDocuments(deps.sessionId);
      for (const doc of sessionDocs.slice(0, 2)) {
        if (doc.kind === 'pdf') {
          internalNotes.push(`PDF đang mở: ${doc.doc.fileName} (${doc.doc.totalPages} trang)`);
        } else {
          internalNotes.push(`URL đang mở: ${doc.title}`);
          if (doc.url) {
            addSource({ title: doc.title, url: doc.url, source: doc.domain });
          }
        }
      }
    } catch {
      // Ignore session doc read failure
    }
  }

  let monthlyStudentBudgetVnd: number | undefined;
  const vault = deps?.memoryVault;
  if (vault?.budgetTracker) {
    try {
      const summary = computeMonthlyBudgetSummary(
        vault.budgetTracker,
        undefined,
        new Date(),
        vault.financeGoals
      );
      if (summary.monthlyLimitVnd && summary.monthlyLimitVnd > 0) {
        monthlyStudentBudgetVnd = summary.monthlyLimitVnd;
        const usedPct = Math.round((summary.totalExpenseVnd / summary.monthlyLimitVnd) * 100);
        internalNotes.push(
          `Ngân sách SV tháng ${summary.monthKey}: hạn mức ${formatVndCompact(summary.monthlyLimitVnd)}, đã chi ${formatVndCompact(summary.totalExpenseVnd)} (${usedPct}%)`
        );
      } else if (summary.totalExpenseVnd > 0) {
        internalNotes.push(
          `Chi tiêu SV tháng ${summary.monthKey}: đã chi ${formatVndCompact(summary.totalExpenseVnd)}`
        );
      }
    } catch {
      // Ignore budget compute failure
    }
  }

  if (vault?.financeGoals && vault.financeGoals.length > 0) {
    const goalStr = vault.financeGoals
      .slice(0, 2)
      .map((g) => `${g.goal}${g.targetAmount ? ` (${g.targetAmount})` : ''}`)
      .join('; ');
    internalNotes.push(`Mục tiêu tài chính: ${goalStr}`);
  }

  if (vault?.knowledgeGraph && vault.knowledgeGraph.nodes.length > 0) {
    const kgSlice = buildKnowledgeGraphSlice(vault.knowledgeGraph, {
      userText: intent.cleanedThesis,
      personaMode: 'JARVIS_LAB',
      expertDomain: 'FINANCE_QUANT',
      intentMode: 'EXPERT_JARVIS',
      maxChars: 220,
    });
    if (kgSlice) {
      internalNotes.push(kgSlice.replace(/^\[KNOWLEDGE_GRAPH_FOCUS:\s*|\]$/g, ''));
    }
  }

  // 3) Run local deterministic Stress-Test
  const effectiveCapital = deps?.capitalVndOverride ?? intent.extractedCapitalVnd;
  const effectiveLeverage = deps?.leverageOverride ?? intent.extractedLeverage;
  const stressTest = runLocalRedTeamStressTest({
    domain,
    capitalVnd: effectiveCapital,
    leverageMultiple: effectiveLeverage,
    monthlyStudentBudgetVnd,
  });

  // 4) Parallel external evidence gathering (reusing existing /api/market, /api/news, /api/search — 0 new endpoints)
  const marketSnapshots: RedTeamMarketSnapshot[] = [];
  const newsItems: RedTeamNewsEvidence[] = [];

  const marketTask =
    combinedTickers.length > 0
      ? withTimeout(
          (async () => {
            const queryStr = `giá ${combinedTickers.slice(0, 3).join(' ')}`;
            if (deps?.fetchMarketFn) {
              return deps.fetchMarketFn(queryStr);
            }
            const res = await fetchLiveMarketIntel(queryStr);
            if (!res) return null;
            return { items: res.data?.items || [], sources: res.sources };
          })(),
          timeoutMs,
          null
        )
      : Promise.resolve(null);

  const newsCategory: 'all' | 'world' | 'vietnam' | 'tech' | 'finance' =
    domain === 'INVESTMENT_ALLOCATION'
      ? 'finance'
      : domain === 'PROJECT_STARTUP_CAREER'
        ? 'tech'
        : 'all';

  const needsNewsOrWeb =
    combinedTickers.length > 0 ||
    domain === 'INVESTMENT_ALLOCATION' ||
    domain === 'PROJECT_STARTUP_CAREER';

  const safeThesisForOutbound = maskOutboundQuery(intent.cleanedThesis);

  const newsTask = needsNewsOrWeb
    ? withTimeout(
        (async () => {
          const newsQuery = maskOutboundQuery(
            combinedTickers.length > 0
              ? combinedTickers.slice(0, 2).join(' ')
              : safeThesisForOutbound.slice(0, 60)
          );
          if (deps?.fetchNewsFn) {
            return deps.fetchNewsFn({ category: newsCategory, query: newsQuery, limit: 6 });
          }
          return fetchNewsRadar({ category: newsCategory, q: newsQuery, limit: 6 });
        })(),
        timeoutMs,
        null
      )
    : Promise.resolve(null);

  const webFallbackTask =
    combinedTickers.length === 0 && domain !== 'PERSONAL_FINANCE_BUDGET'
      ? withTimeout(
          (async () => {
            const q = maskOutboundQuery(safeThesisForOutbound.slice(0, 90));
            if (deps?.webSearchFn) {
              return deps.webSearchFn(q);
            }
            const res = await performSmartWebSearch(q, [], false);
            return { sources: res?.sources || [], formattedContext: res?.formattedContext || '' };
          })(),
          timeoutMs,
          null
        )
      : Promise.resolve(null);

  const [marketSettled, newsSettled, webSettled] = await Promise.allSettled([
    marketTask,
    newsTask,
    webFallbackTask,
  ]);

  if (marketSettled.status === 'fulfilled' && marketSettled.value) {
    const items = marketSettled.value.items || [];
    for (const item of items.slice(0, 4)) {
      if (typeof item.price === 'number' && Number.isFinite(item.price)) {
        marketSnapshots.push({
          symbol: item.symbol,
          name: item.name,
          price: item.price,
          currency: item.currency,
          changePct: item.changePercent,
          source: item.source,
          sourceUrl: item.sourceUrl,
        });
        if (item.sourceUrl) {
          addSource({
            title: `${item.symbol} (${item.name || item.symbol}) — ${item.source || 'Market'}`,
            url: item.sourceUrl,
            source: item.source || 'Market',
          });
        }
      }
    }
    for (const s of marketSettled.value.sources || []) {
      addSource(s);
    }
  }

  if (newsSettled.status === 'fulfilled' && newsSettled.value?.items) {
    const rawItems = newsSettled.value.items;
    const positives: RedTeamNewsEvidence[] = [];
    const risks: RedTeamNewsEvidence[] = [];
    const neutrals: RedTeamNewsEvidence[] = [];

    for (const n of rawItems) {
      const polarity = classifyHeadlinePolarity(n.title);
      const entry: RedTeamNewsEvidence = {
        title: n.title,
        source: n.source || 'News Radar',
        url: n.url,
        publishedAt: n.publishedAt,
        polarity,
      };
      if (polarity === 'RISK') risks.push(entry);
      else if (polarity === 'POSITIVE') positives.push(entry);
      else neutrals.push(entry);
    }

    // Prioritize balanced evidence: risks + positives + neutrals (max 4)
    const balanced: RedTeamNewsEvidence[] = [];
    if (risks[0]) balanced.push(risks[0]);
    if (positives[0]) balanced.push(positives[0]);
    if (risks[1]) balanced.push(risks[1]);
    if (positives[1]) balanced.push(positives[1]);
    for (const n of neutrals) {
      if (balanced.length >= 4) break;
      balanced.push(n);
    }
    for (const item of balanced.slice(0, 4)) {
      newsItems.push(item);
      if (item.url) {
        addSource({
          title: item.title,
          url: item.url,
          source: item.source,
          publishedAt: item.publishedAt,
        });
      }
    }
  }

  if (webSettled.status === 'fulfilled' && webSettled.value?.sources) {
    for (const s of webSettled.value.sources.slice(0, 3)) {
      addSource(s);
      if (newsItems.length < 4 && s.title) {
        newsItems.push({
          title: s.title,
          source: s.source || s.domain || 'Web',
          url: s.url,
          polarity: classifyHeadlinePolarity(s.title),
        });
      }
    }
  }

  const evidenceCount =
    marketSnapshots.length + newsItems.length + (internalNotes.length > 0 ? 1 : 0);

  return {
    marketSnapshots,
    newsItems,
    internalNotes,
    sources: sources.slice(0, 5),
    stressTest,
    evidenceCount,
  };
}

// ============================================================================
// 7. CONTEXT SLICE BUILDER (<= 2200 KÝ TỰ, KHÔNG PHÌNH SYSTEM_INSTRUCTION)
// ============================================================================
const MANDATORY_RED_TEAM_STRUCTURE = [
  'BẮT BUỘC trả lời 1 bong bóng duy nhất, sắc bén, trực diện, không nịnh hót, đúng 5 mục Markdown:',
  '### 1. Cơ hội & Luận điểm Ủng hộ mạnh nhất (Steelman)',
  '### 2. Phản biện Đỏ & Lỗ hổng cốt lõi (Red-Team) (gọi tên thẳng thiên kiến nếu có)',
  '### 3. Stress-Test Định lượng & Pre-Mortem (dùng CHÍNH XÁC số LOCAL_STRESS_TEST, cấm tự tính sai lại + 2-3 nguyên nhân thất bại sau 6 tháng)',
  '### 4. Điểm mù & Điều kiện Dừng (Kill Criteria) (mốc định lượng cụ thể để hủy kèo/cắt lỗ)',
  '### 5. Bước đi Bất đối xứng (Asymmetric Next Step) (cách kiểm chứng nhỏ, giới hạn lỗ)',
].join('\n');

export function buildRedTeamContextSlice(
  intent: RedTeamIntentResult,
  evidence: RedTeamEvidenceBundle,
  maxChars: number = 2200
): string {
  const safeMax = Math.max(600, maxChars);
  const trigger = intent.triggerMode || 'AUTO_BALANCED';
  const domain = intent.domain || 'DECISION_LOGIC_GENERAL';
  const thesisShort = (intent.cleanedThesis || '').replace(/\s+/g, ' ').slice(0, 180);

  const biasesStr =
    intent.detectedBiases.length > 0
      ? intent.detectedBiases.map((b) => `${b.code}(${b.label}: "${b.matchedCue}")`).join('; ')
      : 'NONE';

  const stress = evidence.stressTest;
  const stressLine = stress
    ? [
        stress.capitalVnd ? `Vốn=${formatVndCompact(stress.capitalVnd)}` : '',
        stress.leverageMultiple ? `Đòn bẩy=${stress.leverageMultiple}x (cháy khi giảm -${stress.liquidationDropPct}%)` : '',
        stress.scenarios
          .map(
            (s) =>
              `${s.label}: ${s.returnPct > 0 ? '+' : ''}${s.returnPct}%${
                s.endingAmountVnd !== undefined ? ` (${formatVndCompact(s.endingAmountVnd)})` : ''
              }${s.recoveryNeededPct !== undefined ? ` [cần +${s.recoveryNeededPct}% hòa vốn]` : ''}`
          )
          .join(' | '),
      ]
        .filter(Boolean)
        .join(' • ')
    : 'Chưa có số vốn cụ thể';

  const runwayLine =
    stress?.studentRunwayMonthsAtRisk !== undefined
      ? `STUDENT_RUNWAY: ${stress.studentRunwayMonthsAtRisk} tháng ngân sách sinh viên bị ảnh hưởng`
      : '';

  const realDataParts: string[] = [];
  for (const m of evidence.marketSnapshots.slice(0, 3)) {
    const chg =
      typeof m.changePct === 'number' && Number.isFinite(m.changePct)
        ? ` (${m.changePct >= 0 ? '+' : ''}${roundTo1(m.changePct)}%)`
        : '';
    realDataParts.push(`${m.symbol}: ${m.price} ${m.currency || ''}${chg} [${m.source || 'Market'}]`.trim());
  }
  for (const n of evidence.newsItems.slice(0, 3)) {
    const tag = n.polarity === 'RISK' ? 'RỦI RO' : n.polarity === 'POSITIVE' ? 'TÍCH CỰC' : 'TIN';
    realDataParts.push(`[${tag}] ${n.title.slice(0, 95)} (${n.source})`);
  }

  const headerParts = [
    `[RED_TEAM_STRATEGY_CONTEXT:`,
    `TRIGGER=${trigger} | DOMAIN=${domain} | THESIS="${thesisShort}"`,
    `DETECTED_BIASES=${biasesStr}`,
    `LOCAL_STRESS_TEST=${stressLine}`,
    ...(runwayLine ? [runwayLine] : []),
  ];

  const footer = `\n${MANDATORY_RED_TEAM_STRUCTURE}\n]`;
  const fixedBase = headerParts.join('\n');
  const remaining = safeMax - fixedBase.length - footer.length - 40;

  const optionalLines: string[] = [];
  if (remaining > 60 && realDataParts.length > 0) {
    const realStr = `REAL_DATA=${realDataParts.join(' ; ')}`;
    optionalLines.push(realStr.slice(0, Math.floor(remaining * 0.65)));
  }
  if (remaining > 100 && evidence.internalNotes.length > 0) {
    const intStr = `INTERNAL_CONTEXT=${evidence.internalNotes.join(' ; ')}`;
    const left = remaining - optionalLines.join('\n').length - 10;
    if (left > 40) {
      optionalLines.push(intStr.slice(0, left));
    }
  }

  let full =
    optionalLines.length > 0
      ? `${fixedBase}\n${optionalLines.join('\n')}${footer}`
      : `${fixedBase}${footer}`;

  if (full.length > safeMax) {
    // Preserve mandatory footer while trimming middle cleanly
    const availHead = Math.max(120, safeMax - footer.length - 4);
    full = `${fixedBase.slice(0, availHead)}...${footer}`;
  }
  return full.slice(0, safeMax);
}

// ============================================================================
// 8. REPORT META PARSER (< 2ms, 0 EXTRA LLM CALL, GUARANTEED <= 2048 BYTES)
// ============================================================================
function cleanBulletLine(line: string, maxLen: number = 140): string {
  const cleaned = line
    .replace(/^\s*(?:[-*•–—]|\d+[.)])\s+/, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trim()}…`;
}

function extractPointsFromSection(sectionBody: string, maxItems: number = 3): string[] {
  if (!sectionBody) return [];
  const lines = sectionBody
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 4 && !/^#{1,6}\s/.test(l) && !/^\|[-:\s|]+\|$/.test(l));

  const bullets: string[] = [];
  for (const l of lines) {
    if (/^(?:[-*•–—]|\d+[.)])\s+/.test(l)) {
      const c = cleanBulletLine(l, 140);
      if (c.length >= 8) bullets.push(c);
    }
    if (bullets.length >= maxItems) break;
  }

  if (bullets.length >= 2) return bullets.slice(0, maxItems);

  // Fallback: split sentences
  const sentences = sectionBody
    .replace(/\r?\n+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => cleanBulletLine(s, 140))
    .filter((s) => s.length >= 12);

  for (const s of sentences) {
    if (!bullets.includes(s)) bullets.push(s);
    if (bullets.length >= maxItems) break;
  }
  return bullets.slice(0, maxItems);
}

function splitMarkdownSections(replyText: string): Array<{ heading: string; body: string }> {
  const lines = (replyText || '').split(/\r?\n/);
  const sections: Array<{ heading: string; body: string }> = [];
  let currentHeading = '';
  let currentBody: string[] = [];

  for (const line of lines) {
    const headingMatch = line.match(/^\s*(?:#{1,6}\s+|\*\*\s*\d+\.\s*)(.+?)(?:\*\*)?\s*$/);
    if (headingMatch) {
      if (currentHeading || currentBody.length > 0) {
        sections.push({ heading: currentHeading, body: currentBody.join('\n').trim() });
      }
      currentHeading = headingMatch[1].trim();
      currentBody = [];
    } else {
      currentBody.push(line);
    }
  }
  if (currentHeading || currentBody.length > 0) {
    sections.push({ heading: currentHeading, body: currentBody.join('\n').trim() });
  }
  return sections;
}

function trimMetaToByteBudget(meta: RedTeamMessageMeta, maxBytes: number = 2048): RedTeamMessageMeta {
  const copy: RedTeamMessageMeta = {
    ...meta,
    detectedBiases: [...meta.detectedBiases],
    bullPoints: [...meta.bullPoints],
    bearPoints: [...meta.bearPoints],
    ...(meta.stressTest
      ? {
          stressTest: {
            ...meta.stressTest,
            scenarios: meta.stressTest.scenarios.map((s) => ({ ...s })),
          },
        }
      : {}),
  };

  const fits = () => utf8ByteLength(JSON.stringify(copy)) <= maxBytes;
  if (fits()) return copy;

  // Step 1: Trim thesis & killCriteria
  copy.thesis = copy.thesis.slice(0, 90);
  if (copy.killCriteria) copy.killCriteria = copy.killCriteria.slice(0, 120);
  if (copy.stressTest?.summaryNote) {
    copy.stressTest.summaryNote = copy.stressTest.summaryNote.slice(0, 110);
  }
  if (fits()) return copy;

  // Step 2: Trim bull/bear points to <= 95 chars, max 2 each
  copy.bullPoints = copy.bullPoints.slice(0, 2).map((p) => p.slice(0, 95));
  copy.bearPoints = copy.bearPoints.slice(0, 2).map((p) => p.slice(0, 95));
  copy.detectedBiases = copy.detectedBiases.slice(0, 3);
  if (fits()) return copy;

  // Step 3: Aggressive trim
  copy.bullPoints = copy.bullPoints.map((p) => p.slice(0, 65));
  copy.bearPoints = copy.bearPoints.map((p) => p.slice(0, 65));
  if (copy.killCriteria) copy.killCriteria = copy.killCriteria.slice(0, 80);
  if (copy.stressTest) {
    copy.stressTest.summaryNote = copy.stressTest.summaryNote.slice(0, 65);
  }
  return copy;
}

export function extractRedTeamMessageMeta(
  replyText: string,
  intent: RedTeamIntentResult,
  evidence: RedTeamEvidenceBundle
): RedTeamMessageMeta {
  const sections = splitMarkdownSections(replyText);
  const findSec = (pat: RegExp, fallbackIdx: number): string => {
    const hit = sections.find((s) => pat.test(normalizeForMatch(s.heading)));
    if (hit && hit.body) return hit.body;
    return sections[fallbackIdx]?.body || '';
  };

  const bullBody = findSec(/(?:^1\.|co\s+hoi|steelman|ung\s+ho|uu\s+diem|bull)/i, 0);
  const bearBody = findSec(/(?:^2\.|phan\s+bien|red[\s-]?team|lo\s+hong|rui\s+ro|nhuoc\s+diem|bear)/i, 1);
  const killBody = findSec(/(?:^4\.|diem\s+mu|dieu\s+kien\s+dung|kill\s+criteria|cat\s+lo|huy\s+keo)/i, 3);

  let bullPoints = extractPointsFromSection(bullBody, 3);
  let bearPoints = extractPointsFromSection(bearBody, 3);

  // Fallbacks if AI replied in a single flat list without headings
  if (bullPoints.length === 0 || bearPoints.length === 0) {
    const allPts = extractPointsFromSection(replyText, 6);
    if (bullPoints.length === 0) {
      bullPoints = allPts.slice(0, 2);
    }
    if (bearPoints.length === 0) {
      bearPoints = allPts.slice(2, 4);
    }
  }
  if (bullPoints.length === 0) {
    bullPoints = ['Có động lực tăng trưởng hoặc giá trị chiến lược nếu thực thi đúng kế hoạch.'];
  }
  if (bearPoints.length === 0) {
    bearPoints = ['Cần kiểm chứng thêm giả định cốt lõi và giới hạn mức tổn thất tối đa.'];
  }

  const killCandidates = extractPointsFromSection(killBody, 1);
  const killCriteria = killCandidates[0]
    ? killCandidates[0].slice(0, 160)
    : undefined;

  const normReply = normalizeForMatch(replyText);
  const hasLeverageTrap = intent.detectedBiases.some((b) => b.code === 'LEVERAGE_TRAP');
  const leverageHigh = (evidence.stressTest?.leverageMultiple ?? 1) >= 2;
  const runwayHigh = (evidence.stressTest?.studentRunwayMonthsAtRisk ?? 0) >= 3;
  const hasSevereRiskWords =
    /\b(chay\s+tai\s+khoan|rui\s+ro\s+(?:rat\s+cao|cuc\s+cao)|mat\s+trang|all[\s-]*in|tat\s+tay)\b/i.test(
      normReply
    ) ||
    /\b(all[\s-]*in|tat\s+tay|vay\s+no|full\s+margin)\b/i.test(
      normalizeForMatch(intent.cleanedThesis)
    );

  let riskLevel: 'HIGH' | 'MEDIUM' | 'CONTROLLED' = 'CONTROLLED';
  if (
    hasLeverageTrap ||
    leverageHigh ||
    intent.detectedBiases.length >= 2 ||
    runwayHigh ||
    hasSevereRiskWords
  ) {
    riskLevel = 'HIGH';
  } else if (
    intent.detectedBiases.length === 1 ||
    (evidence.stressTest?.studentRunwayMonthsAtRisk ?? 0) >= 1 ||
    intent.domain === 'INVESTMENT_ALLOCATION' ||
    intent.domain === 'PROJECT_STARTUP_CAREER'
  ) {
    riskLevel = 'MEDIUM';
  }

  const rawMeta: RedTeamMessageMeta = {
    domain: intent.domain || 'DECISION_LOGIC_GENERAL',
    triggerMode: intent.triggerMode || 'AUTO_BALANCED',
    riskLevel,
    thesis: (intent.cleanedThesis || '').replace(/\s+/g, ' ').slice(0, 140),
    detectedBiases: intent.detectedBiases.slice(0, 4),
    bullPoints: bullPoints.slice(0, 3),
    bearPoints: bearPoints.slice(0, 3),
    ...(killCriteria ? { killCriteria } : {}),
    ...(evidence.stressTest ? { stressTest: evidence.stressTest } : {}),
    evidenceCount: evidence.evidenceCount,
    generatedAt: new Date().toISOString(),
  };

  return trimMetaToByteBudget(rawMeta, 2048);
}
