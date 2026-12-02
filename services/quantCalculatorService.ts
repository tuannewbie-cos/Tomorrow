// services/quantCalculatorService.ts — Tomorrow v4.18 Pure TypeScript Quant Calculator Engine
// 100% local, 0-token, IEEE-754 precision-guarded financial math engine (Browser / Expo Web / Node)

export type QuantCalculatorType =
  | 'compound'
  | 'dca'
  | 'npv'
  | 'irr'
  | 'dcf'
  | 'loan'
  | 'currency';

export type LoanMethod = 'annuity' | 'declining_principal' | 'flat';

// ==================== 1. PRECISION & VIETNAMESE NUMBER UTILITIES ====================

/**
 * IEEE-754 safe rounding using Number.EPSILON to avoid artifacts like 0.1 + 0.2 = 0.30000000000000004
 */
export function roundTo(value: number, decimals: number = 2): number {
  if (!Number.isFinite(value)) return 0;
  const d = Math.max(0, Math.min(12, Math.floor(decimals)));
  const factor = Math.pow(10, d);
  const adjusted = value + Math.sign(value) * Number.EPSILON * Math.max(1, Math.abs(value));
  const rounded = Math.round(adjusted * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

const ZERO_DECIMAL_CURRENCIES = new Set(['VND', 'JPY', 'KRW', 'IDR']);

const CURRENCY_SYMBOLS: Record<string, string> = {
  VND: '₫',
  USD: '$',
  EUR: '€',
  JPY: '¥',
  GBP: '£',
  KRW: '₩',
  CNY: '¥',
  THB: '฿',
};

function formatNumberWithSeparators(
  value: number,
  decimals: number,
  thousandsSep: string,
  decimalSep: string
): string {
  const safe = roundTo(value, decimals);
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const fixed = abs.toFixed(decimals);
  const [intPart, decPart] = fixed.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, thousandsSep);
  return decPart !== undefined && decimals > 0
    ? `${sign}${formattedInt}${decimalSep}${decPart}`
    : `${sign}${formattedInt}`;
}

export function normalizeCurrencyCode(raw: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase();

  if (!cleaned) return null;

  if (/^(vnd|vnđ|d|dong|tien viet|viet nam dong|₫)$/.test(cleaned) || raw.trim() === '₫' || raw.trim() === 'đ') {
    return 'VND';
  }
  if (/^(usd|\$|do|do la|do la my|do my|dola|us\$)$/.test(cleaned)) {
    return 'USD';
  }
  if (/^(eur|euro|€|o ro)$/.test(cleaned)) {
    return 'EUR';
  }
  if (/^(jpy|yen|yen nhat|¥)$/.test(cleaned)) {
    return 'JPY';
  }
  if (/^(krw|won|won han|₩)$/.test(cleaned)) {
    return 'KRW';
  }
  if (/^(cny|rmb|te|nhan dan te)$/.test(cleaned)) {
    return 'CNY';
  }
  if (/^(gbp|bang|bang anh|£)$/.test(cleaned)) {
    return 'GBP';
  }
  if (/^(sgd|do sing|singapore)$/.test(cleaned)) {
    return 'SGD';
  }
  if (/^(aud|do uc)$/.test(cleaned)) {
    return 'AUD';
  }
  if (/^(thb|baht|baht thai|฿)$/.test(cleaned)) {
    return 'THB';
  }
  if (/^(cad|do canada)$/.test(cleaned)) {
    return 'CAD';
  }
  if (/^(chf|franc)$/.test(cleaned)) {
    return 'CHF';
  }
  if (/^(hkd|do hong kong)$/.test(cleaned)) {
    return 'HKD';
  }
  if (/^(twd|dai te)$/.test(cleaned)) {
    return 'TWD';
  }
  if (/^[a-z]{3}$/.test(cleaned)) {
    return cleaned.toUpperCase();
  }
  return null;
}

export function formatCurrency(amount: number, currency: string = 'VND'): string {
  if (!Number.isFinite(amount)) return 'N/A';
  const code = normalizeCurrencyCode(currency) || currency.toUpperCase() || 'VND';
  if (code === 'VND') {
    return `${formatNumberWithSeparators(amount, 0, '.', ',')} ₫`;
  }
  if (ZERO_DECIMAL_CURRENCIES.has(code)) {
    const sym = CURRENCY_SYMBOLS[code];
    const numStr = formatNumberWithSeparators(amount, 0, ',', '.');
    return sym ? `${numStr} ${code}` : `${numStr} ${code}`;
  }
  const numStr = formatNumberWithSeparators(amount, 2, ',', '.');
  if (code === 'USD') {
    return `$${numStr}`;
  }
  return `${numStr} ${code}`;
}

export function formatPercent(pct: number, decimals: number = 2): string {
  if (!Number.isFinite(pct)) return 'N/A';
  return `${roundTo(pct, decimals).toFixed(decimals)}%`;
}

/**
 * Parses Vietnamese & international monetary strings into numeric values.
 * Handles: "500k", "2tr", "2 triệu", "2 củ", "1.5tr", "1,5 triệu", "1.2 tỷ", "1,2 tỉ",
 * "10.000.000", "250 USD", "$250", "-500tr", "1,250.50"
 */
export function parseVietnameseMoney(raw: string): number | null {
  if (!raw || typeof raw !== 'string') return null;
  let str = raw.trim();
  if (!str) return null;

  // Strip surrounding currency symbols/codes while preserving negative sign
  const isNegative = str.startsWith('-') || str.startsWith('−');
  if (isNegative) {
    str = str.slice(1).trim();
  }

  // Remove leading currency symbol like $, €, £, ¥, ₫
  str = str.replace(/^[$€£¥₫₩฿]\s*/, '');
  // Remove trailing currency codes/words (not unit multipliers like k/tr/tỷ)
  str = str
    .replace(/\s*(vnd|vnđ|usd|eur|euro|jpy|gbp|krw|cny|rmb|aud|sgd|thb|₫|đ|đồng|dong|đô la mỹ|đô la|đô mỹ|đô|yên nhật|yên|won|bảng anh|bảng|nhân dân tệ|tệ|\$|€|£|¥)\s*$/i, '')
    .trim();

  if (!str) return null;

  const norm = str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();

  // Extract optional multiplier suffix
  let multiplier = 1;
  let numPart = norm;

  const unitMatch = norm.match(
    /^([0-9][0-9.,\s]*)\s*(ty|ti|b|bn|billion|trieu|tr|cu|m|mn|million|nghin|ngan|k|thousand)?$/i
  );
  if (!unitMatch) return null;

  numPart = unitMatch[1].replace(/\s+/g, '');
  const unit = (unitMatch[2] || '').toLowerCase();

  if (unit === 'ty' || unit === 'ti' || unit === 'b' || unit === 'bn' || unit === 'billion') {
    multiplier = 1_000_000_000;
  } else if (unit === 'trieu' || unit === 'tr' || unit === 'cu' || unit === 'm' || unit === 'mn' || unit === 'million') {
    multiplier = 1_000_000;
  } else if (unit === 'nghin' || unit === 'ngan' || unit === 'k' || unit === 'thousand') {
    multiplier = 1_000;
  }

  // Disambiguate thousand separators vs decimal separators
  let parsed: number;
  if (/^\d{1,3}(?:\.\d{3})+$/.test(numPart) && multiplier === 1) {
    // Vietnamese thousand separator: 10.000.000 or 1.000
    parsed = Number(numPart.replace(/\./g, ''));
  } else if (/^\d{1,3}(?:,\d{3})+$/.test(numPart) && multiplier === 1) {
    // US thousand separator: 10,000,000
    parsed = Number(numPart.replace(/,/g, ''));
  } else if (/^\d{1,3}(?:\.\d{3})+,\d+$/.test(numPart)) {
    // Vietnamese thousand dots + decimal comma: 10.000.000,50
    parsed = Number(numPart.replace(/\./g, '').replace(',', '.'));
  } else if (/^\d{1,3}(?:,\d{3})+\.\d+$/.test(numPart)) {
    // US thousand commas + decimal dot: 10,000,000.50
    parsed = Number(numPart.replace(/,/g, ''));
  } else {
    // Single decimal comma or dot (e.g., 1,5tr, 1.5tr, 2.5 tỷ, 8,5)
    parsed = Number(numPart.replace(/,/g, '.'));
  }

  if (!Number.isFinite(parsed)) return null;
  const result = (isNegative ? -1 : 1) * parsed * multiplier;
  return Number.isFinite(result) ? roundTo(result, 4) : null;
}

function selectMilestoneIndices(totalYears: number, maxPoints: number = 12): number[] {
  const n = Math.max(1, Math.floor(totalYears));
  if (n <= maxPoints) {
    return Array.from({ length: n }, (_, i) => i + 1);
  }
  const set = new Set<number>([1, Math.round(n / 2), n]);
  const step = (n - 1) / (maxPoints - 1);
  for (let i = 1; i < maxPoints - 1; i++) {
    set.add(Math.max(1, Math.min(n, Math.round(1 + i * step))));
  }
  return Array.from(set).sort((a, b) => a - b).slice(0, maxPoints);
}

// ==================== 2. COMPOUND INTEREST ====================

export interface CompoundInterestInput {
  principal: number;
  annualRatePct: number;
  years: number;
  compoundingPerYear?: number;
  inflationRatePct?: number;
  currency?: string;
}

export interface CompoundMilestone {
  year: number;
  balance: number;
  totalInterest: number;
  realBalance?: number;
}

export interface CompoundInterestResult {
  ok: boolean;
  error?: string;
  calculator: 'compound';
  formulaLabel: string;
  currency: string;
  principal: number;
  annualRatePct: number;
  years: number;
  compoundingPerYear: number;
  inflationRatePct: number;
  futureValue: number;
  totalInterest: number;
  effectiveAnnualRatePct: number;
  realFutureValue?: number;
  purchasingPowerLoss?: number;
  yearlyBreakdown: CompoundMilestone[];
  headline: string;
  summaryLines: string[];
}

export function calculateCompoundInterest(input: CompoundInterestInput): CompoundInterestResult {
  const currency = normalizeCurrencyCode(input.currency || 'VND') || 'VND';
  const compoundingPerYear = input.compoundingPerYear ?? 12;
  const inflationRatePct = input.inflationRatePct ?? 0;

  if (
    !Number.isFinite(input.principal) ||
    input.principal <= 0 ||
    !Number.isFinite(input.annualRatePct) ||
    input.annualRatePct <= -100 ||
    !Number.isFinite(input.years) ||
    input.years <= 0 ||
    !Number.isFinite(compoundingPerYear) ||
    compoundingPerYear < 1 ||
    !Number.isFinite(inflationRatePct) ||
    inflationRatePct < 0
  ) {
    return {
      ok: false,
      error: 'INVALID_COMPOUND_INPUT',
      calculator: 'compound',
      formulaLabel: 'FV = P × (1 + r/n)^(n·t)',
      currency,
      principal: input.principal || 0,
      annualRatePct: input.annualRatePct || 0,
      years: input.years || 0,
      compoundingPerYear,
      inflationRatePct,
      futureValue: 0,
      totalInterest: 0,
      effectiveAnnualRatePct: 0,
      yearlyBreakdown: [],
      headline: 'Lỗi đầu vào Lãi kép',
      summaryLines: ['Tham số đầu vào không hợp lệ (vốn gốc > 0, số năm > 0, kỳ ghép lãi >= 1).'],
    };
  }

  const r = input.annualRatePct / 100;
  const n = compoundingPerYear;
  const t = input.years;
  const inf = inflationRatePct / 100;

  const fvRaw = input.principal * Math.pow(1 + r / n, n * t);
  const futureValue = roundTo(fvRaw, 2);
  const totalInterest = roundTo(fvRaw - input.principal, 2);
  const effectiveAnnualRatePct = roundTo((Math.pow(1 + r / n, n) - 1) * 100, 4);

  let realFutureValue: number | undefined;
  let purchasingPowerLoss: number | undefined;
  if (inflationRatePct > 0) {
    const realRaw = fvRaw / Math.pow(1 + inf, t);
    realFutureValue = roundTo(realRaw, 2);
    purchasingPowerLoss = roundTo(fvRaw - realRaw, 2);
  }

  const milestones = selectMilestoneIndices(Math.ceil(t), 12);
  const yearlyBreakdown: CompoundMilestone[] = milestones.map((yr) => {
    const effectiveYr = yr > t ? t : yr;
    const balRaw = input.principal * Math.pow(1 + r / n, n * effectiveYr);
    const item: CompoundMilestone = {
      year: roundTo(effectiveYr, 2),
      balance: roundTo(balRaw, 2),
      totalInterest: roundTo(balRaw - input.principal, 2),
    };
    if (inflationRatePct > 0) {
      item.realBalance = roundTo(balRaw / Math.pow(1 + inf, effectiveYr), 2);
    }
    return item;
  });

  const headline = `Quant Engine • Lãi kép: ${formatCurrency(futureValue, currency)}`;
  const summaryLines = [
    `Vốn gốc: ${formatCurrency(input.principal, currency)} | Lãi suất: ${formatPercent(input.annualRatePct)}/năm (${n} kỳ/năm) | Thời gian: ${t} năm`,
    `Giá trị tương lai (FV): ${formatCurrency(futureValue, currency)} | Tổng lãi: ${formatCurrency(totalInterest, currency)}`,
    `Lãi suất thực hiệu dụng (EAR): ${formatPercent(effectiveAnnualRatePct)}/năm`,
  ];
  if (realFutureValue !== undefined && purchasingPowerLoss !== undefined) {
    summaryLines.push(
      `Sau lạm phát ${formatPercent(inflationRatePct)}/năm: Giá trị thực ${formatCurrency(realFutureValue, currency)} (hao hụt sức mua ${formatCurrency(purchasingPowerLoss, currency)})`
    );
  }

  return {
    ok: true,
    calculator: 'compound',
    formulaLabel: 'FV = P × (1 + r/n)^(n·t)',
    currency,
    principal: input.principal,
    annualRatePct: input.annualRatePct,
    years: t,
    compoundingPerYear: n,
    inflationRatePct,
    futureValue,
    totalInterest,
    effectiveAnnualRatePct,
    realFutureValue,
    purchasingPowerLoss,
    yearlyBreakdown,
    headline,
    summaryLines,
  };
}

// ==================== 3. DCA (PERIODIC INVESTING) ====================

export interface DcaInput {
  initialPrincipal?: number;
  periodicContribution: number;
  contributionsPerYear?: number;
  annualRatePct: number;
  years: number;
  contributeAtBeginning?: boolean;
  currency?: string;
}

export interface DcaMilestone {
  year: number;
  contributed: number;
  balance: number;
  profit: number;
}

export interface DcaResult {
  ok: boolean;
  error?: string;
  calculator: 'dca';
  formulaLabel: string;
  currency: string;
  initialPrincipal: number;
  periodicContribution: number;
  contributionsPerYear: number;
  annualRatePct: number;
  years: number;
  contributeAtBeginning: boolean;
  finalValue: number;
  totalContributed: number;
  totalProfit: number;
  profitPct: number;
  profitShareOfFinalPct: number;
  yearlyBreakdown: DcaMilestone[];
  headline: string;
  summaryLines: string[];
}

function computeDcaRaw(
  p0: number,
  c: number,
  m: number,
  annualRatePct: number,
  years: number,
  atBeginning: boolean
): number {
  const N = m * years;
  if (annualRatePct === 0) {
    return p0 + c * N;
  }
  const i = annualRatePct / 100 / m;
  const growth = Math.pow(1 + i, N);
  const beginFactor = atBeginning ? 1 + i : 1;
  return p0 * growth + c * ((growth - 1) / i) * beginFactor;
}

export function calculateDca(input: DcaInput): DcaResult {
  const currency = normalizeCurrencyCode(input.currency || 'VND') || 'VND';
  const initialPrincipal = input.initialPrincipal ?? 0;
  const contributionsPerYear = input.contributionsPerYear ?? 12;
  const contributeAtBeginning = Boolean(input.contributeAtBeginning);

  if (
    !Number.isFinite(initialPrincipal) ||
    initialPrincipal < 0 ||
    !Number.isFinite(input.periodicContribution) ||
    input.periodicContribution < 0 ||
    (initialPrincipal === 0 && input.periodicContribution === 0) ||
    !Number.isFinite(contributionsPerYear) ||
    contributionsPerYear < 1 ||
    !Number.isFinite(input.annualRatePct) ||
    input.annualRatePct <= -100 ||
    !Number.isFinite(input.years) ||
    input.years <= 0
  ) {
    return {
      ok: false,
      error: 'INVALID_DCA_INPUT',
      calculator: 'dca',
      formulaLabel: 'FV = P₀(1+i)^N + C·((1+i)^N − 1)/i',
      currency,
      initialPrincipal,
      periodicContribution: input.periodicContribution || 0,
      contributionsPerYear,
      annualRatePct: input.annualRatePct || 0,
      years: input.years || 0,
      contributeAtBeginning,
      finalValue: 0,
      totalContributed: 0,
      totalProfit: 0,
      profitPct: 0,
      profitShareOfFinalPct: 0,
      yearlyBreakdown: [],
      headline: 'Lỗi đầu vào DCA',
      summaryLines: ['Tham số DCA không hợp lệ (số tiền góp >= 0, số năm > 0).'],
    };
  }

  const finalRaw = computeDcaRaw(
    initialPrincipal,
    input.periodicContribution,
    contributionsPerYear,
    input.annualRatePct,
    input.years,
    contributeAtBeginning
  );
  const totalContributedRaw = initialPrincipal + input.periodicContribution * contributionsPerYear * input.years;
  const totalProfitRaw = finalRaw - totalContributedRaw;

  const finalValue = roundTo(finalRaw, 2);
  const totalContributed = roundTo(totalContributedRaw, 2);
  const totalProfit = roundTo(totalProfitRaw, 2);
  const profitPct = totalContributedRaw > 0 ? roundTo((totalProfitRaw / totalContributedRaw) * 100, 2) : 0;
  const profitShareOfFinalPct = finalRaw > 0 ? roundTo((totalProfitRaw / finalRaw) * 100, 2) : 0;

  const milestones = selectMilestoneIndices(Math.ceil(input.years), 12);
  const yearlyBreakdown: DcaMilestone[] = milestones.map((yr) => {
    const effectiveYr = yr > input.years ? input.years : yr;
    const bal = computeDcaRaw(
      initialPrincipal,
      input.periodicContribution,
      contributionsPerYear,
      input.annualRatePct,
      effectiveYr,
      contributeAtBeginning
    );
    const contrib = initialPrincipal + input.periodicContribution * contributionsPerYear * effectiveYr;
    return {
      year: roundTo(effectiveYr, 2),
      contributed: roundTo(contrib, 2),
      balance: roundTo(bal, 2),
      profit: roundTo(bal - contrib, 2),
    };
  });

  const periodLabel =
    contributionsPerYear === 12 ? 'tháng' : contributionsPerYear === 4 ? 'quý' : contributionsPerYear === 1 ? 'năm' : `${contributionsPerYear} kỳ/năm`;
  const headline = `Quant Engine • DCA: ${formatCurrency(finalValue, currency)}`;
  const summaryLines = [
    `Vốn ban đầu: ${formatCurrency(initialPrincipal, currency)} | Góp định kỳ: ${formatCurrency(input.periodicContribution, currency)}/${periodLabel} (${contributeAtBeginning ? 'đầu kỳ' : 'cuối kỳ'}) | Lãi suất: ${formatPercent(input.annualRatePct)}/năm | ${input.years} năm`,
    `Tổng tài sản cuối kỳ: ${formatCurrency(finalValue, currency)}`,
    `Tổng vốn đã góp: ${formatCurrency(totalContributed, currency)} | Tổng lợi nhuận: ${formatCurrency(totalProfit, currency)} (+${formatPercent(profitPct)})`,
    `Tỷ trọng lãi kép trong tổng tài sản: ${formatPercent(profitShareOfFinalPct)}`,
  ];

  return {
    ok: true,
    calculator: 'dca',
    formulaLabel: contributeAtBeginning
      ? 'FV = P₀(1+i)^N + C·[((1+i)^N − 1)/i]·(1+i)'
      : 'FV = P₀(1+i)^N + C·[((1+i)^N − 1)/i]',
    currency,
    initialPrincipal,
    periodicContribution: input.periodicContribution,
    contributionsPerYear,
    annualRatePct: input.annualRatePct,
    years: input.years,
    contributeAtBeginning,
    finalValue,
    totalContributed,
    totalProfit,
    profitPct,
    profitShareOfFinalPct,
    yearlyBreakdown,
    headline,
    summaryLines,
  };
}

// ==================== 4. NPV (NET PRESENT VALUE) ====================

export interface NpvInput {
  discountRatePct: number;
  cashFlows: number[];
  currency?: string;
}

export interface NpvResult {
  ok: boolean;
  error?: string;
  calculator: 'npv';
  formulaLabel: string;
  currency: string;
  discountRatePct: number;
  cashFlows: number[];
  npv: number;
  pvInflows: number;
  initialOutlay: number;
  profitabilityIndex: number | null;
  simplePaybackYears: number | null;
  discountedPaybackYears: number | null;
  verdict: 'ACCEPT' | 'REJECT' | 'BREAKEVEN';
  headline: string;
  summaryLines: string[];
}

function computePaybackYears(cashFlows: number[], discountRate: number | null): number | null {
  if (cashFlows.length < 2 || cashFlows[0] >= 0) return null;
  let cumulative = cashFlows[0];
  for (let t = 1; t < cashFlows.length; t++) {
    const cf = discountRate === null ? cashFlows[t] : cashFlows[t] / Math.pow(1 + discountRate, t);
    const prevCum = cumulative;
    cumulative += cf;
    if (cumulative >= 0 && cf > 0) {
      const fraction = -prevCum / cf;
      return roundTo(t - 1 + fraction, 2);
    }
  }
  return null;
}

export function calculateNpv(input: NpvInput): NpvResult {
  const currency = normalizeCurrencyCode(input.currency || 'VND') || 'VND';
  if (
    !Array.isArray(input.cashFlows) ||
    input.cashFlows.length < 2 ||
    !input.cashFlows.every((v) => Number.isFinite(v)) ||
    !Number.isFinite(input.discountRatePct) ||
    input.discountRatePct <= -100
  ) {
    return {
      ok: false,
      error: 'INVALID_NPV_INPUT',
      calculator: 'npv',
      formulaLabel: 'NPV = Σ CF_t / (1 + r)^t',
      currency,
      discountRatePct: input.discountRatePct || 0,
      cashFlows: input.cashFlows || [],
      npv: 0,
      pvInflows: 0,
      initialOutlay: 0,
      profitabilityIndex: null,
      simplePaybackYears: null,
      discountedPaybackYears: null,
      verdict: 'REJECT',
      headline: 'Lỗi đầu vào NPV',
      summaryLines: ['Cần tối thiểu 2 mốc dòng tiền (năm 0 và năm 1+) và lãi suất chiết khấu > -100%.'],
    };
  }

  const r = input.discountRatePct / 100;
  let npvRaw = 0;
  let pvInflowsRaw = 0;

  for (let t = 0; t < input.cashFlows.length; t++) {
    const discounted = input.cashFlows[t] / Math.pow(1 + r, t);
    npvRaw += discounted;
    if (t >= 1) {
      pvInflowsRaw += discounted;
    }
  }

  const initialOutlay = input.cashFlows[0] < 0 ? Math.abs(input.cashFlows[0]) : 0;
  const npv = roundTo(npvRaw, 2);
  const pvInflows = roundTo(pvInflowsRaw, 2);
  const profitabilityIndex = initialOutlay > 0 ? roundTo(pvInflowsRaw / initialOutlay, 4) : null;
  const simplePaybackYears = computePaybackYears(input.cashFlows, null);
  const discountedPaybackYears = computePaybackYears(input.cashFlows, r);

  const verdict: 'ACCEPT' | 'REJECT' | 'BREAKEVEN' =
    Math.abs(npv) < 1e-6 ? 'BREAKEVEN' : npv > 0 ? 'ACCEPT' : 'REJECT';

  const verdictText =
    verdict === 'ACCEPT'
      ? 'CHẤP NHẬN (NPV > 0, tạo giá trị ròng)'
      : verdict === 'REJECT'
      ? 'TỪ CHỐI (NPV < 0, không bù đắp chi phí vốn)'
      : 'HÒA VỐN (NPV ≈ 0)';

  const headline = `Quant Engine • NPV: ${formatCurrency(npv, currency)} (${verdict})`;
  const summaryLines = [
    `Lãi suất chiết khấu: ${formatPercent(input.discountRatePct)} | Số kỳ: ${input.cashFlows.length - 1} năm`,
    `NPV: ${formatCurrency(npv, currency)} | PV dòng tiền vào: ${formatCurrency(pvInflows, currency)}`,
    `Chỉ số sinh lời (PI): ${profitabilityIndex !== null ? profitabilityIndex.toFixed(2) : 'N/A'} | Hoàn vốn thường: ${simplePaybackYears !== null ? `${simplePaybackYears} năm` : 'Chưa hoàn vốn'} | Hoàn vốn chiết khấu: ${discountedPaybackYears !== null ? `${discountedPaybackYears} năm` : 'Chưa hoàn vốn'}`,
    `Kết luận định lượng: ${verdictText}`,
  ];

  return {
    ok: true,
    calculator: 'npv',
    formulaLabel: 'NPV = Σ CF_t / (1 + r)^t',
    currency,
    discountRatePct: input.discountRatePct,
    cashFlows: [...input.cashFlows],
    npv,
    pvInflows,
    initialOutlay,
    profitabilityIndex,
    simplePaybackYears,
    discountedPaybackYears,
    verdict,
    headline,
    summaryLines,
  };
}

// ==================== 5. IRR (INTERNAL RATE OF RETURN) ====================

export interface IrrInput {
  cashFlows: number[];
}

export interface IrrResult {
  ok: boolean;
  error?: 'INVALID_CASH_FLOWS' | 'NO_SIGN_CHANGE' | 'CONVERGENCE_FAILED';
  calculator: 'irr';
  formulaLabel: string;
  cashFlows: number[];
  irrPct: number | null;
  method?: 'newton' | 'bisection';
  npvResidual?: number;
  multipleSignChanges: boolean;
  headline: string;
  summaryLines: string[];
}

function evalNpvAtRate(cashFlows: number[], r: number): number {
  let sum = 0;
  for (let t = 0; t < cashFlows.length; t++) {
    sum += cashFlows[t] / Math.pow(1 + r, t);
  }
  return sum;
}

function evalNpvDerivative(cashFlows: number[], r: number): number {
  let deriv = 0;
  for (let t = 1; t < cashFlows.length; t++) {
    deriv -= (t * cashFlows[t]) / Math.pow(1 + r, t + 1);
  }
  return deriv;
}

export function calculateIrr(input: IrrInput): IrrResult {
  const cashFlows = Array.isArray(input.cashFlows) ? input.cashFlows : [];
  if (cashFlows.length < 2 || !cashFlows.every((v) => Number.isFinite(v))) {
    return {
      ok: false,
      error: 'INVALID_CASH_FLOWS',
      calculator: 'irr',
      formulaLabel: 'Σ CF_t / (1 + IRR)^t = 0',
      cashFlows,
      irrPct: null,
      multipleSignChanges: false,
      headline: 'Lỗi đầu vào IRR',
      summaryLines: ['Cần tối thiểu 2 dòng tiền hữu hạn để tính IRR.'],
    };
  }

  // Count sign changes across non-zero cash flows
  const nonZeroSigns: number[] = [];
  for (const cf of cashFlows) {
    if (cf > 0) nonZeroSigns.push(1);
    else if (cf < 0) nonZeroSigns.push(-1);
  }
  let signChanges = 0;
  for (let i = 1; i < nonZeroSigns.length; i++) {
    if (nonZeroSigns[i] !== nonZeroSigns[i - 1]) signChanges++;
  }

  if (signChanges === 0) {
    return {
      ok: false,
      error: 'NO_SIGN_CHANGE',
      calculator: 'irr',
      formulaLabel: 'Σ CF_t / (1 + IRR)^t = 0',
      cashFlows: [...cashFlows],
      irrPct: null,
      multipleSignChanges: false,
      headline: 'IRR không xác định (dòng tiền không đổi dấu)',
      summaryLines: ['Dòng tiền toàn dương hoặc toàn âm (NO_SIGN_CHANGE) nên không tồn tại nghiệm IRR thực.'],
    };
  }

  const multipleSignChanges = signChanges > 1;
  const scale = Math.max(1, ...cashFlows.map((v) => Math.abs(v)));

  // Tier 1: Newton-Raphson with multiple starting points
  const initialGuesses = [0.1, 0.0, 0.25, -0.2];
  for (const guess of initialGuesses) {
    let r = guess;
    for (let iter = 0; iter < 100; iter++) {
      const f = evalNpvAtRate(cashFlows, r);
      if (Math.abs(f) < 1e-7 * scale) {
        const irrPct = roundTo(r * 100, 4);
        const residual = roundTo(f, 8);
        return {
          ok: true,
          calculator: 'irr',
          formulaLabel: 'Σ CF_t / (1 + IRR)^t = 0',
          cashFlows: [...cashFlows],
          irrPct,
          method: 'newton',
          npvResidual: residual,
          multipleSignChanges,
          headline: `Quant Engine • IRR: ${formatPercent(irrPct, 3)}`,
          summaryLines: [
            `IRR = ${formatPercent(irrPct, 3)} (phương pháp Newton-Raphson, sai số NPV = ${residual})`,
            ...(multipleSignChanges
              ? ['Cảnh báo: Dòng tiền đổi dấu nhiều hơn 1 lần (có thể tồn tại nhiều nghiệm IRR — nên đối chiếu thêm NPV/MIRR).']
              : []),
          ],
        };
      }
      const df = evalNpvDerivative(cashFlows, r);
      if (!Number.isFinite(df) || Math.abs(df) < 1e-12) break;
      let nextR = r - f / df;
      if (!Number.isFinite(nextR)) break;
      if (nextR <= -0.9999) nextR = -0.999;
      if (nextR > 100) nextR = 100;
      if (Math.abs(nextR - r) < 1e-9) {
        const checkF = evalNpvAtRate(cashFlows, nextR);
        if (Math.abs(checkF) < 1e-5 * scale) {
          const irrPct = roundTo(nextR * 100, 4);
          const residual = roundTo(checkF, 8);
          return {
            ok: true,
            calculator: 'irr',
            formulaLabel: 'Σ CF_t / (1 + IRR)^t = 0',
            cashFlows: [...cashFlows],
            irrPct,
            method: 'newton',
            npvResidual: residual,
            multipleSignChanges,
            headline: `Quant Engine • IRR: ${formatPercent(irrPct, 3)}`,
            summaryLines: [
              `IRR = ${formatPercent(irrPct, 3)} (phương pháp Newton-Raphson, sai số NPV = ${residual})`,
              ...(multipleSignChanges
                ? ['Cảnh báo: Dòng tiền đổi dấu nhiều hơn 1 lần (có thể tồn tại nhiều nghiệm IRR — nên đối chiếu thêm NPV/MIRR).']
                : []),
            ],
          };
        }
        break;
      }
      r = nextR;
    }
  }

  // Tier 2: Bracketing + Bisection fallback on [-0.99, 10.0]
  const grid: number[] = [];
  for (let x = -0.99; x <= 1.0; x += 0.02) grid.push(roundTo(x, 4));
  for (let x = 1.05; x <= 10.0; x += 0.1) grid.push(roundTo(x, 4));

  let low: number | null = null;
  let high: number | null = null;
  let fLow = evalNpvAtRate(cashFlows, grid[0]);

  for (let i = 1; i < grid.length; i++) {
    const fCurr = evalNpvAtRate(cashFlows, grid[i]);
    if (Number.isFinite(fLow) && Number.isFinite(fCurr) && fLow * fCurr <= 0) {
      low = grid[i - 1];
      high = grid[i];
      break;
    }
    fLow = fCurr;
  }

  if (low !== null && high !== null) {
    let a = low;
    let b = high;
    let fa = evalNpvAtRate(cashFlows, a);
    for (let step = 0; step < 80; step++) {
      const mid = (a + b) / 2;
      const fm = evalNpvAtRate(cashFlows, mid);
      if (Math.abs(fm) < 1e-8 * scale || (b - a) / 2 < 1e-8) {
        a = mid;
        b = mid;
        break;
      }
      if (fa * fm <= 0) {
        b = mid;
      } else {
        a = mid;
        fa = fm;
      }
    }
    const root = (a + b) / 2;
    const irrPct = roundTo(root * 100, 4);
    const residual = roundTo(evalNpvAtRate(cashFlows, root), 8);
    return {
      ok: true,
      calculator: 'irr',
      formulaLabel: 'Σ CF_t / (1 + IRR)^t = 0',
      cashFlows: [...cashFlows],
      irrPct,
      method: 'bisection',
      npvResidual: residual,
      multipleSignChanges,
      headline: `Quant Engine • IRR: ${formatPercent(irrPct, 3)}`,
      summaryLines: [
        `IRR = ${formatPercent(irrPct, 3)} (phương pháp Bisection, sai số NPV = ${residual})`,
        ...(multipleSignChanges
          ? ['Cảnh báo: Dòng tiền đổi dấu nhiều hơn 1 lần (có thể tồn tại nhiều nghiệm IRR — nên đối chiếu thêm NPV/MIRR).']
          : []),
      ],
    };
  }

  return {
    ok: false,
    error: 'CONVERGENCE_FAILED',
    calculator: 'irr',
    formulaLabel: 'Σ CF_t / (1 + IRR)^t = 0',
    cashFlows: [...cashFlows],
    irrPct: null,
    multipleSignChanges,
    headline: 'Không tìm thấy nghiệm IRR trong khoảng [-99%, 1000%]',
    summaryLines: ['Không tìm thấy nghiệm IRR hội tụ trong miền hợp lệ.'],
  };
}

// ==================== 6. DCF (DISCOUNTED CASH FLOW) ====================

export interface DcfInput {
  baseFcf?: number;
  projectedFcfs?: number[];
  growthRatePct?: number;
  projectionYears?: number;
  waccPct: number;
  terminalGrowthPct: number;
  netDebt?: number;
  sharesOutstanding?: number;
  currentPrice?: number;
  currency?: string;
}

export interface DcfSensitivityCell {
  waccPct: number;
  terminalGrowthPct: number;
  valid: boolean;
  enterpriseValue: number | null;
  equityValue: number | null;
  intrinsicValuePerShare: number | null;
}

export interface DcfResult {
  ok: boolean;
  error?: 'TERMINAL_GROWTH_MUST_BE_LESS_THAN_WACC' | 'INVALID_DCF_INPUT';
  calculator: 'dcf';
  formulaLabel: string;
  currency: string;
  projectedFcfs: number[];
  discountedFcfs: number[];
  pvFcf: number;
  terminalValue: number;
  pvTerminalValue: number;
  enterpriseValue: number;
  equityValue: number;
  terminalValueSharePct: number;
  waccPct: number;
  terminalGrowthPct: number;
  netDebt: number;
  intrinsicValuePerShare?: number;
  marginOfSafetyPct?: number;
  upsidePct?: number;
  sensitivityMatrix: DcfSensitivityCell[][];
  headline: string;
  summaryLines: string[];
}

function evalDcfCore(
  fcfs: number[],
  waccPct: number,
  terminalGrowthPct: number,
  netDebt: number,
  sharesOutstanding?: number
): {
  valid: boolean;
  pvFcf: number;
  terminalValue: number;
  pvTerminalValue: number;
  enterpriseValue: number;
  equityValue: number;
  intrinsicValuePerShare: number | null;
  discountedFcfs: number[];
} {
  if (waccPct <= terminalGrowthPct || waccPct <= 0) {
    return {
      valid: false,
      pvFcf: 0,
      terminalValue: 0,
      pvTerminalValue: 0,
      enterpriseValue: 0,
      equityValue: 0,
      intrinsicValuePerShare: null,
      discountedFcfs: [],
    };
  }
  const wacc = waccPct / 100;
  const g = terminalGrowthPct / 100;
  const n = fcfs.length;
  const discountedFcfs: number[] = [];
  let pvFcfRaw = 0;

  for (let i = 0; i < n; i++) {
    const pv = fcfs[i] / Math.pow(1 + wacc, i + 1);
    discountedFcfs.push(roundTo(pv, 2));
    pvFcfRaw += pv;
  }

  const lastFcf = fcfs[n - 1];
  const tvRaw = (lastFcf * (1 + g)) / (wacc - g);
  const pvTvRaw = tvRaw / Math.pow(1 + wacc, n);
  const evRaw = pvFcfRaw + pvTvRaw;
  const eqRaw = evRaw - netDebt;
  const perShare =
    sharesOutstanding && sharesOutstanding > 0 ? roundTo(eqRaw / sharesOutstanding, 2) : null;

  return {
    valid: true,
    pvFcf: roundTo(pvFcfRaw, 2),
    terminalValue: roundTo(tvRaw, 2),
    pvTerminalValue: roundTo(pvTvRaw, 2),
    enterpriseValue: roundTo(evRaw, 2),
    equityValue: roundTo(eqRaw, 2),
    intrinsicValuePerShare: perShare,
    discountedFcfs,
  };
}

export function calculateDcf(input: DcfInput): DcfResult {
  const currency = normalizeCurrencyCode(input.currency || 'VND') || 'VND';
  const netDebt = input.netDebt ?? 0;

  if (!Number.isFinite(input.waccPct) || !Number.isFinite(input.terminalGrowthPct)) {
    return {
      ok: false,
      error: 'INVALID_DCF_INPUT',
      calculator: 'dcf',
      formulaLabel: 'EV = Σ FCF_t/(1+WACC)^t + [FCF_N(1+g)/(WACC−g)]/(1+WACC)^N',
      currency,
      projectedFcfs: [],
      discountedFcfs: [],
      pvFcf: 0,
      terminalValue: 0,
      pvTerminalValue: 0,
      enterpriseValue: 0,
      equityValue: 0,
      terminalValueSharePct: 0,
      waccPct: input.waccPct || 0,
      terminalGrowthPct: input.terminalGrowthPct || 0,
      netDebt,
      sensitivityMatrix: [],
      headline: 'Lỗi đầu vào DCF',
      summaryLines: ['WACC và Terminal Growth phải là số hữu hạn.'],
    };
  }

  // Mandatory guard: WACC > Terminal Growth
  if (input.terminalGrowthPct >= input.waccPct) {
    return {
      ok: false,
      error: 'TERMINAL_GROWTH_MUST_BE_LESS_THAN_WACC',
      calculator: 'dcf',
      formulaLabel: 'EV = Σ FCF_t/(1+WACC)^t + [FCF_N(1+g)/(WACC−g)]/(1+WACC)^N',
      currency,
      projectedFcfs: [],
      discountedFcfs: [],
      pvFcf: 0,
      terminalValue: 0,
      pvTerminalValue: 0,
      enterpriseValue: 0,
      equityValue: 0,
      terminalValueSharePct: 0,
      waccPct: input.waccPct,
      terminalGrowthPct: input.terminalGrowthPct,
      netDebt,
      sensitivityMatrix: [],
      headline: 'Lỗi toán học DCF: Terminal Growth >= WACC',
      summaryLines: [
        `Tốc độ tăng trưởng dài hạn (${formatPercent(input.terminalGrowthPct)}) phải nhỏ hơn WACC (${formatPercent(input.waccPct)}) để mô hình Gordon Growth hội tụ.`,
      ],
    };
  }

  let fcfs: number[] = [];
  if (Array.isArray(input.projectedFcfs) && input.projectedFcfs.length > 0) {
    fcfs = input.projectedFcfs.filter((v) => Number.isFinite(v));
  } else if (Number.isFinite(input.baseFcf) && (input.baseFcf as number) > 0) {
    const years = Math.max(1, Math.min(20, Math.floor(input.projectionYears ?? 5)));
    const growth = (input.growthRatePct ?? 10) / 100;
    for (let t = 1; t <= years; t++) {
      fcfs.push(roundTo((input.baseFcf as number) * Math.pow(1 + growth, t), 2));
    }
  }

  if (fcfs.length === 0) {
    return {
      ok: false,
      error: 'INVALID_DCF_INPUT',
      calculator: 'dcf',
      formulaLabel: 'EV = Σ FCF_t/(1+WACC)^t + [FCF_N(1+g)/(WACC−g)]/(1+WACC)^N',
      currency,
      projectedFcfs: [],
      discountedFcfs: [],
      pvFcf: 0,
      terminalValue: 0,
      pvTerminalValue: 0,
      enterpriseValue: 0,
      equityValue: 0,
      terminalValueSharePct: 0,
      waccPct: input.waccPct,
      terminalGrowthPct: input.terminalGrowthPct,
      netDebt,
      sensitivityMatrix: [],
      headline: 'Lỗi đầu vào DCF',
      summaryLines: ['Cần cung cấp FCF nền (> 0) hoặc mảng dòng tiền FCF dự phóng.'],
    };
  }

  const core = evalDcfCore(fcfs, input.waccPct, input.terminalGrowthPct, netDebt, input.sharesOutstanding);
  const terminalValueSharePct =
    core.enterpriseValue !== 0 ? roundTo((core.pvTerminalValue / core.enterpriseValue) * 100, 2) : 0;

  let intrinsicValuePerShare: number | undefined;
  let marginOfSafetyPct: number | undefined;
  let upsidePct: number | undefined;

  if (core.intrinsicValuePerShare !== null) {
    intrinsicValuePerShare = core.intrinsicValuePerShare;
    if (Number.isFinite(input.currentPrice) && (input.currentPrice as number) > 0) {
      const cur = input.currentPrice as number;
      if (intrinsicValuePerShare > 0) {
        marginOfSafetyPct = roundTo(((intrinsicValuePerShare - cur) / intrinsicValuePerShare) * 100, 2);
      }
      upsidePct = roundTo(((intrinsicValuePerShare - cur) / cur) * 100, 2);
    }
  }

  // 3x3 Sensitivity Matrix: WACC in {wacc-1, wacc, wacc+1} x g in {g-0.5, g, g+0.5}
  const waccSteps = [roundTo(input.waccPct - 1, 2), roundTo(input.waccPct, 2), roundTo(input.waccPct + 1, 2)];
  const gSteps = [
    roundTo(input.terminalGrowthPct - 0.5, 2),
    roundTo(input.terminalGrowthPct, 2),
    roundTo(input.terminalGrowthPct + 0.5, 2),
  ];

  const sensitivityMatrix: DcfSensitivityCell[][] = waccSteps.map((w) =>
    gSteps.map((g) => {
      const cell = evalDcfCore(fcfs, w, g, netDebt, input.sharesOutstanding);
      if (!cell.valid) {
        return {
          waccPct: w,
          terminalGrowthPct: g,
          valid: false,
          enterpriseValue: null,
          equityValue: null,
          intrinsicValuePerShare: null,
        };
      }
      return {
        waccPct: w,
        terminalGrowthPct: g,
        valid: true,
        enterpriseValue: cell.enterpriseValue,
        equityValue: cell.equityValue,
        intrinsicValuePerShare: cell.intrinsicValuePerShare,
      };
    })
  );

  const headline = intrinsicValuePerShare !== undefined
    ? `Quant Engine • DCF: ${formatCurrency(intrinsicValuePerShare, currency)}/CP (EV ${formatCurrency(core.enterpriseValue, currency)})`
    : `Quant Engine • DCF: EV ${formatCurrency(core.enterpriseValue, currency)}`;

  const summaryLines = [
    `Dự phóng ${fcfs.length} năm | WACC: ${formatPercent(input.waccPct)} | Terminal Growth: ${formatPercent(input.terminalGrowthPct)}`,
    `PV(FCF): ${formatCurrency(core.pvFcf, currency)} | PV(Terminal Value): ${formatCurrency(core.pvTerminalValue, currency)} (${formatPercent(terminalValueSharePct)} EV)`,
    `Enterprise Value (EV): ${formatCurrency(core.enterpriseValue, currency)} | Equity Value: ${formatCurrency(core.equityValue, currency)}`,
  ];
  if (intrinsicValuePerShare !== undefined) {
    summaryLines.push(`Giá trị nội tại / CP: ${formatCurrency(intrinsicValuePerShare, currency)}`);
  }
  if (marginOfSafetyPct !== undefined && upsidePct !== undefined) {
    summaryLines.push(`Margin of Safety: ${formatPercent(marginOfSafetyPct)} | Upside: ${formatPercent(upsidePct)}`);
  }

  return {
    ok: true,
    calculator: 'dcf',
    formulaLabel: 'EV = Σ FCF_t/(1+WACC)^t + [FCF_N(1+g)/(WACC−g)]/(1+WACC)^N',
    currency,
    projectedFcfs: fcfs,
    discountedFcfs: core.discountedFcfs,
    pvFcf: core.pvFcf,
    terminalValue: core.terminalValue,
    pvTerminalValue: core.pvTerminalValue,
    enterpriseValue: core.enterpriseValue,
    equityValue: core.equityValue,
    terminalValueSharePct,
    waccPct: input.waccPct,
    terminalGrowthPct: input.terminalGrowthPct,
    netDebt,
    intrinsicValuePerShare,
    marginOfSafetyPct,
    upsidePct,
    sensitivityMatrix,
    headline,
    summaryLines,
  };
}

// ==================== 7. LOAN CALCULATOR (3 BANKING MODES) ====================

export interface LoanInput {
  principal: number;
  annualRatePct: number;
  termMonths: number;
  method: LoanMethod;
  currency?: string;
}

export interface LoanScheduleRow {
  month: number;
  principalPaid: number;
  interestPaid: number;
  totalPayment: number;
  remainingBalance: number;
}

export interface LoanComparisonSummary {
  annuityTotalInterest: number;
  decliningPrincipalTotalInterest: number;
  flatTotalInterest: number;
}

export interface LoanResult {
  ok: boolean;
  error?: string;
  calculator: 'loan';
  method: LoanMethod;
  formulaLabel: string;
  currency: string;
  principal: number;
  annualRatePct: number;
  termMonths: number;
  monthlyPayment: number; // EMI (annuity), firstMonthPayment (declining), or fixed monthly (flat)
  firstMonthPayment: number;
  lastMonthPayment: number;
  monthlyPrincipal?: number;
  monthlyDecrease?: number;
  totalPayment: number;
  totalInterest: number;
  effectiveAnnualRatePct: number;
  sampleSchedule: LoanScheduleRow[];
  comparisonSummary: LoanComparisonSummary;
  headline: string;
  summaryLines: string[];
}

function buildAnnuitySummary(principal: number, annualRatePct: number, termMonths: number) {
  const i = annualRatePct / 100 / 12;
  const pmt = i === 0 ? principal / termMonths : (principal * i * Math.pow(1 + i, termMonths)) / (Math.pow(1 + i, termMonths) - 1);
  const totalPayment = pmt * termMonths;
  const totalInterest = totalPayment - principal;
  return { pmt, totalPayment, totalInterest };
}

function buildDecliningSummary(principal: number, annualRatePct: number, termMonths: number) {
  const i = annualRatePct / 100 / 12;
  const monthlyPrincipal = principal / termMonths;
  // Sum of interest = i * P * (N + 1) / 2
  const totalInterest = (principal * i * (termMonths + 1)) / 2;
  const totalPayment = principal + totalInterest;
  const firstMonthPayment = monthlyPrincipal + principal * i;
  const lastMonthPayment = monthlyPrincipal + monthlyPrincipal * i;
  const monthlyDecrease = monthlyPrincipal * i;
  return { monthlyPrincipal, firstMonthPayment, lastMonthPayment, monthlyDecrease, totalPayment, totalInterest };
}

function buildFlatSummary(principal: number, annualRatePct: number, termMonths: number) {
  const r = annualRatePct / 100;
  const totalInterest = principal * r * (termMonths / 12);
  const totalPayment = principal + totalInterest;
  const monthlyPrincipal = principal / termMonths;
  const monthlyInterest = totalInterest / termMonths;
  const monthlyPayment = monthlyPrincipal + monthlyInterest;
  return { monthlyPrincipal, monthlyInterest, monthlyPayment, totalPayment, totalInterest };
}

function sampleMonthIndices(termMonths: number): number[] {
  const set = new Set<number>([1, 2, 3, Math.ceil(termMonths / 2), termMonths]);
  return Array.from(set)
    .filter((m) => m >= 1 && m <= termMonths)
    .sort((a, b) => a - b);
}

export function calculateLoan(input: LoanInput): LoanResult {
  const currency = normalizeCurrencyCode(input.currency || 'VND') || 'VND';
  const method: LoanMethod = input.method || 'annuity';

  if (
    !Number.isFinite(input.principal) ||
    input.principal <= 0 ||
    !Number.isFinite(input.annualRatePct) ||
    input.annualRatePct < 0 ||
    !Number.isFinite(input.termMonths) ||
    input.termMonths < 1
  ) {
    return {
      ok: false,
      error: 'INVALID_LOAN_INPUT',
      calculator: 'loan',
      method,
      formulaLabel: 'Loan Payment Engine',
      currency,
      principal: input.principal || 0,
      annualRatePct: input.annualRatePct || 0,
      termMonths: input.termMonths || 0,
      monthlyPayment: 0,
      firstMonthPayment: 0,
      lastMonthPayment: 0,
      totalPayment: 0,
      totalInterest: 0,
      effectiveAnnualRatePct: 0,
      sampleSchedule: [],
      comparisonSummary: {
        annuityTotalInterest: 0,
        decliningPrincipalTotalInterest: 0,
        flatTotalInterest: 0,
      },
      headline: 'Lỗi đầu vào Lãi vay',
      summaryLines: ['Khoản vay > 0, lãi suất >= 0%, kỳ hạn >= 1 tháng.'],
    };
  }

  const N = Math.round(input.termMonths);
  const i = input.annualRatePct / 100 / 12;

  const ann = buildAnnuitySummary(input.principal, input.annualRatePct, N);
  const dec = buildDecliningSummary(input.principal, input.annualRatePct, N);
  const flt = buildFlatSummary(input.principal, input.annualRatePct, N);

  const comparisonSummary: LoanComparisonSummary = {
    annuityTotalInterest: roundTo(ann.totalInterest, 2),
    decliningPrincipalTotalInterest: roundTo(dec.totalInterest, 2),
    flatTotalInterest: roundTo(flt.totalInterest, 2),
  };

  const sampleMonths = new Set(sampleMonthIndices(N));
  const sampleSchedule: LoanScheduleRow[] = [];

  let formulaLabel = '';
  let monthlyPayment = 0;
  let firstMonthPayment = 0;
  let lastMonthPayment = 0;
  let monthlyPrincipal: number | undefined;
  let monthlyDecrease: number | undefined;
  let totalPayment = 0;
  let totalInterest = 0;
  let effectiveAnnualRatePct = roundTo((Math.pow(1 + i, 12) - 1) * 100, 2);

  if (method === 'annuity') {
    formulaLabel = 'EMI = P · [i(1+i)^N] / [(1+i)^N − 1]';
    monthlyPayment = roundTo(ann.pmt, 2);
    firstMonthPayment = monthlyPayment;
    lastMonthPayment = monthlyPayment;
    totalPayment = roundTo(ann.totalPayment, 2);
    totalInterest = roundTo(ann.totalInterest, 2);

    let balance = input.principal;
    for (let m = 1; m <= N; m++) {
      const interestPaid = balance * i;
      const principalPaid = Math.min(balance, ann.pmt - interestPaid);
      balance = Math.max(0, balance - principalPaid);
      if (sampleMonths.has(m)) {
        sampleSchedule.push({
          month: m,
          principalPaid: roundTo(principalPaid, 2),
          interestPaid: roundTo(interestPaid, 2),
          totalPayment: roundTo(principalPaid + interestPaid, 2),
          remainingBalance: roundTo(balance, 2),
        });
      }
    }
  } else if (method === 'declining_principal') {
    formulaLabel = 'Gốc đều = P/N; Lãi tháng k = Dư nợ_(k-1) × (r/12)';
    monthlyPrincipal = roundTo(dec.monthlyPrincipal, 2);
    firstMonthPayment = roundTo(dec.firstMonthPayment, 2);
    lastMonthPayment = roundTo(dec.lastMonthPayment, 2);
    monthlyPayment = firstMonthPayment;
    monthlyDecrease = roundTo(dec.monthlyDecrease, 2);
    totalPayment = roundTo(dec.totalPayment, 2);
    totalInterest = roundTo(dec.totalInterest, 2);

    let balance = input.principal;
    for (let m = 1; m <= N; m++) {
      const interestPaid = balance * i;
      const principalPaid = Math.min(balance, dec.monthlyPrincipal);
      balance = Math.max(0, balance - principalPaid);
      if (sampleMonths.has(m)) {
        sampleSchedule.push({
          month: m,
          principalPaid: roundTo(principalPaid, 2),
          interestPaid: roundTo(interestPaid, 2),
          totalPayment: roundTo(principalPaid + interestPaid, 2),
          remainingBalance: roundTo(balance, 2),
        });
      }
    }
  } else {
    // 'flat' rate
    formulaLabel = 'Lãi phẳng = P × r × (N/12) — Tính trên dư nợ gốc ban đầu';
    monthlyPrincipal = roundTo(flt.monthlyPrincipal, 2);
    monthlyPayment = roundTo(flt.monthlyPayment, 2);
    firstMonthPayment = monthlyPayment;
    lastMonthPayment = monthlyPayment;
    totalPayment = roundTo(flt.totalPayment, 2);
    totalInterest = roundTo(flt.totalInterest, 2);

    // Compute true Effective Annual Rate (EAR) via internal IRR on monthly cash flows
    if (input.annualRatePct === 0) {
      effectiveAnnualRatePct = 0;
    } else {
      const cfs = [-input.principal, ...Array.from({ length: N }, () => flt.monthlyPayment)];
      const irrRes = calculateIrr({ cashFlows: cfs });
      if (irrRes.ok && irrRes.irrPct !== null) {
        const monthlyRate = irrRes.irrPct / 100;
        effectiveAnnualRatePct = roundTo((Math.pow(1 + monthlyRate, 12) - 1) * 100, 2);
      }
    }

    let balance = input.principal;
    for (let m = 1; m <= N; m++) {
      const principalPaid = Math.min(balance, flt.monthlyPrincipal);
      balance = Math.max(0, balance - principalPaid);
      if (sampleMonths.has(m)) {
        sampleSchedule.push({
          month: m,
          principalPaid: roundTo(principalPaid, 2),
          interestPaid: roundTo(flt.monthlyInterest, 2),
          totalPayment: roundTo(flt.monthlyPayment, 2),
          remainingBalance: roundTo(balance, 2),
        });
      }
    }
  }

  const methodName =
    method === 'annuity'
      ? 'Trả góp đều (EMI)'
      : method === 'declining_principal'
      ? 'Gốc đều, dư nợ giảm dần'
      : 'Lãi phẳng (Flat)';

  const headline = `Quant Engine • Lãi vay (${methodName}): ${formatCurrency(monthlyPayment, currency)}/tháng`;
  const summaryLines = [
    `Khoản vay: ${formatCurrency(input.principal, currency)} | Lãi suất danh nghĩa: ${formatPercent(input.annualRatePct)}/năm | Kỳ hạn: ${N} tháng | Chế độ: ${methodName}`,
    method === 'declining_principal'
      ? `Tháng đầu: ${formatCurrency(firstMonthPayment, currency)} -> Tháng cuối: ${formatCurrency(lastMonthPayment, currency)} (giảm ${formatCurrency(monthlyDecrease || 0, currency)}/tháng)`
      : `Trả hàng tháng: ${formatCurrency(monthlyPayment, currency)}`,
    `Tổng tiền trả: ${formatCurrency(totalPayment, currency)} | Tổng tiền lãi: ${formatCurrency(totalInterest, currency)}`,
    method === 'flat'
      ? `CẢNH BÁO LÃI PHẲNG: Lãi suất thực tế quy đổi (EAR) lên tới ${formatPercent(effectiveAnnualRatePct)}/năm (cao gấp ~${roundTo(effectiveAnnualRatePct / Math.max(0.01, input.annualRatePct), 2)}x so với lãi danh nghĩa)!`
      : `Lãi suất hiệu dụng (EAR): ${formatPercent(effectiveAnnualRatePct)}/năm`,
    `So sánh tổng lãi 3 chế độ: Dư nợ giảm dần ${formatCurrency(comparisonSummary.decliningPrincipalTotalInterest, currency)} | Trả đều EMI ${formatCurrency(comparisonSummary.annuityTotalInterest, currency)} | Lãi phẳng ${formatCurrency(comparisonSummary.flatTotalInterest, currency)}`,
  ];

  return {
    ok: true,
    calculator: 'loan',
    method,
    formulaLabel,
    currency,
    principal: input.principal,
    annualRatePct: input.annualRatePct,
    termMonths: N,
    monthlyPayment,
    firstMonthPayment,
    lastMonthPayment,
    monthlyPrincipal,
    monthlyDecrease,
    totalPayment,
    totalInterest,
    effectiveAnnualRatePct,
    sampleSchedule,
    comparisonSummary,
    headline,
    summaryLines,
  };
}

// ==================== 8. PURE CURRENCY CROSS-RATE CONVERSION ====================

export interface CurrencyConvertInput {
  amount: number;
  fromCurrency: string;
  toCurrency: string;
  ratesToUsd: Record<string, number>;
  rateSource?: string;
  fetchedAt?: string;
}

export interface CurrencyConvertResult {
  ok: boolean;
  error?: 'INVALID_AMOUNT' | 'UNSUPPORTED_CURRENCY';
  calculator: 'currency';
  formulaLabel: string;
  amount: number;
  fromCurrency: string;
  toCurrency: string;
  crossRate: number | null;
  inverseRate: number | null;
  convertedAmount: number | null;
  rateSource?: string;
  fetchedAt?: string;
  headline: string;
  summaryLines: string[];
}

export function convertCurrencyAmount(input: CurrencyConvertInput): CurrencyConvertResult {
  const from = normalizeCurrencyCode(input.fromCurrency) || (input.fromCurrency || '').trim().toUpperCase();
  const to = normalizeCurrencyCode(input.toCurrency) || (input.toCurrency || '').trim().toUpperCase();

  if (!Number.isFinite(input.amount) || input.amount < 0) {
    return {
      ok: false,
      error: 'INVALID_AMOUNT',
      calculator: 'currency',
      formulaLabel: 'Converted = Amount × (Rate_to / Rate_from)',
      amount: input.amount || 0,
      fromCurrency: from,
      toCurrency: to,
      crossRate: null,
      inverseRate: null,
      convertedAmount: null,
      rateSource: input.rateSource,
      fetchedAt: input.fetchedAt,
      headline: 'Lỗi số tiền quy đổi',
      summaryLines: ['Số tiền quy đổi phải là số không âm hợp lệ.'],
    };
  }

  const rates = input.ratesToUsd || {};
  const fromRate = from === 'USD' && rates.USD === undefined ? 1 : Number(rates[from]);
  const toRate = to === 'USD' && rates.USD === undefined ? 1 : Number(rates[to]);

  if (!from || !to || !Number.isFinite(fromRate) || fromRate <= 0 || !Number.isFinite(toRate) || toRate <= 0) {
    return {
      ok: false,
      error: 'UNSUPPORTED_CURRENCY',
      calculator: 'currency',
      formulaLabel: 'Converted = Amount × (Rate_to / Rate_from)',
      amount: input.amount,
      fromCurrency: from,
      toCurrency: to,
      crossRate: null,
      inverseRate: null,
      convertedAmount: null,
      rateSource: input.rateSource,
      fetchedAt: input.fetchedAt,
      headline: `Không có tỷ giá cho cặp ${from}/${to}`,
      summaryLines: [`Thiếu dữ liệu tỷ giá thực cho mã tiền tệ ${!Number.isFinite(fromRate) || fromRate <= 0 ? from : to}.`],
    };
  }

  const crossRateRaw = from === to ? 1 : toRate / fromRate;
  const inverseRateRaw = 1 / crossRateRaw;
  const convertedRaw = input.amount * crossRateRaw;

  const convertedDecimals = ZERO_DECIMAL_CURRENCIES.has(to) ? 0 : 2;
  const convertedAmount = roundTo(convertedRaw, convertedDecimals);
  const crossRate = roundTo(crossRateRaw, crossRateRaw >= 100 ? 2 : 6);
  const inverseRate = roundTo(inverseRateRaw, inverseRateRaw >= 100 ? 2 : 6);

  const headline = `Quant Engine • Quy đổi: ${formatCurrency(input.amount, from)} = ${formatCurrency(convertedAmount, to)}`;
  const summaryLines = [
    `${formatCurrency(input.amount, from)} = ${formatCurrency(convertedAmount, to)}`,
    `Tỷ giá chéo: 1 ${from} = ${crossRate} ${to} | Nghịch đảo: 1 ${to} = ${inverseRate} ${from}`,
    ...(input.rateSource || input.fetchedAt
      ? [`Nguồn tỷ giá thực: ${input.rateSource || 'open.er-api.com'}${input.fetchedAt ? ` (${input.fetchedAt})` : ''}`]
      : []),
  ];

  return {
    ok: true,
    calculator: 'currency',
    formulaLabel: 'Converted = Amount × (Rate_to / Rate_from)',
    amount: input.amount,
    fromCurrency: from,
    toCurrency: to,
    crossRate,
    inverseRate,
    convertedAmount,
    rateSource: input.rateSource,
    fetchedAt: input.fetchedAt,
    headline,
    summaryLines,
  };
}

export type AnyQuantResult =
  | CompoundInterestResult
  | DcaResult
  | NpvResult
  | IrrResult
  | DcfResult
  | LoanResult
  | CurrencyConvertResult;
