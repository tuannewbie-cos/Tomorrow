// services/financialStatementParser.ts — Tomorrow v4.19 NL/PDF Financial Statement Parser & Intent Router
// Pure TypeScript (< 5ms, 0-token AI, Node-testable, integrates with Day 20 ParsedPdfDocument)

import type { ParsedPdfDocument } from './pdfReaderService';
import {
  FinancialStatementInput,
  FinancialSector,
  FinancialUnit,
  FinancialAnalysisResult,
  SECTOR_LABELS,
  UNIT_LABELS,
  DUPONT_DRIVER_LABELS,
  formatStatementAmount,
} from './financialStatementService';

export interface ParsedFinancialTextResult {
  input: FinancialStatementInput;
  extractedCount: number;
  matchedLabels: string[];
}

export interface PdfFinancialExtractResult extends ParsedFinancialTextResult {
  sourcePages: number[];
  fileName: string;
}

export interface FinancialIntentDetection {
  shouldAnalyze: boolean;
  source: 'text' | 'pdf' | 'merged' | 'none';
  input?: FinancialStatementInput;
  extractedCount: number;
  matchedLabels: string[];
  needsLiveSharePrice?: boolean;
  ticker?: string;
  reason: string;
}

function normalizeVi(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase();
}

/**
 * Parses a raw numeric token distinguishing:
 * - Vietnamese thousand dots: "12.500", "1.250.000" -> 12500, 1250000
 * - Vietnamese decimal comma: "12,5", "1.250,5" -> 12.5, 1250.5
 * - English decimal dot: "12.5", "12,500.75" -> 12.5, 12500.75
 * - Accounting negatives: "(1.200)" or "-1.200" -> -1200
 */
function parseRawNumericToken(rawNum: string): number | null {
  if (!rawNum) return null;
  let s = rawNum.trim();
  if (!s) return null;

  let negative = false;
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true;
    s = s.slice(1, -1).trim();
  }
  if (s.startsWith('-')) {
    negative = !negative;
    s = s.slice(1).trim();
  } else if (s.startsWith('+')) {
    s = s.slice(1).trim();
  }

  s = s.replace(/\s+/g, '');
  if (!/^\d[\d.,]*$/.test(s)) return null;

  const hasDot = s.includes('.');
  const hasComma = s.includes(',');

  let normalized = s;
  if (hasDot && hasComma) {
    const lastDot = s.lastIndexOf('.');
    const lastComma = s.lastIndexOf(',');
    if (lastComma > lastDot) {
      // Vietnamese format: 1.234.567,89
      normalized = s.replace(/\./g, '').replace(',', '.');
    } else {
      // English format: 1,234,567.89
      normalized = s.replace(/,/g, '');
    }
  } else if (hasDot) {
    if (/^\d{1,3}(?:\.\d{3})+$/.test(s)) {
      // Thousand-grouped with dot (e.g. 12.500 or 1.250.000)
      normalized = s.replace(/\./g, '');
    } else {
      // Decimal dot (e.g. 12.5 or 0.45 or 12.50)
      normalized = s;
    }
  } else if (hasComma) {
    if (/^\d{1,3}(?:,\d{3})+$/.test(s)) {
      // Thousand-grouped with comma (e.g. 12,500)
      normalized = s.replace(/,/g, '');
    } else {
      // Vietnamese decimal comma (e.g. 12,5)
      normalized = s.replace(',', '.');
    }
  }

  const val = Number(normalized);
  if (!Number.isFinite(val)) return null;
  return negative ? -val : val;
}

type DetectedScale =
  | 'NGHIN_TY_VND'
  | 'TY_VND'
  | 'TRIEU_VND'
  | 'NGHIN_VND'
  | 'VND'
  | 'USD_B'
  | 'USD_M'
  | 'USD_K'
  | 'USD'
  | 'NONE';

function scaleToTargetUnit(value: number, scale: DetectedScale, targetUnit: FinancialUnit): number {
  if (scale === 'NONE') return value;

  // Convert VND-family scales
  if (
    scale === 'NGHIN_TY_VND' ||
    scale === 'TY_VND' ||
    scale === 'TRIEU_VND' ||
    scale === 'NGHIN_VND' ||
    scale === 'VND'
  ) {
    let vndTy: number;
    switch (scale) {
      case 'NGHIN_TY_VND':
        vndTy = value * 1000;
        break;
      case 'TY_VND':
        vndTy = value;
        break;
      case 'TRIEU_VND':
        vndTy = value / 1000;
        break;
      case 'NGHIN_VND':
        vndTy = value / 1_000_000;
        break;
      case 'VND':
        vndTy = value / 1_000_000_000;
        break;
    }
    switch (targetUnit) {
      case 'VND_TY':
        return vndTy;
      case 'VND_TRIEU':
        return vndTy * 1000;
      case 'VND':
        return vndTy * 1_000_000_000;
      default:
        return vndTy;
    }
  }

  // Convert USD-family scales
  let usdM: number;
  switch (scale) {
    case 'USD_B':
      usdM = value * 1000;
      break;
    case 'USD_M':
      usdM = value;
      break;
    case 'USD_K':
      usdM = value / 1000;
      break;
    case 'USD':
      usdM = value / 1_000_000;
      break;
    default:
      usdM = value;
  }

  switch (targetUnit) {
    case 'USD_M':
      return usdM;
    case 'USD_B':
      return usdM / 1000;
    case 'USD':
      return usdM * 1_000_000;
    default:
      return usdM;
  }
}

/**
 * Parses Vietnamese & English financial number strings into `targetUnit` (default: 'VND_TY').
 * Supports: "12.500 tỷ", "12,5 nghìn tỷ", "450 triệu", "130.000 đ", "130k", "$12.5B", "$450M", "(1.200)", "-1.200".
 */
export function parseVietnameseFinancialNumber(
  raw: string,
  targetUnit: FinancialUnit = 'VND_TY'
): number | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const hasDollarPrefix = /^\s*-?\s*\$/.test(trimmed) || /^\s*\(\s*\$/.test(trimmed);
  const norm = normalizeVi(trimmed);

  // Extract optional accounting parens or leading minus + number + unit suffix
  const m = norm.match(
    /^(\(?\s*[+-]?\s*\$?\s*\d[\d.,]*\s*\)?)\s*(nghin\s*ty|ngan\s*ty|nghin\s*ti|ngan\s*ti|ty\s*dong|ty\s*vnd|ty|ti|trieu\s*dong|trieu\s*vnd|trieu|tr|nghin\s*dong|nghin|ngan|k|dong|vnd|d|billion|bn|b|million|m|usd)?\b/i
  );
  if (!m) return null;

  let numPart = m[1].replace(/\$/g, '').replace(/\s+/g, '');
  // Balance accounting parentheses if split across whitespace
  if (numPart.startsWith('(') && !numPart.endsWith(')') && norm.includes(')')) {
    numPart = `${numPart})`;
  }

  const baseVal = parseRawNumericToken(numPart);
  if (baseVal === null) return null;

  const suffix = (m[2] || '').replace(/\s+/g, ' ').trim();
  let scale: DetectedScale = 'NONE';

  if (hasDollarPrefix || /\busd\b/.test(norm)) {
    if (suffix === 'b' || suffix === 'bn' || suffix === 'billion') scale = 'USD_B';
    else if (suffix === 'm' || suffix === 'million') scale = 'USD_M';
    else if (suffix === 'k') scale = 'USD_K';
    else scale = targetUnit === 'USD' ? 'USD' : 'NONE';
  } else if (suffix === 'nghin ty' || suffix === 'ngan ty' || suffix === 'nghin ti' || suffix === 'ngan ti') {
    scale = 'NGHIN_TY_VND';
  } else if (suffix === 'ty' || suffix === 'ti' || suffix === 'ty dong' || suffix === 'ty vnd') {
    scale = 'TY_VND';
  } else if (suffix === 'trieu' || suffix === 'tr' || suffix === 'trieu dong' || suffix === 'trieu vnd') {
    scale = 'TRIEU_VND';
  } else if (suffix === 'nghin' || suffix === 'ngan' || suffix === 'nghin dong' || suffix === 'k') {
    scale = 'NGHIN_VND';
  } else if (suffix === 'd' || suffix === 'dong' || suffix === 'vnd') {
    scale = 'VND';
  } else if (suffix === 'b' || suffix === 'bn' || suffix === 'billion') {
    scale = 'USD_B';
  } else if (suffix === 'm' || suffix === 'million') {
    scale = 'USD_M';
  }

  const result = scaleToTargetUnit(baseVal, scale, targetUnit);
  if (!Number.isFinite(result)) return null;
  const rounded = Math.round((result + Number.EPSILON) * 1e6) / 1e6;
  return Object.is(rounded, -0) ? 0 : rounded;
}

const KNOWN_VN_TICKERS = new Set([
  'FPT', 'VCB', 'VIC', 'VHM', 'HPG', 'MWG', 'SSI', 'TCB', 'MBB', 'VNM',
  'ACB', 'BID', 'CTG', 'GAS', 'VPB', 'STB', 'MSN', 'VJC', 'SAB', 'VRE',
  'PNJ', 'REE', 'DGC', 'GMD', 'VCI', 'SHB', 'HDB', 'LPB', 'NVL', 'KDH',
  'NLG', 'PDR', 'DIG', 'DXG', 'FRT', 'DGW', 'HSG', 'NKG', 'POW', 'PLX',
]);

const KNOWN_US_TICKERS = new Set([
  'NVDA', 'AAPL', 'MSFT', 'GOOGL', 'GOOG', 'AMZN', 'META', 'TSLA', 'AMD', 'INTC', 'NFLX', 'BRK-B',
]);

const BANKING_TICKERS = new Set(['VCB', 'TCB', 'MBB', 'ACB', 'BID', 'CTG', 'VPB', 'STB', 'SHB', 'HDB', 'LPB']);
const REAL_ESTATE_TICKERS = new Set(['VHM', 'VIC', 'VRE', 'NVL', 'KDH', 'NLG', 'PDR', 'DIG', 'DXG']);
const TECH_TICKERS = new Set(['FPT', 'NVDA', 'AAPL', 'MSFT', 'GOOGL', 'GOOG', 'AMZN', 'META', 'AMD', 'INTC']);
const RETAIL_TICKERS = new Set(['MWG', 'PNJ', 'FRT', 'DGW', 'MSN']);
const MANUFACTURING_TICKERS = new Set(['HPG', 'HSG', 'NKG', 'VNM', 'SAB', 'DGC']);

const IGNORED_ACRONYMS = new Set([
  'BCTC', 'LNST', 'VCSH', 'TSNH', 'KQKD', 'CDKT', 'LCTT', 'EBIT', 'COGS', 'ROA', 'ROE',
  'EPS', 'BVPS', 'CFO', 'FCF', 'CAPEX', 'VND', 'USD', 'EUR', 'JPY', 'NPV', 'IRR', 'DCF',
  'DCA', 'EMI', 'EAR', 'WACC', 'VAS', 'IFRS', 'PDF', 'URL', 'CEO', 'CTO', 'AI', 'VN',
  'FY', 'Q1', 'Q2', 'Q3', 'Q4', 'PE', 'PB', 'DE', 'EY', 'DVT', 'DN', 'CTCP', 'TNHH', 'CP',
]);

function detectDominantUnit(rawText: string, normText: string): FinancialUnit {
  if (/don\s*vi\s*(?:tinh)?\s*[:=]?\s*trieu\s*(?:dong|vnd)/i.test(normText) || /\bdvt\s*[:=]?\s*trieu\b/i.test(normText)) {
    return 'VND_TRIEU';
  }
  if (/don\s*vi\s*(?:tinh)?\s*[:=]?\s*ty\s*(?:dong|vnd)/i.test(normText) || /\bdvt\s*[:=]?\s*ty\b/i.test(normText)) {
    return 'VND_TY';
  }
  if (/\bin\s+billions\b|\busd\s*billion/i.test(normText) || (/\$\s*\d+(?:[.,]\d+)?\s*b\b/i.test(rawText) && !/\bty\b/.test(normText))) {
    return 'USD_B';
  }
  if (/\bin\s+millions\b|\busd\s*million/i.test(normText) || (/\$\s*\d+(?:[.,]\d+)?\s*m\b/i.test(rawText) && !/\bty\b/.test(normText))) {
    return 'USD_M';
  }
  const tyCount = (normText.match(/\b(?:nghin\s*ty|ty|ti)\b/g) || []).length;
  const trieuCount = (normText.match(/\b(?:trieu|tr)\b/g) || []).length;
  if (tyCount === 0 && trieuCount >= 2 && !/\b(?:eps|bvps|thi gia|gia co phieu)\b/.test(normText)) {
    return 'VND_TRIEU';
  }
  return 'VND_TY';
}

function detectSector(normText: string, ticker?: string): FinancialSector {
  if (/\b(ngan hang|banking|bank|tin dung|huy dong von|nim|casa)\b/.test(normText)) return 'banking';
  if (/\b(bat dong san|bds|dia oc|real estate|nha o|du an dat)\b/.test(normText)) return 'real_estate';
  if (/\b(cong nghe|phan mem|software|saas|ban dan|semiconductor|tech)\b/.test(normText)) return 'tech';
  if (/\b(ban le|retail|sieu thi|chuoi cua hang|tieu dung nhanh)\b/.test(normText)) return 'retail';
  if (/\b(san xuat|thep|det may|cong nghiep|nha may|che bien|manufacturing)\b/.test(normText)) return 'manufacturing';

  if (ticker) {
    if (BANKING_TICKERS.has(ticker)) return 'banking';
    if (REAL_ESTATE_TICKERS.has(ticker)) return 'real_estate';
    if (TECH_TICKERS.has(ticker)) return 'tech';
    if (RETAIL_TICKERS.has(ticker)) return 'retail';
    if (MANUFACTURING_TICKERS.has(ticker)) return 'manufacturing';
  }
  return 'general';
}

function detectTicker(rawText: string, normText: string): string | undefined {
  const hasFinanceContext =
    /\b(bctc|bao cao tai chinh|co phieu|ma|chung khoan|doanh thu|lnst|vcsh|eps|bvps|pe|pb|roe|von hoa|phan tich|cua|cong ty|stock|ticker)\b/.test(
      normText
    );
  if (!hasFinanceContext) return undefined;

  // Explicit mention: "mã FPT", "cổ phiếu VCB", "ticker NVDA"
  const explicitMatch = rawText.match(
    /(?:mã|ma|cổ phiếu|co phieu|cp|ticker|stock)\s+([A-Z]{2,5}(?:-B)?)\b/
  );
  if (explicitMatch && !IGNORED_ACRONYMS.has(explicitMatch[1])) {
    return explicitMatch[1];
  }

  // Known VN / US tickers anywhere in uppercase or after "của"
  const tokens = rawText
    .replace(/[?!.,:;()[\]"']/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  for (const tok of tokens) {
    const clean = tok.toUpperCase().replace(/\.VN$/, '');
    if (IGNORED_ACRONYMS.has(clean)) continue;
    if (KNOWN_VN_TICKERS.has(clean) || KNOWN_US_TICKERS.has(clean)) {
      return clean;
    }
  }

  return undefined;
}

function detectPeriod(rawText: string): string | undefined {
  const m = rawText.match(/\b(FY\s*20\d{2}|Q[1-4]\s*[/.-]?\s*20\d{2}|quý\s*[1-4]\s*[/.-]?\s*20\d{2}|năm\s*20\d{2})\b/i);
  return m ? m[1].replace(/\s+/g, ' ').trim() : undefined;
}

function detectCompanyName(rawText: string): string | undefined {
  const m = rawText.match(
    /(?:công ty|cong ty|tập đoàn|tap doan|doanh nghiệp|doanh nghiep)\s+([A-ZĐÀ-Ỹ0-9][^\n,.;:()]{1,36})/i
  );
  if (m && m[1]) {
    const cleaned = m[1].trim();
    if (cleaned.length >= 1 && !/^(này|nay|đó|do|trên|tren)$/i.test(cleaned)) {
      return cleaned;
    }
  }
  return undefined;
}

type StatementNumericField =
  | 'revenue'
  | 'cogs'
  | 'grossProfit'
  | 'operatingProfit'
  | 'interestExpense'
  | 'netIncome'
  | 'totalAssets'
  | 'currentAssets'
  | 'inventory'
  | 'cashAndEquivalents'
  | 'totalLiabilities'
  | 'currentLiabilities'
  | 'totalDebt'
  | 'equity'
  | 'operatingCashFlow'
  | 'capex'
  | 'sharePrice'
  | 'sharesOutstanding'
  | 'marketCap'
  | 'eps'
  | 'bvps';

interface FieldSpec {
  field: StatementNumericField;
  displayLabel: string;
  isPerShare?: boolean;
  isShareCount?: boolean;
  patterns: string[]; // accent-folded lowercase regex fragments (longest/most specific first)
}

const VALUE_CAPTURE =
  '(\\(?\\s*[+-]?\\s*\\$?\\s*\\d[\\d.,]*\\s*\\)?(?:\\s*(?:nghin\\s*ty|ngan\\s*ty|nghin\\s*ti|ngan\\s*ti|ty\\s*dong|ty\\s*vnd|ty|ti|trieu\\s*dong|trieu\\s*vnd|trieu\\s*cp|trieu\\s*co\\s*phieu|trieu|tr|nghin\\s*dong|nghin|ngan|k|dong|vnd|d|billion|bn|b|million|m|usd))?)';

const FIELD_SPECS: FieldSpec[] = [
  // Specific balance sheet items FIRST before generic parents
  {
    field: 'currentAssets',
    displayLabel: 'Tài sản ngắn hạn',
    patterns: ['tai san ngan han', 'tong tai san ngan han', 'tsnh', 'current assets', 'total current assets'],
  },
  {
    field: 'totalAssets',
    displayLabel: 'Tổng tài sản',
    patterns: ['tong cong tai san', 'tong tai san', 'total assets'],
  },
  {
    field: 'inventory',
    displayLabel: 'Hàng tồn kho',
    patterns: ['hang ton kho', 'ton kho', 'inventories', 'inventory'],
  },
  {
    field: 'cashAndEquivalents',
    displayLabel: 'Tiền & TĐT',
    patterns: ['tien va cac khoan tuong duong tien', 'tien va tuong duong tien', 'tien mat', 'cash and cash equivalents', 'cash and equivalents', 'cash'],
  },
  {
    field: 'currentLiabilities',
    displayLabel: 'Nợ ngắn hạn',
    patterns: ['no ngan han', 'tong no ngan han', 'current liabilities', 'total current liabilities'],
  },
  {
    field: 'totalDebt',
    displayLabel: 'Tổng nợ vay',
    patterns: ['tong no vay chiu lai', 'tong no vay', 'no vay tai chinh', 'no vay', 'total debt', 'interest bearing debt'],
  },
  {
    field: 'totalLiabilities',
    displayLabel: 'Tổng nợ phải trả',
    patterns: ['tong no phai tra', 'no phai tra', 'tong no', 'total liabilities'],
  },
  {
    field: 'equity',
    displayLabel: 'Vốn chủ sở hữu',
    patterns: ['von chu so huu', 'tong von chu so huu', 'vcsh', "shareholders' equity", 'shareholders equity', 'stockholders equity', 'total equity', 'equity'],
  },
  // Income statement (specific first)
  {
    field: 'grossProfit',
    displayLabel: 'Lợi nhuận gộp',
    patterns: ['loi nhuan gop', 'ln gop', 'lai gop', 'gross profit'],
  },
  {
    field: 'operatingProfit',
    displayLabel: 'Lợi nhuận hoạt động (EBIT)',
    patterns: [
      'loi nhuan thuan tu hoat dong kinh doanh',
      'loi nhuan tu hoat dong kinh doanh',
      'loi nhuan tu hdkd',
      'ln tu hdkd',
      'loi nhuan hoat dong',
      'operating profit',
      'operating income',
      'ebit',
    ],
  },
  {
    field: 'netIncome',
    displayLabel: 'Lợi nhuận sau thuế',
    patterns: [
      'loi nhuan sau thue thu nhap doanh nghiep',
      'loi nhuan sau thue cua co dong cong ty me',
      'loi nhuan sau thue',
      'lnst',
      'ln rong',
      'loi nhuan rong',
      'net income',
      'net profit',
      'profit after tax',
    ],
  },
  {
    field: 'interestExpense',
    displayLabel: 'Chi phí lãi vay',
    patterns: ['chi phi lai vay', 'lai vay', 'interest expense'],
  },
  {
    field: 'cogs',
    displayLabel: 'Giá vốn hàng bán',
    patterns: ['gia von hang ban', 'gia von', 'cost of goods sold', 'cost of sales', 'cogs'],
  },
  {
    field: 'revenue',
    displayLabel: 'Doanh thu thuần',
    patterns: ['doanh thu thuan ve ban hang va cung cap dich vu', 'doanh thu thuan', 'doanh thu', 'net revenue', 'total revenue', 'revenue', 'net sales'],
  },
  // Cash flow
  {
    field: 'operatingCashFlow',
    displayLabel: 'Dòng tiền hoạt động (CFO)',
    patterns: [
      'luu chuyen tien thuan tu hoat dong kinh doanh',
      'luu chuyen tien tu hdkd',
      'dong tien tu hoat dong kinh doanh',
      'dong tien hoat dong',
      'operating cash flow',
      'cash flow from operating activities',
      'cfo',
    ],
  },
  {
    field: 'capex',
    displayLabel: 'CapEx',
    patterns: ['chi mua sam tai san co dinh', 'chi mua sam tscd', 'chi mua tscd', 'capital expenditures', 'capital expenditure', 'capex'],
  },
  // Market & per-share
  {
    field: 'marketCap',
    displayLabel: 'Vốn hóa',
    patterns: ['von hoa thi truong', 'von hoa', 'market capitalization', 'market cap'],
  },
  {
    field: 'sharePrice',
    displayLabel: 'Thị giá cổ phiếu',
    isPerShare: true,
    patterns: ['thi gia co phieu', 'thi gia', 'gia co phieu', 'gia thi truong', 'share price', 'stock price'],
  },
  {
    field: 'sharesOutstanding',
    displayLabel: 'Số CP lưu hành',
    isShareCount: true,
    patterns: ['so co phieu luu hanh', 'so luong co phieu luu hanh', 'co phieu luu hanh', 'shares outstanding', 'shares'],
  },
  {
    field: 'eps',
    displayLabel: 'EPS',
    isPerShare: true,
    patterns: ['lai co ban tren co phieu', 'earnings per share', 'eps'],
  },
  {
    field: 'bvps',
    displayLabel: 'BVPS',
    isPerShare: true,
    patterns: ['gia tri so sach tren co phieu', 'book value per share', 'bvps'],
  },
];

function extractFieldFromText(
  normText: string,
  spec: FieldSpec,
  dominantUnit: FinancialUnit
): number | undefined {
  const isUsdUnit = dominantUnit === 'USD_M' || dominantUnit === 'USD_B' || dominantUnit === 'USD';
  const targetUnit: FinancialUnit = spec.isPerShare
    ? isUsdUnit
      ? 'USD'
      : 'VND'
    : dominantUnit;

  for (const pat of spec.patterns) {
    // Allow optional label parenthetical e.g. "(LNST)", separator (: = là đạt khoảng ở mức), or VAS table column spacing
    const re = new RegExp(
      `(?:^|[^a-z0-9])${pat}(?:\\s*\\([^)]{1,24}\\))?\\s*(?:[:=]|la|dat|o muc|khoang|bang)?\\s*${VALUE_CAPTURE}(?:\\s+${VALUE_CAPTURE})?`,
      'i'
    );
    const m = normText.match(re);
    if (!m || !m[1]) continue;

    let chosenRaw = m[1].trim();
    const secondRaw = m[2]?.trim();

    // Handle VAS accounting table code column (e.g. "Tổng cộng tài sản   270   25.000")
    // Only skip m[1] if it's a bare 2-3 digit integer without unit/sign AND m[2] looks like a larger formatted number
    if (
      secondRaw &&
      /^\d{2,3}$/.test(chosenRaw) &&
      !normText.slice(m.index || 0, (m.index || 0) + pat.length + 12).includes(':') &&
      !normText.slice(m.index || 0, (m.index || 0) + pat.length + 12).includes('=') &&
      (/\d{1,3}[.,]\d{3}/.test(secondRaw) || /(?:ty|ti|trieu|tr|b|m)\b/i.test(secondRaw))
    ) {
      chosenRaw = secondRaw;
    }

    if (spec.isShareCount) {
      const cleaned = chosenRaw.replace(/\b(?:cp|co\s*phieu)\b/gi, '').trim();
      const rawNum = parseRawNumericToken(cleaned.replace(/\b(?:trieu|tr|ty|ti|million|m|billion|b)\b/gi, '').trim());
      if (rawNum !== null && rawNum > 0) {
        if (/\b(?:ty|ti|billion|b)\b/i.test(cleaned)) {
          return rawNum * 1000; // store as million shares
        }
        return rawNum;
      }
      continue;
    }

    const parsed = parseVietnameseFinancialNumber(chosenRaw, targetUnit);
    if (parsed !== null && Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return undefined;
}

/**
 * Extracts financial statement metrics from Vietnamese/English prose or pasted table snippets.
 */
export function parseFinancialMetricsFromText(text: string): ParsedFinancialTextResult {
  const raw = String(text || '').trim();
  if (!raw) {
    return { input: { sector: 'general', unit: 'VND_TY' }, extractedCount: 0, matchedLabels: [] };
  }

  const norm = normalizeVi(raw);
  const unit = detectDominantUnit(raw, norm);
  const ticker = detectTicker(raw, norm);
  const sector = detectSector(norm, ticker);
  const period = detectPeriod(raw);
  const companyName = detectCompanyName(raw);

  const input: FinancialStatementInput = {
    ticker,
    companyName,
    period,
    sector,
    unit,
  };

  const matchedLabels: string[] = [];
  let extractedCount = 0;

  for (const spec of FIELD_SPECS) {
    const val = extractFieldFromText(norm, spec, unit);
    if (val !== undefined) {
      input[spec.field] = val;
      extractedCount += 1;
      matchedLabels.push(spec.displayLabel);
    }
  }

  return {
    input,
    extractedCount,
    matchedLabels,
  };
}

const FINANCIAL_PAGE_MARKERS = [
  'bang can doi ke toan',
  'bao cao tinh hinh tai chinh',
  'ket qua hoat dong kinh doanh',
  'luu chuyen tien te',
  'balance sheet',
  'income statement',
  'statement of financial position',
  'statement of profit or loss',
  'cash flow statement',
  'tong cong tai san',
  'von chu so huu',
  'doanh thu thuan',
  'loi nhuan sau thue',
];

/**
 * Scans a Day 20 ParsedPdfDocument for VAS/IFRS financial tables and extracts clean statement inputs.
 * Returns null gracefully if the PDF is not a financial statement or has fewer than 3 extractable metrics.
 */
export function extractStatementFromPdfDoc(doc: ParsedPdfDocument | null | undefined): PdfFinancialExtractResult | null {
  if (!doc || !Array.isArray(doc.pages) || doc.pages.length === 0 || doc.isLikelyScanned) {
    return null;
  }

  const scoredPages = doc.pages
    .map((page) => {
      const norm = normalizeVi(page.text || '');
      let hits = 0;
      for (const marker of FINANCIAL_PAGE_MARKERS) {
        if (norm.includes(marker)) hits += 1;
      }
      return { page, hits };
    })
    .filter((item) => item.hits > 0)
    .sort((a, b) => b.hits - a.hits || a.page.pageNumber - b.page.pageNumber);

  if (scoredPages.length === 0) {
    return null;
  }

  const selected = scoredPages.slice(0, 8);
  const combinedText = selected.map((s) => s.page.text).join('\n\n');
  const parsed = parseFinancialMetricsFromText(combinedText);

  if (parsed.extractedCount < 3) {
    return null;
  }

  // Enrich companyName/period from page 1 cover if missing
  if ((!parsed.input.companyName || !parsed.input.period || !parsed.input.ticker) && doc.pages[0]?.text) {
    const p1 = doc.pages[0].text;
    const p1Norm = normalizeVi(p1);
    if (!parsed.input.ticker) parsed.input.ticker = detectTicker(p1, p1Norm);
    if (!parsed.input.period) parsed.input.period = detectPeriod(p1);
    if (!parsed.input.companyName) parsed.input.companyName = detectCompanyName(p1) || doc.fileName.replace(/\.pdf$/i, '');
  }

  return {
    ...parsed,
    sourcePages: selected.map((s) => s.page.pageNumber).sort((a, b) => a - b),
    fileName: doc.fileName,
  };
}

const STOP_OR_CASUAL_REGEX =
  /^(yo|okk?|okie|oki|okela|hi|hello|helo|alo|cook|sybau|cam on|cam on nhieu|thanks|tks|ngu ngon|bye|pp|u|uk|uh|uhm)\b/;

const QUANT_DAY22_KEYWORDS_REGEX =
  /\b(lai kep|ghep lai|compound|gui tiet kiem|dca|tich san|moi thang gop|gop dinh ky|vay|tra gop|emi|du no giam dan|lai phang|flat|npv|irr|dcf|discounted cash flow|quy doi tien te|doi\s+\d+.*\b(usd|eur|jpy|vnd)\b)\b/;

const PURE_CONCEPT_REGEX =
  /\b(la gi|khai niem|dinh nghia|bao nhieu la tot|the nao la tot|giai thich cong thuc|cong thuc tinh|cach tinh|uu nhuoc diem|phan biet)\b/;

/**
 * Intent router & anti-false-positive guard for Day 23 Financial Statement Analyzer.
 * Never steals STOP_SIGNAL, conceptual questions ("ROE là gì?"), or Day 22 Quant Calculator queries.
 */
export function detectFinancialAnalysisIntent(params: {
  userText: string;
  attachedPdfDoc?: ParsedPdfDocument | null;
  hasSessionPdf?: boolean;
}): FinancialIntentDetection {
  const raw = String(params.userText || '').trim();
  const norm = normalizeVi(raw);

  // 1. Short casual / STOP_SIGNAL guard (unless an explicit financial PDF is attached)
  if (!params.attachedPdfDoc && (!norm || norm.length < 6 || (STOP_OR_CASUAL_REGEX.test(norm) && norm.length < 28))) {
    return {
      shouldAnalyze: false,
      source: 'none',
      extractedCount: 0,
      matchedLabels: [],
      reason: 'stop_or_casual',
    };
  }

  const textParsed = parseFinancialMetricsFromText(raw);
  const pdfParsed = params.attachedPdfDoc ? extractStatementFromPdfDoc(params.attachedPdfDoc) : null;

  // 2. Day 22 Quant Calculator exclusion when userText does not provide >= 2 BCTC metrics and no financial PDF
  if (!pdfParsed && textParsed.extractedCount < 2 && QUANT_DAY22_KEYWORDS_REGEX.test(norm)) {
    return {
      shouldAnalyze: false,
      source: 'none',
      extractedCount: textParsed.extractedCount,
      matchedLabels: textParsed.matchedLabels,
      reason: 'quant_day22_reserved',
    };
  }

  // 3. Pure conceptual question guard ("ROE là gì?", "P/E bao nhiêu là tốt?", "giải thích công thức DuPont")
  if (!pdfParsed && textParsed.extractedCount === 0 && PURE_CONCEPT_REGEX.test(norm)) {
    return {
      shouldAnalyze: false,
      source: 'none',
      extractedCount: 0,
      matchedLabels: [],
      reason: 'conceptual_question',
    };
  }

  // Check if user gave EPS/BVPS + ticker (needs live sharePrice from Day 18 marketTickerService)
  const hasPerShareWithTicker = Boolean(
    textParsed.input.ticker &&
      (textParsed.input.eps !== undefined || textParsed.input.bvps !== undefined)
  );

  // 4. Trigger from attached PDF (optionally merged with text overrides)
  if (pdfParsed && pdfParsed.extractedCount >= 3) {
    const merged: FinancialStatementInput = { ...pdfParsed.input };
    for (const [k, v] of Object.entries(textParsed.input)) {
      if (v !== undefined) {
        (merged as Record<string, unknown>)[k] = v;
      }
    }
    const needsLiveSharePrice = Boolean(
      merged.ticker &&
        (merged.eps !== undefined || merged.bvps !== undefined) &&
        merged.sharePrice === undefined &&
        merged.marketCap === undefined
    );
    const mergedLabels = Array.from(new Set([...pdfParsed.matchedLabels, ...textParsed.matchedLabels]));
    return {
      shouldAnalyze: true,
      source: textParsed.extractedCount > 0 ? 'merged' : 'pdf',
      input: merged,
      extractedCount: mergedLabels.length,
      matchedLabels: mergedLabels,
      needsLiveSharePrice,
      ticker: merged.ticker,
      reason: 'pdf_statement_extracted',
    };
  }

  // 5. Trigger from userText (>= 2 metrics OR per-share EPS/BVPS + ticker)
  if (textParsed.extractedCount >= 2 || hasPerShareWithTicker) {
    // Double check: if user asked a Day 22 DCF query with baseFcf & WACC, don't hijack
    if (/\bdcf\b|\bwacc\b|\bnpv\b|\birr\b/.test(norm) && textParsed.extractedCount < 3) {
      return {
        shouldAnalyze: false,
        source: 'none',
        extractedCount: textParsed.extractedCount,
        matchedLabels: textParsed.matchedLabels,
        reason: 'quant_day22_reserved',
      };
    }

    const needsLiveSharePrice = Boolean(
      textParsed.input.ticker &&
        (textParsed.input.eps !== undefined || textParsed.input.bvps !== undefined) &&
        textParsed.input.sharePrice === undefined &&
        textParsed.input.marketCap === undefined
    );

    return {
      shouldAnalyze: true,
      source: 'text',
      input: textParsed.input,
      extractedCount: textParsed.extractedCount,
      matchedLabels: textParsed.matchedLabels,
      needsLiveSharePrice,
      ticker: textParsed.input.ticker,
      reason: hasPerShareWithTicker ? 'per_share_with_ticker' : 'text_metrics_extracted',
    };
  }

  return {
    shouldAnalyze: false,
    source: 'none',
    extractedCount: textParsed.extractedCount,
    matchedLabels: textParsed.matchedLabels,
    reason: 'insufficient_metrics',
  };
}

const FINANCIAL_TAG_DIRECTIVE =
  'Bắt buộc dùng chính xác 100% các con số trong thẻ này (tuyệt đối không tự tính lại sai lệch). Trình bày mạch lạc 1 bong bóng gồm: (1) Bảng Markdown tóm tắt chỉ số, (2) Nhận định 4 trụ cột Định giá – Sinh lời/DuPont – An toàn tài chính – Dòng tiền, (3) Điểm sáng & Rủi ro cốt lõi, (4) Góc nhìn thận trọng gắn với mục tiêu tài chính cá nhân (nếu có).';

/**
 * Packs a FinancialAnalysisResult into a compact [FINANCIAL_ANALYSIS_RESULT: ...] tag strictly <= maxChars (default 1500).
 */
export function buildFinancialAnalysisContextTag(
  result: FinancialAnalysisResult,
  maxChars: number = 1500
): string {
  const safeMax = Math.max(480, maxChars);
  const inp = result.normalizedInput;
  const entityName = [inp.ticker, inp.companyName].filter(Boolean).join(' - ') || 'Doanh nghiệp';
  const periodStr = inp.period ? ` | kỳ=${inp.period}` : '';
  const header = `[FINANCIAL_ANALYSIS_RESULT: DN=${entityName}${periodStr} | ngành=${SECTOR_LABELS[result.sector]} | đvt=${UNIT_LABELS[result.unit]}`;

  const lines: string[] = [];

  // Valuation
  const valParts: string[] = [];
  if (result.valuation.pe !== null) valParts.push(`P/E=${result.valuation.pe}x`);
  else if (result.valuation.notes.includes('NEGATIVE_EARNINGS')) valParts.push('P/E=N/A(lỗ)');
  if (result.valuation.pb !== null) valParts.push(`P/B=${result.valuation.pb}x`);
  else if (result.valuation.notes.includes('NEGATIVE_EQUITY')) valParts.push('P/B=N/A(âm VCSH)');
  if (result.valuation.earningsYieldPct !== null) valParts.push(`EY=${result.valuation.earningsYieldPct}%`);
  if (result.valuation.grahamNumber !== null) valParts.push(`Graham=${result.valuation.grahamNumber}`);
  if (valParts.length > 0) lines.push(`Định giá: ${valParts.join(', ')}`);

  // Profitability
  const profParts: string[] = [];
  if (result.profitability.grossMarginPct !== null) profParts.push(`Biên gộp=${result.profitability.grossMarginPct}%`);
  if (result.profitability.operatingMarginPct !== null) profParts.push(`Biên EBIT=${result.profitability.operatingMarginPct}%`);
  if (result.profitability.netMarginPct !== null) profParts.push(`Biên ròng=${result.profitability.netMarginPct}%`);
  if (result.profitability.roePct !== null) profParts.push(`ROE=${result.profitability.roePct}%`);
  if (result.profitability.roaPct !== null) profParts.push(`ROA=${result.profitability.roaPct}%`);
  if (profParts.length > 0) lines.push(`Sinh lời: ${profParts.join(', ')}`);

  // DuPont
  if (result.profitability.dupont) {
    const d = result.profitability.dupont;
    lines.push(
      `DuPont: NM=${(d.netMargin * 100).toFixed(2)}% × AT=${d.assetTurnover.toFixed(2)}x × EM=${d.equityMultiplier.toFixed(2)}x => ROE=${d.reconstructedRoePct.toFixed(2)}% (Động lực: ${DUPONT_DRIVER_LABELS[d.primaryDriver]})`
    );
  }

  // Leverage & Liquidity
  const levParts: string[] = [];
  if (result.leverage.debtToEquity !== null) levParts.push(`Nợ/VCSH=${result.leverage.debtToEquity}x`);
  if (result.leverage.interestDebtToEquity !== null) levParts.push(`Nợ vay/VCSH=${result.leverage.interestDebtToEquity}x`);
  if (result.leverage.debtToAssetsPct !== null) levParts.push(`Nợ/TTS=${result.leverage.debtToAssetsPct}%`);
  if (result.leverage.currentRatio !== null) levParts.push(`Current=${result.leverage.currentRatio}x`);
  if (result.leverage.quickRatio !== null) levParts.push(`Quick=${result.leverage.quickRatio}x`);
  if (result.leverage.interestCoverage !== null) levParts.push(`EBIT/Lãi vay=${result.leverage.interestCoverage}x`);
  if (levParts.length > 0) lines.push(`An toàn TC: ${levParts.join(', ')}`);

  // Cash quality
  const cfParts: string[] = [];
  if (result.cashQuality.cfoToNetIncome !== null) cfParts.push(`CFO/LNST=${result.cashQuality.cfoToNetIncome}x`);
  if (result.cashQuality.freeCashFlow !== null) {
    cfParts.push(`FCF=${formatStatementAmount(result.cashQuality.freeCashFlow, result.unit)}`);
  }
  if (cfParts.length > 0) lines.push(`Dòng tiền: ${cfParts.join(', ')}`);

  // Health score
  const scoreStr =
    result.healthScore !== null
      ? `${result.healthScore}/100 (${result.rating}, phủ ${result.coveragePct}%)`
      : `${result.rating} (${result.availableMetricCount} chỉ số)`;
  lines.push(`Sức khỏe TC: ${scoreStr}`);

  // Signals grouped compactly
  const dangers = result.signals.filter((s) => s.severity === 'danger').map((s) => `${s.code}:${s.title}`);
  const warnings = result.signals.filter((s) => s.severity === 'warning').map((s) => `${s.code}:${s.title}`);
  const positives = result.signals.filter((s) => s.severity === 'positive').map((s) => `${s.code}:${s.title}`);

  if (dangers.length > 0) lines.push(`Cờ Đỏ: ${dangers.join('; ')}`);
  if (warnings.length > 0) lines.push(`Cảnh báo: ${warnings.join('; ')}`);
  if (positives.length > 0) lines.push(`Cờ Xanh: ${positives.join('; ')}`);

  const footer = `\nChỉ thị: ${FINANCIAL_TAG_DIRECTIVE}]`;
  const body = `\n${lines.join('\n')}`;

  if (header.length + body.length + footer.length <= safeMax) {
    return `${header}${body}${footer}`;
  }

  const maxBodyLen = Math.max(120, safeMax - header.length - footer.length - 4);
  const trimmedBody = `${body.slice(0, maxBodyLen).trim()}...`;
  return `${header}${trimmedBody}${footer}`.slice(0, safeMax);
}
