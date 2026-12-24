/**
 * TOMORROW V4.40 — SERVICES/LAB_FORMULA_NOTEBOOK_SERVICE.TS
 * SỔ TAY CÔNG THỨC STEM NGOẠI TUYẾN & ĐỘNG CƠ FLASHCARDS SM-2 (NGÀY 44 — GIAI ĐOẠN 3: PHÒNG LAB STEM)
 *
 * Vận hành 100% cục bộ bằng TypeScript (0 API call, 0 token AI, chạy đồng nhất trên Browser & Node):
 * 1. Kho Cheatsheet Cốt lõi Ngoại tuyến: đúng 30 công thức chuẩn xác (5 công thức/môn × 6 chuyên mục STEM).
 * 2. Động cơ Spaced Repetition SM-2 thuần cục bộ (again / hard / good / easy) với sàn Ease Factor >= 1.3.
 * 3. Tìm kiếm tiếng Việt không dấu (< 2ms), hàng đợi ôn tập đến hạn (getDueFlashcards) & thống kê theo môn.
 * 4. Khử trùng lặp thông minh theo normalizeFormulaFingerprint & khóa trần <= 150 mục cá nhân (bảo toàn mục ghim).
 * 5. Trích xuất công thức tự động từ tin nhắn / thẻ STEM & xuất Markdown/LaTeX 0-token.
 */

export type LabFormulaDomain =
  | 'physics_mech'
  | 'chemistry'
  | 'biology'
  | 'electronics'
  | 'code_algo'
  | 'math_general';

export type SrsRating = 'again' | 'hard' | 'good' | 'easy';

export interface FlashcardSrsState {
  intervalDays: number;     // 0 khi mới hoặc vừa quên
  easeFactor: number;       // Mặc định 2.5, sàn tối thiểu >= 1.3
  repetitions: number;      // Số lượt nhớ liên tiếp
  lapses: number;           // Số lần bấm "Quên"
  dueAt: number;            // Unix timestamp (ms)
  lastReviewedAt?: number;
}

export interface LabFormulaEntry {
  id: string;
  domain: LabFormulaDomain;
  title: string;            // <= 90 ký tự
  formula: string;          // LaTeX / \ce{...} / code snippet ngắn (<= 480 ký tự)
  formulaKind: 'latex' | 'code' | 'text';
  variables?: string;       // Giải thích biến & đơn vị SI (<= 240 ký tự)
  note?: string;            // Mẹo nhớ / mặt sau Flashcard (<= 280 ký tự)
  tags: string[];           // Tối đa 6 tag gọn
  sourceLabel?: string;     // VD: "Pyodide", "Physics", "Chemistry", "Electronics", "Algorithm", "ArXiv", "Chat", "Core"
  sourceSessionId?: string;
  isBuiltin?: boolean;
  pinned?: boolean;
  createdAt: number;
  updatedAt: number;
  srs: FlashcardSrsState;
}

export interface LabFormulaVaultState {
  entries: LabFormulaEntry[];              // Tối đa 150 mục cá nhân người dùng lưu/tạo
  builtinSrsMap: Record<string, FlashcardSrsState>; // Lưu tiến độ ôn tập cho 30 thẻ cốt lõi mà không nhân bản dữ liệu
  builtinPinnedIds: string[];              // Lưu trạng thái ghim cho thẻ cốt lõi
  updatedAt: number;
}

export interface LabFormulaDraft {
  id?: string;
  domain?: LabFormulaDomain;
  title: string;
  formula: string;
  formulaKind?: 'latex' | 'code' | 'text';
  variables?: string;
  note?: string;
  tags?: string[];
  sourceLabel?: string;
  sourceSessionId?: string;
  pinned?: boolean;
}

export interface LabVaultDomainStats {
  total: number;
  custom: number;
  due: number;
}

export interface LabVaultStats {
  total: number;
  customCount: number;
  builtinCount: number;
  dueCount: number;
  masteredCount: number;
  byDomain: Record<LabFormulaDomain, LabVaultDomainStats>;
}

export const MAX_CUSTOM_LAB_ENTRIES = 150;
export const DAY_MS = 86_400_000;
export const AGAIN_DELAY_MS = 10 * 60 * 1000; // 10 phút

export const LAB_DOMAINS: LabFormulaDomain[] = [
  'physics_mech',
  'chemistry',
  'biology',
  'electronics',
  'code_algo',
  'math_general',
];

export const LAB_DOMAIN_META: Record<
  LabFormulaDomain,
  { label: string; shortLabel: string; keywords: string[] }
> = {
  physics_mech: {
    label: 'Vật lý & Cơ học',
    shortLabel: 'Lý / Cơ',
    keywords: ['vat ly', 'ly', 'co hoc', 'physics', 'mech', 'nem xien', 'newton', 'shm', 'song dung', 'dong nang'],
  },
  chemistry: {
    label: 'Hóa học',
    shortLabel: 'Hóa',
    keywords: ['hoa hoc', 'hoa', 'chemistry', 'chem', 'ph', 'mol', 'khi ly tuong', 'haber', 'nernst'],
  },
  biology: {
    label: 'Sinh học',
    shortLabel: 'Sinh',
    keywords: ['sinh hoc', 'sinh', 'biology', 'bio', 'adn', 'dna', 'rna', 'hardy', 'enzyme', 'atp'],
  },
  electronics: {
    label: 'Điện tử & Mạch',
    shortLabel: 'Điện tử',
    keywords: ['dien tu', 'mach', 'electronics', 'circuit', 'ohm', 'led', 'rc', 'rlc', 'phan ap', 'vach mau'],
  },
  code_algo: {
    label: 'Thuật toán & CS',
    shortLabel: 'Thuật toán',
    keywords: ['thuat toan', 'code', 'algo', 'cs', 'big-o', 'bigo', 'master theorem', 'dijkstra', 'bfs', 'dfs', 'bitwise'],
  },
  math_general: {
    label: 'Toán đại cương',
    shortLabel: 'Toán',
    keywords: ['toan', 'math', 'tich phan', 'euler', 'ma tran', 'taylor', 'bayes', 'xac suat', 'giai tich'],
  },
};

export function createInitialSrsState(now: number = 0): FlashcardSrsState {
  return {
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 0,
    lapses: 0,
    dueAt: now,
  };
}

export function createEmptyLabFormulaVault(now: number = Date.now()): LabFormulaVaultState {
  return {
    entries: [],
    builtinSrsMap: {},
    builtinPinnedIds: [],
    updatedAt: now,
  };
}

/**
 * Chuẩn hóa chuỗi tiếng Việt về dạng không dấu, lowercase để tìm kiếm < 2ms.
 */
export function foldVietnameseText(input: string): string {
  if (!input) return '';
  return String(input)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function clampText(input: unknown, maxLen: number): string {
  const s = typeof input === 'string' ? input.trim() : '';
  if (!s) return '';
  return s.length > maxLen ? s.slice(0, maxLen).trim() : s;
}

function sanitizeTags(tags?: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const clean = clampText(String(raw ?? ''), 28);
    if (!clean) continue;
    const key = foldVietnameseText(clean);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 6) break;
  }
  return out;
}

function isValidDomain(d: unknown): d is LabFormulaDomain {
  return typeof d === 'string' && (LAB_DOMAINS as string[]).includes(d);
}

function normalizeSrsState(raw: any): FlashcardSrsState {
  if (!raw || typeof raw !== 'object') {
    return createInitialSrsState(0);
  }
  const intervalDays =
    typeof raw.intervalDays === 'number' && Number.isFinite(raw.intervalDays) && raw.intervalDays >= 0
      ? raw.intervalDays
      : 0;
  const easeFactor =
    typeof raw.easeFactor === 'number' && Number.isFinite(raw.easeFactor)
      ? Math.max(1.3, Math.min(3.2, Number(raw.easeFactor.toFixed(2))))
      : 2.5;
  const repetitions =
    typeof raw.repetitions === 'number' && Number.isFinite(raw.repetitions) && raw.repetitions >= 0
      ? Math.floor(raw.repetitions)
      : 0;
  const lapses =
    typeof raw.lapses === 'number' && Number.isFinite(raw.lapses) && raw.lapses >= 0
      ? Math.floor(raw.lapses)
      : 0;
  const dueAt =
    typeof raw.dueAt === 'number' && Number.isFinite(raw.dueAt) && raw.dueAt >= 0 ? raw.dueAt : 0;
  const lastReviewedAt =
    typeof raw.lastReviewedAt === 'number' && Number.isFinite(raw.lastReviewedAt) && raw.lastReviewedAt > 0
      ? raw.lastReviewedAt
      : undefined;

  return {
    intervalDays,
    easeFactor,
    repetitions,
    lapses,
    dueAt,
    ...(lastReviewedAt !== undefined ? { lastReviewedAt } : {}),
  };
}

/**
 * KHO CHEATSHEET CỐT LÕI NGOẠI TUYẾN — ĐÚNG 30 CÔNG THỨC CHUẨN XÁC (5 CÔNG THỨC/MÔN × 6 MÔN STEM)
 */
const BUILTIN_CREATED_AT = 1735689600000; // 2025-01-01T00:00:00.000Z

function makeBuiltin(
  id: string,
  domain: LabFormulaDomain,
  title: string,
  formula: string,
  formulaKind: 'latex' | 'code' | 'text',
  variables: string,
  note: string,
  tags: string[]
): LabFormulaEntry {
  return {
    id,
    domain,
    title,
    formula,
    formulaKind,
    variables,
    note,
    tags,
    sourceLabel: 'Core',
    isBuiltin: true,
    pinned: false,
    createdAt: BUILTIN_CREATED_AT,
    updatedAt: BUILTIN_CREATED_AT,
    srs: createInitialSrsState(0),
  };
}

export const BUILTIN_STEM_CHEATSHEET: readonly LabFormulaEntry[] = [
  // ==================== 1. VẬT LÝ & CƠ HỌC (5) ====================
  makeBuiltin(
    'builtin-phys-projectile',
    'physics_mech',
    'Quỹ đạo & Tầm xa ném xiên',
    'H_{\\max} = \\frac{v_0^2 \\sin^2\\alpha}{2g}, \\quad L = \\frac{v_0^2 \\sin(2\\alpha)}{g}',
    'latex',
    'v₀: vận tốc đầu (m/s), α: góc ném, g ≈ 9.81 m/s², H_max: độ cao cực đại (m), L: tầm xa (m)',
    'Tầm xa L đạt cực đại khi sin(2α) = 1 ⇔ α = 45° (bỏ qua sức cản không khí).',
    ['ném xiên', 'quỹ đạo', 'tầm xa', 'projectile', 'cơ học']
  ),
  makeBuiltin(
    'builtin-phys-newton-torque',
    'physics_mech',
    'Định luật II Newton & Momen lực',
    '\\vec{F}_{\\text{net}} = m\\vec{a}, \\quad \\tau = r F \\sin\\theta = I\\alpha',
    'latex',
    'F: hợp lực (N), m: khối lượng (kg), a: gia tốc (m/s²), τ: momen lực (N·m), r: cánh tay đòn (m)',
    'Momen lực cực đại khi lực vuông góc cánh tay đòn (θ = 90°); vật cân bằng rắn khi ∑F = 0 và ∑τ = 0.',
    ['newton', 'momen lực', 'torque', 'lực', 'cân bằng']
  ),
  makeBuiltin(
    'builtin-phys-energy',
    'physics_mech',
    'Định luật Bảo toàn cơ năng',
    'W = W_d + W_t = \\frac{1}{2}mv^2 + mgh = \\text{const}',
    'latex',
    'W_d: động năng (J), W_t: thế năng trọng trường (J), m (kg), v (m/s), h: độ cao so với mốc (m)',
    'Chỉ bảo toàn khi hệ chỉ chịu tác dụng của lực thế (trọng lực, lực đàn hồi); có ma sát thì ΔW = A_ms < 0.',
    ['cơ năng', 'động năng', 'thế năng', 'bảo toàn', 'energy']
  ),
  makeBuiltin(
    'builtin-phys-shm',
    'physics_mech',
    'Dao động điều hòa (SHM)',
    'x = A\\cos(\\omega t + \\varphi), \\quad \\omega = \\sqrt{\\frac{k}{m}}, \\quad T = \\frac{2\\pi}{\\omega}',
    'latex',
    'A: biên độ (m), ω: tần số góc (rad/s), φ: pha ban đầu (rad), k: độ cứng lò xo (N/m), T: chu kỳ (s)',
    'Gia tốc luôn hướng về vị trí cân bằng: a = -ω²x; vận tốc cực đại v_max = ωA tại x = 0.',
    ['dao động điều hòa', 'shm', 'lò xo', 'chu kỳ', 'tần số góc']
  ),
  makeBuiltin(
    'builtin-phys-standing-wave',
    'physics_mech',
    'Sóng dừng trên dây hai đầu cố định',
    'L = k\\frac{\\lambda}{2}, \\quad f_k = k\\frac{v}{2L} \\quad (k \\in \\mathbb{N}^*)',
    'latex',
    'L: chiều dài dây (m), λ: bước sóng (m), v: tốc độ truyền sóng (m/s), k: số bó sóng (bụng)',
    'Số bụng sóng = k, số nút sóng = k + 1. Khoảng cách hai nút hoặc hai bụng liên tiếp là λ/2.',
    ['sóng dừng', 'bước sóng', 'nút sóng', 'bụng sóng', 'wave']
  ),

  // ==================== 2. HÓA HỌC (5) ====================
  makeBuiltin(
    'builtin-chem-ideal-gas',
    'chemistry',
    'Phương trình trạng thái khí lý tưởng',
    'PV = nRT',
    'latex',
    'P: áp suất (atm hoặc Pa), V: thể tích (L hoặc m³), n: số mol, R = 0.0821 L·atm/(mol·K) = 8.314 J/(mol·K), T: nhiệt độ (K)',
    'Nhớ đổi nhiệt độ sang Kelvin: T(K) = t(°C) + 273.15. Ở đkc (25°C, 1 bar): 1 mol khí ≈ 24.79 L.',
    ['khí lý tưởng', 'ideal gas', 'mol', 'áp suất', 'nhiệt độ']
  ),
  makeBuiltin(
    'builtin-chem-ph-kakb',
    'chemistry',
    'Công thức pH & Hằng số axit–bazơ Ka/Kb',
    '\\text{pH} = -\\log[\\text{H}^+], \\quad \\text{pH} + \\text{pOH} = 14, \\quad K_a \\cdot K_b = K_w = 10^{-14}',
    'latex',
    '[H⁺]: nồng độ mol ion hydro (M), Ka/Kb: hằng số điện li axit/bazơ liên hợp ở 25°C',
    'Dung dịch đệm dùng Henderson-Hasselbalch: pH = pKa + log([A⁻]/[HA]). Axit cực loãng cần cộng bù H⁺ từ nước.',
    ['ph', 'axit', 'bazo', 'ka', 'kb', 'đệm']
  ),
  makeBuiltin(
    'builtin-chem-molarity-yield',
    'chemistry',
    'Nồng độ mol & Hiệu suất phản ứng',
    'C_M = \\frac{n}{V}, \\quad C_1 V_1 = C_2 V_2, \\quad H\\% = \\frac{n_{\\text{thực tế}}}{n_{\\text{lý thuyết}}} \\times 100\\%',
    'latex',
    'C_M: nồng độ mol (mol/L = M), n: số mol chất tan (mol), V: thể tích dung dịch (L), H%: hiệu suất (%)',
    'Khi tính hiệu suất luôn tính theo chất phản ứng hết (limiting reagent), không tính theo chất dư.',
    ['nồng độ mol', 'pha loãng', 'hiệu suất', 'mol', 'stoichiometry']
  ),
  makeBuiltin(
    'builtin-chem-haber-bosch',
    'chemistry',
    'Cân bằng tổng hợp Amoniac (Haber-Bosch)',
    '\\ce{N2 + 3H2 <=>[\\text{xt}, t^\\circ] 2NH3}',
    'latex',
    'ΔH° ≈ -92.4 kJ/mol (tỏa nhiệt); xúc tác Fe, nhiệt độ 400–450°C, áp suất 150–200 atm',
    'Theo Le Chatelier: tăng áp suất đẩy cân bằng sang phải (4 mol khí → 2 mol khí); giảm nhiệt độ có lợi cân bằng nhưng làm chậm tốc độ.',
    ['haber-bosch', 'cân bằng hóa học', 'nh3', 'le chatelier', 'amoniac']
  ),
  makeBuiltin(
    'builtin-chem-nernst',
    'chemistry',
    'Phương trình Nernst điện cực (25°C)',
    'E = E^\\circ - \\frac{0.0592}{n}\\log Q',
    'latex',
    'E: thế điện cực (V), E°: thế chuẩn (V), n: số mol electron trao đổi, Q: thương số phản ứng',
    'Dạng tổng quát ở mọi nhiệt độ: E = E° - (RT/nF)ln(Q). Khi cân bằng: E = 0 ⇒ E° = (0.0592/n)log(K).',
    ['nernst', 'điện hóa', 'pin điện', 'thế điện cực', 'redox']
  ),

  // ==================== 3. SINH HỌC (5) ====================
  makeBuiltin(
    'builtin-bio-hardy-weinberg',
    'biology',
    'Cân bằng di truyền Hardy–Weinberg',
    'p^2 + 2pq + q^2 = 1, \\quad p + q = 1',
    'latex',
    'p: tần số alen trội (A), q: tần số alen lặn (a), p²: AA, 2pq: Aa, q²: aa',
    'Điều kiện cân bằng: quần thể lớn, ngẫu phối, không đột biến, không chọn lọc tự nhiên, không di nhập gen.',
    ['hardy-weinberg', 'di truyền', 'quần thể', 'alen', 'genetics']
  ),
  makeBuiltin(
    'builtin-bio-michaelis-menten',
    'biology',
    'Động học Enzyme Michaelis–Menten',
    'v = \\frac{V_{\\max}[S]}{K_m + [S]}',
    'latex',
    'v: tốc độ phản ứng, V_max: tốc độ cực đại, [S]: nồng độ cơ chất, K_m: hằng số Michaelis',
    'Khi [S] = K_m thì v = V_max / 2. K_m càng nhỏ ⇒ ái lực của enzyme với cơ chất càng cao.',
    ['enzyme', 'michaelis-menten', 'động học', 'km', 'cơ chất']
  ),
  makeBuiltin(
    'builtin-bio-dna-length',
    'biology',
    'Cấu trúc & Chiều dài phân tử ADN',
    'N = 2A + 2G, \\quad L = \\frac{N}{2} \\cdot 3.4\\text{ \\AA}, \\quad H = 2A + 3G',
    'latex',
    'N: tổng số nucleotit, A=T & G=X theo NTBS, L: chiều dài (Å, 1 nm = 10 Å), H: số liên kết hydro',
    'Mỗi chu kỳ xoắn gồm 10 cặp nucleotit (20 nu) dài 34 Å; khối lượng phân tử M = N × 300 đvC.',
    ['adn', 'dna', 'nucleotit', 'chiều dài adn', 'liên kết hydro']
  ),
  makeBuiltin(
    'builtin-bio-central-dogma',
    'biology',
    'Luận thuyết trung tâm & Bộ ba mở đầu/kết thúc',
    '\\text{DNA} \\xrightarrow{\\text{phiên mã}} \\text{mRNA} \\xrightarrow{\\text{dịch mã}} \\text{Protein} \\quad (\\text{AUG} \\to \\text{UAA / UAG / UGA})',
    'latex',
    'AUG: bộ ba mở đầu (Methionine ở nhân thực), UAA / UAG / UGA: 3 bộ ba kết thúc không mã hóa axit amin',
    'Mạch khuôn DNA đọc theo chiều 3′ → 5′, tổng hợp mRNA theo chiều 5′ → 3′. Số axit amin chuỗi hoàn chỉnh = (N/6) - 2.',
    ['central dogma', 'codon', 'aug', 'mrna', 'dịch mã', 'phiên mã']
  ),
  makeBuiltin(
    'builtin-bio-cellular-respiration',
    'biology',
    'Hô hấp tế bào hiếu khí',
    '\\ce{C6H12O6 + 6O2 -> 6CO2 + 6H2O + ATP}',
    'latex',
    '1 phân tử Glucose oxy hóa hoàn toàn tạo ~30–32 ATP (Đường phân → Chu trình Krebs → Chuỗi truyền e⁻)',
    'Đường phân diễn ra ở tế bào chất (2 ATP + 2 NADH); Krebs ở chất nền ty thể; chuỗi truyền electron ở màng trong ty thể.',
    ['hô hấp tế bào', 'atp', 'glucose', 'krebs', 'ty thể']
  ),

  // ==================== 4. ĐIỆN TỬ & MẠCH (5) ====================
  makeBuiltin(
    'builtin-elec-ohm-power',
    'electronics',
    'Định luật Ohm & Công suất điện',
    'V = IR, \\quad P = VI = I^2R = \\frac{V^2}{R}',
    'latex',
    'V: điện áp (V), I: cường độ dòng điện (A), R: điện trở (Ω), P: công suất tiêu tán (W)',
    'Luôn chọn điện trở có công suất định mức tối thiểu gấp 2× công suất tỏa nhiệt tính được (hệ số an toàn 2×).',
    ['ohm', 'công suất', 'điện trở', 'dòng điện', 'mạch điện']
  ),
  makeBuiltin(
    'builtin-elec-divider-led',
    'electronics',
    'Mạch phân áp & Điện trở hạn dòng LED',
    'V_{\\text{out}} = V_{\\text{in}}\\frac{R_2}{R_1 + R_2}, \\quad R_{\\text{LED}} = \\frac{V_s - V_f}{I_f}',
    'latex',
    'V_in/V_out: áp vào/ra (V), V_s: áp nguồn, V_f: áp rơi LED (đỏ ~2V, trắng/xanh dương ~3.2V), I_f: dòng LED (10–20 mA)',
    'Chọn giá trị R thương mại gần nhất theo dãy E24 lớn hơn hoặc bằng R_LED để tránh quá dòng cháy LED.',
    ['phân áp', 'led', 'hạn dòng', 'e24', 'voltage divider']
  ),
  makeBuiltin(
    'builtin-elec-rc-cutoff',
    'electronics',
    'Tần số cắt mạch lọc RC (-3 dB)',
    'f_c = \\frac{1}{2\\pi R C}, \\quad \\tau = RC',
    'latex',
    'f_c: tần số cắt -3 dB (Hz), R: điện trở (Ω), C: điện dung (F), τ: hằng số thời gian nạp/xả (s)',
    'Tại f = f_c, biên độ tín hiệu giảm còn 1/√2 ≈ 70.7% (-3 dB) và lệch pha ±45°. Sau 5τ tụ nạp ~99.3%.',
    ['tần số cắt', 'lọc rc', 'filter', 'rc', 'bode', 'hằng số thời gian']
  ),
  makeBuiltin(
    'builtin-elec-rlc-resonance',
    'electronics',
    'Tần số cộng hưởng mạch RLC',
    'f_0 = \\frac{1}{2\\pi\\sqrt{LC}}, \\quad \\omega_0 = \\frac{1}{\\sqrt{LC}}',
    'latex',
    'f₀: tần số cộng hưởng (Hz), L: độ tự cảm (H), C: điện dung (F)',
    'Khi cộng hưởng Z_L = Z_C ⇒ tổng trở RLC nối tiếp đạt cực tiểu Z = R, dòng điện cực đại và cùng pha điện áp.',
    ['rlc', 'cộng hưởng', 'cuộn cảm', 'tụ điện', 'resonance']
  ),
  makeBuiltin(
    'builtin-elec-resistor-color',
    'electronics',
    'Bảng mã vạch màu điện trở 4 vòng (IEC 60062)',
    '0:Đen | 1:Nâu | 2:Đỏ | 3:Cam | 4:Vàng | 5:Lục | 6:Lam | 7:Tím | 8:Xám | 9:Trắng\nSai số (vòng 4): Vàng ±5% | Bạc ±10% | Nâu ±1%',
    'text',
    'R = (vòng1 × 10 + vòng2) × 10^(vòng3) Ω',
    'Mẹo nhớ: "Đen Nâu Đỏ Cam Vàng Lục Lam Tím Xám Trắng". VD: Nâu–Đen–Đỏ–Vàng = 10 × 10² = 1 kΩ ±5%.',
    ['vạch màu', 'điện trở', 'resistor', 'mã màu', 'iec 60062']
  ),

  // ==================== 5. THUẬT TOÁN & CS (5) ====================
  makeBuiltin(
    'builtin-algo-master-theorem',
    'code_algo',
    'Định lý Thợ (Master Theorem)',
    'T(n) = aT\\!\\left(\\frac{n}{b}\\right) + f(n), \\quad c_{\\text{crit}} = \\log_b a',
    'latex',
    'a ≥ 1: số bài toán con, b > 1: hệ số chia kích thước, f(n): chi phí chia + gộp',
    'TH1: f(n) nhỏ hơn n^c → Θ(n^c). TH2: f(n) = Θ(n^c log^k n) → Θ(n^c log^(k+1) n). TH3: f(n) lớn hơn n^c → Θ(f(n)).',
    ['master theorem', 'định lý thợ', 'đệ quy', 'chia để trị', 'big-o']
  ),
  makeBuiltin(
    'builtin-algo-bigo-hierarchy',
    'code_algo',
    'Thứ bậc tăng trưởng độ phức tạp Big-O',
    'O(1) < O(\\log n) < O(n) < O(n\\log n) < O(n^2) < O(2^n) < O(n!)',
    'latex',
    'n: kích thước dữ liệu đầu vào; giới hạn chạy ~1s C++/JS/Py thường chịu ~10⁷–10⁸ phép toán',
    'Quy tắc ước lượng thi lập trình: n ≤ 20 → O(2^n), n ≤ 5000 → O(n²), n ≤ 10⁵ → O(n log n), n ≤ 10⁶ → O(n).',
    ['big-o', 'độ phức tạp', 'complexity', 'thứ bậc', 'tối ưu']
  ),
  makeBuiltin(
    'builtin-algo-graph-complexity',
    'code_algo',
    'Độ phức tạp BFS / DFS & Dijkstra (Binary Heap)',
    '\\text{BFS / DFS}: O(V + E), \\quad \\text{Dijkstra (Heap)}: O((V + E)\\log V)',
    'latex',
    'V: số đỉnh (vertices), E: số cạnh (edges) biểu diễn bằng danh sách kề (adjacency list)',
    'BFS tìm đường đi ngắn nhất đồ thị không trọng số; Dijkstra yêu cầu trọng số cạnh không âm (w ≥ 0).',
    ['bfs', 'dfs', 'dijkstra', 'đồ thị', 'graph', 'heap']
  ),
  makeBuiltin(
    'builtin-algo-series-loops',
    'code_algo',
    'Cấp số cộng & Cấp số nhân phân tích vòng lặp',
    '\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2} = \\Theta(n^2), \\quad \\sum_{i=0}^{k} r^i = \\frac{r^{k+1} - 1}{r - 1}',
    'latex',
    'n: số vòng lặp tam giác (for i..n, for j..i), r ≠ 1: công bội hình học (VD: chia đôi kích thước)',
    'Vòng lặp lồng tam giác chạy n(n+1)/2 lần = Θ(n²). Tổng 1 + 2 + 4 + ... + n = 2n - 1 = Θ(n).',
    ['cấp số cộng', 'cấp số nhân', 'vòng lặp', 'tổng chuỗi', 'phân tích']
  ),
  makeBuiltin(
    'builtin-algo-bitwise',
    'code_algo',
    'Kỹ thuật Bitwise cơ bản',
    'n & (n - 1)   // Xóa bit 1 thấp nhất (kiểm tra lũy thừa 2: == 0)\nx ^ x == 0    // Triệt tiêu phần tử xuất hiện chẵn lần\n1 << k        // Tính nhanh 2^k (mặt nạ bit thứ k)',
    'code',
    'n, x: số nguyên; k: chỉ số bit (0-indexed từ phải sang trái)',
    'Kiểm tra bit k: (x >> k) & 1. Đảo bit k: x ^ (1 << k). Lấy bit 1 thấp nhất: x & -x (Fenwick Tree / BIT).',
    ['bitwise', 'bit', 'xor', 'lũy thừa 2', 'fenwick']
  ),

  // ==================== 6. TOÁN ĐẠI CƯƠNG (5) ====================
  makeBuiltin(
    'builtin-math-integration-parts',
    'math_general',
    'Công thức Tích phân từng phần',
    '\\int u\\,dv = uv - \\int v\\,du',
    'latex',
    'u(x), v(x): các hàm khả vi liên tục trên khoảng lấy tích phân',
    'Mẹo chọn u theo thứ tự ưu tiên LIATE: Logarit → Lượng giác ngược → Đại số (đa thức) → Lượng giác → Hàm mũ.',
    ['tích phân từng phần', 'nguyên hàm', 'giải tích', 'liate', 'integral']
  ),
  makeBuiltin(
    'builtin-math-euler-identity',
    'math_general',
    'Công thức & Đồng nhất thức Euler',
    'e^{i\\theta} = \\cos\\theta + i\\sin\\theta, \\quad e^{i\\pi} + 1 = 0',
    'latex',
    'i = √(-1): đơn vị ảo, θ: góc pha (rad), e ≈ 2.71828',
    'Dùng rộng rãi để chuyển dao động điều hòa và mạch điện xoay chiều sang dạng số phức (phasor).',
    ['euler', 'số phức', 'phasor', 'lượng giác', 'giải tích']
  ),
  makeBuiltin(
    'builtin-math-matrix-2x2',
    'math_general',
    'Định thức & Nghịch đảo ma trận 2×2',
    'A^{-1} = \\frac{1}{ad - bc}\\begin{pmatrix} d & -b \\\\ -c & a \\end{pmatrix}, \\quad \\det(A) = ad - bc \\neq 0',
    'latex',
    'A = [[a, b], [c, d]]; ma trận khả nghịch khi và chỉ khi det(A) ≠ 0',
    'Mẹo nhớ: Đổi chỗ đường chéo chính (a ↔ d), đổi dấu đường chéo phụ (-b, -c), rồi chia cho định thức det(A).',
    ['ma trận', 'nghịch đảo', 'định thức', 'đại số tuyến tính', 'matrix']
  ),
  makeBuiltin(
    'builtin-math-taylor',
    'math_general',
    'Khai triển chuỗi Taylor quanh x₀',
    'f(x) = \\sum_{n=0}^{\\infty} \\frac{f^{(n)}(x_0)}{n!}(x - x_0)^n',
    'latex',
    'f^(n)(x₀): đạo hàm cấp n tại x₀; khi x₀ = 0 gọi là chuỗi Maclaurin',
    'Chuỗi hay dùng: e^x ≈ 1 + x + x²/2!, sin(x) ≈ x - x³/6, cos(x) ≈ 1 - x²/2 khi x nhỏ (rad).',
    ['taylor', 'maclaurin', 'chuỗi', 'xấp xỉ', 'giải tích']
  ),
  makeBuiltin(
    'builtin-math-bayes',
    'math_general',
    'Định lý xác suất Bayes',
    'P(A \\mid B) = \\frac{P(B \\mid A) P(A)}{P(B)}',
    'latex',
    'P(A): xác suất tiên nghiệm (prior), P(B|A): likelihood, P(A|B): xác suất hậu nghiệm (posterior)',
    'Mẫu số tính theo xác suất toàn phần: P(B) = P(B|A)P(A) + P(B|Aᶜ)P(Aᶜ). Nền tảng của Naive Bayes & suy luận thống kê.',
    ['bayes', 'xác suất', 'thống kê', 'posterior', 'probability']
  ),
];

const BUILTIN_ID_SET = new Set(BUILTIN_STEM_CHEATSHEET.map((item) => item.id));

/**
 * Chuẩn hóa khóa vân tay công thức để khử trùng lặp thông minh.
 */
export function normalizeFormulaFingerprint(domain: LabFormulaDomain, formula: string): string {
  const cleaned = String(formula || '')
    .trim()
    .replace(/^\$\$([\s\S]*)\$\$$/, '$1')
    .replace(/^\\\(([\s\S]*)\\\)$/, '$1')
    .replace(/^\\\[([\s\S]*)\\\]$/, '$1')
    .replace(/^\$([\s\S]*)\$$/, '$1')
    .replace(/\s+/g, '')
    .toLowerCase();
  return `${domain}::${cleaned}`;
}

/**
 * Tự động nhận diện chuyên mục STEM từ nội dung văn bản / công thức.
 */
export function inferLabDomainFromText(text: string): LabFormulaDomain {
  const folded = foldVietnameseText(text || '');
  const raw = String(text || '');

  if (/\\ce\{|ph\s*=|poh\s*=|mol|nồng độ|nong do|haber|nernst|pv\s*=\s*nrt|axit|bazo|h2so4|naoh|hcl|nh3|c6h12o6/i.test(raw + ' ' + folded)) {
    if (/c6h12o6|atp|krebs|ho hap te bao|dna|adn|rna|mrna|codon|enzyme|hardy/i.test(folded)) {
      return 'biology';
    }
    return 'chemistry';
  }
  if (/hardy|weinberg|michaelis|menten|enzyme|\bdna\b|\badn\b|\brna\b|mrna|codon|protein|nucleotit|di truyen|sinh hoc|atp|krebs/i.test(folded)) {
    return 'biology';
  }
  if (/\bohm\b|v\s*=\s*i\s*\*?\s*r|phan ap|dien tro|vach mau|led|loc rc|tan so cat|rlc|cong huong|mach dien|tu dien|cuon cam|f_c|f_0|dien tu/i.test(folded + ' ' + raw)) {
    return 'electronics';
  }
  if (/master theorem|dinh ly tho|big-?o|o\((?:1|n|log|v|2\^)|dijkstra|\bbfs\b|\bdfs\b|bitwise|thuat toan|do phuc tap|def\s+|function\s+|for\s*\(|while\s*\(|<<|>>|\^/i.test(folded + ' ' + raw)) {
    return 'code_algo';
  }
  if (/nem xien|quy dao|tam xa|newton|momen|co nang|dong nang|the nang|dao dong|song dung|buoc song|gia toc|van toc|vat ly|co hoc|suvat|mgh|\bshm\b/i.test(folded)) {
    return 'physics_mech';
  }
  return 'math_general';
}

/**
 * Chuẩn hóa đối tượng LabFormulaVaultState an toàn từ dữ liệu AsyncStorage / Backup JSON.
 */
export function normalizeLabFormulaVault(raw: any): LabFormulaVaultState {
  if (!raw || typeof raw !== 'object') {
    return createEmptyLabFormulaVault();
  }

  const rawEntries = Array.isArray(raw.entries) ? raw.entries : [];
  const dedupeById = new Map<string, LabFormulaEntry>();
  for (const item of rawEntries) {
    if (!item || typeof item !== 'object') continue;
    const id = clampText(item.id, 64);
    const title = clampText(item.title, 90);
    const formula = clampText(item.formula, 480);
    if (!id || !title || !formula || BUILTIN_ID_SET.has(id)) continue;

    const domain: LabFormulaDomain = isValidDomain(item.domain)
      ? item.domain
      : inferLabDomainFromText(`${title} ${formula}`);
    const formulaKind: 'latex' | 'code' | 'text' =
      item.formulaKind === 'code' || item.formulaKind === 'text' ? item.formulaKind : 'latex';

    const createdAt =
      typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
        ? item.createdAt
        : Date.now();
    const updatedAt =
      typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt)
        ? item.updatedAt
        : createdAt;

    const entry: LabFormulaEntry = {
      id,
      domain,
      title,
      formula,
      formulaKind,
      ...(item.variables ? { variables: clampText(item.variables, 240) } : {}),
      ...(item.note ? { note: clampText(item.note, 280) } : {}),
      tags: sanitizeTags(item.tags),
      ...(item.sourceLabel ? { sourceLabel: clampText(item.sourceLabel, 32) } : {}),
      ...(item.sourceSessionId ? { sourceSessionId: clampText(item.sourceSessionId, 64) } : {}),
      isBuiltin: false,
      pinned: Boolean(item.pinned),
      createdAt,
      updatedAt,
      srs: normalizeSrsState(item.srs),
    };

    const existing = dedupeById.get(id);
    if (!existing || entry.updatedAt >= existing.updatedAt) {
      dedupeById.set(id, entry);
    }
  }

  let entries = Array.from(dedupeById.values());
  if (entries.length > MAX_CUSTOM_LAB_ENTRIES) {
    entries = pruneLabCustomEntries(entries, MAX_CUSTOM_LAB_ENTRIES);
  }

  const builtinSrsMap: Record<string, FlashcardSrsState> = {};
  if (raw.builtinSrsMap && typeof raw.builtinSrsMap === 'object' && !Array.isArray(raw.builtinSrsMap)) {
    for (const [key, val] of Object.entries(raw.builtinSrsMap)) {
      if (!BUILTIN_ID_SET.has(key)) continue;
      builtinSrsMap[key] = normalizeSrsState(val);
    }
  }

  const builtinPinnedSet = new Set<string>();
  if (Array.isArray(raw.builtinPinnedIds)) {
    for (const id of raw.builtinPinnedIds) {
      if (typeof id === 'string' && BUILTIN_ID_SET.has(id)) {
        builtinPinnedSet.add(id);
      }
    }
  }

  return {
    entries,
    builtinSrsMap,
    builtinPinnedIds: Array.from(builtinPinnedSet),
    updatedAt:
      typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
        ? raw.updatedAt
        : Date.now(),
  };
}

/**
 * Dọn các mục cá nhân vượt trần 150: ưu tiên giữ lại toàn bộ mục đã ghim (pinned),
 * chỉ loại bỏ các mục chưa ghim có updatedAt cũ nhất.
 */
function pruneLabCustomEntries(entries: LabFormulaEntry[], limit: number): LabFormulaEntry[] {
  if (entries.length <= limit) return entries;
  const pinned = entries.filter((e) => e.pinned);
  const unpinned = entries
    .filter((e) => !e.pinned)
    .sort((a, b) => b.updatedAt - a.updatedAt);

  if (pinned.length >= limit) {
    return pinned.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, limit);
  }
  const keepUnpinnedCount = Math.max(0, limit - pinned.length);
  return [...pinned, ...unpinned.slice(0, keepUnpinnedCount)].sort(
    (a, b) => b.updatedAt - a.updatedAt
  );
}

/**
 * Hợp nhất danh sách 30 công thức cốt lõi (hydrate SRS + pin từ vault) với mục cá nhân.
 */
export function getAllLabFormulaEntries(vault?: LabFormulaVaultState | null): LabFormulaEntry[] {
  const norm = normalizeLabFormulaVault(vault);
  const pinnedSet = new Set(norm.builtinPinnedIds);

  const hydratedBuiltins: LabFormulaEntry[] = BUILTIN_STEM_CHEATSHEET.map((item) => ({
    ...item,
    isBuiltin: true,
    pinned: pinnedSet.has(item.id),
    srs: norm.builtinSrsMap[item.id] ? { ...norm.builtinSrsMap[item.id] } : createInitialSrsState(0),
  }));

  const sortedCustom = [...norm.entries].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return b.updatedAt - a.updatedAt;
  });

  return [...sortedCustom, ...hydratedBuiltins];
}

/**
 * Thuật toán Spaced Repetition SM-2 thuần cục bộ (0-token).
 */
export function reviewFlashcardSM2(
  srs: FlashcardSrsState | undefined | null,
  rating: SrsRating,
  now: number = Date.now()
): FlashcardSrsState {
  const cur = normalizeSrsState(srs);
  const ef = Math.max(1.3, cur.easeFactor || 2.5);

  if (rating === 'again') {
    return {
      intervalDays: 0,
      easeFactor: Number(Math.max(1.3, ef - 0.2).toFixed(2)),
      repetitions: 0,
      lapses: cur.lapses + 1,
      dueAt: now + AGAIN_DELAY_MS,
      lastReviewedAt: now,
    };
  }

  if (rating === 'hard') {
    const intervalDays =
      cur.repetitions === 0 ? 1 : Math.max(1, Math.round(Math.max(1, cur.intervalDays) * 1.2));
    return {
      intervalDays,
      easeFactor: Number(Math.max(1.3, ef - 0.15).toFixed(2)),
      repetitions: cur.repetitions + 1,
      lapses: cur.lapses,
      dueAt: now + intervalDays * DAY_MS,
      lastReviewedAt: now,
    };
  }

  if (rating === 'good') {
    const intervalDays =
      cur.repetitions === 0
        ? 1
        : cur.repetitions === 1
        ? 6
        : Math.max(1, Math.round(Math.max(1, cur.intervalDays) * ef));
    return {
      intervalDays,
      easeFactor: Number(ef.toFixed(2)),
      repetitions: cur.repetitions + 1,
      lapses: cur.lapses,
      dueAt: now + intervalDays * DAY_MS,
      lastReviewedAt: now,
    };
  }

  // easy
  const intervalDays =
    cur.repetitions === 0
      ? 4
      : Math.max(2, Math.round(Math.max(1, cur.intervalDays) * ef * 1.3));
  return {
    intervalDays,
    easeFactor: Number(Math.min(3.2, ef + 0.15).toFixed(2)),
    repetitions: cur.repetitions + 1,
    lapses: cur.lapses,
    dueAt: now + intervalDays * DAY_MS,
    lastReviewedAt: now,
  };
}

/**
 * Áp dụng kết quả chấm điểm SM-2 cho 1 thẻ (cá nhân hoặc cốt lõi) và trả về vault mới.
 */
export function applyFlashcardReviewToVault(
  vault: LabFormulaVaultState | undefined | null,
  entryId: string,
  rating: SrsRating,
  now: number = Date.now()
): { vault: LabFormulaVaultState; srs: FlashcardSrsState } {
  const cur = normalizeLabFormulaVault(vault);
  if (BUILTIN_ID_SET.has(entryId)) {
    const nextSrs = reviewFlashcardSM2(cur.builtinSrsMap[entryId], rating, now);
    return {
      srs: nextSrs,
      vault: {
        ...cur,
        builtinSrsMap: {
          ...cur.builtinSrsMap,
          [entryId]: nextSrs,
        },
        updatedAt: now,
      },
    };
  }

  let updatedSrs = reviewFlashcardSM2(undefined, rating, now);
  const nextEntries = cur.entries.map((entry) => {
    if (entry.id !== entryId) return entry;
    updatedSrs = reviewFlashcardSM2(entry.srs, rating, now);
    return {
      ...entry,
      srs: updatedSrs,
      updatedAt: now,
    };
  });

  return {
    srs: updatedSrs,
    vault: {
      ...cur,
      entries: nextEntries,
      updatedAt: now,
    },
  };
}

/**
 * Đảo trạng thái ghim cho thẻ cá nhân hoặc thẻ cốt lõi.
 */
export function togglePinLabFormula(
  vault: LabFormulaVaultState | undefined | null,
  entryId: string,
  now: number = Date.now()
): LabFormulaVaultState {
  const cur = normalizeLabFormulaVault(vault);
  if (BUILTIN_ID_SET.has(entryId)) {
    const exists = cur.builtinPinnedIds.includes(entryId);
    const nextPinned = exists
      ? cur.builtinPinnedIds.filter((id) => id !== entryId)
      : [entryId, ...cur.builtinPinnedIds];
    return {
      ...cur,
      builtinPinnedIds: nextPinned,
      updatedAt: now,
    };
  }

  return {
    ...cur,
    entries: cur.entries.map((e) =>
      e.id === entryId ? { ...e, pinned: !e.pinned, updatedAt: now } : e
    ),
    updatedAt: now,
  };
}

/**
 * Xóa 1 mục cá nhân khỏi vault (không bao giờ xóa 30 mục cốt lõi).
 */
export function deleteCustomLabFormula(
  vault: LabFormulaVaultState | undefined | null,
  entryId: string,
  now: number = Date.now()
): LabFormulaVaultState {
  const cur = normalizeLabFormulaVault(vault);
  if (BUILTIN_ID_SET.has(entryId)) return cur;
  return {
    ...cur,
    entries: cur.entries.filter((e) => e.id !== entryId),
    updatedAt: now,
  };
}

/**
 * Khử trùng lặp thông minh & lưu công thức cá nhân vào vault (trần <= 150 mục).
 */
export function upsertLabFormulaEntry(
  vault: LabFormulaVaultState | undefined | null,
  draft: LabFormulaDraft,
  now: number = Date.now()
): { status: 'created' | 'updated'; entry: LabFormulaEntry; vault: LabFormulaVaultState } {
  const cur = normalizeLabFormulaVault(vault);
  const formula = clampText(draft.formula, 480);
  const domain: LabFormulaDomain = isValidDomain(draft.domain)
    ? draft.domain
    : inferLabDomainFromText(`${draft.title || ''} ${formula} ${draft.note || ''}`);
  const title = clampText(draft.title || formula.slice(0, 60), 90) || 'Công thức STEM';
  const formulaKind: 'latex' | 'code' | 'text' =
    draft.formulaKind === 'code' || draft.formulaKind === 'text' ? draft.formulaKind : 'latex';
  const variables = clampText(draft.variables, 240) || undefined;
  const note = clampText(draft.note, 280) || undefined;
  const tags = sanitizeTags(draft.tags);
  const fingerprint = normalizeFormulaFingerprint(domain, formula);

  const existingIdx = cur.entries.findIndex(
    (e) =>
      (draft.id && e.id === draft.id) ||
      normalizeFormulaFingerprint(e.domain, e.formula) === fingerprint
  );

  if (existingIdx >= 0) {
    const existing = cur.entries[existingIdx];
    const mergedTags = sanitizeTags([...existing.tags, ...tags]);
    const updatedEntry: LabFormulaEntry = {
      ...existing,
      title: draft.title?.trim() ? title : existing.title,
      formula,
      formulaKind,
      variables: variables || existing.variables,
      note: note || existing.note,
      tags: mergedTags,
      sourceLabel: draft.sourceLabel ? clampText(draft.sourceLabel, 32) : existing.sourceLabel,
      sourceSessionId: draft.sourceSessionId
        ? clampText(draft.sourceSessionId, 64)
        : existing.sourceSessionId,
      pinned: typeof draft.pinned === 'boolean' ? draft.pinned : existing.pinned,
      updatedAt: now,
    };
    const nextEntries = [...cur.entries];
    nextEntries[existingIdx] = updatedEntry;
    return {
      status: 'updated',
      entry: updatedEntry,
      vault: {
        ...cur,
        entries: nextEntries,
        updatedAt: now,
      },
    };
  }

  const newId =
    draft.id && !BUILTIN_ID_SET.has(draft.id)
      ? clampText(draft.id, 64)
      : `labf_${now}_${Math.random().toString(36).slice(2, 7)}`;

  const createdEntry: LabFormulaEntry = {
    id: newId,
    domain,
    title,
    formula,
    formulaKind,
    ...(variables ? { variables } : {}),
    ...(note ? { note } : {}),
    tags,
    ...(draft.sourceLabel ? { sourceLabel: clampText(draft.sourceLabel, 32) } : {}),
    ...(draft.sourceSessionId ? { sourceSessionId: clampText(draft.sourceSessionId, 64) } : {}),
    isBuiltin: false,
    pinned: Boolean(draft.pinned),
    createdAt: now,
    updatedAt: now,
    srs: createInitialSrsState(0),
  };

  const nextEntries = pruneLabCustomEntries([createdEntry, ...cur.entries], MAX_CUSTOM_LAB_ENTRIES);

  return {
    status: 'created',
    entry: createdEntry,
    vault: {
      ...cur,
      entries: nextEntries,
      updatedAt: now,
    },
  };
}

/**
 * Tìm kiếm Cheatsheet ngoại tuyến hỗ trợ tiếng Việt không dấu (< 2ms).
 */
export function searchLabCheatsheet(
  allEntries: readonly LabFormulaEntry[],
  query: string,
  domainFilter?: LabFormulaDomain | 'all',
  onlyCustom: boolean = false,
  onlyPinned: boolean = false
): LabFormulaEntry[] {
  const foldedQuery = foldVietnameseText(query || '');
  const tokens = foldedQuery ? foldedQuery.split(/\s+/).filter(Boolean) : [];

  const scored: Array<{ entry: LabFormulaEntry; score: number }> = [];

  for (const entry of allEntries) {
    if (domainFilter && domainFilter !== 'all' && entry.domain !== domainFilter) continue;
    if (onlyCustom && entry.isBuiltin) continue;
    if (onlyPinned && !entry.pinned) continue;

    if (tokens.length === 0) {
      const baseScore = (entry.pinned ? 100 : 0) + (entry.isBuiltin ? 0 : 20);
      scored.push({ entry, score: baseScore });
      continue;
    }

    const foldedTitle = foldVietnameseText(entry.title);
    const foldedFormula = foldVietnameseText(entry.formula);
    const foldedVars = foldVietnameseText(entry.variables || '');
    const foldedNote = foldVietnameseText(entry.note || '');
    const foldedTags = entry.tags.map(foldVietnameseText).join(' ');
    const domainMeta = LAB_DOMAIN_META[entry.domain];
    const foldedDomain = foldVietnameseText(
      `${domainMeta.label} ${domainMeta.shortLabel} ${domainMeta.keywords.join(' ')}`
    );
    const haystack = `${foldedTitle} ${foldedFormula} ${foldedVars} ${foldedNote} ${foldedTags} ${foldedDomain}`;

    // Toàn bộ token truy vấn phải khớp (hoặc khớp cụm trực tiếp)
    let matchedCount = 0;
    let score = 0;

    if (foldedTitle.includes(foldedQuery)) {
      score += 120;
    } else if (foldedTags.includes(foldedQuery)) {
      score += 80;
    } else if (foldedFormula.includes(foldedQuery)) {
      score += 60;
    }

    for (const tok of tokens) {
      if (!haystack.includes(tok)) continue;
      matchedCount += 1;
      if (foldedTitle.includes(tok)) score += 35;
      else if (foldedTags.includes(tok)) score += 24;
      else if (foldedFormula.includes(tok)) score += 18;
      else if (foldedVars.includes(tok)) score += 12;
      else if (foldedNote.includes(tok)) score += 10;
      else if (foldedDomain.includes(tok)) score += 8;
    }

    if (matchedCount === tokens.length) {
      if (entry.pinned) score += 25;
      if (!entry.isBuiltin) score += 8;
      scored.push({ entry, score });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (Boolean(a.entry.pinned) !== Boolean(b.entry.pinned)) return a.entry.pinned ? -1 : 1;
    return b.entry.updatedAt - a.entry.updatedAt;
  });

  return scored.map((s) => s.entry);
}

/**
 * Lấy hàng đợi thẻ Flashcards đến hạn ôn tập (dueAt <= now).
 * Ưu tiên thẻ cá nhân và thẻ quá hạn lâu nhất lên trước.
 */
export function getDueFlashcards(
  allEntries: readonly LabFormulaEntry[],
  domainFilter?: LabFormulaDomain | 'all',
  now: number = Date.now()
): LabFormulaEntry[] {
  const due = allEntries.filter((entry) => {
    if (domainFilter && domainFilter !== 'all' && entry.domain !== domainFilter) return false;
    const dueAt = entry.srs?.dueAt ?? 0;
    return dueAt <= now;
  });

  return due.sort((a, b) => {
    // 1. Ưu tiên thẻ cá nhân trước thẻ cốt lõi
    const aCustom = a.isBuiltin ? 0 : 1;
    const bCustom = b.isBuiltin ? 0 : 1;
    if (aCustom !== bCustom) return bCustom - aCustom;

    // 2. Thẻ đã từng ôn nhưng quá hạn (dueAt > 0) xếp trước theo thời điểm quá hạn lâu nhất
    const aDue = a.srs?.dueAt ?? 0;
    const bDue = b.srs?.dueAt ?? 0;
    const aReviewedOverdue = aDue > 0 ? 1 : 0;
    const bReviewedOverdue = bDue > 0 ? 1 : 0;
    if (aReviewedOverdue !== bReviewedOverdue) return bReviewedOverdue - aReviewedOverdue;
    if (aDue !== bDue) return aDue - bDue;

    // 3. Ưu tiên thẻ đã ghim
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return b.updatedAt - a.updatedAt;
  });
}

/**
 * Thống kê tổng quan Sổ tay Lab & tiến độ Flashcards theo từng môn STEM.
 */
export function getLabVaultStats(
  allEntries: readonly LabFormulaEntry[],
  now: number = Date.now()
): LabVaultStats {
  const byDomain: Record<LabFormulaDomain, LabVaultDomainStats> = {
    physics_mech: { total: 0, custom: 0, due: 0 },
    chemistry: { total: 0, custom: 0, due: 0 },
    biology: { total: 0, custom: 0, due: 0 },
    electronics: { total: 0, custom: 0, due: 0 },
    code_algo: { total: 0, custom: 0, due: 0 },
    math_general: { total: 0, custom: 0, due: 0 },
  };

  let customCount = 0;
  let builtinCount = 0;
  let dueCount = 0;
  let masteredCount = 0;

  for (const entry of allEntries) {
    const bucket = byDomain[entry.domain] || byDomain.math_general;
    bucket.total += 1;
    if (entry.isBuiltin) builtinCount += 1;
    else {
      customCount += 1;
      bucket.custom += 1;
    }

    const isDue = (entry.srs?.dueAt ?? 0) <= now;
    if (isDue) {
      dueCount += 1;
      bucket.due += 1;
    } else if ((entry.srs?.repetitions ?? 0) >= 1) {
      masteredCount += 1;
    }
  }

  return {
    total: allEntries.length,
    customCount,
    builtinCount,
    dueCount,
    masteredCount,
    byDomain,
  };
}

/**
 * Rút gọn 1–2 câu giải thích liền kề từ nội dung tin nhắn để làm ghi chú mặt sau Flashcard.
 */
function extractShortExplanationNote(rawText: string, excludeSnippet?: string): string | undefined {
  if (!rawText) return undefined;
  let cleaned = rawText
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    .replace(/\\\[[\s\S]*?\\\]/g, ' ');

  if (excludeSnippet) {
    cleaned = cleaned.split(excludeSnippet).join(' ');
  }

  const lines = cleaned
    .split(/\r?\n+/)
    .map((line) => line.replace(/^[#>*\-•\d.)\s]+/, '').trim())
    .filter((line) => line.length >= 12 && !/^[\s$=`~|]+$/.test(line));

  if (lines.length === 0) return undefined;
  const joined = lines.slice(0, 2).join(' ').replace(/\s+/g, ' ').trim();
  return clampText(joined, 260) || undefined;
}

/**
 * Bộ trích xuất công thức tự động từ tin nhắn / thẻ STEM.
 * Ưu tiên:
 * 1) pyodideResult / pyodideMeta (latex)
 * 2) chemistryResult / chemistryMeta
 * 3) electronicsResult / electronicsMeta
 * 4) algorithmLabMeta / algorithmMeta
 * 5) paperRagMeta
 * 6) Khối $$...$$ / \[...\] / \ce{...} đầu tiên trong text
 * 7) Khối code thuật toán ngắn <= 16 dòng trong text
 */
export function extractSaveableFormulaFromMessage(message: any): LabFormulaDraft | null {
  if (!message || typeof message !== 'object') return null;
  const text = typeof message.text === 'string' ? message.text : '';
  const sessionId = typeof message.sessionId === 'string' ? message.sessionId : undefined;

  // (1) Pyodide WASM (pyodideResult hoặc pyodideMeta)
  const pyodide = message.pyodideResult || message.pyodideMeta;
  if (pyodide && (pyodide.latex || pyodide.resultText)) {
    const formula = clampText(pyodide.latex || pyodide.resultText, 480);
    if (formula) {
      const domain = inferLabDomainFromText(`${formula} ${text}`);
      return {
        domain,
        title: clampText(pyodide.title || 'Kết quả biểu tượng Pyodide / SymPy', 90),
        formula,
        formulaKind: pyodide.latex ? 'latex' : 'text',
        note: extractShortExplanationNote(text, formula) || clampText(pyodide.resultText, 240) || undefined,
        tags: ['pyodide', 'sympy'],
        sourceLabel: 'Pyodide',
        sourceSessionId: sessionId,
      };
    }
  }

  // (2) Chemistry Engine (chemistryResult hoặc chemistryMeta)
  const chem = message.chemistryResult || message.chemistryMeta;
  if (chem && (chem.latexCe || chem.balancedText || chem.formula)) {
    const formula = clampText(chem.latexCe || chem.balancedText || chem.formula, 480);
    if (formula) {
      return {
        domain: 'chemistry',
        title: clampText(chem.headline || chem.iupacName || 'Công thức / Phản ứng Hóa học', 90),
        formula,
        formulaKind: chem.latexCe ? 'latex' : 'text',
        variables: chem.molarMass
          ? clampText(`M = ${chem.molarMass} g/mol`, 240)
          : undefined,
        note:
          clampText(chem.summaryText || chem.note || '', 260) ||
          extractShortExplanationNote(text, formula),
        tags: ['chemistry', chem.task || 'lab'].filter(Boolean),
        sourceLabel: 'Chemistry',
        sourceSessionId: sessionId,
      };
    }
  }

  // (3) Electronics Circuit Calculator (electronicsResult hoặc electronicsMeta)
  const elec = message.electronicsResult || message.electronicsMeta;
  if (elec && (elec.formulaLatex || elec.summaryText)) {
    const formula = clampText(elec.formulaLatex || elec.summaryText, 480);
    if (formula) {
      const vars = Array.isArray(elec.metrics)
        ? clampText(
            elec.metrics
              .slice(0, 3)
              .map((m: any) => `${m.label}: ${m.value}`)
              .join(' | '),
            240
          )
        : undefined;
      return {
        domain: 'electronics',
        title: clampText(elec.title || 'Công thức Mạch Điện tử', 90),
        formula,
        formulaKind: elec.formulaLatex ? 'latex' : 'text',
        variables: vars,
        note: clampText(elec.summaryText || '', 260) || extractShortExplanationNote(text, formula),
        tags: ['electronics', String(elec.tool || 'circuit').toLowerCase()],
        sourceLabel: 'Electronics',
        sourceSessionId: sessionId,
      };
    }
  }

  // (4) Algorithm & Complexity Lab (algorithmLabMeta hoặc algorithmMeta)
  const algo = message.algorithmLabMeta || message.algorithmMeta;
  if (algo) {
    const timeComp = algo.timeComplexity || algo.bigO || '';
    const spaceComp = algo.spaceComplexity || '';
    const formula = timeComp
      ? clampText(
          spaceComp
            ? `\\text{Time}: ${timeComp}, \\quad \\text{Space}: ${spaceComp}`
            : String(timeComp),
          480
        )
      : clampText(algo.codeSnippet || algo.summary || '', 480);
    if (formula) {
      const isLatex = Boolean(timeComp);
      return {
        domain: 'code_algo',
        title: clampText(algo.algorithmName || algo.title || 'Phân tích Độ phức tạp Thuật toán', 90),
        formula,
        formulaKind: isLatex ? 'latex' : 'code',
        note:
          clampText(algo.summary || algo.note || '', 260) ||
          extractShortExplanationNote(text, formula),
        tags: ['algorithm', 'big-o'],
        sourceLabel: 'Algorithm',
        sourceSessionId: sessionId,
      };
    }
  }

  // (5) Paper Evidence Card (paperRagMeta)
  const paperMeta = message.paperRagMeta;
  if (paperMeta && Array.isArray(paperMeta.papers) && paperMeta.papers.length > 0) {
    const top = paperMeta.papers[0];
    const citeLine = [
      top.arxivId ? `arXiv:${top.arxivId}` : top.doi ? `DOI:${top.doi}` : '',
      Array.isArray(top.authors) && top.authors.length > 0 ? top.authors.slice(0, 2).join(', ') : '',
      top.year ? `(${top.year})` : '',
      top.venue || '',
    ]
      .filter(Boolean)
      .join(' • ');
    const formula = clampText(citeLine || top.title, 480);
    if (formula) {
      return {
        domain: inferLabDomainFromText(`${top.title} ${top.tldr || ''}`),
        title: clampText(top.title || 'Trích dẫn bài báo khoa học', 90),
        formula,
        formulaKind: 'text',
        note: clampText(top.tldr || '', 260) || extractShortExplanationNote(text),
        tags: ['arxiv', 'paper', top.venue ? String(top.venue).slice(0, 18) : 'research'].filter(Boolean),
        sourceLabel: 'ArXiv',
        sourceSessionId: sessionId,
      };
    }
  }

  // (6) Khối $$...$$ / \[...\] / \ce{...} đầu tiên trong nội dung text
  if (text) {
    const displayDollarMatch = text.match(/\$\$([\s\S]+?)\$\$/);
    const displayBracketMatch = text.match(/\\\[([\s\S]+?)\\\]/);
    const ceMatch = text.match(/\\ce\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/);

    const matchedRaw = displayDollarMatch
      ? displayDollarMatch[1].trim()
      : displayBracketMatch
      ? displayBracketMatch[1].trim()
      : ceMatch
      ? ceMatch[0].trim()
      : '';

    if (matchedRaw) {
      const fullMatchedToken = displayDollarMatch
        ? displayDollarMatch[0]
        : displayBracketMatch
        ? displayBracketMatch[0]
        : ceMatch![0];
      const domain = ceMatch && !displayDollarMatch && !displayBracketMatch
        ? 'chemistry'
        : inferLabDomainFromText(`${matchedRaw} ${text}`);

      // Tìm tiêu đề gần nhất phía trước công thức
      const beforeText: string = text.slice(0, Math.max(0, text.indexOf(fullMatchedToken)));
      const headingLine = beforeText
        .split(/\r?\n/)
        .map((l: string) => l.replace(/^[#>*\-•\d.)\s]+/, '').replace(/\*\*/g, '').replace(/:$/, '').trim())
        .filter((l: string) => l.length >= 4 && l.length <= 85)
        .pop();

      return {
        domain,
        title: clampText(headingLine || `Công thức ${LAB_DOMAIN_META[domain].shortLabel}`, 90),
        formula: clampText(matchedRaw, 480),
        formulaKind: 'latex',
        note: extractShortExplanationNote(text, fullMatchedToken),
        tags: [LAB_DOMAIN_META[domain].shortLabel.toLowerCase()],
        sourceLabel: 'Chat',
        sourceSessionId: sessionId,
      };
    }

    // (7) Khối code thuật toán ngắn <= 16 dòng
    const codeMatch = text.match(/```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/);
    if (codeMatch && codeMatch[2]) {
      const codeBody = codeMatch[2].trim();
      const lines = codeBody.split(/\r?\n/);
      if (codeBody.length > 0 && lines.length <= 16) {
        const lang = (codeMatch[1] || 'code').trim().toLowerCase();
        return {
          domain: 'code_algo',
          title: clampText(`Đoạn mã ${lang.toUpperCase()} ngắn`, 90),
          formula: clampText(codeBody, 480),
          formulaKind: 'code',
          note: extractShortExplanationNote(text, codeMatch[0]),
          tags: [lang || 'code', 'snippet'],
          sourceLabel: 'Chat',
          sourceSessionId: sessionId,
        };
      }
    }
  }

  return null;
}

/**
 * Bộ xuất Cheatsheet Markdown 0-token (nhóm theo chuyên mục kèm block $$...$$).
 */
export function exportLabCheatsheetMarkdown(
  entries: readonly LabFormulaEntry[],
  title: string = 'Sổ tay Công thức STEM — Tomorrow Lab'
): string {
  const lines: string[] = [`# ${title}`, ''];

  if (!entries || entries.length === 0) {
    lines.push('_Chưa có công thức nào trong danh sách._');
    return lines.join('\n');
  }

  const grouped = new Map<LabFormulaDomain, LabFormulaEntry[]>();
  for (const domain of LAB_DOMAINS) {
    grouped.set(domain, []);
  }
  for (const entry of entries) {
    const bucket = grouped.get(entry.domain) || grouped.get('math_general')!;
    bucket.push(entry);
  }

  for (const domain of LAB_DOMAINS) {
    const list = grouped.get(domain) || [];
    if (list.length === 0) continue;
    lines.push(`## ${LAB_DOMAIN_META[domain].label} (${list.length})`, '');
    for (const item of list) {
      lines.push(`### ${item.title}${item.pinned ? ' ★' : ''}`);
      if (item.formulaKind === 'latex') {
        lines.push('$$', item.formula, '$$');
      } else if (item.formulaKind === 'code') {
        lines.push('```text', item.formula, '```');
      } else {
        lines.push(`> ${item.formula.replace(/\n/g, '\n> ')}`);
      }
      if (item.variables) {
        lines.push(`- **Biến & Đơn vị:** ${item.variables}`);
      }
      if (item.note) {
        lines.push(`- **Ghi chú:** ${item.note}`);
      }
      lines.push('');
    }
  }

  return lines.join('\n').trim();
}

/**
 * Gộp 2 LabFormulaVaultState cho chế độ MERGE của backupService.ts:
 * - Gộp entries theo id (giữ bản có updatedAt mới hơn, trần <= 150)
 * - Gộp builtinSrsMap theo lastReviewedAt mới hơn
 * - Gộp builtinPinnedIds không trùng lặp
 */
export function mergeLabFormulaVaults(
  currentRaw?: LabFormulaVaultState | null,
  incomingRaw?: LabFormulaVaultState | null
): LabFormulaVaultState {
  const cur = normalizeLabFormulaVault(currentRaw);
  const inc = normalizeLabFormulaVault(incomingRaw);

  const entryMap = new Map<string, LabFormulaEntry>();
  for (const entry of cur.entries) {
    entryMap.set(entry.id, entry);
  }
  for (const entry of inc.entries) {
    const existing = entryMap.get(entry.id);
    if (!existing || entry.updatedAt > existing.updatedAt) {
      entryMap.set(entry.id, entry);
    }
  }

  const mergedEntries = pruneLabCustomEntries(
    Array.from(entryMap.values()),
    MAX_CUSTOM_LAB_ENTRIES
  );

  const mergedBuiltinSrs: Record<string, FlashcardSrsState> = { ...cur.builtinSrsMap };
  for (const [id, srs] of Object.entries(inc.builtinSrsMap)) {
    const existing = mergedBuiltinSrs[id];
    if (!existing || (srs.lastReviewedAt || 0) > (existing.lastReviewedAt || 0)) {
      mergedBuiltinSrs[id] = srs;
    }
  }

  const mergedPins = Array.from(new Set([...cur.builtinPinnedIds, ...inc.builtinPinnedIds]));

  return {
    entries: mergedEntries,
    builtinSrsMap: mergedBuiltinSrs,
    builtinPinnedIds: mergedPins,
    updatedAt: Math.max(cur.updatedAt || 0, inc.updatedAt || 0, Date.now()),
  };
}
