// services/financialStatementService.ts — Tomorrow v4.19 Local Financial Statement Analyzer Engine
// Pure TypeScript (< 3ms, 0-token AI, zero DOM/React Native dependencies, Node-testable)

export type FinancialSector =
  | 'general'
  | 'tech'
  | 'banking'
  | 'real_estate'
  | 'manufacturing'
  | 'retail';

export type FinancialUnit = 'VND_TY' | 'VND_TRIEU' | 'VND' | 'USD_M' | 'USD_B' | 'USD';

export interface FinancialStatementInput {
  ticker?: string;
  companyName?: string;
  period?: string;              // VD: "FY2025", "Q4/2025"
  sector?: FinancialSector;     // Mặc định: 'general'
  unit?: FinancialUnit;         // Mặc định: 'VND_TY'
  // 1. Kết quả hoạt động kinh doanh (KQKD)
  revenue?: number;             // Doanh thu thuần
  cogs?: number;                // Giá vốn hàng bán (dương)
  grossProfit?: number;         // Lợi nhuận gộp (tự tính = revenue - cogs nếu thiếu)
  operatingProfit?: number;     // Lợi nhuận thuần từ HĐKD / EBIT
  interestExpense?: number;     // Chi phí lãi vay (dương)
  netIncome?: number;           // Lợi nhuận sau thuế (LNST)
  // 2. Bảng cân đối kế toán (CĐKT)
  totalAssets?: number;         // Tổng tài sản
  currentAssets?: number;       // Tài sản ngắn hạn
  inventory?: number;           // Hàng tồn kho
  cashAndEquivalents?: number;  // Tiền và tương đương tiền
  totalLiabilities?: number;    // Tổng nợ phải trả (tự tính = totalAssets - equity nếu thiếu)
  currentLiabilities?: number;  // Nợ ngắn hạn
  totalDebt?: number;           // Tổng nợ vay chịu lãi (ngắn + dài hạn)
  equity?: number;              // Vốn chủ sở hữu (VCSH) (tự tính = totalAssets - totalLiabilities nếu thiếu)
  // 3. Lưu chuyển tiền tệ (LCTT — tùy chọn)
  operatingCashFlow?: number;   // Lưu chuyển tiền thuần từ HĐKD (CFO)
  capex?: number;               // Chi mua sắm TSCĐ (CapEx)
  // 4. Thị trường & Cổ phiếu (tùy chọn)
  sharePrice?: number;          // Thị giá 1 cổ phiếu (đơn vị tuyệt đối: VND hoặc USD)
  sharesOutstanding?: number;   // Số CP lưu hành (triệu CP nếu unit là VND_TY/USD_M, hoặc khớp đơn vị)
  marketCap?: number;           // Vốn hóa (cùng đơn vị `unit` với BCTC)
  eps?: number;                 // Lãi cơ bản trên cổ phiếu (cùng đơn vị tiền tệ với sharePrice)
  bvps?: number;                // Giá trị sổ sách trên cổ phiếu (cùng đơn vị tiền tệ với sharePrice)
}

export type FinancialSignalSeverity = 'positive' | 'warning' | 'danger';

export interface FinancialSignal {
  code: string;
  severity: FinancialSignalSeverity;
  title: string;
  detail: string;
}

export type DuPontDriver =
  | 'PROFIT_MARGIN'
  | 'ASSET_EFFICIENCY'
  | 'FINANCIAL_LEVERAGE'
  | 'BALANCED';

export interface DuPontAnalysis {
  netMargin: number;
  assetTurnover: number;
  equityMultiplier: number;
  reconstructedRoePct: number;
  primaryDriver: DuPontDriver;
  summary: string;
}

export type FinancialHealthRating =
  | 'Vững mạnh'
  | 'Khả quan'
  | 'Trung tính'
  | 'Cần thận trọng'
  | 'Rủi ro cao'
  | 'Thiếu dữ liệu';

export interface FinancialAnalysisResult {
  normalizedInput: FinancialStatementInput;
  derivedFields: string[];
  sector: FinancialSector;
  unit: FinancialUnit;
  valuation: {
    pe: number | null;
    pb: number | null;
    earningsYieldPct: number | null;
    grahamNumber: number | null;
    notes: string[];
  };
  profitability: {
    grossMarginPct: number | null;
    operatingMarginPct: number | null;
    netMarginPct: number | null;
    roePct: number | null;
    roaPct: number | null;
    dupont: DuPontAnalysis | null;
  };
  leverage: {
    debtToEquity: number | null;
    interestDebtToEquity: number | null;
    debtToAssetsPct: number | null;
    currentRatio: number | null;
    quickRatio: number | null;
    interestCoverage: number | null;
  };
  cashQuality: {
    cfoToNetIncome: number | null;
    freeCashFlow: number | null;
  };
  signals: FinancialSignal[];
  healthScore: number | null;
  rating: FinancialHealthRating;
  availableMetricCount: number;
  totalTrackedMetrics: number;
  coveragePct: number;
  summaryLines: string[];
}

export const SECTOR_LABELS: Record<FinancialSector, string> = {
  general: 'Tổng hợp',
  tech: 'Công nghệ',
  banking: 'Ngân hàng',
  real_estate: 'Bất động sản',
  manufacturing: 'Sản xuất',
  retail: 'Bán lẻ',
};

export const UNIT_LABELS: Record<FinancialUnit, string> = {
  VND_TY: 'tỷ VND',
  VND_TRIEU: 'triệu VND',
  VND: 'VND',
  USD_M: 'triệu USD',
  USD_B: 'tỷ USD',
  USD: 'USD',
};

export const DUPONT_DRIVER_LABELS: Record<DuPontDriver, string> = {
  PROFIT_MARGIN: 'Biên lợi nhuận ròng',
  ASSET_EFFICIENCY: 'Hiệu suất quay vòng tài sản',
  FINANCIAL_LEVERAGE: 'Đòn bẩy tài chính',
  BALANCED: 'Cân bằng đa trụ cột',
};

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/**
 * Safe division guarding against NaN, Infinity, -Infinity, and near-zero denominators.
 */
export function safeDiv(a: number | null | undefined, b: number | null | undefined): number | null {
  if (!isFiniteNum(a) || !isFiniteNum(b) || Math.abs(b) <= 1e-12) {
    return null;
  }
  const result = a / b;
  return Number.isFinite(result) ? result : null;
}

export function roundMetric(value: number | null | undefined, decimals: number = 2): number | null {
  if (!isFiniteNum(value)) return null;
  const factor = Math.pow(10, decimals);
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function formatStatementAmount(value: number | null | undefined, unit: FinancialUnit = 'VND_TY'): string {
  if (!isFiniteNum(value)) return 'N/A';
  const abs = Math.abs(value);
  const formatted =
    abs >= 100
      ? value.toLocaleString('en-US', { maximumFractionDigits: 1 })
      : value.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return `${formatted} ${UNIT_LABELS[unit] || unit}`;
}

function cleanNumField(v: unknown): number | undefined {
  return isFiniteNum(v) ? v : undefined;
}

/**
 * Normalizes statement input and derives consistent missing accounting/market fields.
 */
export function normalizeStatementInput(raw: FinancialStatementInput): {
  normalized: FinancialStatementInput;
  derivedFields: string[];
} {
  const derivedFields: string[] = [];
  const sector: FinancialSector = raw.sector || 'general';
  const unit: FinancialUnit = raw.unit || 'VND_TY';

  const normalized: FinancialStatementInput = {
    ticker: raw.ticker?.trim() ? raw.ticker.trim().toUpperCase() : undefined,
    companyName: raw.companyName?.trim() || undefined,
    period: raw.period?.trim() || undefined,
    sector,
    unit,
    revenue: cleanNumField(raw.revenue),
    cogs: cleanNumField(raw.cogs),
    grossProfit: cleanNumField(raw.grossProfit),
    operatingProfit: cleanNumField(raw.operatingProfit),
    interestExpense: cleanNumField(raw.interestExpense),
    netIncome: cleanNumField(raw.netIncome),
    totalAssets: cleanNumField(raw.totalAssets),
    currentAssets: cleanNumField(raw.currentAssets),
    inventory: cleanNumField(raw.inventory),
    cashAndEquivalents: cleanNumField(raw.cashAndEquivalents),
    totalLiabilities: cleanNumField(raw.totalLiabilities),
    currentLiabilities: cleanNumField(raw.currentLiabilities),
    totalDebt: cleanNumField(raw.totalDebt),
    equity: cleanNumField(raw.equity),
    operatingCashFlow: cleanNumField(raw.operatingCashFlow),
    capex: cleanNumField(raw.capex),
    sharePrice: cleanNumField(raw.sharePrice),
    sharesOutstanding: cleanNumField(raw.sharesOutstanding),
    marketCap: cleanNumField(raw.marketCap),
    eps: cleanNumField(raw.eps),
    bvps: cleanNumField(raw.bvps),
  };

  // 1. Gross Profit = Revenue - |COGS|
  if (
    normalized.grossProfit === undefined &&
    normalized.revenue !== undefined &&
    normalized.cogs !== undefined
  ) {
    normalized.grossProfit = roundMetric(normalized.revenue - Math.abs(normalized.cogs), 4) ?? undefined;
    if (normalized.grossProfit !== undefined) {
      derivedFields.push('grossProfit');
    }
  }

  // 2. Balance Sheet Identity: Total Assets = Total Liabilities + Equity
  const hasAssets = normalized.totalAssets !== undefined;
  const hasLiab = normalized.totalLiabilities !== undefined;
  const hasEq = normalized.equity !== undefined;

  if (hasAssets && hasEq && !hasLiab) {
    normalized.totalLiabilities =
      roundMetric((normalized.totalAssets as number) - (normalized.equity as number), 4) ?? undefined;
    if (normalized.totalLiabilities !== undefined) {
      derivedFields.push('totalLiabilities');
    }
  } else if (hasAssets && hasLiab && !hasEq) {
    normalized.equity =
      roundMetric((normalized.totalAssets as number) - (normalized.totalLiabilities as number), 4) ?? undefined;
    if (normalized.equity !== undefined) {
      derivedFields.push('equity');
    }
  } else if (hasLiab && hasEq && !hasAssets) {
    normalized.totalAssets =
      roundMetric((normalized.totalLiabilities as number) + (normalized.equity as number), 4) ?? undefined;
    if (normalized.totalAssets !== undefined) {
      derivedFields.push('totalAssets');
    }
  }

  // 3. Derive Market Cap from Share Price & Shares Outstanding with unit alignment
  if (
    normalized.marketCap === undefined &&
    normalized.sharePrice !== undefined &&
    normalized.sharePrice > 0 &&
    normalized.sharesOutstanding !== undefined &&
    normalized.sharesOutstanding > 0
  ) {
    const price = normalized.sharePrice;
    const shares = normalized.sharesOutstanding;
    const isRawShareCount = shares >= 1_000_000;
    let derivedCap: number | null = null;

    switch (unit) {
      case 'VND_TY':
        // price (VND) * shares (triệu CP) / 1,000 = tỷ VND; or raw shares / 1e9
        derivedCap = isRawShareCount ? (price * shares) / 1e9 : (price * shares) / 1000;
        break;
      case 'VND_TRIEU':
        // price (VND) * shares (triệu CP) = triệu VND; or raw shares / 1e6
        derivedCap = isRawShareCount ? (price * shares) / 1e6 : price * shares;
        break;
      case 'VND':
      case 'USD':
        derivedCap = price * shares;
        break;
      case 'USD_M':
        // price (USD) * shares (million shares) = USD M; or raw shares / 1e6
        derivedCap = isRawShareCount ? (price * shares) / 1e6 : price * shares;
        break;
      case 'USD_B':
        // price (USD) * shares (million shares) / 1000 = USD B; or raw shares / 1e9
        derivedCap = isRawShareCount ? (price * shares) / 1e9 : (price * shares) / 1000;
        break;
    }

    if (derivedCap !== null && Number.isFinite(derivedCap) && derivedCap > 0) {
      normalized.marketCap = roundMetric(derivedCap, 4) ?? undefined;
      if (normalized.marketCap !== undefined) {
        derivedFields.push('marketCap');
      }
    }
  }

  return { normalized, derivedFields };
}

function classifyDuPontDriver(
  sector: FinancialSector,
  netMarginPct: number,
  assetTurnover: number,
  equityMultiplier: number
): { driver: DuPontDriver; summary: string } {
  if (sector !== 'banking' && equityMultiplier >= 3.2 && netMarginPct < 10) {
    return {
      driver: 'FINANCIAL_LEVERAGE',
      summary: `ROE bị khuếch đại mạnh bởi đòn bẩy tài chính (${equityMultiplier.toFixed(2)}x) trong khi biên ròng mỏng (${netMarginPct.toFixed(1)}%).`,
    };
  }
  if (sector === 'banking' && equityMultiplier >= 12 && netMarginPct < 15) {
    return {
      driver: 'FINANCIAL_LEVERAGE',
      summary: `Đòn bẩy đặc thù ngành ngân hàng (${equityMultiplier.toFixed(2)}x) là động lực chính tạo ROE.`,
    };
  }
  if (netMarginPct >= 15 && assetTurnover < 1.2) {
    return {
      driver: 'PROFIT_MARGIN',
      summary: `ROE được dẫn dắt bởi biên lợi nhuận ròng cao (${netMarginPct.toFixed(1)}%), phản ánh lợi thế cạnh tranh tốt.`,
    };
  }
  if (assetTurnover >= 1.2 && netMarginPct < 12) {
    return {
      driver: 'ASSET_EFFICIENCY',
      summary: `ROE được thúc đẩy chủ yếu bởi vòng quay tài sản nhanh (${assetTurnover.toFixed(2)}x).`,
    };
  }
  if (sector !== 'banking' && equityMultiplier >= 3.5) {
    return {
      driver: 'FINANCIAL_LEVERAGE',
      summary: `Đòn bẩy tài chính cao (${equityMultiplier.toFixed(2)}x) đóng góp đáng kể vào ROE.`,
    };
  }
  return {
    driver: 'BALANCED',
    summary: `ROE cân bằng giữa biên ròng (${netMarginPct.toFixed(1)}%), vòng quay tài sản (${assetTurnover.toFixed(2)}x) và đòn bẩy (${equityMultiplier.toFixed(2)}x).`,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function scoreToRating(score: number | null): FinancialHealthRating {
  if (score === null) return 'Thiếu dữ liệu';
  if (score >= 80) return 'Vững mạnh';
  if (score >= 65) return 'Khả quan';
  if (score >= 50) return 'Trung tính';
  if (score >= 35) return 'Cần thận trọng';
  return 'Rủi ro cao';
}

/**
 * Full 100% local deterministic financial statement ratio, DuPont, risk-signal & health-score analyzer.
 */
export function analyzeFinancialStatement(rawInput: FinancialStatementInput): FinancialAnalysisResult {
  const { normalized, derivedFields } = normalizeStatementInput(rawInput || {});
  const sector: FinancialSector = normalized.sector || 'general';
  const unit: FinancialUnit = normalized.unit || 'VND_TY';

  // ==================== NHÓM A: ĐỊNH GIÁ (VALUATION) ====================
  const valuationNotes: string[] = [];
  let pe: number | null = null;
  let pb: number | null = null;

  const hasNegNetIncome = normalized.netIncome !== undefined && normalized.netIncome <= 0;
  const hasNegEps = normalized.eps !== undefined && normalized.eps <= 0;

  if (normalized.marketCap !== undefined && normalized.marketCap > 0 && normalized.netIncome !== undefined) {
    if (normalized.netIncome <= 0) {
      pe = null;
      valuationNotes.push('NEGATIVE_EARNINGS');
    } else {
      pe = roundMetric(safeDiv(normalized.marketCap, normalized.netIncome), 2);
    }
  } else if (normalized.sharePrice !== undefined && normalized.sharePrice > 0 && normalized.eps !== undefined) {
    if (normalized.eps <= 0) {
      pe = null;
      valuationNotes.push('NEGATIVE_EARNINGS');
    } else {
      pe = roundMetric(safeDiv(normalized.sharePrice, normalized.eps), 2);
    }
  } else if (hasNegNetIncome || hasNegEps) {
    pe = null;
    valuationNotes.push('NEGATIVE_EARNINGS');
  }

  const hasNegEquity = normalized.equity !== undefined && normalized.equity <= 0;
  const hasNegBvps = normalized.bvps !== undefined && normalized.bvps <= 0;

  if (normalized.marketCap !== undefined && normalized.marketCap > 0 && normalized.equity !== undefined) {
    if (normalized.equity <= 0) {
      pb = null;
      valuationNotes.push('NEGATIVE_EQUITY');
    } else {
      pb = roundMetric(safeDiv(normalized.marketCap, normalized.equity), 2);
    }
  } else if (normalized.sharePrice !== undefined && normalized.sharePrice > 0 && normalized.bvps !== undefined) {
    if (normalized.bvps <= 0) {
      pb = null;
      valuationNotes.push('NEGATIVE_EQUITY');
    } else {
      pb = roundMetric(safeDiv(normalized.sharePrice, normalized.bvps), 2);
    }
  } else if (hasNegEquity || hasNegBvps) {
    pb = null;
    valuationNotes.push('NEGATIVE_EQUITY');
  }

  const earningsYieldPct = pe !== null && pe > 0 ? roundMetric((1 / pe) * 100, 2) : null;
  const grahamNumber =
    normalized.eps !== undefined &&
    normalized.eps > 0 &&
    normalized.bvps !== undefined &&
    normalized.bvps > 0
      ? roundMetric(Math.sqrt(22.5 * normalized.eps * normalized.bvps), 2)
      : null;

  // ==================== NHÓM B: SINH LỜI & PHÂN RÃ DUPONT ====================
  const revPos = normalized.revenue !== undefined && normalized.revenue > 0;
  const assetsPos = normalized.totalAssets !== undefined && normalized.totalAssets > 0;
  const equityPos = normalized.equity !== undefined && normalized.equity > 0;

  const grossMarginPct =
    revPos && normalized.grossProfit !== undefined
      ? roundMetric((safeDiv(normalized.grossProfit, normalized.revenue) ?? 0) * 100, 2)
      : null;

  const operatingMarginPct =
    revPos && normalized.operatingProfit !== undefined
      ? roundMetric((safeDiv(normalized.operatingProfit, normalized.revenue) ?? 0) * 100, 2)
      : null;

  const netMarginPct =
    revPos && normalized.netIncome !== undefined
      ? roundMetric((safeDiv(normalized.netIncome, normalized.revenue) ?? 0) * 100, 2)
      : null;

  const roePct =
    equityPos && normalized.netIncome !== undefined
      ? roundMetric((safeDiv(normalized.netIncome, normalized.equity) ?? 0) * 100, 2)
      : null;

  const roaPct =
    assetsPos && normalized.netIncome !== undefined
      ? roundMetric((safeDiv(normalized.netIncome, normalized.totalAssets) ?? 0) * 100, 2)
      : null;

  let dupont: DuPontAnalysis | null = null;
  if (revPos && assetsPos && equityPos && normalized.netIncome !== undefined) {
    const nm = safeDiv(normalized.netIncome, normalized.revenue);
    const at = safeDiv(normalized.revenue, normalized.totalAssets);
    const em = safeDiv(normalized.totalAssets, normalized.equity);
    if (nm !== null && at !== null && em !== null) {
      const reconstructedRoePct = roundMetric(nm * at * em * 100, 4) ?? 0;
      const driverInfo = classifyDuPontDriver(sector, nm * 100, at, em);
      dupont = {
        netMargin: roundMetric(nm, 6) ?? nm,
        assetTurnover: roundMetric(at, 4) ?? at,
        equityMultiplier: roundMetric(em, 4) ?? em,
        reconstructedRoePct,
        primaryDriver: driverInfo.driver,
        summary: driverInfo.summary,
      };
    }
  }

  // ==================== NHÓM C: ĐÒN BẨY & THANH KHOẢN ====================
  const debtToEquity =
    equityPos && normalized.totalLiabilities !== undefined
      ? roundMetric(safeDiv(normalized.totalLiabilities, normalized.equity), 2)
      : null;

  const interestDebtToEquity =
    equityPos && normalized.totalDebt !== undefined
      ? roundMetric(safeDiv(normalized.totalDebt, normalized.equity), 2)
      : null;

  const debtToAssetsPct =
    assetsPos && normalized.totalLiabilities !== undefined
      ? roundMetric((safeDiv(normalized.totalLiabilities, normalized.totalAssets) ?? 0) * 100, 2)
      : null;

  const curLiabPos = normalized.currentLiabilities !== undefined && normalized.currentLiabilities > 0;
  const currentRatio =
    curLiabPos && normalized.currentAssets !== undefined
      ? roundMetric(safeDiv(normalized.currentAssets, normalized.currentLiabilities), 2)
      : null;

  const quickRatio =
    curLiabPos && normalized.currentAssets !== undefined
      ? roundMetric(
          safeDiv(normalized.currentAssets - (normalized.inventory ?? 0), normalized.currentLiabilities),
          2
        )
      : null;

  const interestCoverage =
    normalized.operatingProfit !== undefined &&
    normalized.interestExpense !== undefined &&
    Math.abs(normalized.interestExpense) > 1e-12
      ? roundMetric(safeDiv(normalized.operatingProfit, Math.abs(normalized.interestExpense)), 2)
      : null;

  // ==================== NHÓM D: CHẤT LƯỢNG LỢI NHUẬN & DÒNG TIỀN ====================
  const cfoToNetIncome =
    normalized.operatingCashFlow !== undefined &&
    normalized.netIncome !== undefined &&
    normalized.netIncome > 0
      ? roundMetric(safeDiv(normalized.operatingCashFlow, normalized.netIncome), 4)
      : null;

  const freeCashFlow =
    normalized.operatingCashFlow !== undefined && normalized.capex !== undefined
      ? roundMetric(normalized.operatingCashFlow - Math.abs(normalized.capex), 2)
      : null;

  // ==================== HỆ THỐNG CỜ RỦI RO & TÍN HIỆU THEO NGÀNH ====================
  const signals: FinancialSignal[] = [];

  // Danger / Warning flags
  if (normalized.equity !== undefined && normalized.equity <= 0) {
    signals.push({
      code: 'NEGATIVE_EQUITY',
      severity: 'danger',
      title: 'Âm vốn chủ sở hữu',
      detail: `VCSH ở mức ${formatStatementAmount(normalized.equity, unit)} — tổng nợ đã vượt tổng tài sản, rủi ro mất cân đối nghiêm trọng.`,
    });
  }

  if (normalized.netIncome !== undefined && normalized.netIncome < 0) {
    signals.push({
      code: 'NEGATIVE_EARNINGS',
      severity: 'danger',
      title: 'Doanh nghiệp đang thua lỗ',
      detail: `LNST âm (${formatStatementAmount(normalized.netIncome, unit)}), chỉ số P/E không áp dụng (N/A).`,
    });
  }

  // HIGH_LEVERAGE: NOT applied to banking (customer deposits are liabilities)
  if (sector !== 'banking' && debtToEquity !== null) {
    if (debtToEquity > 2.5) {
      signals.push({
        code: 'HIGH_LEVERAGE',
        severity: 'danger',
        title: 'Đòn bẩy nợ rất cao',
        detail: `Tổng nợ/VCSH đạt ${debtToEquity.toFixed(2)}x (> 2.5x), áp lực tài chính lớn khi lãi suất biến động.`,
      });
    } else if (debtToEquity > 1.5) {
      signals.push({
        code: 'HIGH_LEVERAGE',
        severity: 'warning',
        title: 'Đòn bẩy nợ ở mức cao',
        detail: `Tổng nợ/VCSH đạt ${debtToEquity.toFixed(2)}x (> 1.5x), cần theo dõi cơ cấu nợ ngắn/dài hạn.`,
      });
    }
  }

  const isLeverageDrivenRoe = Boolean(
    sector !== 'banking' &&
      roePct !== null &&
      roePct >= 15 &&
      dupont !== null &&
      dupont.equityMultiplier > 3.5 &&
      netMarginPct !== null &&
      netMarginPct < 6
  );

  if (isLeverageDrivenRoe && dupont && roePct !== null && netMarginPct !== null) {
    signals.push({
      code: 'LEVERAGE_DRIVEN_ROE',
      severity: 'warning',
      title: 'ROE cao do đòn bẩy nợ',
      detail: `ROE ${roePct.toFixed(1)}% nhưng biên ròng chỉ ${netMarginPct.toFixed(1)}% và hệ số đòn bẩy ${dupont.equityMultiplier.toFixed(2)}x (> 3.5x).`,
    });
  }

  if (currentRatio !== null && currentRatio < 1.0) {
    signals.push({
      code: 'LIQUIDITY_CRUNCH',
      severity: 'danger',
      title: 'Rủi ro thanh khoản ngắn hạn',
      detail: `Current Ratio = ${currentRatio.toFixed(2)}x (< 1.0x) — tài sản ngắn hạn không đủ bù đắp nợ ngắn hạn.`,
    });
  }

  if (interestCoverage !== null) {
    if (interestCoverage < 1.5) {
      signals.push({
        code: 'WEAK_INTEREST_COVERAGE',
        severity: 'danger',
        title: 'Khả năng trả lãi vay nguy hiểm',
        detail: `Hệ số thanh toán lãi vay (EBIT/Lãi vay) chỉ đạt ${interestCoverage.toFixed(2)}x (< 1.5x).`,
      });
    } else if (interestCoverage < 3.0) {
      signals.push({
        code: 'WEAK_INTEREST_COVERAGE',
        severity: 'warning',
        title: 'Biên an toàn trả lãi vay mỏng',
        detail: `Hệ số thanh toán lãi vay ở mức ${interestCoverage.toFixed(2)}x (< 3.0x).`,
      });
    }
  }

  if (normalized.netIncome !== undefined && normalized.netIncome > 0 && normalized.operatingCashFlow !== undefined) {
    if (normalized.operatingCashFlow < 0) {
      signals.push({
        code: 'PAPER_PROFIT',
        severity: 'danger',
        title: 'Cảnh báo lợi nhuận trên giấy (CFO âm)',
        detail: `LNST dương (${formatStatementAmount(normalized.netIncome, unit)}) nhưng dòng tiền HĐKD âm (${formatStatementAmount(normalized.operatingCashFlow, unit)}) — lợi nhuận chưa thu được tiền thực.`,
      });
    } else if (cfoToNetIncome !== null && cfoToNetIncome < 0.6) {
      signals.push({
        code: 'PAPER_PROFIT',
        severity: 'warning',
        title: 'Chất lượng chuyển hóa tiền mặt yếu',
        detail: `Tỷ lệ CFO/LNST chỉ đạt ${cfoToNetIncome.toFixed(2)}x (< 0.6x), cần soi kỹ khoản phải thu & hàng tồn kho.`,
      });
    }
  }

  const richPeThreshold = sector === 'tech' ? 40 : 30;
  if (pe !== null && pe > richPeThreshold && (roePct === null || roePct < 15)) {
    signals.push({
      code: 'RICH_VALUATION',
      severity: 'warning',
      title: 'Định giá cao so với hiệu quả sinh lời',
      detail: `P/E = ${pe.toFixed(2)}x (> ${richPeThreshold}x) trong khi ROE ${roePct !== null ? `${roePct.toFixed(1)}%` : 'chưa rõ'} (< 15%).`,
    });
  }

  // Positive flags
  if (roePct !== null && roePct >= 15 && !isLeverageDrivenRoe) {
    signals.push({
      code: 'STRONG_ROE',
      severity: 'positive',
      title: 'Hiệu quả sinh lời vốn cao (ROE mạnh)',
      detail: `ROE đạt ${roePct.toFixed(1)}% (>= 15%) không phụ thuộc vào bẫy đòn bẩy quá mức.`,
    });
  }

  if ((grossMarginPct !== null && grossMarginPct >= 30) || (netMarginPct !== null && netMarginPct >= 12)) {
    const parts: string[] = [];
    if (grossMarginPct !== null) parts.push(`Biên gộp ${grossMarginPct.toFixed(1)}%`);
    if (netMarginPct !== null) parts.push(`Biên ròng ${netMarginPct.toFixed(1)}%`);
    signals.push({
      code: 'HEALTHY_MARGINS',
      severity: 'positive',
      title: 'Biên lợi nhuận lành mạnh',
      detail: `${parts.join(' • ')} cho thấy sức định giá và kiểm soát chi phí tốt.`,
    });
  }

  if (cfoToNetIncome !== null && cfoToNetIncome >= 0.9) {
    signals.push({
      code: 'STRONG_CASH_CONVERSION',
      severity: 'positive',
      title: 'Dòng tiền thực hậu thuẫn lợi nhuận',
      detail: `CFO/LNST = ${cfoToNetIncome.toFixed(2)}x (>= 0.9x), lợi nhuận chuyển hóa tốt thành tiền mặt.`,
    });
  }

  if (sector !== 'banking' && debtToEquity !== null && debtToEquity <= 1.0 && currentRatio !== null && currentRatio >= 1.5) {
    signals.push({
      code: 'SAFE_BALANCE_SHEET',
      severity: 'positive',
      title: 'Bảng cân đối tài chính an toàn',
      detail: `Nợ/VCSH = ${debtToEquity.toFixed(2)}x (<= 1.0x) và Current Ratio = ${currentRatio.toFixed(2)}x (>= 1.5x).`,
    });
  }

  if (pe !== null && pe > 0 && pe <= 15 && pb !== null && pb > 0 && pb <= 2.2 && (roePct ?? 0) >= 12) {
    signals.push({
      code: 'REASONABLE_VALUATION',
      severity: 'positive',
      title: 'Định giá hấp dẫn so với nền tảng',
      detail: `P/E = ${pe.toFixed(2)}x (<= 15x), P/B = ${pb.toFixed(2)}x (<= 2.2x) đi kèm ROE ${(roePct ?? 0).toFixed(1)}%.`,
    });
  }

  // ==================== CHẤM ĐIỂM SỨC KHỎE TÀI CHÍNH (0–100) ====================
  const trackedValues = [
    pe,
    pb,
    grossMarginPct,
    operatingMarginPct,
    netMarginPct,
    roePct,
    roaPct,
    debtToEquity,
    debtToAssetsPct,
    currentRatio,
    quickRatio,
    interestCoverage,
    cfoToNetIncome,
    freeCashFlow,
  ];
  const totalTrackedMetrics = trackedValues.length;
  const availableMetricCount = trackedValues.filter((v) => v !== null).length;
  const coveragePct = Math.round((availableMetricCount / totalTrackedMetrics) * 100);

  let healthScore: number | null = null;
  if (availableMetricCount >= 2) {
    let weightedSum = 0;
    let totalWeight = 0;

    const addComponent = (score0to100: number, weight: number) => {
      weightedSum += clamp(score0to100, 0, 100) * weight;
      totalWeight += weight;
    };

    // Profitability (weight up to 35)
    if (roePct !== null) {
      const s =
        roePct >= 20 ? 95 : roePct >= 15 ? 85 : roePct >= 10 ? 70 : roePct >= 5 ? 50 : roePct > 0 ? 35 : 10;
      addComponent(isLeverageDrivenRoe ? Math.min(s, 55) : s, 18);
    }
    if (netMarginPct !== null) {
      const s =
        netMarginPct >= 18 ? 95 : netMarginPct >= 12 ? 85 : netMarginPct >= 6 ? 68 : netMarginPct > 0 ? 45 : 10;
      addComponent(s, 10);
    }
    if (grossMarginPct !== null) {
      const s = grossMarginPct >= 40 ? 92 : grossMarginPct >= 25 ? 78 : grossMarginPct >= 12 ? 58 : 35;
      addComponent(s, 7);
    }
    if (roaPct !== null) {
      const s =
        sector === 'banking'
          ? roaPct >= 1.5 ? 92 : roaPct >= 1.0 ? 78 : roaPct >= 0.6 ? 60 : 35
          : roaPct >= 10 ? 92 : roaPct >= 6 ? 78 : roaPct >= 3 ? 60 : roaPct > 0 ? 40 : 15;
      addComponent(s, 8);
    }

    // Balance sheet & Liquidity (weight up to 35)
    if (sector !== 'banking' && debtToEquity !== null) {
      const s = debtToEquity <= 0.6 ? 95 : debtToEquity <= 1.0 ? 85 : debtToEquity <= 1.5 ? 68 : debtToEquity <= 2.5 ? 42 : 18;
      addComponent(s, 15);
    }
    if (currentRatio !== null) {
      const s = currentRatio >= 2.0 ? 92 : currentRatio >= 1.5 ? 84 : currentRatio >= 1.1 ? 65 : currentRatio >= 1.0 ? 50 : 15;
      addComponent(s, 12);
    }
    if (interestCoverage !== null) {
      const s = interestCoverage >= 8 ? 95 : interestCoverage >= 4 ? 80 : interestCoverage >= 2 ? 55 : 18;
      addComponent(s, 8);
    }

    // Cash quality (weight up to 20)
    if (cfoToNetIncome !== null) {
      const s = cfoToNetIncome >= 1.0 ? 95 : cfoToNetIncome >= 0.8 ? 80 : cfoToNetIncome >= 0.6 ? 60 : 25;
      addComponent(s, 14);
    } else if (normalized.netIncome !== undefined && normalized.netIncome > 0 && normalized.operatingCashFlow !== undefined && normalized.operatingCashFlow < 0) {
      addComponent(10, 14);
    }
    if (freeCashFlow !== null) {
      addComponent(freeCashFlow > 0 ? 85 : 35, 6);
    }

    // Valuation (weight up to 12)
    if (pe !== null && pe > 0) {
      const hi = sector === 'tech' ? 35 : 25;
      const s = pe <= 12 ? 90 : pe <= 18 ? 78 : pe <= hi ? 62 : 40;
      addComponent(s, 7);
    }
    if (pb !== null && pb > 0) {
      const s = pb <= 1.8 ? 86 : pb <= 3.0 ? 72 : pb <= 5.0 ? 55 : 38;
      addComponent(s, 5);
    }

    let rawScore = totalWeight > 0 ? weightedSum / totalWeight : 50;

    // Hard danger deductions so critical risks always surface in score
    if (signals.some((s) => s.code === 'NEGATIVE_EQUITY')) rawScore -= 35;
    if (signals.some((s) => s.code === 'NEGATIVE_EARNINGS')) rawScore -= 25;
    if (signals.some((s) => s.code === 'LIQUIDITY_CRUNCH')) rawScore -= 12;
    if (signals.some((s) => s.code === 'PAPER_PROFIT' && s.severity === 'danger')) rawScore -= 14;

    healthScore = Math.round(clamp(rawScore, 0, 100));
  }

  const rating = scoreToRating(healthScore);

  // Build concise summary lines
  const summaryLines: string[] = [];
  if (pe !== null || pb !== null) {
    const valParts: string[] = [];
    if (pe !== null) valParts.push(`P/E ${pe}x`);
    if (pb !== null) valParts.push(`P/B ${pb}x`);
    if (earningsYieldPct !== null) valParts.push(`EY ${earningsYieldPct}%`);
    summaryLines.push(`Định giá: ${valParts.join(' | ')}`);
  }
  if (roePct !== null || roaPct !== null || netMarginPct !== null) {
    const profParts: string[] = [];
    if (grossMarginPct !== null) profParts.push(`Biên gộp ${grossMarginPct}%`);
    if (operatingMarginPct !== null) profParts.push(`Biên EBIT ${operatingMarginPct}%`);
    if (netMarginPct !== null) profParts.push(`Biên ròng ${netMarginPct}%`);
    if (roePct !== null) profParts.push(`ROE ${roePct}%`);
    if (roaPct !== null) profParts.push(`ROA ${roaPct}%`);
    summaryLines.push(`Sinh lời: ${profParts.join(' | ')}`);
  }
  if (debtToEquity !== null || currentRatio !== null || interestCoverage !== null) {
    const levParts: string[] = [];
    if (debtToEquity !== null) levParts.push(`Nợ/VCSH ${debtToEquity}x`);
    if (debtToAssetsPct !== null) levParts.push(`Nợ/TTS ${debtToAssetsPct}%`);
    if (currentRatio !== null) levParts.push(`Current Ratio ${currentRatio}x`);
    if (quickRatio !== null) levParts.push(`Quick Ratio ${quickRatio}x`);
    if (interestCoverage !== null) levParts.push(`EBIT/Lãi vay ${interestCoverage}x`);
    summaryLines.push(`An toàn TC: ${levParts.join(' | ')}`);
  }
  if (cfoToNetIncome !== null || freeCashFlow !== null) {
    const cfParts: string[] = [];
    if (cfoToNetIncome !== null) cfParts.push(`CFO/LNST ${cfoToNetIncome}x`);
    if (freeCashFlow !== null) cfParts.push(`FCF ${formatStatementAmount(freeCashFlow, unit)}`);
    summaryLines.push(`Dòng tiền: ${cfParts.join(' | ')}`);
  }

  return {
    normalizedInput: normalized,
    derivedFields,
    sector,
    unit,
    valuation: {
      pe,
      pb,
      earningsYieldPct,
      grahamNumber,
      notes: Array.from(new Set(valuationNotes)),
    },
    profitability: {
      grossMarginPct,
      operatingMarginPct,
      netMarginPct,
      roePct,
      roaPct,
      dupont,
    },
    leverage: {
      debtToEquity,
      interestDebtToEquity,
      debtToAssetsPct,
      currentRatio,
      quickRatio,
      interestCoverage,
    },
    cashQuality: {
      cfoToNetIncome,
      freeCashFlow,
    },
    signals,
    healthScore,
    rating,
    availableMetricCount,
    totalTrackedMetrics,
    coveragePct,
    summaryLines,
  };
}

export interface SampleFinancialPreset {
  id: 'QUALITY_COMPOUNDER' | 'LEVERAGE_RISK_CASE';
  label: string;
  description: string;
  input: FinancialStatementInput;
}

export const SAMPLE_FINANCIAL_PRESETS: Record<'QUALITY_COMPOUNDER' | 'LEVERAGE_RISK_CASE', SampleFinancialPreset> = {
  QUALITY_COMPOUNDER: {
    id: 'QUALITY_COMPOUNDER',
    label: 'Mẫu Tăng trưởng bền vững',
    description: 'Công nghệ • ROE ~22%, D/E ~0.8x, CFO/LNST > 1.0x, P/E hợp lý',
    input: {
      ticker: 'TECHVN',
      companyName: 'Tập đoàn Công nghệ Alpha (Mẫu)',
      period: 'FY2025',
      sector: 'tech',
      unit: 'VND_TY',
      revenue: 52000,
      cogs: 31200,
      grossProfit: 20800,
      operatingProfit: 9600,
      interestExpense: 600,
      netIncome: 7260,
      totalAssets: 59400,
      currentAssets: 34000,
      inventory: 2400,
      cashAndEquivalents: 18500,
      totalLiabilities: 26400,
      currentLiabilities: 17000,
      totalDebt: 11000,
      equity: 33000,
      operatingCashFlow: 8400,
      capex: 2200,
      marketCap: 101640,
    },
  },
  LEVERAGE_RISK_CASE: {
    id: 'LEVERAGE_RISK_CASE',
    label: 'Mẫu Rủi ro đòn bẩy',
    description: 'BĐS • D/E > 3.0x, Current Ratio < 1.0x, LNST dương nhưng CFO âm',
    input: {
      ticker: 'BDSRISK',
      companyName: 'Địa ốc Đòn Bẩy Cao (Mẫu)',
      period: 'FY2025',
      sector: 'real_estate',
      unit: 'VND_TY',
      revenue: 6800,
      cogs: 4900,
      grossProfit: 1900,
      operatingProfit: 1050,
      interestExpense: 820,
      netIncome: 380,
      totalAssets: 32800,
      currentAssets: 11200,
      inventory: 6900,
      cashAndEquivalents: 450,
      totalLiabilities: 25600,
      currentLiabilities: 14800,
      totalDebt: 16200,
      equity: 7200,
      operatingCashFlow: -1450,
      capex: 320,
      marketCap: 13680,
    },
  },
};
