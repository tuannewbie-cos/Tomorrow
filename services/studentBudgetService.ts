/**
 * TOMORROW V4.21 — SERVICES/STUDENT_BUDGET_SERVICE.TS
 * ĐỘNG CƠ TÀI CHÍNH SINH VIÊN CỤC BỘ (NGÀY 25 — 100% TYPESCRIPT THUẦN, < 2MS, 0 API CALL)
 *
 * Chức năng cốt lõi:
 * 1. Chuẩn hóa số tiền tiếng Việt (45k, 35k5, 1tr2, 1,2tr, 1 củ 2, 150.000đ, 250000 đồng) & loại trừ giờ/ngày/%/số lượng.
 * 2. Phân loại thông minh 7 nhóm chi tiêu sinh viên + Thu nhập/Trợ cấp (hỗ trợ cả có dấu & không dấu).
 * 3. Bộ lọc loại trừ chống xung đột (Priority Anti-Collision) với STOP/PING, Quant Ngày 22, BCTC Ngày 23, Chart Ngày 24, Market Ngày 18, Goals Ngày 11.
 * 4. Phân tích ý định đa hành động: set_limit | log_transactions (đa khoản 1 câu) | query_summary.
 * 5. Tính toán tổng hợp tháng, mức chi an toàn mỗi ngày (dailySafeSpendVnd), cảnh báo nhịp tiêu (safe | pace_fast | warning_80 | exceeded),
 *    gom nhóm danh mục, kết nối mục tiêu financeGoals từ USER_MEMORY_PROFILE_V1, và thẻ ngữ cảnh [STUDENT_BUDGET_CONTEXT: ...] <= 900 ký tự.
 */

import type { FinanceGoal } from '../types/chat';

export type BudgetCategory =
  | 'food'          // Ăn uống
  | 'transport'     // Di chuyển
  | 'study'         // Học tập
  | 'housing'       // Nhà trọ & Hóa đơn
  | 'entertainment' // Giải trí & Xã hội
  | 'health'        // Sức khỏe & Cá nhân
  | 'other_expense' // Chi khác
  | 'income';       // Thu nhập / Trợ cấp

export type ExpenseCategory = Exclude<BudgetCategory, 'income'>;

export interface BudgetTransaction {
  id: string;
  type: 'expense' | 'income';
  amountVnd: number;
  category: BudgetCategory;
  note: string;
  dateStr: string;   // YYYY-MM-DD
  monthKey: string;  // YYYY-MM
  createdAt: number;
}

export interface StudentBudgetState {
  monthlyLimitVnd: number; // Mặc định 3_500_000 (3.5tr/tháng)
  categoryLimitsVnd?: Partial<Record<ExpenseCategory, number>>;
  transactions: BudgetTransaction[]; // Giới hạn tối đa 250 giao dịch gần nhất
  updatedAt: number;
}

export type BudgetAlertLevel = 'safe' | 'pace_fast' | 'warning_80' | 'exceeded';

export interface BudgetCategoryBreakdownItem {
  category: ExpenseCategory;
  label: string;
  amountVnd: number;
  sharePct: number;
  count: number;
  limitVnd?: number;
  overLimit?: boolean;
}

export interface StudentBudgetSummary {
  monthKey: string;
  monthlyLimitVnd: number;
  totalExpenseVnd: number;
  totalIncomeVnd: number;
  netCashflowVnd: number;
  remainingBudgetVnd: number;
  usagePct: number;
  expectedTimeProgressPct: number;
  daysInMonth: number;
  currentDayOfMonth: number;
  remainingDaysInMonth: number;
  dailySafeSpendVnd: number;
  alertLevel: BudgetAlertLevel;
  alertLabel: string;
  transactionCount: number;
  categoryBreakdown: BudgetCategoryBreakdownItem[];
  goalSynergyNote?: string;
}

export type BudgetActionType = 'set_limit' | 'log_transactions' | 'query_summary';

export interface ParsedBudgetAction {
  action: BudgetActionType;
  transactions: BudgetTransaction[];
  monthlyLimitVnd?: number;
  categoryLimit?: {
    category: ExpenseCategory;
    amountVnd: number;
  };
  monthKey: string;
  rawText: string;
}

export interface StudentBudgetMessagePayload {
  action: BudgetActionType;
  monthKey: string;
  newlyLogged: BudgetTransaction[];
  updatedLimitVnd?: number;
  updatedCategoryLimit?: {
    category: ExpenseCategory;
    amountVnd: number;
  };
  summary: StudentBudgetSummary;
  undone?: boolean;
}

export const DEFAULT_MONTHLY_LIMIT_VND = 3_500_000;
export const MAX_BUDGET_TRANSACTIONS = 250;

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'food',
  'transport',
  'study',
  'housing',
  'entertainment',
  'health',
  'other_expense',
];

export const VALID_BUDGET_CATEGORIES: ReadonlySet<BudgetCategory> = new Set<BudgetCategory>([
  'food',
  'transport',
  'study',
  'housing',
  'entertainment',
  'health',
  'other_expense',
  'income',
]);

export const BUDGET_CATEGORY_LABELS: Record<BudgetCategory, string> = {
  food: 'Ăn uống',
  transport: 'Di chuyển',
  study: 'Học tập',
  housing: 'Nhà trọ & Hóa đơn',
  entertainment: 'Giải trí & Xã hội',
  health: 'Sức khỏe & Cá nhân',
  other_expense: 'Chi khác',
  income: 'Thu nhập / Trợ cấp',
};

export const BUDGET_CATEGORY_SHORT_LABELS: Record<BudgetCategory, string> = {
  food: 'Ăn uống',
  transport: 'Di chuyển',
  study: 'Học tập',
  housing: 'Nhà trọ',
  entertainment: 'Giải trí',
  health: 'Sức khỏe',
  other_expense: 'Chi khác',
  income: 'Thu nhập',
};

export const BUDGET_ALERT_LABELS: Record<BudgetAlertLevel, string> = {
  safe: 'Ổn định',
  pace_fast: 'Tiêu nhanh',
  warning_80: 'Sắp chạm trần',
  exceeded: 'Vượt ngân sách',
};

// ==================== TIỆN ÍCH CHUẨN HÓA & ĐỊNH DẠNG ====================

export function stripVietnameseDiacritics(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function getDateKeys(nowDate: Date = new Date()): { dateStr: string; monthKey: string } {
  const year = nowDate.getFullYear();
  const month = String(nowDate.getMonth() + 1).padStart(2, '0');
  const day = String(nowDate.getDate()).padStart(2, '0');
  return {
    dateStr: `${year}-${month}-${day}`,
    monthKey: `${year}-${month}`,
  };
}

export function formatVnd(amountVnd: number, compact: boolean = false): string {
  const safe = Number.isFinite(amountVnd) ? Math.round(amountVnd) : 0;
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);

  if (compact) {
    if (abs >= 1_000_000) {
      const m = abs / 1_000_000;
      const formatted = Number.isInteger(m) ? String(m) : m.toFixed(1).replace(/\.0$/, '').replace('.', ',');
      return `${sign}${formatted}tr`;
    }
    if (abs >= 1_000) {
      const k = Math.round(abs / 1_000);
      return `${sign}${k}k`;
    }
    return `${sign}${abs}đ`;
  }

  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${formatted}đ`;
}

export function createDefaultBudgetState(nowMs: number = Date.now()): StudentBudgetState {
  return {
    monthlyLimitVnd: DEFAULT_MONTHLY_LIMIT_VND,
    transactions: [],
    updatedAt: nowMs,
  };
}

/**
 * Chuẩn hóa & bảo toàn StudentBudgetState an toàn cho USER_MEMORY_PROFILE_V1 (migrateAndNormalizeVault)
 */
export function normalizeStudentBudgetState(raw: unknown): StudentBudgetState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const src = raw as Record<string, unknown>;

  const rawLimit = Number(src.monthlyLimitVnd);
  const monthlyLimitVnd =
    Number.isFinite(rawLimit) && rawLimit >= 50_000 && rawLimit <= 1_000_000_000
      ? Math.round(rawLimit)
      : DEFAULT_MONTHLY_LIMIT_VND;

  let categoryLimitsVnd: Partial<Record<ExpenseCategory, number>> | undefined;
  if (src.categoryLimitsVnd && typeof src.categoryLimitsVnd === 'object') {
    const cleaned: Partial<Record<ExpenseCategory, number>> = {};
    for (const cat of EXPENSE_CATEGORIES) {
      const val = Number((src.categoryLimitsVnd as Record<string, unknown>)[cat]);
      if (Number.isFinite(val) && val >= 10_000 && val <= 1_000_000_000) {
        cleaned[cat] = Math.round(val);
      }
    }
    if (Object.keys(cleaned).length > 0) {
      categoryLimitsVnd = cleaned;
    }
  }

  const rawTxList = Array.isArray(src.transactions) ? src.transactions : [];
  const validTxs: BudgetTransaction[] = [];
  const seenIds = new Set<string>();

  for (const item of rawTxList) {
    if (!item || typeof item !== 'object') continue;
    const tx = item as Record<string, unknown>;
    const amountVnd = Number(tx.amountVnd);
    if (!Number.isFinite(amountVnd) || amountVnd <= 0 || amountVnd > 5_000_000_000) continue;

    const txType = tx.type === 'income' ? 'income' : 'expense';
    const rawCat = String(tx.category || (txType === 'income' ? 'income' : 'other_expense')) as BudgetCategory;
    const category: BudgetCategory =
      txType === 'income'
        ? 'income'
        : VALID_BUDGET_CATEGORIES.has(rawCat) && rawCat !== 'income'
        ? rawCat
        : 'other_expense';

    const createdAt =
      typeof tx.createdAt === 'number' && Number.isFinite(tx.createdAt) ? tx.createdAt : Date.now();
    const fallbackDate = getDateKeys(new Date(createdAt));
    const dateStr =
      typeof tx.dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(tx.dateStr)
        ? tx.dateStr
        : fallbackDate.dateStr;
    const monthKey =
      typeof tx.monthKey === 'string' && /^\d{4}-\d{2}$/.test(tx.monthKey)
        ? tx.monthKey
        : dateStr.slice(0, 7);

    const id =
      typeof tx.id === 'string' && tx.id.trim()
        ? tx.id.trim()
        : `tx_${createdAt}_${Math.random().toString(36).slice(2, 6)}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const note =
      typeof tx.note === 'string' && tx.note.trim()
        ? tx.note.trim().slice(0, 80)
        : BUDGET_CATEGORY_LABELS[category];

    validTxs.push({
      id,
      type: txType,
      amountVnd: Math.round(amountVnd),
      category,
      note,
      dateStr,
      monthKey,
      createdAt,
    });
  }

  // Sắp xếp mới nhất lên đầu và khóa trần 250 giao dịch gần nhất
  validTxs.sort((a, b) => b.createdAt - a.createdAt);
  const cappedTxs = validTxs.slice(0, MAX_BUDGET_TRANSACTIONS);

  const updatedAt =
    typeof src.updatedAt === 'number' && Number.isFinite(src.updatedAt) ? src.updatedAt : Date.now();

  return {
    monthlyLimitVnd,
    ...(categoryLimitsVnd ? { categoryLimitsVnd } : {}),
    transactions: cappedTxs,
    updatedAt,
  };
}

// ==================== 1. BỘ CHUẨN HÓA SỐ TIỀN TIẾNG VIỆT ====================

function maskNonMoneyTokens(text: string): string {
  return (
    text
      // Giờ giấc: 7h30, 12h, 8g15, 20:30
      .replace(/\b\d{1,2}\s*[hHgG:]\s*\d{1,2}\b/g, ' ')
      .replace(/\b\d{1,2}\s*[hHgG]\b/g, ' ')
      // Ngày tháng: 25/12, 25/12/2026, 25-12
      .replace(/\b\d{1,2}\s*[/-]\s*\d{1,2}(?:\s*[/-]\s*\d{2,4})?\b/g, ' ')
      // Phần trăm: 10%, 8.5%
      .replace(/\b\d+(?:[.,]\d+)?\s*%/g, ' ')
      // Mạng di động 3G/4G/5G
      .replace(/\b[345]g\b/gi, ' ')
      // Số thứ tự ngày / tháng / năm
      .replace(/\b(?:ngay|ngày|thang|tháng|nam|năm|tuan|tuần)\s*\d{1,4}\b/gi, ' ')
      // Số lượng vật thể tách biệt (2 ly, 3 cốc, 1 tô, 2 lít, 5 km...)
      .replace(
        /\b\d+(?:[.,]\d+)?\s*(?:ly|cốc|coc|tô|to|bát|bat|phần|phan|suất|suat|cái|cai|chiếc|chiec|quyển|quyen|cuốn|cuon|chai|lon|hộp|hop|gói|goi|lít|lit|kg|gram|km|người|nguoi|món|mon|bộ|bo|đôi|doi|giờ|gio|phút|phut|ngày|ngay|tháng|thang|năm|nam|tuần|tuan|lần|lan)\b/gi,
        ' '
      )
  );
}

function parseCompoundFraction(fracDigits: string): number {
  // 1tr2 -> 0.2, 1tr25 -> 0.25, 1tr200 -> 0.2, 35k5 -> 0.5, 35k500 -> 0.5
  const cleaned = fracDigits.trim();
  if (!cleaned) return 0;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return num / Math.pow(10, cleaned.length);
}

interface AmountMatchInfo {
  amountVnd: number;
  rawMatch: string;
  startIndex: number;
  endIndex: number;
}

function findMoneyMatches(rawText: string): AmountMatchInfo[] {
  if (!rawText || typeof rawText !== 'string') return [];
  const masked = maskNonMoneyTokens(rawText);
  const matches: AmountMatchInfo[] = [];

  // Giữ dấu vị trí đã khớp để không bắt trùng
  const occupied: Array<[number, number]> = [];
  const isOverlapping = (start: number, end: number) =>
    occupied.some(([s, e]) => start < e && end > s);

  const pushMatch = (start: number, end: number, rawMatch: string, amountVnd: number) => {
    if (!Number.isFinite(amountVnd) || amountVnd < 500 || amountVnd > 5_000_000_000) return;
    if (isOverlapping(start, end)) return;
    occupied.push([start, end]);
    matches.push({
      amountVnd: Math.round(amountVnd),
      rawMatch,
      startIndex: start,
      endIndex: end,
    });
  };

  // Pattern 1: Hợp nhất triệu + lẻ (1tr2, 1tr25, 1tr200k, 1 triệu 2, 1 củ 5)
  const reMillionCompound =
    /(?:^|[^\dA-Za-zÀ-ỹ])(\d{1,3})\s*(?:triệu|trieu|tr|củ|cu)\s*(\d{1,3})\s*(?:k|nghìn|nghin|ngàn|ngan)?(?=$|[^\dA-Za-zÀ-ỹ])/gi;
  for (const m of masked.matchAll(reMillionCompound)) {
    const full = m[0];
    const leadOffset = full.search(/\d/);
    const start = (m.index ?? 0) + Math.max(0, leadOffset);
    const rawPiece = full.slice(Math.max(0, leadOffset));
    const whole = Number(m[1]);
    const frac = parseCompoundFraction(m[2]);
    pushMatch(start, start + rawPiece.length, rawPiece, (whole + frac) * 1_000_000);
  }

  // Pattern 2: Triệu thập phân hoặc nguyên (1,2tr, 1.2 triệu, 2tr, 3.5 triệu, 2 củ)
  const reMillion =
    /(?:^|[^\dA-Za-zÀ-ỹ])(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:triệu|trieu|tr|củ|cu)(?=$|[^\dA-Za-zÀ-ỹ])/gi;
  for (const m of masked.matchAll(reMillion)) {
    const full = m[0];
    const leadOffset = full.search(/\d/);
    const start = (m.index ?? 0) + Math.max(0, leadOffset);
    const rawPiece = full.slice(Math.max(0, leadOffset));
    const val = Number(m[1].replace(',', '.'));
    pushMatch(start, start + rawPiece.length, rawPiece, val * 1_000_000);
  }

  // Pattern 3: Hợp nhất nghìn + lẻ (35k5, 35k500, 12 nghìn 5)
  const reThousandCompound =
    /(?:^|[^\dA-Za-zÀ-ỹ])(\d{1,5})\s*(?:k|nghìn|nghin|ngàn|ngan)\s*(\d{1,3})(?=$|[^\dA-Za-zÀ-ỹ])/gi;
  for (const m of masked.matchAll(reThousandCompound)) {
    const full = m[0];
    const leadOffset = full.search(/\d/);
    const start = (m.index ?? 0) + Math.max(0, leadOffset);
    const rawPiece = full.slice(Math.max(0, leadOffset));
    const whole = Number(m[1]);
    const frac = parseCompoundFraction(m[2]);
    pushMatch(start, start + rawPiece.length, rawPiece, (whole + frac) * 1_000);
  }

  // Pattern 4: Nghìn thập phân hoặc nguyên (45k, 45K, 45 nghìn, 45 ngàn, 1.500k, 45,5k)
  const reThousand =
    /(?:^|[^\dA-Za-zÀ-ỹ])(\d{1,3}(?:[.,]\d{3})+|\d{1,6}(?:[.,]\d{1,2})?)\s*(?:k|nghìn|nghin|ngàn|ngan)(?=$|[^\dA-Za-zÀ-ỹ])/gi;
  for (const m of masked.matchAll(reThousand)) {
    const full = m[0];
    const leadOffset = full.search(/\d/);
    const start = (m.index ?? 0) + Math.max(0, leadOffset);
    const rawPiece = full.slice(Math.max(0, leadOffset));
    const numStr = m[1];
    let val: number;
    if (/^\d{1,3}(?:[.,]\d{3})+$/.test(numStr)) {
      val = Number(numStr.replace(/[.,]/g, ''));
    } else {
      val = Number(numStr.replace(',', '.'));
    }
    pushMatch(start, start + rawPiece.length, rawPiece, val * 1_000);
  }

  // Pattern 5: Đơn vị tiền tệ tường minh (150.000đ, 150,000 vnd, 250000 đồng, 45.000d)
  const reVnd =
    /(?:^|[^\dA-Za-zÀ-ỹ])(\d{1,3}(?:[.,]\d{3})+|\d{4,10})\s*(?:vnđ|vnd|đồng|dong|đ|d)(?=$|[^\dA-Za-zÀ-ỹ])/gi;
  for (const m of masked.matchAll(reVnd)) {
    const full = m[0];
    const leadOffset = full.search(/\d/);
    const start = (m.index ?? 0) + Math.max(0, leadOffset);
    const rawPiece = full.slice(Math.max(0, leadOffset));
    const val = Number(m[1].replace(/[.,]/g, ''));
    pushMatch(start, start + rawPiece.length, rawPiece, val);
  }

  // Pattern 6: Số định dạng hàng nghìn không kèm đơn vị (150.000, 3,500,000)
  const reFormattedBare = /(?:^|[^\dA-Za-zÀ-ỹ])(\d{1,3}(?:[.,]\d{3})+)(?=$|[^\dA-Za-zÀ-ỹ])/g;
  for (const m of masked.matchAll(reFormattedBare)) {
    const full = m[0];
    const leadOffset = full.search(/\d/);
    const start = (m.index ?? 0) + Math.max(0, leadOffset);
    const rawPiece = full.slice(Math.max(0, leadOffset));
    const val = Number(m[1].replace(/[.,]/g, ''));
    pushMatch(start, start + rawPiece.length, rawPiece, val);
  }

  // Pattern 7: Số nguyên trần >= 5.000 (tránh nhầm năm 2024..2099)
  const rePlainBare = /(?:^|[^\dA-Za-zÀ-ỹ])(\d{4,10})(?=$|[^\dA-Za-zÀ-ỹ])/g;
  for (const m of masked.matchAll(rePlainBare)) {
    const full = m[0];
    const leadOffset = full.search(/\d/);
    const start = (m.index ?? 0) + Math.max(0, leadOffset);
    const rawPiece = full.slice(Math.max(0, leadOffset));
    const val = Number(m[1]);
    if (val >= 5_000) {
      pushMatch(start, start + rawPiece.length, rawPiece, val);
    }
  }

  matches.sort((a, b) => a.startIndex - b.startIndex);
  return matches;
}

/**
 * Chuẩn hóa số tiền tiếng Việt từ một đoạn văn bản -> số nguyên VND hoặc null
 */
export function parseVietnameseVndAmount(rawText: string): number | null {
  const matches = findMoneyMatches(rawText);
  if (matches.length === 0) return null;
  return matches[0].amountVnd;
}

// ==================== 2. BỘ PHÂN LOẠI DANH MỤC THÔNG MINH ====================

const INCOME_KEYWORDS = [
  'nhan tro cap',
  'tro cap',
  'bo me gui',
  'ba me gui',
  'bo me cho',
  'ba me cho',
  'me gui',
  'bo gui',
  'ba gui',
  'luong part-time',
  'luong part time',
  'luong lam them',
  'luong thang',
  'nhan luong',
  'lanh luong',
  'tien luong',
  'hoc bong',
  'hoan tien',
  'cashback',
  'thu nhap',
  'nhan duoc',
  'duoc cho',
  'duoc thuong',
  'tien thuong',
  'ban do cu',
  'thu ve',
  'cong them thu',
];

const HOUSING_STRONG_KEYWORDS = [
  'tien nha',
  'tien tro',
  'thue tro',
  'phong tro',
  'nha tro',
  'tien dien',
  'tien nuoc',
  'dien nuoc',
  'dong dien',
  'dong nuoc',
  'hoa don dien',
  'hoa don nuoc',
  'wifi',
  'internet',
  '4g',
  '5g',
  'nap the',
  'nap dien thoai',
  'cuoc dien thoai',
  'giat say',
  'tien giat',
  'tien rac',
  'phi dich vu',
  'tro ',
  ' tro',
  'dien ',
];

const FOOD_DELIVERY_KEYWORDS = ['grabfood', 'shopeefood', 'befood', 'baemin', 'loship'];

const TRANSPORT_KEYWORDS = [
  'do xang',
  'xang',
  'grab',
  'xanh sm',
  'taxi',
  'xe buyt',
  'xe bus',
  'bus',
  've xe',
  'gui xe',
  'giu xe',
  'rua xe',
  'sua xe',
  'thay nhot',
  'va xe',
  'bai xe',
  'di xe',
  'be bike',
  'be car',
  'dat be',
  'di be',
  'book be',
];

const STUDY_KEYWORDS = [
  'sach',
  'giao trinh',
  'photo',
  'in an',
  'in tai lieu',
  'vo ',
  'quyen vo',
  'but ',
  'cay but',
  'khoa hoc',
  'hoc phi',
  'le phi thi',
  'dong tien thi',
  'toeic',
  'ielts',
  'linh kien hoc',
  'tai lieu',
  'udemy',
  'coursera',
  'hoc them',
  'de cuong',
  'dung cu hoc',
  'hoc tap',
];

const HEALTH_KEYWORDS = [
  'thuoc',
  'kham',
  'benh vien',
  'nha khoa',
  'cat toc',
  'goi dau',
  'gym',
  'the thao',
  'cau long',
  'da bong',
  'sua rua mat',
  'kem chong nang',
  'skincare',
  'dau goi',
  'sua tam',
  'kem danh rang',
  'ban chai',
  'suc khoe',
  'ca nhan',
];

const ENTERTAINMENT_KEYWORDS = [
  'xem phim',
  'phim',
  'cgv',
  'lotte',
  'beta cinema',
  'di choi',
  'quan net',
  'choi net',
  'ra net',
  'game',
  'nap game',
  'qua sinh nhat',
  'mua qua',
  'qua tang',
  'sinh nhat',
  'netflix',
  'spotify',
  'youtube premium',
  'karaoke',
  'bida',
  'bi-a',
  'giai tri',
  'di nhau',
  'nhau',
  'concert',
];

const FOOD_KEYWORDS = [
  'an uong',
  'an sang',
  'an trua',
  'an toi',
  'an vat',
  'do an',
  'uong',
  'com',
  'pho',
  'bun',
  'mi ',
  'mi tom',
  'mi cay',
  'mien',
  'hu tieu',
  'xoi',
  'chao',
  'banh mi',
  'banh ',
  'tra sua',
  'ca phe',
  'cafe',
  'coffee',
  'highland',
  'mixue',
  'phuc long',
  'katinat',
  'nuoc',
  'sinh to',
  'lau',
  'nuong',
  'ga ran',
  'pizza',
  'burger',
  'sushi',
  'tap hoa',
  'sieu thi',
  'winmart',
  'circle k',
  'gs25',
  'ministop',
  'familymart',
  'bach hoa xanh',
  'tra da',
  'tra chanh',
  'sua ',
  'trai cay',
  'hoa qua',
  'di cho',
  'an ',
];

function includesKeyword(normalizedText: string, keywords: string[]): boolean {
  const padded = ` ${normalizedText} `;
  return keywords.some((kw) => {
    if (kw.includes(' ')) {
      return padded.includes(kw);
    }
    const re = new RegExp(`(?:^|[^a-z0-9])${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^a-z0-9])`, 'i');
    return re.test(normalizedText);
  });
}

export function isIncomeClause(clause: string): boolean {
  const norm = stripVietnameseDiacritics(clause).toLowerCase().replace(/\s+/g, ' ').trim();
  if (!norm) return false;
  if (includesKeyword(norm, INCOME_KEYWORDS)) return true;
  if (/\b(?:luong|tro cap|hoc bong|thu nhap|hoan tien)\b/i.test(norm)) return true;
  return false;
}

export function classifyBudgetCategory(clause: string, isIncome?: boolean): BudgetCategory {
  if (isIncome === true) return 'income';
  const norm = stripVietnameseDiacritics(clause).toLowerCase().replace(/\s+/g, ' ').trim();
  if (!norm) return 'other_expense';

  if (isIncome === undefined && isIncomeClause(norm)) {
    return 'income';
  }

  // Giao đồ ăn (GrabFood / ShopeeFood / BeFood) luôn xếp vào food trước transport
  if (includesKeyword(norm, FOOD_DELIVERY_KEYWORDS)) return 'food';

  // Kiểm tra nhà trọ / hóa đơn điện nước trước food để "tiền nước" không rơi vào "uống nước"
  if (includesKeyword(norm, HOUSING_STRONG_KEYWORDS) || /\b(?:tro|dien|wifi|internet|4g|5g)\b/i.test(norm)) {
    return 'housing';
  }
  if (includesKeyword(norm, TRANSPORT_KEYWORDS)) return 'transport';
  if (includesKeyword(norm, STUDY_KEYWORDS) || /\b(?:thi|vo|but)\b/i.test(norm)) return 'study';
  if (includesKeyword(norm, HEALTH_KEYWORDS)) return 'health';
  if (includesKeyword(norm, ENTERTAINMENT_KEYWORDS) || /\b(?:net|qua)\b/i.test(norm)) return 'entertainment';
  if (includesKeyword(norm, FOOD_KEYWORDS) || /\b(?:an|uong|com|pho|bun|mi|banh|sua)\b/i.test(norm)) {
    return 'food';
  }

  return 'other_expense';
}

// ==================== 3. BỘ LỌC LOẠI TRỪ & NHẬN DIỆN Ý ĐỊNH ====================

function shouldExcludeFromStudentBudget(userText: string): boolean {
  const trimmed = (userText || '').trim();
  if (trimmed.length < 3) return true;

  // Chặn URL (Deep URL Reader Ngày 20)
  if (/https?:\/\/\S+/i.test(trimmed)) return true;

  const lower = trimmed.toLowerCase();
  const norm = stripVietnameseDiacritics(lower).replace(/\s+/g, ' ').trim();

  // 1. Chặn STOP_SIGNAL / PING
  if (
    /^(ok+|oki+|okie|okela|uk|u|uh|uhm|um|umk|yo|hi+|helo|hello+|alo|e|oi|hu|bye|pp|g9|tks|thanks|cam on|sybau|test|testing)[\s.!?,~]*$/i.test(
      norm
    )
  ) {
    return true;
  }

  // 2. Chặn hỏi kiến thức / lập trình / tư vấn chung không phải ghi thu-chi hay kiểm tra ngân sách cá nhân
  if (
    /\b(la gi|khai niem|dinh nghia|cach tiet kiem|nen dau tu gi|quy tac 50\/30\/20|viet code|typescript|javascript|react native|python|debug|loi api|refactor)\b/i.test(
      norm
    )
  ) {
    return true;
  }

  // 3. Chặn Quant Calculator Engine (Ngày 22)
  if (
    /\b(lai kep|npv|irr|dcf|wacc|dca|lai suat|ky han|tra gop|emi|du no giam dan|lai phang|ghep lai|ti le chiet khau|chiet khau dong tien)\b/i.test(
      norm
    ) ||
    (/\b(moi thang gop|dau tu dinh ky|gui tiet kiem|vay)\b/i.test(norm) &&
      (/\d+\s*%/.test(norm) || /\b(lai|nam)\b/i.test(norm)))
  ) {
    return true;
  }

  // 4. Chặn Financial Statement Analyzer (Ngày 23)
  if (
    /\b(doanh thu|lnst|loi nhuan sau thue|vcsh|von chu so huu|bctc|bao cao tai chinh|dupont|roe|roa|eps|bvps|ebit|ebitda|cfo|fcf|tong tai san|no phai tra|bang can doi)\b/i.test(
      norm
    ) ||
    /\bp\/e\b|\bp\/b\b/i.test(norm)
  ) {
    return true;
  }

  // 5. Chặn Interactive Chart Cards (Ngày 24)
  if (
    /\b(ve bieu do|bieu do|do thi|chart|rsi|ma20|ma50|ema|macd|phan tich ky thuat|ohlcv)\b/i.test(norm)
  ) {
    return true;
  }

  // 6. Chặn Live Market Ticker (Ngày 18) & Morning Briefing (Ngày 21)
  if (
    /\b(gia vang|sjc|btc|bitcoin|eth|ethereum|co phieu|vn-index|vnindex|vn30|nasdaq|chung khoan|ty gia|forex|bao cao sang|morning briefing|diem tin dau ngay|tom tat dau ngay)\b/i.test(
      norm
    )
  ) {
    return true;
  }

  // 7. Chặn đặt mục tiêu tiết kiệm dài hạn (Ngày 11) nếu KHÔNG có hành vi thu/chi hay đặt hạn mức ngân sách tháng
  const isSavingsGoalPhrase =
    /\b(muc tieu|muon|du dinh|ke hoach|dat muc tieu)\b/i.test(norm) &&
    /\b(tiet kiem|de danh|tich luy|quy du phong)\b/i.test(norm);
  const hasMonthlyLimitWord = /\b(ngan sach|han muc|gioi han chi|dinh muc)\b/i.test(norm);
  const hasExplicitTxVerb = /\b(vua chi|vua tieu|vua mua|vua an|nhan tro cap|nhan luong|vua nhan)\b/i.test(norm);
  if (isSavingsGoalPhrase && !hasMonthlyLimitWord && !hasExplicitTxVerb) {
    return true;
  }

  return false;
}

function detectCategoryLimitTarget(normText: string): ExpenseCategory | undefined {
  if (/\b(an uong|do an|com|cafe|tra sua)\b/i.test(normText)) return 'food';
  if (/\b(di chuyen|xang|grab|xe)\b/i.test(normText)) return 'transport';
  if (/\b(hoc tap|sach|tai lieu|hoc phi)\b/i.test(normText)) return 'study';
  if (/\b(nha tro|tien nha|dien nuoc|hoa don)\b/i.test(normText)) return 'housing';
  if (/\b(giai tri|di choi|phim|game)\b/i.test(normText)) return 'entertainment';
  if (/\b(suc khoe|ca nhan|gym|thuoc)\b/i.test(normText)) return 'health';
  return undefined;
}

function isSetLimitIntent(normText: string): boolean {
  const hasLimitNoun = /\b(ngan sach|han muc|gioi han|budget|muc chi|dinh muc)\b/i.test(normText);
  if (!hasLimitNoun) return false;
  const hasSetterCue =
    /\b(dat|chinh|cap nhat|set|doi|tao|sua|giu|khoa|chi toi da|toi da|thang nay|thang|an uong|di chuyen|hoc tap|nha tro|giai tri|suc khoe)\b/i.test(
      normText
    ) || /^(ngan sach|han muc|gioi han|budget)\b/i.test(normText);
  const isQuery = /\b(bao nhieu|the nao|ra sao|sao roi|con lai|kiem tra|xem|tong ket)\b/i.test(normText);
  return hasSetterCue && !isQuery;
}

function isQuerySummaryIntent(normText: string): boolean {
  if (
    /\b(thang nay|hom nay|tuan nay)\b.*\b(tieu|chi|het|ton|con)\b.*\b(bao nhieu|may|the nao|ra sao)\b/i.test(
      normText
    )
  ) {
    return true;
  }
  if (
    /\b(kiem tra|xem|bao cao|tong ket|tong hop|thong ke|tinh hinh|so|nhat ky|check|review)\b.*\b(ngan sach|chi tieu|thu chi|tai chinh sinh vien|budget)\b/i.test(
      normText
    )
  ) {
    return true;
  }
  if (
    /\b(chi tieu|ngan sach|thu chi|budget)\b.*\b(thang nay|hom nay|the nao|sao roi|ra sao|con lai|con bao nhieu|sinh vien)\b/i.test(
      normText
    )
  ) {
    return true;
  }
  if (/\b(con bao nhieu|tieu bao nhieu|chi bao nhieu)\b.*\b(ngan sach|tien|han muc|thang nay|hom nay)\b/i.test(normText)) {
    return true;
  }
  if (/^(tong chi tieu|tong ket chi tieu|ngan sach sinh vien|so chi tieu|budget tracker|tinh hinh chi tieu)\b/i.test(normText)) {
    return true;
  }
  return false;
}

function hasTransactionVerbOrContext(normClause: string, category: BudgetCategory): boolean {
  if (category !== 'other_expense') return true;
  return /\b(chi|tieu|mua|an|uong|tra|dong|do|nap|book|dat|goi|het|ton|mat|thanh toan|chuyen khoan|ck|nhan|luong|tro cap|hoc bong|hoan tien|thu nhap|ghi|log|note|vua|moi|hom nay|sang|trua|chieu|toi)\b/i.test(
    normClause
  );
}

function splitIntoTransactionClauses(userText: string): string[] {
  // Tách bằng dấu phẩy không nằm giữa chữ số (tránh cắt 1,2tr hay 150,000), chấm phẩy, xuống dòng hoặc liên từ
  const primaryParts = userText
    .split(/(?<!\d),(?!\d)|;|\n|\s+(?:và|va|với|voi|rồi|roi|xong|thêm|them)\s+|\s+\+\s+/i)
    .map((p) => p.trim())
    .filter(Boolean);

  const result: string[] = [];
  for (const part of primaryParts) {
    const moneyHits = findMoneyMatches(part);
    if (moneyHits.length <= 1) {
      result.push(part);
      continue;
    }
    // Nếu một mệnh đề không có dấu phẩy nhưng chứa nhiều khoản tiền (VD: "sáng phở 35k trưa cơm 30k")
    let cursor = 0;
    for (const hit of moneyHits) {
      const slice = part.slice(cursor, hit.endIndex).trim();
      if (slice) result.push(slice);
      cursor = hit.endIndex;
    }
    const tail = part.slice(cursor).trim();
    if (tail && result.length > 0 && findMoneyMatches(tail).length === 0) {
      result[result.length - 1] = `${result[result.length - 1]} ${tail}`.trim();
    }
  }

  return result;
}

function buildCleanTransactionNote(clause: string, amountMatch: AmountMatchInfo, category: BudgetCategory): string {
  const withoutAmount =
    clause.slice(0, amountMatch.startIndex) + ' ' + clause.slice(amountMatch.endIndex);

  const cleaned = withoutAmount
    .replace(
      /^(?:hôm nay|hom nay|hồi sáng|hoi sang|sáng nay|sang nay|trưa nay|trua nay|chiều nay|chieu nay|tối nay|toi nay|vừa mới|vua moi|vừa|vua|mới|moi|mình|minh|tôi|toi|t|em|anh|ghi giúp mình|ghi giup minh|ghi giúp|ghi giup|ghi vào sổ|ghi vao so|ghi lại|ghi lai|ghi|log|note|đã|da)\s+/gi,
      ''
    )
    .replace(/^(?:chi|tiêu|tieu|hết|het|tốn|ton|mất|mat)\s+/i, '')
    .replace(/\b(?:hết|het|tốn|ton|mất|mat|giá|gia|khoảng|khoang|tầm|tam|tổng|tong)\s*$/i, '')
    .replace(/^[-–—:.,\s]+|[-–—:.,\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length >= 2) {
    const capitalized = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    return capitalized.slice(0, 64);
  }
  return BUDGET_CATEGORY_LABELS[category];
}

/**
 * Phân tích ý định & bóc tách đa giao dịch từ tin nhắn người dùng (100% cục bộ, < 2ms)
 */
export function detectAndParseStudentBudget(
  userText: string,
  nowDate: Date = new Date()
): ParsedBudgetAction | null {
  if (!userText || typeof userText !== 'string') return null;
  if (shouldExcludeFromStudentBudget(userText)) return null;

  const trimmed = userText.trim();
  const norm = stripVietnameseDiacritics(trimmed).toLowerCase().replace(/\s+/g, ' ').trim();
  const { dateStr, monthKey } = getDateKeys(nowDate);

  // 1. Nhóm hành động đặt hạn mức (set_limit)
  if (isSetLimitIntent(norm)) {
    const amountVnd = parseVietnameseVndAmount(trimmed);
    if (amountVnd && amountVnd >= 50_000) {
      const catTarget = detectCategoryLimitTarget(norm);
      if (catTarget && !/\b(thang nay|ca thang|tong ngan sach|ngan sach thang)\b/i.test(norm)) {
        return {
          action: 'set_limit',
          transactions: [],
          categoryLimit: {
            category: catTarget,
            amountVnd,
          },
          monthKey,
          rawText: trimmed,
        };
      }
      return {
        action: 'set_limit',
        transactions: [],
        monthlyLimitVnd: amountVnd,
        monthKey,
        rawText: trimmed,
      };
    }
  }

  // 2. Nhóm hành động ghi nhận giao dịch (log_transactions — hỗ trợ đa khoản trong 1 câu)
  const clauses = splitIntoTransactionClauses(trimmed);
  const parsedTxs: BudgetTransaction[] = [];
  const baseTs = nowDate.getTime();
  let contextualMatchCount = 0;

  for (let i = 0; i < clauses.length; i += 1) {
    const clause = clauses[i];
    const matches = findMoneyMatches(clause);
    if (matches.length === 0) continue;

    const firstMatch = matches[0];
    const normClause = stripVietnameseDiacritics(clause).toLowerCase().replace(/\s+/g, ' ').trim();
    const clauseIncome = isIncomeClause(normClause);
    const category = classifyBudgetCategory(clause, clauseIncome);
    const hasCtx = hasTransactionVerbOrContext(normClause, category);
    if (hasCtx) contextualMatchCount += 1;

    const note = buildCleanTransactionNote(clause, firstMatch, category);
    parsedTxs.push({
      id: `tx_${baseTs}_${i}_${Math.random().toString(36).slice(2, 6)}`,
      type: clauseIncome ? 'income' : 'expense',
      amountVnd: firstMatch.amountVnd,
      category,
      note,
      dateStr,
      monthKey,
      createdAt: baseTs + i,
    });
  }

  if (parsedTxs.length > 0 && contextualMatchCount > 0) {
    return {
      action: 'log_transactions',
      transactions: parsedTxs,
      monthKey,
      rawText: trimmed,
    };
  }

  // 3. Nhóm hành động truy vấn tổng kết ngân sách tháng (query_summary)
  if (isQuerySummaryIntent(norm)) {
    return {
      action: 'query_summary',
      transactions: [],
      monthKey,
      rawText: trimmed,
    };
  }

  return null;
}

// ==================== 4. CẬP NHẬT TRẠNG THÁI & TÍNH TOÁN TỔNG HỢP ====================

export function applyBudgetActionToState(
  currentState: StudentBudgetState | undefined,
  parsed: ParsedBudgetAction,
  nowDate: Date = new Date()
): {
  nextState: StudentBudgetState;
  newlyLogged: BudgetTransaction[];
  updatedLimitVnd?: number;
  updatedCategoryLimit?: { category: ExpenseCategory; amountVnd: number };
} {
  const nowMs = nowDate.getTime();
  const base = normalizeStudentBudgetState(currentState) || createDefaultBudgetState(nowMs);

  if (parsed.action === 'set_limit') {
    if (parsed.categoryLimit) {
      const nextLimits: Partial<Record<ExpenseCategory, number>> = {
        ...(base.categoryLimitsVnd || {}),
        [parsed.categoryLimit.category]: parsed.categoryLimit.amountVnd,
      };
      return {
        nextState: {
          ...base,
          categoryLimitsVnd: nextLimits,
          updatedAt: nowMs,
        },
        newlyLogged: [],
        updatedCategoryLimit: parsed.categoryLimit,
      };
    }

    const nextLimit = parsed.monthlyLimitVnd ?? base.monthlyLimitVnd;
    return {
      nextState: {
        ...base,
        monthlyLimitVnd: nextLimit,
        updatedAt: nowMs,
      },
      newlyLogged: [],
      updatedLimitVnd: nextLimit,
    };
  }

  if (parsed.action === 'log_transactions' && parsed.transactions.length > 0) {
    const merged = [...parsed.transactions, ...base.transactions]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, MAX_BUDGET_TRANSACTIONS);
    return {
      nextState: {
        ...base,
        transactions: merged,
        updatedAt: nowMs,
      },
      newlyLogged: parsed.transactions,
    };
  }

  return {
    nextState: base,
    newlyLogged: [],
  };
}

export function removeBudgetTransactions(
  currentState: StudentBudgetState | undefined,
  idsToRemove: string[],
  nowMs: number = Date.now()
): StudentBudgetState {
  const base = normalizeStudentBudgetState(currentState) || createDefaultBudgetState(nowMs);
  const removeSet = new Set(idsToRemove);
  return {
    ...base,
    transactions: base.transactions.filter((tx) => !removeSet.has(tx.id)),
    updatedAt: nowMs,
  };
}

export function updateMonthlyLimit(
  currentState: StudentBudgetState | undefined,
  monthlyLimitVnd: number,
  nowMs: number = Date.now()
): StudentBudgetState {
  const base = normalizeStudentBudgetState(currentState) || createDefaultBudgetState(nowMs);
  const safeLimit =
    Number.isFinite(monthlyLimitVnd) && monthlyLimitVnd >= 50_000
      ? Math.round(monthlyLimitVnd)
      : base.monthlyLimitVnd;
  return {
    ...base,
    monthlyLimitVnd: safeLimit,
    updatedAt: nowMs,
  };
}

function getDaysInMonth(monthKey: string): number {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return 30;
  }
  return new Date(year, month, 0).getDate();
}

function buildGoalSynergyNote(
  financeGoals: FinanceGoal[] | undefined,
  netCashflowVnd: number,
  remainingBudgetVnd: number
): string | undefined {
  if (!Array.isArray(financeGoals) || financeGoals.length === 0) return undefined;

  for (const goal of financeGoals) {
    if (!goal || !goal.goal) continue;
    const targetVnd =
      (goal.targetAmount ? parseVietnameseVndAmount(goal.targetAmount) : null) ??
      parseVietnameseVndAmount(goal.goal);
    if (!targetVnd || targetVnd <= 0) continue;

    // Ưu tiên thặng dư dòng tiền thực tế (thu - chi), nếu chưa nhập thu nhập thì ước tính theo phần dư ngân sách
    const monthlySurplus = netCashflowVnd > 0 ? netCashflowVnd : remainingBudgetVnd > 0 ? remainingBudgetVnd : 0;
    if (monthlySurplus > 0) {
      const months = Math.max(1, Math.ceil(targetVnd / monthlySurplus));
      return `Mục tiêu "${goal.goal}" (${formatVnd(targetVnd, true)}): với thặng dư ~${formatVnd(monthlySurplus, true)}/tháng, dự kiến đạt sau ~${months} tháng.`;
    }
    return `Mục tiêu "${goal.goal}" (${formatVnd(targetVnd, true)}): cần kéo chi tiêu về dưới hạn mức để tạo thặng dư tích lũy.`;
  }

  return undefined;
}

/**
 * Tính toán tổng hợp ngân sách tháng, nhịp tiêu & mức chi an toàn/ngày
 */
export function computeMonthlyBudgetSummary(
  state: StudentBudgetState | undefined,
  monthKey?: string,
  nowDate: Date = new Date(),
  financeGoals?: FinanceGoal[]
): StudentBudgetSummary {
  const safeState = normalizeStudentBudgetState(state) || createDefaultBudgetState(nowDate.getTime());
  const nowKeys = getDateKeys(nowDate);
  const targetMonthKey =
    monthKey && /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : nowKeys.monthKey;

  const monthTxs = safeState.transactions.filter((tx) => tx.monthKey === targetMonthKey);

  let totalExpenseVnd = 0;
  let totalIncomeVnd = 0;

  const categoryTotals: Record<ExpenseCategory, { amountVnd: number; count: number }> = {
    food: { amountVnd: 0, count: 0 },
    transport: { amountVnd: 0, count: 0 },
    study: { amountVnd: 0, count: 0 },
    housing: { amountVnd: 0, count: 0 },
    entertainment: { amountVnd: 0, count: 0 },
    health: { amountVnd: 0, count: 0 },
    other_expense: { amountVnd: 0, count: 0 },
  };

  for (const tx of monthTxs) {
    if (tx.type === 'income') {
      totalIncomeVnd += tx.amountVnd;
    } else {
      totalExpenseVnd += tx.amountVnd;
      const cat: ExpenseCategory =
        tx.category !== 'income' && categoryTotals[tx.category] ? tx.category : 'other_expense';
      categoryTotals[cat].amountVnd += tx.amountVnd;
      categoryTotals[cat].count += 1;
    }
  }

  const monthlyLimitVnd = safeState.monthlyLimitVnd;
  const netCashflowVnd = totalIncomeVnd - totalExpenseVnd;
  const remainingBudgetVnd = monthlyLimitVnd - totalExpenseVnd;
  const usagePct =
    monthlyLimitVnd > 0 ? Math.round((totalExpenseVnd / monthlyLimitVnd) * 1000) / 10 : 0;

  const daysInMonth = getDaysInMonth(targetMonthKey);
  let currentDayOfMonth: number;
  if (targetMonthKey === nowKeys.monthKey) {
    currentDayOfMonth = Math.min(daysInMonth, Math.max(1, nowDate.getDate()));
  } else if (targetMonthKey < nowKeys.monthKey) {
    currentDayOfMonth = daysInMonth;
  } else {
    currentDayOfMonth = 1;
  }

  const remainingDaysInMonth = Math.max(1, daysInMonth - currentDayOfMonth + 1);
  const dailySafeSpendVnd = Math.max(0, Math.round(remainingBudgetVnd / remainingDaysInMonth));
  const expectedTimeProgressPct = Math.round((currentDayOfMonth / daysInMonth) * 1000) / 10;

  let alertLevel: BudgetAlertLevel = 'safe';
  if (usagePct >= 100) {
    alertLevel = 'exceeded';
  } else if (usagePct >= 80) {
    alertLevel = 'warning_80';
  } else if (usagePct > expectedTimeProgressPct + 18) {
    alertLevel = 'pace_fast';
  }

  const categoryBreakdown: BudgetCategoryBreakdownItem[] = EXPENSE_CATEGORIES.map((cat) => {
    const entry = categoryTotals[cat];
    const limitVnd = safeState.categoryLimitsVnd?.[cat];
    const sharePct =
      totalExpenseVnd > 0 ? Math.round((entry.amountVnd / totalExpenseVnd) * 1000) / 10 : 0;
    return {
      category: cat,
      label: BUDGET_CATEGORY_LABELS[cat],
      amountVnd: entry.amountVnd,
      sharePct,
      count: entry.count,
      ...(limitVnd ? { limitVnd, overLimit: entry.amountVnd > limitVnd } : {}),
    };
  })
    .filter((item) => item.amountVnd > 0)
    .sort((a, b) => b.amountVnd - a.amountVnd);

  const goalSynergyNote = buildGoalSynergyNote(financeGoals, netCashflowVnd, remainingBudgetVnd);

  return {
    monthKey: targetMonthKey,
    monthlyLimitVnd,
    totalExpenseVnd,
    totalIncomeVnd,
    netCashflowVnd,
    remainingBudgetVnd,
    usagePct,
    expectedTimeProgressPct,
    daysInMonth,
    currentDayOfMonth,
    remainingDaysInMonth,
    dailySafeSpendVnd,
    alertLevel,
    alertLabel: BUDGET_ALERT_LABELS[alertLevel],
    transactionCount: monthTxs.length,
    categoryBreakdown,
    goalSynergyNote,
  };
}

// ==================== 5. THẺ NGỮ CẢNH AI <= 900 KÝ TỰ ====================

/**
 * Đóng gói số liệu thật đã tính cục bộ vào [STUDENT_BUDGET_CONTEXT: ...] (<= 900 ký tự)
 * giúp AI phản hồi chuẩn xác 100% số liệu, không bịa số, không tăng SYSTEM_INSTRUCTION.
 */
export function buildStudentBudgetContextTag(
  summary: StudentBudgetSummary,
  newlyLogged: BudgetTransaction[] = [],
  maxChars: number = 900
): string {
  const parts: string[] = [];

  parts.push(`thang=${summary.monthKey}`);

  if (newlyLogged.length > 0) {
    const loggedStr = newlyLogged
      .slice(0, 4)
      .map((tx) => {
        const sign = tx.type === 'income' ? '+' : '-';
        return `${tx.note} (${BUDGET_CATEGORY_SHORT_LABELS[tx.category]} ${sign}${formatVnd(tx.amountVnd)})`;
      })
      .join(', ');
    parts.push(`vua_ghi=[${loggedStr}]`);
  }

  parts.push(
    `da_chi=${formatVnd(summary.totalExpenseVnd)}/${formatVnd(summary.monthlyLimitVnd)} (${summary.usagePct}%)`
  );

  if (summary.totalIncomeVnd > 0) {
    parts.push(`thu_nhap=${formatVnd(summary.totalIncomeVnd)}`);
    parts.push(`dong_tien_rong=${formatVnd(summary.netCashflowVnd)}`);
  }

  parts.push(`con_lai=${formatVnd(summary.remainingBudgetVnd)}`);
  parts.push(`an_toan_ngay=${formatVnd(summary.dailySafeSpendVnd)}/ngay (con ${summary.remainingDaysInMonth} ngay)`);
  parts.push(`canh_bao=${summary.alertLevel} (${summary.alertLabel})`);

  if (summary.categoryBreakdown.length > 0) {
    const topCats = summary.categoryBreakdown
      .slice(0, 3)
      .map((c) => `${BUDGET_CATEGORY_SHORT_LABELS[c.category]} ${formatVnd(c.amountVnd, true)} (${c.sharePct}%)`)
      .join(', ');
    parts.push(`top_chi=[${topCats}]`);
  }

  if (summary.goalSynergyNote) {
    parts.push(`muc_tieu="${summary.goalSynergyNote}"`);
  }

  let tag = `[STUDENT_BUDGET_CONTEXT: ${parts.join(' | ')}]`;
  if (tag.length > maxChars) {
    tag = tag.slice(0, Math.max(32, maxChars - 4)) + '...]';
  }
  return tag;
}
