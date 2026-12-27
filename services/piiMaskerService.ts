// services/piiMaskerService.ts — Tomorrow v4.25 (Day 29)
// 100% Local Vietnamese-aware PII & Secret Masker (< 2ms, 0 AI tokens, 0 external deps)
// Protects outbound API traffic and long-term Memory Vault / Knowledge Graph storage.

export type PiiCategory =
  | 'SECRET_KEY'
  | 'PASSWORD'
  | 'PAYMENT_CARD'
  | 'BANK_ACCOUNT'
  | 'VN_PHONE'
  | 'NATIONAL_ID'
  | 'EMAIL'
  | 'CUSTOM_TERM';

export interface PiiPrivacySettings {
  enabled: boolean;               // Mặc định: true
  maskEmails: boolean;            // Mặc định: true
  rehydrateNonSecrets: boolean;   // Mặc định: true (chỉ khôi phục cục bộ nhóm không bí mật)
  customTerms: string[];          // Tối đa 12 từ khóa cá nhân (>= 3 ký tự)
}

export interface PiiMaskResult {
  maskedText: string;
  hadPii: boolean;
  totalMasked: number;
  countsByCategory: Partial<Record<PiiCategory, number>>;
  redactionSummary: string[];     // Chỉ chứa nhãn an toàn VD: ["SĐT (1)", "Mật khẩu (1)"] — 0 giá trị gốc
  tokenMap: Record<string, string>; // Chỉ sống trong RAM cho lượt gọi hiện tại, KHÔNG ghi ra Storage
}

export interface PiiShieldMessageMeta {
  totalMasked: number;
  summary: string[];
}

export interface SessionPiiStats {
  protectedTurns: number;
  totalMasked: number;
  countsByCategory: Partial<Record<PiiCategory, number>>;
  lastProtectedAt: number | null;
}

export const DEFAULT_PII_PRIVACY_SETTINGS: PiiPrivacySettings = {
  enabled: true,
  maskEmails: true,
  rehydrateNonSecrets: true,
  customTerms: [],
};

export const MAX_CUSTOM_PII_TERMS = 12;

export const PII_CATEGORY_LABELS: Record<PiiCategory, string> = {
  SECRET_KEY: 'API Key / Secret',
  PASSWORD: 'Mật khẩu / PIN',
  PAYMENT_CARD: 'Thẻ thanh toán',
  BANK_ACCOUNT: 'STK ngân hàng',
  NATIONAL_ID: 'CCCD / CMND / MST',
  VN_PHONE: 'SĐT',
  EMAIL: 'Email',
  CUSTOM_TERM: 'Từ khóa riêng',
};

const PLACEHOLDER_TAG_BY_CATEGORY: Record<PiiCategory, string> = {
  SECRET_KEY: 'KEY',
  PASSWORD: 'PASS',
  PAYMENT_CARD: 'CARD',
  BANK_ACCOUNT: 'BANK',
  NATIONAL_ID: 'ID',
  VN_PHONE: 'PHONE',
  EMAIL: 'EMAIL',
  CUSTOM_TERM: 'CUSTOM',
};

const REHYDRATABLE_TAGS = new Set(['PHONE', 'EMAIL', 'BANK', 'CUSTOM']);

const SAFE_REDACTION_REPLACEMENT_BY_TAG: Record<string, string> = {
  KEY: '[Đã ẩn khóa bí mật]',
  PASS: '[Đã ẩn mật khẩu]',
  CARD: '[Đã ẩn số thẻ]',
  BANK: '[Đã ẩn STK]',
  ID: '[Đã ẩn số định danh]',
};

const PASSWORD_STOPWORDS = new Set([
  'của', 'cua', 'mới', 'moi', 'cũ', 'cu', 'này', 'nay', 'không', 'khong',
  'là', 'la', 'rất', 'rat', 'mạnh', 'manh', 'yếu', 'yeu', 'để', 'de',
  'cho', 'cần', 'can', 'phải', 'phai', 'bị', 'bi', 'quên', 'quen',
  'đổi', 'doi', 'nhập', 'nhap', 'tạo', 'tao', 'đặt', 'dat', 'gì', 'gi',
  'nào', 'nao', 'thế', 'the', 'như', 'nhu', 'sau', 'đây', 'day', 'khi',
  'được', 'duoc', 'hay', 'hoặc', 'hoac', 'vào', 'vao', 'bằng', 'bang',
  'hiện', 'hien', 'tại', 'tai', 'mặc', 'mac', 'định', 'dinh', 'ngân', 'ngan',
  'hàng', 'hang', 'tài', 'tai', 'khoản', 'khoan', 'wifi', 'gmail', 'email',
  'facebook', 'zalo', 'app', 'web', 'user', 'admin', 'login', 'account',
  'is', 'are', 'was', 'were', 'the', 'for', 'your', 'our', 'their',
  'new', 'old', 'strong', 'weak', 'reset', 'change', 'forgot', 'invalid',
  'wrong', 'empty', 'required', 'policy', 'strength', 'manager', 'hash',
  'hashing', 'bcrypt', 'salt', 'check', 'verify', 'validation', 'error',
]);

const BANK_CONTEXT_REGEX =
  /\b(?:stk|số\s*tài\s*khoản|so\s*tai\s*khoan|tk\s*ngân\s*hàng|tk\s*ngan\s*hang|tài\s*khoản\s*ngân\s*hàng|tai\s*khoan\s*ngan\s*hang|chuyển\s*khoản|chuyen\s*khoan|ngân\s*hàng|ngan\s*hang|vcb|vietcombank|techcombank|tcb|mb\s*bank|mbbank|bidv|acb|vpbank|tpbank|vietinbank|agribank|sacombank|ocb|vib|shb|hdbank|msb|seabank|eximbank|lpbank)\b/i;

const CARD_CONTEXT_REGEX =
  /\b(?:số\s*thẻ|so\s*the|thẻ\s*tín\s*dụng|the\s*tin\s*dung|thẻ\s*ghi\s*nợ|the\s*ghi\s*no|visa|mastercard|master\s*card|jcb|amex|cvv|cvc|card\s*number|credit\s*card|debit\s*card)\b/i;

const NATIONAL_ID_CONTEXT_REGEX =
  /\b(?:cccd|cmnd|căn\s*cước|can\s*cuoc|chứng\s*minh|chung\s*minh|hộ\s*chiếu|ho\s*chieu|passport|mst|mã\s*số\s*thuế|ma\s*so\s*thue)\b/i;

const PHONE_CONTEXT_REGEX =
  /(?:sđt|sdt|số\s*điện\s*thoại|so\s*dien\s*thoai|điện\s*thoại|dien\s*thoai|phone|tel|hotline|zalo|di\s*động|di\s*dong)/i;

const CURRENCY_OR_UNIT_SUFFIX_REGEX =
  /^\s*(?:đ\b|₫|vnđ\b|vnd\b|usd\b|eur\b|gbp\b|jpy\b|tr\d*\b|triệu\b|trieu\b|tỷ\b|ty\b|củ\b|cu\b|k\d*\b|nghìn\b|nghin\b|%|x\b|px\b|ms\b|kb\b|mb\b|gb\b|tb\b|hz\b|khz\b|mhz\b|ghz\b|mol\b|ohm\b|năm\b|tháng\b|ngày\b|giờ\b)/i;

const CURRENCY_PREFIX_REGEX = /[$€£¥₫]\s*$/;

const URL_SPAN_REGEX = /https?:\/\/[^\s"'<>)\]]+/gi;
const PLACEHOLDER_SPAN_REGEX = /<<PII_[A-Z]+_\d+>>/g;

// RAM-only session statistics (NEVER stores original values, NEVER written to Storage)
let sessionPiiStats: SessionPiiStats = {
  protectedTurns: 0,
  totalMasked: 0,
  countsByCategory: {},
  lastProtectedAt: null,
};

export function normalizePrivacySettings(raw?: unknown): PiiPrivacySettings {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_PII_PRIVACY_SETTINGS,
      customTerms: [],
    };
  }
  const obj = raw as Partial<PiiPrivacySettings>;
  const rawTerms = Array.isArray(obj.customTerms) ? obj.customTerms : [];
  const dedupedTerms: string[] = [];
  const seenLower = new Set<string>();
  for (const item of rawTerms) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().slice(0, 64);
    if (clean.length < 3) continue;
    const lower = clean.toLowerCase();
    if (seenLower.has(lower)) continue;
    seenLower.add(lower);
    dedupedTerms.push(clean);
    if (dedupedTerms.length >= MAX_CUSTOM_PII_TERMS) break;
  }

  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : true,
    maskEmails: typeof obj.maskEmails === 'boolean' ? obj.maskEmails : true,
    rehydrateNonSecrets:
      typeof obj.rehydrateNonSecrets === 'boolean' ? obj.rehydrateNonSecrets : true,
    customTerms: dedupedTerms,
  };
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Standard Luhn checksum validation for payment card numbers (13-19 digits).
 * Rejects trivial all-same-digit sequences.
 */
export function isValidLuhn(input: string): boolean {
  const digits = (input || '').replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  if (/^(\d)\1+$/.test(digits)) return false;

  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (d < 0 || d > 9) return false;
    if (shouldDouble) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

interface TextSpan {
  start: number;
  end: number;
}

function collectSpans(text: string, regex: RegExp): TextSpan[] {
  const spans: TextSpan[] = [];
  const re = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : `${regex.flags}g`);
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m[0].length === 0) {
      re.lastIndex++;
      continue;
    }
    spans.push({ start: m.index, end: m.index + m[0].length });
  }
  return spans;
}

function isInsideAnySpan(start: number, end: number, spans: TextSpan[]): boolean {
  for (let i = 0; i < spans.length; i++) {
    const s = spans[i];
    if (start < s.end && end > s.start) {
      return true;
    }
  }
  return false;
}

function isIpAddress(value: string): boolean {
  const parts = value.split('.');
  if (parts.length !== 4) return false;
  return parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) >= 0 && Number(p) <= 255);
}

function isDateLike(value: string): boolean {
  return (
    /^\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}$/.test(value) ||
    /^\d{4}[\/.-]\d{1,2}[\/.-]\d{1,2}$/.test(value)
  );
}

function isFinanceOrStemNumericFalsePositive(
  text: string,
  start: number,
  end: number,
  rawValue: string
): boolean {
  const trimmed = rawValue.trim();
  if (isIpAddress(trimmed) || isDateLike(trimmed)) return true;

  const before = text.slice(Math.max(0, start - 6), start);
  const after = text.slice(end, Math.min(text.length, end + 16));

  if (CURRENCY_PREFIX_REGEX.test(before)) return true;
  if (CURRENCY_OR_UNIT_SUFFIX_REGEX.test(after)) return true;

  // Vietnamese thousands-formatted integer e.g. 15.000.000 or 1,200,000 without bank/card context
  if (/^\d{1,3}(?:[.,]\d{3}){2,}$/.test(trimmed) && !trimmed.startsWith('0')) {
    return true;
  }

  return false;
}

interface TokenAllocator {
  tokenMap: Record<string, string>;
  valueToPlaceholder: Map<string, string>;
  counters: Record<PiiCategory, number>;
  countsByCategory: Partial<Record<PiiCategory, number>>;
  totalMasked: number;
}

function createTokenAllocator(sharedTokenMap?: Record<string, string>): TokenAllocator {
  const tokenMap: Record<string, string> = sharedTokenMap ? { ...sharedTokenMap } : {};
  const valueToPlaceholder = new Map<string, string>();
  const counters: Record<PiiCategory, number> = {
    SECRET_KEY: 0,
    PASSWORD: 0,
    PAYMENT_CARD: 0,
    BANK_ACCOUNT: 0,
    NATIONAL_ID: 0,
    VN_PHONE: 0,
    EMAIL: 0,
    CUSTOM_TERM: 0,
  };

  const tagToCategory: Record<string, PiiCategory> = {
    KEY: 'SECRET_KEY',
    PASS: 'PASSWORD',
    CARD: 'PAYMENT_CARD',
    BANK: 'BANK_ACCOUNT',
    ID: 'NATIONAL_ID',
    PHONE: 'VN_PHONE',
    EMAIL: 'EMAIL',
    CUSTOM: 'CUSTOM_TERM',
  };

  for (const [placeholder, originalVal] of Object.entries(tokenMap)) {
    const m = placeholder.match(/^<<PII_([A-Z]+)_(\d+)>>$/);
    if (m) {
      const cat = tagToCategory[m[1]];
      const idx = Number(m[2]);
      if (cat && Number.isFinite(idx) && idx > counters[cat]) {
        counters[cat] = idx;
      }
      if (cat) {
        valueToPlaceholder.set(`${cat}::${originalVal}`, placeholder);
      }
    }
  }

  return {
    tokenMap,
    valueToPlaceholder,
    counters,
    countsByCategory: {},
    totalMasked: 0,
  };
}

function allocatePlaceholder(
  allocator: TokenAllocator,
  category: PiiCategory,
  originalValue: string
): string {
  const cacheKey = `${category}::${originalValue}`;
  const existing = allocator.valueToPlaceholder.get(cacheKey);
  if (existing) {
    allocator.totalMasked += 1;
    allocator.countsByCategory[category] = (allocator.countsByCategory[category] || 0) + 1;
    return existing;
  }

  allocator.counters[category] += 1;
  const tag = PLACEHOLDER_TAG_BY_CATEGORY[category];
  const placeholder = `<<PII_${tag}_${allocator.counters[category]}>>`;
  allocator.tokenMap[placeholder] = originalValue;
  allocator.valueToPlaceholder.set(cacheKey, placeholder);
  allocator.totalMasked += 1;
  allocator.countsByCategory[category] = (allocator.countsByCategory[category] || 0) + 1;
  return placeholder;
}

function buildRedactionSummary(counts: Partial<Record<PiiCategory, number>>): string[] {
  const order: PiiCategory[] = [
    'SECRET_KEY',
    'PASSWORD',
    'PAYMENT_CARD',
    'BANK_ACCOUNT',
    'NATIONAL_ID',
    'VN_PHONE',
    'EMAIL',
    'CUSTOM_TERM',
  ];
  const summary: string[] = [];
  for (const cat of order) {
    const n = counts[cat];
    if (n && n > 0) {
      summary.push(`${PII_CATEGORY_LABELS[cat]} (${n})`);
    }
  }
  return summary;
}

/**
 * Masks sensitive Vietnamese & developer/finance PII locally in < 2ms.
 * Deterministic placeholders per identical value within the same tokenMap.
 */
export function maskPiiLocally(
  text: string,
  settings?: Partial<PiiPrivacySettings>,
  sharedTokenMap?: Record<string, string>
): PiiMaskResult {
  const normalizedSettings = normalizePrivacySettings(settings);
  const input = typeof text === 'string' ? text : '';
  const baseTokenMap = sharedTokenMap ? { ...sharedTokenMap } : {};

  if (!input || !normalizedSettings.enabled) {
    return {
      maskedText: input,
      hadPii: false,
      totalMasked: 0,
      countsByCategory: {},
      redactionSummary: [],
      tokenMap: baseTokenMap,
    };
  }

  const allocator = createTokenAllocator(sharedTokenMap);
  let output = input;

  // Helper to safely replace regex matches while avoiding already-created placeholders
  const applyPattern = (
    regex: RegExp,
    handler: (
      match: RegExpExecArray,
      currentText: string,
      placeholderSpans: TextSpan[],
      urlSpans: TextSpan[]
    ) => { start: number; end: number; category: PiiCategory; value: string } | null
  ) => {
    const placeholderSpans = collectSpans(output, PLACEHOLDER_SPAN_REGEX);
    const urlSpans = collectSpans(output, URL_SPAN_REGEX);
    const re = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : `${regex.flags}g`);
    const replacements: Array<{ start: number; end: number; replacement: string }> = [];
    let m: RegExpExecArray | null;

    while ((m = re.exec(output)) !== null) {
      if (m[0].length === 0) {
        re.lastIndex++;
        continue;
      }
      const matchStart = m.index;
      const matchEnd = m.index + m[0].length;
      if (isInsideAnySpan(matchStart, matchEnd, placeholderSpans)) continue;

      const decision = handler(m, output, placeholderSpans, urlSpans);
      if (!decision) continue;
      if (isInsideAnySpan(decision.start, decision.end, placeholderSpans)) continue;
      if (
        replacements.length > 0 &&
        decision.start < replacements[replacements.length - 1].end
      ) {
        continue;
      }

      const placeholder = allocatePlaceholder(allocator, decision.category, decision.value);
      replacements.push({
        start: decision.start,
        end: decision.end,
        replacement: placeholder,
      });
    }

    if (replacements.length > 0) {
      let rebuilt = '';
      let cursor = 0;
      for (const rep of replacements) {
        rebuilt += output.slice(cursor, rep.start) + rep.replacement;
        cursor = rep.end;
      }
      rebuilt += output.slice(cursor);
      output = rebuilt;
    }
  };

  // ---------------------------------------------------------------------------
  // 1. SECRET_KEY (Highest Priority: API keys, JWT, Bearer, sensitive URL/env params)
  // ---------------------------------------------------------------------------

  // 1a. Sensitive URL query parameters (?api_key=..., &token=..., &access_token=..., &secret=...)
  applyPattern(
    /([?&](?:api[_-]?key|apikey|access[_-]?token|auth[_-]?token|token|secret[_-]?key|client[_-]?secret|private[_-]?key|secret)=)([^&\s"'#<>]{6,})/gi,
    (m) => {
      const val = m[2];
      if (!val || val.startsWith('<<PII_')) return null;
      const start = m.index + m[1].length;
      return { start, end: start + val.length, category: 'SECRET_KEY', value: val };
    }
  );

  // 1b. Sensitive URL password query parameter (?password=...)
  applyPattern(
    /([?&](?:password|passwd|pwd)=)([^&\s"'#<>]{4,64})/gi,
    (m) => {
      const val = m[2];
      if (!val || val.startsWith('<<PII_')) return null;
      const start = m.index + m[1].length;
      return { start, end: start + val.length, category: 'PASSWORD', value: val };
    }
  );

  // 1c. Known provider key formats (OpenAI, Gemini/Google, GitHub, AWS, JWT)
  applyPattern(
    /\b(?:sk-(?:proj-|live-|test-|svcacct-)?[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{25,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})\b/g,
    (m) => ({
      start: m.index,
      end: m.index + m[0].length,
      category: 'SECRET_KEY',
      value: m[0],
    })
  );

  // 1d. Bearer <token >= 20 chars>
  applyPattern(
    /(\bBearer\s+)([A-Za-z0-9._~+/=-]{20,})/gi,
    (m) => {
      const val = m[2];
      if (!val || val.startsWith('<<PII_')) return null;
      const start = m.index + m[1].length;
      return { start, end: start + val.length, category: 'SECRET_KEY', value: val };
    }
  );

  // 1e. Env / key-value secret assignments (api_key=..., secret_key: ..., etc.)
  applyPattern(
    /(\b(?:api[_-]?key|access[_-]?token|secret[_-]?key|private[_-]?key|client[_-]?secret|auth[_-]?token|supabase[_-]?service[_-]?role[_-]?key)\s*[:=]\s*["']?)([^\s"'&;,<>]{8,})/gi,
    (m) => {
      const val = m[2];
      if (!val || val.startsWith('<<PII_') || /^process\.env\./i.test(val)) return null;
      const start = m.index + m[1].length;
      return { start, end: start + val.length, category: 'SECRET_KEY', value: val };
    }
  );

  // ---------------------------------------------------------------------------
  // 2. PASSWORD / PIN / OTP (VN & EN contextual, including qualified forms like "mật khẩu wifi là ...")
  // ---------------------------------------------------------------------------
  applyPattern(
    /((?:mật\s*khẩu|mat\s*khau|password|passwd|pwd|mã\s*pin|ma\s*pin|pin\s*code|mã\s*otp|otp)(?:\s+[A-Za-zÀ-ỹ0-9_.-]{2,14}){0,2}\s*(?:là|la|:|=|->)\s*["']?|\bpass(?:\s+[A-Za-zÀ-ỹ0-9_.-]{2,14}){0,1}\s*(?:là|la|:|=|->)\s*["']?|(?:mật\s*khẩu|mat\s*khau|password|passwd|pwd|mã\s*pin|ma\s*pin|pin\s*code|mã\s*otp|otp)\s+["']?)([^\s"',;<>]{4,64})/gi,
    (m) => {
      const rawVal = m[2];
      if (!rawVal || rawVal.startsWith('<<PII_')) return null;
      const cleanedVal = rawVal.replace(/[.,!?)]+$/, '');
      if (cleanedVal.length < 4) return null;
      const lowerVal = cleanedVal.toLowerCase();
      if (PASSWORD_STOPWORDS.has(lowerVal)) return null;
      // Ignore pure Vietnamese words without digits/symbols when there was no explicit separator (: = -> là)
      const prefix = m[1];
      const hasExplicitSep = /(?::|=|->|\blà\b|\bla\b)/i.test(prefix);
      if (!hasExplicitSep && /^[a-zA-ZÀ-ỹ]+$/.test(cleanedVal)) {
        return null;
      }
      const start = m.index + m[1].length;
      return { start, end: start + cleanedVal.length, category: 'PASSWORD', value: cleanedVal };
    }
  );

  // ---------------------------------------------------------------------------
  // 3. PAYMENT_CARD (13-19 digits Luhn or card context + CVV/CVC)
  // ---------------------------------------------------------------------------
  applyPattern(
    /(?<![\dA-Za-z])(\d{4}(?:[\s-]?\d{4}){2,3}(?:[\s-]?\d{1,3})?|\d{13,19})(?![\dA-Za-z])/g,
    (m, curText, _pSpans, urlSpans) => {
      const val = m[1];
      const start = m.index;
      const end = start + val.length;
      if (isInsideAnySpan(start, end, urlSpans)) return null;
      if (isFinanceOrStemNumericFalsePositive(curText, start, end, val)) return null;

      const digits = val.replace(/\D/g, '');
      if (digits.length < 13 || digits.length > 19) return null;

      const beforeCtx = curText.slice(Math.max(0, start - 45), start);
      const afterCtx = curText.slice(end, Math.min(curText.length, end + 20));
      const hasCardKeyword = CARD_CONTEXT_REGEX.test(beforeCtx) || CARD_CONTEXT_REGEX.test(afterCtx);

      if (isValidLuhn(digits) || hasCardKeyword) {
        return { start, end, category: 'PAYMENT_CARD', value: val };
      }
      return null;
    }
  );

  // 3b. CVV / CVC code
  applyPattern(
    /(\b(?:cvv|cvc)\s*(?:là|la|:|=)?\s*)(\d{3,4})\b/gi,
    (m, _curText, _pSpans, urlSpans) => {
      const val = m[2];
      const start = m.index + m[1].length;
      const end = start + val.length;
      if (isInsideAnySpan(start, end, urlSpans)) return null;
      return { start, end, category: 'PAYMENT_CARD', value: val };
    }
  );

  // ---------------------------------------------------------------------------
  // 4. BANK_ACCOUNT (8-16 digits with explicit bank/STK context)
  // ---------------------------------------------------------------------------
  applyPattern(
    /(?<![\dA-Za-z])(\d[\d\s.-]{6,18}\d)(?![\dA-Za-z])/g,
    (m, curText, _pSpans, urlSpans) => {
      const val = m[1];
      const start = m.index;
      const end = start + val.length;
      if (isInsideAnySpan(start, end, urlSpans)) return null;
      if (isFinanceOrStemNumericFalsePositive(curText, start, end, val)) return null;

      const digits = val.replace(/\D/g, '');
      if (digits.length < 8 || digits.length > 16) return null;

      const beforeCtx = curText.slice(Math.max(0, start - 52), start);
      const afterCtx = curText.slice(end, Math.min(curText.length, end + 28));
      // Do not hijack explicit CCCD/CMND or SĐT numbers when their own label is closer
      const nearBefore = beforeCtx.slice(-24);
      if (NATIONAL_ID_CONTEXT_REGEX.test(nearBefore) || PHONE_CONTEXT_REGEX.test(nearBefore)) {
        return null;
      }
      // Restrict beforeCtx to after the last comma/semicolon/newline if a closer non-bank field started
      const lastSegBefore = beforeCtx.split(/[;\n]/).pop() || beforeCtx;
      const lastClauseBefore = lastSegBefore.split(',').pop() || lastSegBefore;
      const bankBefore = BANK_CONTEXT_REGEX.test(lastClauseBefore) ||
        (BANK_CONTEXT_REGEX.test(lastSegBefore) && !PHONE_CONTEXT_REGEX.test(lastClauseBefore) && !NATIONAL_ID_CONTEXT_REGEX.test(lastClauseBefore));
      const bankAfter = BANK_CONTEXT_REGEX.test(afterCtx.split(/[,;\n]/)[0] || '');
      if (!bankBefore && !bankAfter) {
        return null;
      }

      return { start, end, category: 'BANK_ACCOUNT', value: val };
    }
  );

  // ---------------------------------------------------------------------------
  // 5. NATIONAL_ID (CCCD 12 digits, CMND 9 digits, MST, Passport with context)
  // ---------------------------------------------------------------------------
  applyPattern(
    /(?<![\dA-Za-z])(\d{12}|\d{10}(?:-\d{3})?|\d{9}|[A-Z]\d{7,8})(?![\dA-Za-z])/g,
    (m, curText, _pSpans, urlSpans) => {
      const val = m[1];
      const start = m.index;
      const end = start + val.length;
      if (isInsideAnySpan(start, end, urlSpans)) return null;
      if (isFinanceOrStemNumericFalsePositive(curText, start, end, val)) return null;

      const beforeCtx = curText.slice(Math.max(0, start - 42), start);
      const afterCtx = curText.slice(end, Math.min(curText.length, end + 18));
      const nearBefore = beforeCtx.slice(-22);
      if (PHONE_CONTEXT_REGEX.test(nearBefore) || BANK_CONTEXT_REGEX.test(nearBefore)) {
        return null;
      }
      const lastClauseBefore = (beforeCtx.split(/[;,\n]/).pop() || beforeCtx);
      const firstClauseAfter = (afterCtx.split(/[;,\n]/)[0] || '');
      if (!NATIONAL_ID_CONTEXT_REGEX.test(lastClauseBefore) && !NATIONAL_ID_CONTEXT_REGEX.test(firstClauseAfter)) {
        return null;
      }
      // Passport alphanumeric form requires explicit passport / hộ chiếu context
      if (/^[A-Z]/.test(val) && !/\b(?:hộ\s*chiếu|ho\s*chieu|passport)\b/i.test(beforeCtx + ' ' + afterCtx)) {
        return null;
      }

      return { start, end, category: 'NATIONAL_ID', value: val };
    }
  );

  // ---------------------------------------------------------------------------
  // 6. VN_PHONE (Vietnamese mobile numbers: 03/05/07/08/09 or +84/84)
  // ---------------------------------------------------------------------------
  applyPattern(
    /(?<![\dA-Za-z._/])((?:\+?84[\s.-]?|0)(?:3|5|7|8|9)(?:[\s.-]?\d){8})(?![\d])/g,
    (m, curText, _pSpans, urlSpans) => {
      const val = m[1];
      const start = m.index;
      const end = start + val.length;
      if (isInsideAnySpan(start, end, urlSpans)) return null;
      if (isFinanceOrStemNumericFalsePositive(curText, start, end, val)) return null;

      const digits = val.replace(/\D/g, '');
      const validLength =
        (val.startsWith('0') && digits.length === 10) ||
        ((val.startsWith('+84') || val.startsWith('84')) && digits.length === 11);
      if (!validLength) return null;

      return { start, end, category: 'VN_PHONE', value: val };
    }
  );

  // ---------------------------------------------------------------------------
  // 7. EMAIL (when maskEmails === true)
  // ---------------------------------------------------------------------------
  if (normalizedSettings.maskEmails) {
    applyPattern(
      /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
      (m) => ({
        start: m.index,
        end: m.index + m[0].length,
        category: 'EMAIL',
        value: m[0],
      })
    );
  }

  // ---------------------------------------------------------------------------
  // 8. CUSTOM_TERM (user-defined sensitive words >= 3 chars, case-insensitive)
  // ---------------------------------------------------------------------------
  if (normalizedSettings.customTerms.length > 0) {
    const sortedTerms = [...normalizedSettings.customTerms].sort((a, b) => b.length - a.length);
    for (const term of sortedTerms) {
      if (term.length < 3) continue;
      const termRegex = new RegExp(escapeRegExp(term), 'gi');
      applyPattern(termRegex, (m) => ({
        start: m.index,
        end: m.index + m[0].length,
        category: 'CUSTOM_TERM',
        value: m[0],
      }));
    }
  }

  const redactionSummary = buildRedactionSummary(allocator.countsByCategory);

  return {
    maskedText: output,
    hadPii: allocator.totalMasked > 0,
    totalMasked: allocator.totalMasked,
    countsByCategory: allocator.countsByCategory,
    redactionSummary,
    tokenMap: allocator.tokenMap,
  };
}

/**
 * Masks an array of chat history messages sharing a single tokenMap for one API call.
 */
export function maskMessagesForApi<T extends { text?: string; quotedText?: string }>(
  history: T[],
  settings?: Partial<PiiPrivacySettings>,
  sharedTokenMap?: Record<string, string>
): {
  maskedMessages: T[];
  hadPii: boolean;
  totalMasked: number;
  countsByCategory: Partial<Record<PiiCategory, number>>;
  redactionSummary: string[];
  tokenMap: Record<string, string>;
} {
  const normalizedSettings = normalizePrivacySettings(settings);
  if (!Array.isArray(history) || history.length === 0 || !normalizedSettings.enabled) {
    return {
      maskedMessages: Array.isArray(history) ? history : [],
      hadPii: false,
      totalMasked: 0,
      countsByCategory: {},
      redactionSummary: [],
      tokenMap: sharedTokenMap ? { ...sharedTokenMap } : {},
    };
  }

  let rollingTokenMap: Record<string, string> = sharedTokenMap ? { ...sharedTokenMap } : {};
  const mergedCounts: Partial<Record<PiiCategory, number>> = {};
  let totalMasked = 0;

  const maskedMessages = history.map((msg) => {
    if (!msg) return msg;
    let nextText = msg.text;
    let nextQuoted = msg.quotedText;
    let changed = false;

    if (typeof msg.text === 'string' && msg.text.length > 0) {
      const res = maskPiiLocally(msg.text, normalizedSettings, rollingTokenMap);
      rollingTokenMap = res.tokenMap;
      if (res.hadPii) {
        nextText = res.maskedText;
        changed = true;
        totalMasked += res.totalMasked;
        for (const [k, v] of Object.entries(res.countsByCategory)) {
          const cat = k as PiiCategory;
          mergedCounts[cat] = (mergedCounts[cat] || 0) + (v || 0);
        }
      }
    }

    if (typeof msg.quotedText === 'string' && msg.quotedText.length > 0) {
      const qRes = maskPiiLocally(msg.quotedText, normalizedSettings, rollingTokenMap);
      rollingTokenMap = qRes.tokenMap;
      if (qRes.hadPii) {
        nextQuoted = qRes.maskedText;
        changed = true;
        totalMasked += qRes.totalMasked;
        for (const [k, v] of Object.entries(qRes.countsByCategory)) {
          const cat = k as PiiCategory;
          mergedCounts[cat] = (mergedCounts[cat] || 0) + (v || 0);
        }
      }
    }

    if (!changed) return msg;
    return {
      ...msg,
      ...(nextText !== undefined ? { text: nextText } : {}),
      ...(nextQuoted !== undefined ? { quotedText: nextQuoted } : {}),
    };
  });

  return {
    maskedMessages,
    hadPii: totalMasked > 0,
    totalMasked,
    countsByCategory: mergedCounts,
    redactionSummary: buildRedactionSummary(mergedCounts),
    tokenMap: rollingTokenMap,
  };
}

/**
 * Locally rehydrates non-secret placeholders (VN_PHONE, EMAIL, BANK_ACCOUNT, CUSTOM_TERM)
 * when rehydrateNonSecrets === true.
 * NEVER rehydrates SECRET_KEY, PASSWORD, or PAYMENT_CARD — always keeps safe redaction notices.
 */
export function rehydratePiiReply(
  replyText: string,
  tokenMap?: Record<string, string>,
  settings?: Partial<PiiPrivacySettings>
): string {
  if (typeof replyText !== 'string' || !replyText || !replyText.includes('<<PII_')) {
    return replyText;
  }

  const normalizedSettings = normalizePrivacySettings(settings);
  const map = tokenMap || {};

  return replyText.replace(/<<PII_([A-Z]+)_(\d+)>>/g, (fullToken, tag: string) => {
    if (tag === 'KEY') return '[Đã ẩn khóa bí mật]';
    if (tag === 'PASS') return '[Đã ẩn mật khẩu]';
    if (tag === 'CARD') return '[Đã ẩn số thẻ]';
    if (tag === 'ID') return '[Đã ẩn số định danh]';

    if (normalizedSettings.rehydrateNonSecrets && REHYDRATABLE_TAGS.has(tag)) {
      if (Object.prototype.hasOwnProperty.call(map, fullToken)) {
        return map[fullToken];
      }
    }
    return fullToken;
  });
}

/**
 * Thoroughly strips secrets and sensitive identifiers before allowing persistence into
 * USER_MEMORY_PROFILE_V1 (memory_note, recentContext, Knowledge Graph).
 */
export function sanitizeForMemoryStorage(text: string): string {
  if (typeof text !== 'string' || !text.trim()) return text;

  const masked = maskPiiLocally(text, {
    enabled: true,
    maskEmails: false,
    rehydrateNonSecrets: false,
    customTerms: [],
  });

  let clean = masked.maskedText;

  // Replace sensitive placeholders with safe redaction markers; restore plain VN_PHONE if not secret
  clean = clean.replace(/<<PII_([A-Z]+)_(\d+)>>/g, (fullToken, tag: string) => {
    if (SAFE_REDACTION_REPLACEMENT_BY_TAG[tag]) {
      return SAFE_REDACTION_REPLACEMENT_BY_TAG[tag];
    }
    if (tag === 'PHONE') {
      return '[Đã ẩn SĐT]';
    }
    return '[Đã ẩn dữ liệu nhạy cảm]';
  });

  return clean;
}

/**
 * Compact per-turn prompt directive injected ONLY when hadPii === true.
 * Never touches SYSTEM_INSTRUCTION (< 450 words budget preserved).
 */
export function buildPiiShieldDirective(): string {
  return '[PII_SHIELD_ACTIVE: Một số thông tin nhạy cảm đã được thay bằng thẻ <<PII_...>> cục bộ; giữ nguyên thẻ nếu cần nhắc lại, không yêu cầu người dùng cung cấp lại mật khẩu hay khóa bí mật.]';
}

/**
 * Builds ultra-light metadata (< 250 bytes, 0 raw values) for ChatMessage persistence.
 */
export function buildPiiShieldMeta(result?: PiiMaskResult | null): PiiShieldMessageMeta | undefined {
  if (!result || !result.hadPii || result.totalMasked <= 0) return undefined;
  const summary = (result.redactionSummary || []).slice(0, 6);
  const meta: PiiShieldMessageMeta = {
    totalMasked: result.totalMasked,
    summary,
  };
  return meta;
}

export function getSessionPiiStats(): SessionPiiStats {
  return {
    protectedTurns: sessionPiiStats.protectedTurns,
    totalMasked: sessionPiiStats.totalMasked,
    countsByCategory: { ...sessionPiiStats.countsByCategory },
    lastProtectedAt: sessionPiiStats.lastProtectedAt,
  };
}

export function recordSessionPiiMask(result?: PiiMaskResult | null): SessionPiiStats {
  if (!result || !result.hadPii || result.totalMasked <= 0) {
    return getSessionPiiStats();
  }
  sessionPiiStats.protectedTurns += 1;
  sessionPiiStats.totalMasked += result.totalMasked;
  sessionPiiStats.lastProtectedAt = Date.now();
  for (const [k, v] of Object.entries(result.countsByCategory || {})) {
    const cat = k as PiiCategory;
    if (typeof v === 'number' && v > 0) {
      sessionPiiStats.countsByCategory[cat] = (sessionPiiStats.countsByCategory[cat] || 0) + v;
    }
  }
  return getSessionPiiStats();
}

export function resetSessionPiiStats(): void {
  sessionPiiStats = {
    protectedTurns: 0,
    totalMasked: 0,
    countsByCategory: {},
    lastProtectedAt: null,
  };
}

/**
 * Day 30 Cross-Module Hardening: Masks outbound search / research / red-team / proxy queries
 * while preserving 100% of finance figures (15.000.000đ, 3tr5, P/E 14.5, ROE 18%), tickers (FPT, VCB, NVDA, BTC), and STEM terms.
 */
export function maskOutboundQuery(
  query: string,
  settings?: Partial<PiiPrivacySettings>
): string {
  if (typeof query !== 'string' || !query.trim()) return query;
  const effectiveSettings = normalizePrivacySettings({
    ...DEFAULT_PII_PRIVACY_SETTINGS,
    ...(settings || {}),
    enabled: settings?.enabled !== undefined ? settings.enabled : true,
  });
  return maskPiiLocally(query, effectiveSettings).maskedText;
}

/**
 * Day 30 Audit Helper: Counts potential raw secrets/passwords/API keys inside an arbitrary storage object
 * WITHOUT ever storing, returning, or logging any raw matched value.
 */
export function countRawSecretsInObject(value: unknown, maxDepth: number = 8): number {
  if (maxDepth <= 0 || value === null || value === undefined) return 0;
  if (typeof value === 'string') {
    if (value.length < 6) return 0;
    const res = maskPiiLocally(value, {
      enabled: true,
      maskEmails: false,
      rehydrateNonSecrets: false,
      customTerms: [],
    });
    const secretCount =
      (res.countsByCategory.SECRET_KEY || 0) +
      (res.countsByCategory.PASSWORD || 0) +
      (res.countsByCategory.PAYMENT_CARD || 0);
    return secretCount;
  }
  if (Array.isArray(value)) {
    let total = 0;
    for (const item of value) {
      total += countRawSecretsInObject(item, maxDepth - 1);
    }
    return total;
  }
  if (typeof value === 'object') {
    let total = 0;
    for (const val of Object.values(value as Record<string, unknown>)) {
      total += countRawSecretsInObject(val, maxDepth - 1);
    }
    return total;
  }
  return 0;
}

/**
 * Day 46 Alias for Vision OCR & outbound pipeline compatibility.
 */
export const maskSensitiveData = maskPiiLocally;
