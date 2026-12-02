// services/quantIntentRouter.ts — Tomorrow v4.18 Natural Language Quant Router & Anti-Hallucination Bridge
// Local < 2ms parser for Vietnamese/English financial queries; reuses Day 18 /api/market FX cache for currency

import { WebSource } from '../types/chat';
import { fetchHubEndpoint } from './edgeProxyService';
import { MarketApiResponse, formatVietnamTime } from './marketTickerService';
import {
  QuantCalculatorType,
  LoanMethod,
  AnyQuantResult,
  IrrResult,
  parseVietnameseMoney,
  normalizeCurrencyCode,
  formatCurrency,
  formatPercent,
  calculateCompoundInterest,
  calculateDca,
  calculateNpv,
  calculateIrr,
  calculateDcf,
  calculateLoan,
  convertCurrencyAmount,
} from './quantCalculatorService';

export interface QuantMessageMeta {
  calculator: QuantCalculatorType;
  headline: string;
  verified: true;
}

export interface ParsedQuantReady {
  kind: 'ready';
  calculator: QuantCalculatorType;
  alsoComputeIrr?: boolean;
  params: Record<string, unknown>;
}

export interface ParsedQuantIncomplete {
  kind: 'incomplete';
  calculator: QuantCalculatorType;
  missingFields: string[];
  partialParams: Record<string, unknown>;
}

export type ParsedQuantQuery = ParsedQuantReady | ParsedQuantIncomplete;

export interface QuantPipelineResult {
  matched: true;
  status: 'ok' | 'incomplete' | 'error' | 'fx_unavailable';
  calculator: QuantCalculatorType;
  result?: AnyQuantResult;
  secondaryIrr?: IrrResult;
  missingFields?: string[];
  fxUnavailable?: boolean;
  quantMeta?: QuantMessageMeta;
  promptSlice: string;
  sources: WebSource[];
}

function normalizeVi(input: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

const MONEY_TOKEN_PATTERN =
  '(-?\\d+(?:[.,]\\d+)*(?:\\s*(?:ty|ti|trieu|tr|cu|nghin|ngan|k|m|b|bn|million|billion))?)';

function extractPercentNear(norm: string, patterns: RegExp[]): number | null {
  for (const re of patterns) {
    const m = norm.match(re);
    if (m && m[1]) {
      const val = Number(m[1].replace(',', '.'));
      if (Number.isFinite(val)) return val;
    }
  }
  return null;
}

function extractFirstPercent(norm: string): number | null {
  const m = norm.match(/(\d+(?:[.,]\d+)?)\s*%/);
  if (!m) return null;
  const val = Number(m[1].replace(',', '.'));
  return Number.isFinite(val) ? val : null;
}

function extractYears(norm: string): number | null {
  const yrMatch = norm.match(/(?:trong\s+|ky\s*han\s+|thoi\s*gian\s+)?(\d+(?:[.,]\d+)?)\s*(?:nam|year|years)\b/);
  if (yrMatch) {
    const v = Number(yrMatch[1].replace(',', '.'));
    if (Number.isFinite(v) && v > 0) return v;
  }
  return null;
}

function extractMonths(norm: string): number | null {
  const moMatch = norm.match(/(?:trong\s+|ky\s*han\s+)?(\d+(?:[.,]\d+)?)\s*(?:thang|month|months)\b/);
  if (moMatch) {
    const v = Number(moMatch[1].replace(',', '.'));
    if (Number.isFinite(v) && v > 0) return v;
  }
  return null;
}

function detectCurrencyInText(raw: string, norm: string): string {
  if (/(\$|usd|do la|do my|dola)\b/i.test(norm) || /\$/.test(raw)) return 'USD';
  if (/(eur|euro|€)\b/i.test(norm) || /€/.test(raw)) return 'EUR';
  if (/(jpy|yen|¥)\b/i.test(norm) || /¥/.test(raw)) return 'JPY';
  if (/(gbp|bang anh|£)\b/i.test(norm) || /£/.test(raw)) return 'GBP';
  return 'VND';
}

function extractCashFlows(norm: string): number[] {
  // Look for comma/semicolon-separated sequence of at least 2 numeric/money tokens (often starting with a negative number)
  const seqRegex = new RegExp(
    `${MONEY_TOKEN_PATTERN}(?:\\s*[,;]\\s*${MONEY_TOKEN_PATTERN})+`,
    'gi'
  );
  const matches = norm.match(seqRegex);
  if (!matches || matches.length === 0) return [];

  // Pick the longest sequence
  let bestList: number[] = [];
  for (const m of matches) {
    const parts = m.split(/[,;]/).map((p) => p.trim()).filter(Boolean);
    const nums: number[] = [];
    for (const part of parts) {
      const val = parseVietnameseMoney(part);
      if (val !== null) nums.push(val);
    }
    if (nums.length > bestList.length) {
      bestList = nums;
    }
  }
  return bestList;
}

function isCodeOrConceptExcluded(norm: string): boolean {
  if (!norm || norm.length < 8) return true;

  // Short casual greetings / stop signals
  if (/^(yo|okk?|okie|hi|hello|alo|cook|sybau|cam on|thanks|tks|ngu ngon|bye)\b/.test(norm) && norm.length < 24) {
    return true;
  }

  // Coding requests: "viết hàm tính IRR bằng Python", "code TypeScript tính NPV"
  if (
    /\b(viet\s+ham|viet\s+code|code\s+ham|implement|viet\s+chuong\s+trinh|script|algorithm|thuat\s+toan)\b/.test(norm) &&
    /\b(python|typescript|javascript|js|ts|c\+\+|cpp|java|go|rust|sql|excel\s+vba|ham|function)\b/.test(norm)
  ) {
    return true;
  }

  // Pure conceptual questions with no numbers at all
  const hasDigit = /\d/.test(norm);
  if (!hasDigit) return true;

  // Conceptual question even if it mentions a stray number like "3 ưu điểm của DCA là gì"
  const isPureConcept =
    /\b(la gi|khai niem|dinh nghia|uu nhuoc diem|cach hoat dong|khac nhau|so sanh khong|giai thich ly thuyet)\b/.test(
      norm
    ) &&
    !/\d+(?:[.,]\d+)?\s*(%|tr|trieu|ty|ti|k|cu|usd|vnd|eur|jpy|nam|thang)/.test(norm) &&
    !/-\d+/.test(norm);

  if (isPureConcept) return true;

  return false;
}

const FX_CODE_PATTERN =
  '(vnd|vnđ|tien viet|viet nam dong|dong|usd|do la my|do la|do my|dola|do|eur|euro|jpy|yen nhat|yen|gbp|bang anh|bang|cny|rmb|nhan dan te|te|krw|won han|won|aud|do uc|sgd|do sing|thb|baht|cad|chf|hkd|twd|\\$|€|£|¥)';

function tryParseCurrencyQuery(raw: string, norm: string): ParsedQuantReady | null {
  // Pattern A: "đổi 250 USD sang VND", "50000 yên bằng bao nhiêu tiền Việt", "10 triệu VND ra EUR"
  const reA = new RegExp(
    `(?:quy\\s*doi|doi|chuyen)?\\s*${MONEY_TOKEN_PATTERN}\\s*${FX_CODE_PATTERN}\\s*(?:sang|ra|thanh|bang\\s*bao\\s*nhieu|la\\s*bao\\s*nhieu|to|in|->|=>)\\s*${FX_CODE_PATTERN}`,
    'i'
  );
  const mA = norm.match(reA);
  if (mA) {
    const amount = parseVietnameseMoney(mA[1]);
    const fromCode = normalizeCurrencyCode(mA[2]);
    const toCode = normalizeCurrencyCode(mA[3]);
    if (amount !== null && amount >= 0 && fromCode && toCode && fromCode !== toCode) {
      return {
        kind: 'ready',
        calculator: 'currency',
        params: { amount, fromCurrency: fromCode, toCurrency: toCode },
      };
    }
  }

  // Pattern B: "$250 sang VND", "€100 bằng bao nhiêu tiền Việt"
  const reB = new RegExp(
    `([\\$€£¥])\\s*([0-9][0-9.,]*(?:\\s*(?:k|tr|trieu|ty|m|b))?)\\s*(?:sang|ra|thanh|bang\\s*bao\\s*nhieu|la\\s*bao\\s*nhieu|to|in|->|=>)\\s*${FX_CODE_PATTERN}`,
    'i'
  );
  const mB = raw.match(reB);
  if (mB) {
    const amount = parseVietnameseMoney(mB[2]);
    const fromCode = normalizeCurrencyCode(mB[1]);
    const toCode = normalizeCurrencyCode(mB[3]);
    if (amount !== null && amount >= 0 && fromCode && toCode && fromCode !== toCode) {
      return {
        kind: 'ready',
        calculator: 'currency',
        params: { amount, fromCurrency: fromCode, toCurrency: toCode },
      };
    }
  }

  return null;
}

/**
 * Detects and parses natural Vietnamese/English quantitative finance queries for all 7 calculators.
 * Returns null for casual chat, conceptual questions, or coding prompts.
 */
export function detectAndParseQuantQuery(userText: string): ParsedQuantQuery | null {
  if (!userText || typeof userText !== 'string') return null;
  const raw = userText.trim();
  const norm = normalizeVi(raw);

  if (isCodeOrConceptExcluded(norm)) return null;

  const currency = detectCurrencyInText(raw, norm);

  // 1. CURRENCY CONVERSION
  const fxParsed = tryParseCurrencyQuery(raw, norm);
  if (fxParsed) return fxParsed;

  // 2. DCF VALUATION
  if (/\bdcf\b|\bdiscounted cash flow\b|\bdinh gia dong tien\b|\bterminal\b.*\bwacc\b|\bwacc\b.*\bterminal\b/.test(norm)) {
    const fcfMatch = norm.match(
      new RegExp(`(?:base\\s*fcf|fcf\\s*nen|fcf|dong\\s*tien\\s*tu\\s*do)\\s*(?:=|la|:)?\\s*${MONEY_TOKEN_PATTERN}`)
    );
    const baseFcf = fcfMatch ? parseVietnameseMoney(fcfMatch[1]) : null;
    const growthRatePct = extractPercentNear(norm, [
      /(?:tang\s*truong|growth|g\s*du\s*phong)\s*(?:=|la|:)?\s*(\d+(?:[.,]\d+)?)\s*%/,
    ]) ?? 10;
    const waccPct = extractPercentNear(norm, [
      /(?:wacc|chiet\s*khau|chi\s*phi\s*von)\s*(?:=|la|:)?\s*(\d+(?:[.,]\d+)?)\s*%/,
    ]);
    const terminalGrowthPct = extractPercentNear(norm, [
      /(?:terminal(?:\s*growth)?|tang\s*truong\s*dai\s*han|g_?inf|g\s*cuoi|g\s*=)\s*(?:=|la|:)?\s*(\d+(?:[.,]\d+)?)\s*%/,
    ]);
    const projectionYears = extractYears(norm) ?? 5;
    const netDebtMatch = norm.match(new RegExp(`(?:no\\s*rong|net\\s*debt)\\s*(?:=|la|:)?\\s*${MONEY_TOKEN_PATTERN}`));
    const netDebt = netDebtMatch ? (parseVietnameseMoney(netDebtMatch[1]) ?? 0) : 0;
    const sharesMatch = norm.match(new RegExp(`${MONEY_TOKEN_PATTERN}\\s*(?:co\\s*phieu|cp|shares)`));
    const sharesOutstanding = sharesMatch ? (parseVietnameseMoney(sharesMatch[1]) ?? undefined) : undefined;

    const missingFields: string[] = [];
    if (baseFcf === null || baseFcf <= 0) missingFields.push('FCF nền (baseFcf)');
    if (waccPct === null) missingFields.push('WACC (%)');
    if (terminalGrowthPct === null) missingFields.push('Terminal Growth (%)');

    if (missingFields.length > 0) {
      return {
        kind: 'incomplete',
        calculator: 'dcf',
        missingFields,
        partialParams: { baseFcf, growthRatePct, projectionYears, waccPct, terminalGrowthPct, netDebt, currency },
      };
    }

    return {
      kind: 'ready',
      calculator: 'dcf',
      params: {
        baseFcf,
        growthRatePct,
        projectionYears,
        waccPct,
        terminalGrowthPct,
        netDebt,
        sharesOutstanding,
        currency,
      },
    };
  }

  // 3. NPV & IRR
  const hasNpv = /\bnpv\b|\bgia tri hien tai rong\b/.test(norm);
  const hasIrr = /\birr\b|\bty suat sinh loi noi bo\b/.test(norm);
  if (hasNpv || hasIrr) {
    const cashFlows = extractCashFlows(norm);
    const discountRatePct =
      extractPercentNear(norm, [
        /(?:chiet\s*khau|discount|lai\s*suat|wacc|r)\s*(?:=|la|:)?\s*(\d+(?:[.,]\d+)?)\s*%/,
      ]) ?? extractFirstPercent(norm);

    if (hasNpv) {
      const missingFields: string[] = [];
      if (cashFlows.length < 2) missingFields.push('chuỗi dòng tiền (VD: -500tr, 150tr, 200tr, 250tr)');
      if (discountRatePct === null) missingFields.push('lãi suất chiết khấu (%)');

      if (missingFields.length > 0) {
        return {
          kind: 'incomplete',
          calculator: 'npv',
          missingFields,
          partialParams: { cashFlows, discountRatePct, currency },
        };
      }
      return {
        kind: 'ready',
        calculator: 'npv',
        alsoComputeIrr: hasIrr,
        params: { discountRatePct, cashFlows, currency },
      };
    }

    // IRR only
    if (cashFlows.length < 2) {
      return {
        kind: 'incomplete',
        calculator: 'irr',
        missingFields: ['chuỗi dòng tiền tối thiểu 2 kỳ (VD: -100, 40, 50, 60)'],
        partialParams: { cashFlows },
      };
    }
    return {
      kind: 'ready',
      calculator: 'irr',
      params: { cashFlows },
    };
  }

  // 4. LOAN (3 BANKING MODES)
  if (/\bvay\b|\btra gop\b|\bemi\b|\bdu no giam dan\b|\blai phang\b|\blai suat phang\b/.test(norm)) {
    let method: LoanMethod = 'annuity';
    if (/\blai phang\b|\blai suat phang\b|\bflat\b|\bgoc ban dau\b/.test(norm)) {
      method = 'flat';
    } else if (/\bdu no giam dan\b|\bgiam dan\b|\bgoc deu\b|\bgoc chia deu\b/.test(norm)) {
      method = 'declining_principal';
    }

    const loanAmtMatch = norm.match(
      new RegExp(`(?:vay(?:\\s+mua\\s+\\w+)?|tra\\s*gop(?:\\s+deu)?|khoan\\s*vay)\\s+${MONEY_TOKEN_PATTERN}`)
    );
    let principal = loanAmtMatch ? parseVietnameseMoney(loanAmtMatch[1]) : null;
    if (principal === null) {
      const fallbackAmt = norm.match(
        /(\d+(?:[.,]\d+)*\s*(?:ty|ti|trieu|tr|cu|nghin|ngan|k|m|b))/
      );
      if (fallbackAmt) principal = parseVietnameseMoney(fallbackAmt[1]);
    }

    const annualRatePct = extractFirstPercent(norm);
    const months = extractMonths(norm);
    const years = extractYears(norm);
    const termMonths = months ?? (years !== null ? Math.round(years * 12) : null);

    const missingFields: string[] = [];
    if (principal === null || principal <= 0) missingFields.push('số tiền vay');
    if (annualRatePct === null) missingFields.push('lãi suất (%/năm)');
    if (termMonths === null || termMonths < 1) missingFields.push('kỳ hạn vay (tháng hoặc năm)');

    if (missingFields.length > 0) {
      return {
        kind: 'incomplete',
        calculator: 'loan',
        missingFields,
        partialParams: { principal, annualRatePct, termMonths, method, currency },
      };
    }

    return {
      kind: 'ready',
      calculator: 'loan',
      params: { principal, annualRatePct, termMonths, method, currency },
    };
  }

  // 5. DCA (PERIODIC INVESTING)
  const isDca =
    /\bdca\b|\btich san\b|\bmoi thang\b|\bhang thang gop\b|\bgop dinh ky\b|\b\/\s*thang\b|\bmoi quy\b|\b\/\s*quy\b/.test(
      norm
    ) && !/\bghep lai hang thang\b/.test(norm.replace(/moi thang\s+gop/, ''));

  if (isDca) {
    let contributionsPerYear = 12;
    if (/\bmoi quy\b|\bhang quy\b|\b\/\s*quy\b/.test(norm)) contributionsPerYear = 4;
    else if (/\bmoi nam gop\b|\bhang nam gop\b|\b\/\s*nam\b/.test(norm) && !/\b%\/\s*nam\b/.test(norm)) {
      contributionsPerYear = 1;
    }

    // Extract initial principal if explicitly mentioned ("vốn ban đầu 20tr")
    const initMatch = norm.match(
      new RegExp(`(?:von\\s*ban\\s*dau|von\\s*dau|co\\s*san)\\s+${MONEY_TOKEN_PATTERN}`)
    );
    const initialPrincipal = initMatch ? (parseVietnameseMoney(initMatch[1]) ?? 0) : 0;

    // Extract periodic contribution ("mỗi tháng góp 2tr", "DCA 3 triệu/tháng")
    const contribMatch =
      norm.match(
        new RegExp(`(?:moi\\s*(?:thang|quy|nam)\\s*(?:gop|bo|dau\\s*tu|tich\\s*san)?|dca|gop\\s*dinh\\s*ky|tich\\s*san)\\s+${MONEY_TOKEN_PATTERN}`)
      ) ||
      norm.match(new RegExp(`${MONEY_TOKEN_PATTERN}\\s*\\/\\s*(?:thang|quy)`));
    const periodicContribution = contribMatch ? parseVietnameseMoney(contribMatch[1]) : null;

    const annualRatePct = extractFirstPercent(norm);
    const years = extractYears(norm);
    const months = extractMonths(norm);
    const effectiveYears = years ?? (months !== null ? months / 12 : null);
    const contributeAtBeginning = /\bdau ky\b|\bdau thang\b/.test(norm);

    const missingFields: string[] = [];
    if (periodicContribution === null || periodicContribution <= 0) missingFields.push('số tiền góp định kỳ');
    if (annualRatePct === null) missingFields.push('lãi suất kỳ vọng (%/năm)');
    if (effectiveYears === null || effectiveYears <= 0) missingFields.push('thời gian đầu tư (năm)');

    if (missingFields.length > 0) {
      return {
        kind: 'incomplete',
        calculator: 'dca',
        missingFields,
        partialParams: { initialPrincipal, periodicContribution, contributionsPerYear, annualRatePct, years: effectiveYears, currency },
      };
    }

    return {
      kind: 'ready',
      calculator: 'dca',
      params: {
        initialPrincipal,
        periodicContribution,
        contributionsPerYear,
        annualRatePct,
        years: effectiveYears,
        contributeAtBeginning,
        currency,
      },
    };
  }

  // 6. COMPOUND INTEREST
  const isCompound =
    /\blai kep\b|\bghep lai\b|\bcompound\b|\bgui tiet kiem\b|\bgui ngan hang\b/.test(norm) ||
    (/\bgui\b/.test(norm) && /\blai\b/.test(norm) && (/\bnam\b/.test(norm) || /\bthang\b/.test(norm)));

  if (isCompound) {
    const amtMatch =
      norm.match(
        new RegExp(`(?:gui(?:\\s+tiet\\s+kiem|\\s+ngan\\s+hang)?|von|lai\\s*kep)\\s+${MONEY_TOKEN_PATTERN}`)
      ) ||
      norm.match(/(\d+(?:[.,]\d+)*\s*(?:ty|ti|trieu|tr|cu|nghin|ngan|k|m|b))/);
    const principal = amtMatch ? parseVietnameseMoney(amtMatch[1]) : null;

    const inflationRatePct =
      extractPercentNear(norm, [/(?:lam\s*phat|inflation)\s*(?:=|la|:)?\s*(\d+(?:[.,]\d+)?)\s*%/]) ?? 0;

    // Avoid picking inflation % as annualRatePct
    const withoutInflation = norm.replace(/(?:lam\s*phat|inflation)\s*(?:=|la|:)?\s*\d+(?:[.,]\d+)?\s*%/g, '');
    const annualRatePct = extractFirstPercent(withoutInflation);

    const years = extractYears(norm);
    const months = extractMonths(norm);
    const effectiveYears = years ?? (months !== null ? months / 12 : null);

    let compoundingPerYear = 12;
    if (/\bghep\s*lai\s*(?:hang\s*)?nam\b|\btheo\s*nam\b/.test(norm)) compoundingPerYear = 1;
    else if (/\bghep\s*lai\s*(?:hang\s*)?quy\b|\btheo\s*quy\b/.test(norm)) compoundingPerYear = 4;
    else if (/\bghep\s*lai\s*(?:hang\s*)?ngay\b|\btheo\s*ngay\b/.test(norm)) compoundingPerYear = 365;
    else if (/\bghep\s*lai\s*(?:hang\s*)?thang\b|\btheo\s*thang\b/.test(norm)) compoundingPerYear = 12;

    const missingFields: string[] = [];
    if (principal === null || principal <= 0) missingFields.push('vốn gốc ban đầu');
    if (annualRatePct === null) missingFields.push('lãi suất (%/năm)');
    if (effectiveYears === null || effectiveYears <= 0) missingFields.push('thời gian gửi (năm)');

    if (missingFields.length > 0) {
      return {
        kind: 'incomplete',
        calculator: 'compound',
        missingFields,
        partialParams: { principal, annualRatePct, years: effectiveYears, compoundingPerYear, inflationRatePct, currency },
      };
    }

    return {
      kind: 'ready',
      calculator: 'compound',
      params: {
        principal,
        annualRatePct,
        years: effectiveYears,
        compoundingPerYear,
        inflationRatePct,
        currency,
      },
    };
  }

  return null;
}

const QUANT_DIRECTIVES = [
  'Số liệu trên đã được bộ Quant Calculator Engine cục bộ kiểm chứng chính xác 100%. Bắt buộc giữ nguyên chính xác các con số này, KHÔNG tính nhẩm lại làm lệch số.',
  'Trình bày bảng/mục rõ ràng, giải thích bản chất tài chính + rủi ro/độ nhạy ngắn gọn, và gắn với mục tiêu financeGoals trong hồ sơ người dùng nếu phù hợp.',
].join('\n');

/**
 * Builds a concise [QUANT_ENGINE_RESULT: ...] context block (<= maxChars, default 1400)
 */
export function buildQuantPromptSlice(
  input: {
    status: QuantPipelineResult['status'];
    calculator: QuantCalculatorType;
    result?: AnyQuantResult;
    secondaryIrr?: IrrResult;
    missingFields?: string[];
  },
  maxChars: number = 1400
): string {
  const lines: string[] = [];

  if (input.status === 'incomplete') {
    lines.push(`[QUANT_ENGINE_RESULT: mode=${input.calculator.toUpperCase()} | status=INCOMPLETE]`);
    lines.push(`Thiếu tham số bắt buộc: ${(input.missingFields || []).join(', ')}.`);
    lines.push('Hãy hỏi ngắn gọn đúng các thông số còn thiếu ở trên để tính chính xác; KHÔNG tự bịa lãi suất hoặc dòng tiền.');
    return lines.join('\n').slice(0, maxChars);
  }

  if (input.status === 'fx_unavailable') {
    lines.push(`[QUANT_ENGINE_RESULT: mode=CURRENCY | status=FX_UNAVAILABLE]`);
    lines.push('Không lấy được tỷ giá thời gian thực từ nguồn open.er-api.com lúc này.');
    lines.push('Hãy báo trung thực rằng chưa lấy được tỷ giá thực và KHÔNG tự bịa tỷ giá quy đổi.');
    return lines.join('\n').slice(0, maxChars);
  }

  const res = input.result;
  if (!res) return '';

  lines.push(`[QUANT_ENGINE_RESULT: mode=${res.calculator.toUpperCase()} | ok=${res.ok}]`);
  lines.push(`Công thức: ${res.formulaLabel}`);
  for (const s of res.summaryLines) {
    lines.push(`- ${s}`);
  }

  if (res.calculator === 'dcf' && res.ok && res.sensitivityMatrix.length === 3) {
    const midRow = res.sensitivityMatrix[1];
    const lowWaccMidG = res.sensitivityMatrix[0][1];
    const highWaccMidG = res.sensitivityMatrix[2][1];
    const parts: string[] = [];
    if (lowWaccMidG?.valid && lowWaccMidG.enterpriseValue !== null) {
      parts.push(`WACC ${lowWaccMidG.waccPct}% -> EV ${formatCurrency(lowWaccMidG.enterpriseValue, res.currency)}`);
    }
    if (midRow[1]?.valid && midRow[1].enterpriseValue !== null) {
      parts.push(`WACC ${midRow[1].waccPct}% -> EV ${formatCurrency(midRow[1].enterpriseValue, res.currency)}`);
    }
    if (highWaccMidG?.valid && highWaccMidG.enterpriseValue !== null) {
      parts.push(`WACC ${highWaccMidG.waccPct}% -> EV ${formatCurrency(highWaccMidG.enterpriseValue, res.currency)}`);
    }
    if (parts.length > 0) {
      lines.push(`- Độ nhạy WACC (±1%): ${parts.join(' | ')}`);
    }
  }

  if (input.secondaryIrr && input.secondaryIrr.ok && input.secondaryIrr.irrPct !== null) {
    lines.push(`- IRR đi kèm: ${formatPercent(input.secondaryIrr.irrPct, 3)} (${input.secondaryIrr.method})`);
  } else if (input.secondaryIrr && !input.secondaryIrr.ok) {
    lines.push(`- IRR đi kèm: không xác định (${input.secondaryIrr.error})`);
  }

  const body = lines.join('\n');
  const footer = `\n${QUANT_DIRECTIVES}`;
  if (body.length + footer.length <= maxChars) {
    return `${body}${footer}`;
  }
  const allowedBody = Math.max(120, maxChars - footer.length - 4);
  return `${body.slice(0, allowedBody)}...${footer}`.slice(0, maxChars);
}

/**
 * Main pipeline executed before Web Search.
 * 6 math models run 100% locally (< 2ms, 0 network).
 * CURRENCY_CONVERT reuses Day 18 /api/market L1/L2 FX cache (0 new serverless slots).
 */
export async function runLocalQuantPipeline(
  userText: string,
  injectedRatesToUsd?: Record<string, number>
): Promise<QuantPipelineResult | null> {
  const parsed = detectAndParseQuantQuery(userText);
  if (!parsed) return null;

  if (parsed.kind === 'incomplete') {
    const promptSlice = buildQuantPromptSlice({
      status: 'incomplete',
      calculator: parsed.calculator,
      missingFields: parsed.missingFields,
    });
    return {
      matched: true,
      status: 'incomplete',
      calculator: parsed.calculator,
      missingFields: parsed.missingFields,
      promptSlice,
      sources: [],
    };
  }

  const p = parsed.params;
  let result: AnyQuantResult;
  let secondaryIrr: IrrResult | undefined;
  let sources: WebSource[] = [];

  if (parsed.calculator === 'currency') {
    const amount = Number(p.amount);
    const fromCurrency = String(p.fromCurrency);
    const toCurrency = String(p.toCurrency);
    let ratesToUsd = injectedRatesToUsd;
    let fetchedAt: string | undefined;
    let rateSource = 'ExchangeRate-API (open.er-api.com)';

    if (!ratesToUsd) {
      const targets = Array.from(new Set(['VND', 'EUR', 'JPY', 'GBP', 'CNY', 'KRW', 'AUD', 'SGD', 'THB', fromCurrency, toCurrency]))
        .filter((c) => c !== 'USD')
        .join(',');
      const res = await fetchHubEndpoint<MarketApiResponse>(`/api/market?category=fx&base=USD&targets=${targets}`, {
        method: 'GET',
        timeoutMs: 5000,
        ttlMs: 60_000,
      });

      if (!res.ok || !res.data || !res.data.ok || !res.data.fxRatesFromUsd) {
        return {
          matched: true,
          status: 'fx_unavailable',
          calculator: 'currency',
          fxUnavailable: true,
          promptSlice: buildQuantPromptSlice({ status: 'fx_unavailable', calculator: 'currency' }),
          sources: [],
        };
      }

      ratesToUsd = res.data.fxRatesFromUsd;
      fetchedAt = formatVietnamTime(res.data.fetchedAt);
      sources = [
        {
          title: `Tỷ giá thực ${fromCurrency}/${toCurrency} — open.er-api.com`,
          url: 'https://open.er-api.com/v6/latest/USD',
          domain: 'open.er-api.com',
          source: 'ExchangeRate-API',
        },
      ];
    }

    result = convertCurrencyAmount({
      amount,
      fromCurrency,
      toCurrency,
      ratesToUsd,
      rateSource,
      fetchedAt,
    });
  } else if (parsed.calculator === 'compound') {
    result = calculateCompoundInterest({
      principal: Number(p.principal),
      annualRatePct: Number(p.annualRatePct),
      years: Number(p.years),
      compoundingPerYear: Number(p.compoundingPerYear ?? 12),
      inflationRatePct: Number(p.inflationRatePct ?? 0),
      currency: String(p.currency || 'VND'),
    });
  } else if (parsed.calculator === 'dca') {
    result = calculateDca({
      initialPrincipal: Number(p.initialPrincipal ?? 0),
      periodicContribution: Number(p.periodicContribution),
      contributionsPerYear: Number(p.contributionsPerYear ?? 12),
      annualRatePct: Number(p.annualRatePct),
      years: Number(p.years),
      contributeAtBeginning: Boolean(p.contributeAtBeginning),
      currency: String(p.currency || 'VND'),
    });
  } else if (parsed.calculator === 'npv') {
    const cashFlows = p.cashFlows as number[];
    result = calculateNpv({
      discountRatePct: Number(p.discountRatePct),
      cashFlows,
      currency: String(p.currency || 'VND'),
    });
    if (parsed.alsoComputeIrr) {
      secondaryIrr = calculateIrr({ cashFlows });
    }
  } else if (parsed.calculator === 'irr') {
    result = calculateIrr({
      cashFlows: p.cashFlows as number[],
    });
  } else if (parsed.calculator === 'dcf') {
    result = calculateDcf({
      baseFcf: p.baseFcf as number | undefined,
      growthRatePct: Number(p.growthRatePct ?? 10),
      projectionYears: Number(p.projectionYears ?? 5),
      waccPct: Number(p.waccPct),
      terminalGrowthPct: Number(p.terminalGrowthPct),
      netDebt: Number(p.netDebt ?? 0),
      sharesOutstanding: p.sharesOutstanding as number | undefined,
      currency: String(p.currency || 'VND'),
    });
  } else {
    result = calculateLoan({
      principal: Number(p.principal),
      annualRatePct: Number(p.annualRatePct),
      termMonths: Number(p.termMonths),
      method: (p.method as LoanMethod) || 'annuity',
      currency: String(p.currency || 'VND'),
    });
  }

  const status: QuantPipelineResult['status'] = result.ok ? 'ok' : 'error';
  const promptSlice = buildQuantPromptSlice({
    status,
    calculator: parsed.calculator,
    result,
    secondaryIrr,
  });

  return {
    matched: true,
    status,
    calculator: parsed.calculator,
    result,
    secondaryIrr,
    quantMeta: result.ok
      ? {
          calculator: result.calculator,
          headline: result.headline,
          verified: true,
        }
      : undefined,
    promptSlice,
    sources,
  };
}
