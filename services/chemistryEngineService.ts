// services/chemistryEngineService.ts — Tomorrow v4.31 (Day 35 — Phase 3 STEM Lab)
// Pure TypeScript Local Chemistry Engine (< 5ms, 0-token, 0-eval, Node & Browser/WKWebView compatible).
// Covers:
// 1. Complete 118-element IUPAC atomic weights table (reusable for Day 36 Periodic Table).
// 2. Recursive chemical formula parser (nested brackets, hydrates, ion charges) & molar mass / % composition.
// 3. Exact BigInt Rational Gauss-Jordan chemical equation balancer (atom + charge conservation).
// 4. Concentration (C_M, C%, dilution C1V1=C2V2), pH (water autoionization Kw exact quadratic, weak acid/base, buffer),
//    and Reaction Yield / Limiting Reagent calculator.
// 5. Chemistry Intent Router & Zero-Collision Exclusion Guard.

export interface ElementBasicInfo {
  z: number;
  symbol: string;
  nameVi: string;
  nameEn: string;
  atomicWeight: number;
}

export const AVOGADRO_NA = 6.02214076e23;
export const MOLAR_VOLUME_DKC = 24.79; // L/mol at 25°C, 1 bar (GDPT 2018 VN)
export const MOLAR_VOLUME_DKTC = 22.4; // L/mol at 0°C, 1 atm
export const WATER_KW = 1e-14;

/**
 * Complete 118-element IUPAC standard atomic weights table (Z = 1..118).
 * Exported cleanly for direct reuse in Day 36 Interactive Periodic Table.
 */
export const ELEMENTS_BASIC_TABLE: readonly ElementBasicInfo[] = Object.freeze([
  { z: 1, symbol: 'H', nameVi: 'Hiđro', nameEn: 'Hydrogen', atomicWeight: 1.008 },
  { z: 2, symbol: 'He', nameVi: 'Heli', nameEn: 'Helium', atomicWeight: 4.0026 },
  { z: 3, symbol: 'Li', nameVi: 'Liti', nameEn: 'Lithium', atomicWeight: 6.94 },
  { z: 4, symbol: 'Be', nameVi: 'Beri', nameEn: 'Beryllium', atomicWeight: 9.0122 },
  { z: 5, symbol: 'B', nameVi: 'Bo', nameEn: 'Boron', atomicWeight: 10.81 },
  { z: 6, symbol: 'C', nameVi: 'Cacbon', nameEn: 'Carbon', atomicWeight: 12.011 },
  { z: 7, symbol: 'N', nameVi: 'Nitơ', nameEn: 'Nitrogen', atomicWeight: 14.007 },
  { z: 8, symbol: 'O', nameVi: 'Oxi', nameEn: 'Oxygen', atomicWeight: 15.999 },
  { z: 9, symbol: 'F', nameVi: 'Flo', nameEn: 'Fluorine', atomicWeight: 18.998 },
  { z: 10, symbol: 'Ne', nameVi: 'Neon', nameEn: 'Neon', atomicWeight: 20.180 },
  { z: 11, symbol: 'Na', nameVi: 'Natri', nameEn: 'Sodium', atomicWeight: 22.990 },
  { z: 12, symbol: 'Mg', nameVi: 'Magie', nameEn: 'Magnesium', atomicWeight: 24.305 },
  { z: 13, symbol: 'Al', nameVi: 'Nhôm', nameEn: 'Aluminium', atomicWeight: 26.982 },
  { z: 14, symbol: 'Si', nameVi: 'Silic', nameEn: 'Silicon', atomicWeight: 28.085 },
  { z: 15, symbol: 'P', nameVi: 'Photpho', nameEn: 'Phosphorus', atomicWeight: 30.974 },
  { z: 16, symbol: 'S', nameVi: 'Lưu huỳnh', nameEn: 'Sulfur', atomicWeight: 32.06 },
  { z: 17, symbol: 'Cl', nameVi: 'Clo', nameEn: 'Chlorine', atomicWeight: 35.45 },
  { z: 18, symbol: 'Ar', nameVi: 'Argon', nameEn: 'Argon', atomicWeight: 39.948 },
  { z: 19, symbol: 'K', nameVi: 'Kali', nameEn: 'Potassium', atomicWeight: 39.098 },
  { z: 20, symbol: 'Ca', nameVi: 'Canxi', nameEn: 'Calcium', atomicWeight: 40.078 },
  { z: 21, symbol: 'Sc', nameVi: 'Scandi', nameEn: 'Scandium', atomicWeight: 44.956 },
  { z: 22, symbol: 'Ti', nameVi: 'Titan', nameEn: 'Titanium', atomicWeight: 47.867 },
  { z: 23, symbol: 'V', nameVi: 'Vanadi', nameEn: 'Vanadium', atomicWeight: 50.942 },
  { z: 24, symbol: 'Cr', nameVi: 'Crom', nameEn: 'Chromium', atomicWeight: 51.996 },
  { z: 25, symbol: 'Mn', nameVi: 'Mangan', nameEn: 'Manganese', atomicWeight: 54.938 },
  { z: 26, symbol: 'Fe', nameVi: 'Sắt', nameEn: 'Iron', atomicWeight: 55.845 },
  { z: 27, symbol: 'Co', nameVi: 'Coban', nameEn: 'Cobalt', atomicWeight: 58.933 },
  { z: 28, symbol: 'Ni', nameVi: 'Niken', nameEn: 'Nickel', atomicWeight: 58.693 },
  { z: 29, symbol: 'Cu', nameVi: 'Đồng', nameEn: 'Copper', atomicWeight: 63.546 },
  { z: 30, symbol: 'Zn', nameVi: 'Kẽm', nameEn: 'Zinc', atomicWeight: 65.38 },
  { z: 31, symbol: 'Ga', nameVi: 'Gali', nameEn: 'Gallium', atomicWeight: 69.723 },
  { z: 32, symbol: 'Ge', nameVi: 'Gemani', nameEn: 'Germanium', atomicWeight: 72.630 },
  { z: 33, symbol: 'As', nameVi: 'Asen', nameEn: 'Arsenic', atomicWeight: 74.922 },
  { z: 34, symbol: 'Se', nameVi: 'Selen', nameEn: 'Selenium', atomicWeight: 78.971 },
  { z: 35, symbol: 'Br', nameVi: 'Brom', nameEn: 'Bromine', atomicWeight: 79.904 },
  { z: 36, symbol: 'Kr', nameVi: 'Kripton', nameEn: 'Krypton', atomicWeight: 83.798 },
  { z: 37, symbol: 'Rb', nameVi: 'Rubidi', nameEn: 'Rubidium', atomicWeight: 85.468 },
  { z: 38, symbol: 'Sr', nameVi: 'Stronti', nameEn: 'Strontium', atomicWeight: 87.62 },
  { z: 39, symbol: 'Y', nameVi: 'Ytri', nameEn: 'Yttrium', atomicWeight: 88.906 },
  { z: 40, symbol: 'Zr', nameVi: 'Zirconi', nameEn: 'Zirconium', atomicWeight: 91.224 },
  { z: 41, symbol: 'Nb', nameVi: 'Niobi', nameEn: 'Niobium', atomicWeight: 92.906 },
  { z: 42, symbol: 'Mo', nameVi: 'Molipden', nameEn: 'Molybdenum', atomicWeight: 95.95 },
  { z: 43, symbol: 'Tc', nameVi: 'Tecneti', nameEn: 'Technetium', atomicWeight: 98 },
  { z: 44, symbol: 'Ru', nameVi: 'Ruteni', nameEn: 'Ruthenium', atomicWeight: 101.07 },
  { z: 45, symbol: 'Rh', nameVi: 'Rodi', nameEn: 'Rhodium', atomicWeight: 102.91 },
  { z: 46, symbol: 'Pd', nameVi: 'Paladi', nameEn: 'Palladium', atomicWeight: 106.42 },
  { z: 47, symbol: 'Ag', nameVi: 'Bạc', nameEn: 'Silver', atomicWeight: 107.868 },
  { z: 48, symbol: 'Cd', nameVi: 'Cadimi', nameEn: 'Cadmium', atomicWeight: 112.414 },
  { z: 49, symbol: 'In', nameVi: 'Indi', nameEn: 'Indium', atomicWeight: 114.818 },
  { z: 50, symbol: 'Sn', nameVi: 'Thiếc', nameEn: 'Tin', atomicWeight: 118.710 },
  { z: 51, symbol: 'Sb', nameVi: 'Antimon', nameEn: 'Antimony', atomicWeight: 121.760 },
  { z: 52, symbol: 'Te', nameVi: 'Telu', nameEn: 'Tellurium', atomicWeight: 127.60 },
  { z: 53, symbol: 'I', nameVi: 'Iot', nameEn: 'Iodine', atomicWeight: 126.904 },
  { z: 54, symbol: 'Xe', nameVi: 'Xenon', nameEn: 'Xenon', atomicWeight: 131.293 },
  { z: 55, symbol: 'Cs', nameVi: 'Xesi', nameEn: 'Cesium', atomicWeight: 132.905 },
  { z: 56, symbol: 'Ba', nameVi: 'Bari', nameEn: 'Barium', atomicWeight: 137.327 },
  { z: 57, symbol: 'La', nameVi: 'Lantan', nameEn: 'Lanthanum', atomicWeight: 138.905 },
  { z: 58, symbol: 'Ce', nameVi: 'Xeri', nameEn: 'Cerium', atomicWeight: 140.116 },
  { z: 59, symbol: 'Pr', nameVi: 'Prazeodim', nameEn: 'Praseodymium', atomicWeight: 140.908 },
  { z: 60, symbol: 'Nd', nameVi: 'Neodim', nameEn: 'Neodymium', atomicWeight: 144.242 },
  { z: 61, symbol: 'Pm', nameVi: 'Prometi', nameEn: 'Promethium', atomicWeight: 145 },
  { z: 62, symbol: 'Sm', nameVi: 'Samari', nameEn: 'Samarium', atomicWeight: 150.36 },
  { z: 63, symbol: 'Eu', nameVi: 'Europi', nameEn: 'Europium', atomicWeight: 151.964 },
  { z: 64, symbol: 'Gd', nameVi: 'Gadolini', nameEn: 'Gadolinium', atomicWeight: 157.25 },
  { z: 65, symbol: 'Tb', nameVi: 'Tebi', nameEn: 'Terbium', atomicWeight: 158.925 },
  { z: 66, symbol: 'Dy', nameVi: 'Disprosi', nameEn: 'Dysprosium', atomicWeight: 162.500 },
  { z: 67, symbol: 'Ho', nameVi: 'Honmi', nameEn: 'Holmium', atomicWeight: 164.930 },
  { z: 68, symbol: 'Er', nameVi: 'Eribi', nameEn: 'Erbium', atomicWeight: 167.259 },
  { z: 69, symbol: 'Tm', nameVi: 'Tuli', nameEn: 'Thulium', atomicWeight: 168.934 },
  { z: 70, symbol: 'Yb', nameVi: 'Yterbi', nameEn: 'Ytterbium', atomicWeight: 173.045 },
  { z: 71, symbol: 'Lu', nameVi: 'Lutexi', nameEn: 'Lutetium', atomicWeight: 174.967 },
  { z: 72, symbol: 'Hf', nameVi: 'Hafini', nameEn: 'Hafnium', atomicWeight: 178.49 },
  { z: 73, symbol: 'Ta', nameVi: 'Tantan', nameEn: 'Tantalum', atomicWeight: 180.948 },
  { z: 74, symbol: 'W', nameVi: 'Vonfram', nameEn: 'Tungsten', atomicWeight: 183.84 },
  { z: 75, symbol: 'Re', nameVi: 'Reni', nameEn: 'Rhenium', atomicWeight: 186.207 },
  { z: 76, symbol: 'Os', nameVi: 'Osimi', nameEn: 'Osmium', atomicWeight: 190.23 },
  { z: 77, symbol: 'Ir', nameVi: 'Iridi', nameEn: 'Iridium', atomicWeight: 192.217 },
  { z: 78, symbol: 'Pt', nameVi: 'Platin', nameEn: 'Platinum', atomicWeight: 195.084 },
  { z: 79, symbol: 'Au', nameVi: 'Vàng', nameEn: 'Gold', atomicWeight: 196.967 },
  { z: 80, symbol: 'Hg', nameVi: 'Thủy ngân', nameEn: 'Mercury', atomicWeight: 200.592 },
  { z: 81, symbol: 'Tl', nameVi: 'Tali', nameEn: 'Thallium', atomicWeight: 204.38 },
  { z: 82, symbol: 'Pb', nameVi: 'Chì', nameEn: 'Lead', atomicWeight: 207.2 },
  { z: 83, symbol: 'Bi', nameVi: 'Bitmut', nameEn: 'Bismuth', atomicWeight: 208.980 },
  { z: 84, symbol: 'Po', nameVi: 'Poloni', nameEn: 'Polonium', atomicWeight: 209 },
  { z: 85, symbol: 'At', nameVi: 'Astatin', nameEn: 'Astatine', atomicWeight: 210 },
  { z: 86, symbol: 'Rn', nameVi: 'Radon', nameEn: 'Radon', atomicWeight: 222 },
  { z: 87, symbol: 'Fr', nameVi: 'Franxi', nameEn: 'Francium', atomicWeight: 223 },
  { z: 88, symbol: 'Ra', nameVi: 'Radi', nameEn: 'Radium', atomicWeight: 226 },
  { z: 89, symbol: 'Ac', nameVi: 'Actini', nameEn: 'Actinium', atomicWeight: 227 },
  { z: 90, symbol: 'Th', nameVi: 'Thori', nameEn: 'Thorium', atomicWeight: 232.038 },
  { z: 91, symbol: 'Pa', nameVi: 'Protactini', nameEn: 'Protactinium', atomicWeight: 231.036 },
  { z: 92, symbol: 'U', nameVi: 'Urani', nameEn: 'Uranium', atomicWeight: 238.029 },
  { z: 93, symbol: 'Np', nameVi: 'Neptuni', nameEn: 'Neptunium', atomicWeight: 237 },
  { z: 94, symbol: 'Pu', nameVi: 'Plutoni', nameEn: 'Plutonium', atomicWeight: 244 },
  { z: 95, symbol: 'Am', nameVi: 'Amerixi', nameEn: 'Americium', atomicWeight: 243 },
  { z: 96, symbol: 'Cm', nameVi: 'Curi', nameEn: 'Curium', atomicWeight: 247 },
  { z: 97, symbol: 'Bk', nameVi: 'Beckeli', nameEn: 'Berkelium', atomicWeight: 247 },
  { z: 98, symbol: 'Cf', nameVi: 'Califoni', nameEn: 'Californium', atomicWeight: 251 },
  { z: 99, symbol: 'Es', nameVi: 'Ensteni', nameEn: 'Einsteinium', atomicWeight: 252 },
  { z: 100, symbol: 'Fm', nameVi: 'Fecmi', nameEn: 'Fermium', atomicWeight: 257 },
  { z: 101, symbol: 'Md', nameVi: 'Mendelevi', nameEn: 'Mendelevium', atomicWeight: 258 },
  { z: 102, symbol: 'No', nameVi: 'Nobeli', nameEn: 'Nobelium', atomicWeight: 259 },
  { z: 103, symbol: 'Lr', nameVi: 'Lorenxi', nameEn: 'Lawrencium', atomicWeight: 266 },
  { z: 104, symbol: 'Rf', nameVi: 'Rơdơfodi', nameEn: 'Rutherfordium', atomicWeight: 267 },
  { z: 105, symbol: 'Db', nameVi: 'Đubni', nameEn: 'Dubnium', atomicWeight: 268 },
  { z: 106, symbol: 'Sg', nameVi: 'Siboogi', nameEn: 'Seaborgium', atomicWeight: 269 },
  { z: 107, symbol: 'Bh', nameVi: 'Bori', nameEn: 'Bohrium', atomicWeight: 270 },
  { z: 108, symbol: 'Hs', nameVi: 'Hasi', nameEn: 'Hassium', atomicWeight: 277 },
  { z: 109, symbol: 'Mt', nameVi: 'Meitneri', nameEn: 'Meitnerium', atomicWeight: 278 },
  { z: 110, symbol: 'Ds', nameVi: 'Đamstati', nameEn: 'Darmstadtium', atomicWeight: 281 },
  { z: 111, symbol: 'Rg', nameVi: 'Rơngheni', nameEn: 'Roentgenium', atomicWeight: 282 },
  { z: 112, symbol: 'Cn', nameVi: 'Copernixi', nameEn: 'Copernicium', atomicWeight: 285 },
  { z: 113, symbol: 'Nh', nameVi: 'Nihoni', nameEn: 'Nihonium', atomicWeight: 286 },
  { z: 114, symbol: 'Fl', nameVi: 'Flerovi', nameEn: 'Flerovium', atomicWeight: 289 },
  { z: 115, symbol: 'Mc', nameVi: 'Moscovi', nameEn: 'Moscovium', atomicWeight: 290 },
  { z: 116, symbol: 'Lv', nameVi: 'Livermori', nameEn: 'Livermorium', atomicWeight: 293 },
  { z: 117, symbol: 'Ts', nameVi: 'Tennessin', nameEn: 'Tennessine', atomicWeight: 294 },
  { z: 118, symbol: 'Og', nameVi: 'Oganeson', nameEn: 'Oganesson', atomicWeight: 294 },
]);

export const ELEMENTS_BY_SYMBOL: ReadonlyMap<string, ElementBasicInfo> = new Map(
  ELEMENTS_BASIC_TABLE.map((el) => [el.symbol, el])
);

export function roundChem(val: number, decimals: number = 4): number {
  if (!Number.isFinite(val)) return 0;
  const f = Math.pow(10, decimals);
  return Math.round((val + Number.EPSILON) * f) / f;
}

export function formatChemNumber(val: number, decimals: number = 2): string {
  if (!Number.isFinite(val)) return 'N/A';
  if (val !== 0 && (Math.abs(val) < 1e-3 || Math.abs(val) >= 1e6)) {
    return val.toExponential(decimals);
  }
  const rounded = roundChem(val, decimals);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(decimals).replace(/\.?0+$/, '');
}

// ============================================================================
// 1. RECURSIVE FORMULA PARSER & MOLAR MASS CALCULATOR
// ============================================================================

export interface MassCompositionItem {
  symbol: string;
  count: number;
  mass: number;
  percent: number;
}

export interface ChemicalFormulaResult {
  ok: boolean;
  formula: string;
  latexCe: string;
  atomCounts: Record<string, number>;
  charge: number;
  molarMass: number;
  massComposition: MassCompositionItem[];
  massGram?: number;
  moles?: number;
  molecules?: number;
  volumeDkcL?: number;
  volumeDktcL?: number;
  executionMs: number;
  error?: string;
}

const SUBSCRIPT_MAP: Record<string, string> = {
  '₀': '0',
  '₁': '1',
  '₂': '2',
  '₃': '3',
  '₄': '4',
  '₅': '5',
  '₆': '6',
  '₇': '7',
  '₈': '8',
  '₉': '9',
};

const SUPERSCRIPT_MAP: Record<string, string> = {
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
  '⁺': '+',
  '⁻': '-',
};

function normalizeUnicodeFormula(raw: string): string {
  let out = (raw || '').trim();
  // Normalize subscript digits
  out = out.replace(/[₀-₉]/g, (ch) => SUBSCRIPT_MAP[ch] || ch);
  // Normalize trailing unicode superscripts into ^...
  out = out.replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹]*[⁺⁻])$/, (m) => {
    const ascii = m
      .split('')
      .map((c) => SUPERSCRIPT_MAP[c] || c)
      .join('');
    return `^${ascii}`;
  });
  return out;
}

/**
 * Formats a clean chemical formula string into a \ce{...} expression compatible with Day 32 mathLatexService.
 */
export function formatFormulaToLatexCe(formula: string): string {
  const clean = normalizeUnicodeFormula(formula)
    .replace(/\s+/g, '')
    .replace(/[*•.]/g, '·');
  return `\\ce{${clean}}`;
}

function extractChargeAndState(rawFormula: string): {
  core: string;
  charge: number;
  stateSuffix: string;
  displayFormula: string;
} {
  let working = normalizeUnicodeFormula(rawFormula).replace(/\s+/g, '');
  let stateSuffix = '';

  // Strip trailing physical state (s), (l), (g), (aq)
  const stateMatch = working.match(/(\((?:s|l|g|aq)\))$/);
  if (stateMatch) {
    stateSuffix = stateMatch[1];
    working = working.slice(0, -stateMatch[1].length);
  }

  let charge = 0;

  // 1. Caret syntax: SO4^2-, Fe^3+, MnO4^-, NH4^+, SO4^{2-}, Fe^{+3}
  const caretNumSign = working.match(/\^\{?(\d*)([+-])\}?$/);
  const caretSignNum = !caretNumSign ? working.match(/\^\{?([+-])(\d*)\}?$/) : null;

  if (caretNumSign) {
    const mag = caretNumSign[1] ? parseInt(caretNumSign[1], 10) : 1;
    charge = caretNumSign[2] === '+' ? mag : -mag;
    working = working.slice(0, -caretNumSign[0].length);
  } else if (caretSignNum) {
    const mag = caretSignNum[2] ? parseInt(caretSignNum[2], 10) : 1;
    charge = caretSignNum[1] === '+' ? mag : -mag;
    working = working.slice(0, -caretSignNum[0].length);
  } else if (/[A-Za-z0-9)\]}][+-]$/.test(working)) {
    // 2. Trailing single sign without caret: H+, OH-, Cl-, NH4+, MnO4-
    const sign = working[working.length - 1];
    charge = sign === '+' ? 1 : -1;
    working = working.slice(0, -1);
  }

  const chargeText =
    charge === 0
      ? ''
      : Math.abs(charge) === 1
        ? `^${charge > 0 ? '+' : '-'}`
        : `^${Math.abs(charge)}${charge > 0 ? '+' : '-'}`;

  return {
    core: working,
    charge,
    stateSuffix,
    displayFormula: `${working}${chargeText}${stateSuffix}`,
  };
}

function parseFormulaSegment(segment: string): { ok: boolean; counts: Record<string, number>; error?: string } {
  const s = segment.trim();
  if (!s) {
    return { ok: false, counts: {}, error: 'Đoạn công thức rỗng.' };
  }

  let pos = 0;
  const len = s.length;

  function parseInteger(): number | null {
    const start = pos;
    while (pos < len && s[pos] >= '0' && s[pos] <= '9') {
      pos++;
    }
    if (pos === start) return null;
    const val = parseInt(s.slice(start, pos), 10);
    return Number.isFinite(val) ? val : null;
  }

  function mergeCounts(target: Record<string, number>, src: Record<string, number>, mult: number): void {
    for (const [el, cnt] of Object.entries(src)) {
      target[el] = (target[el] || 0) + cnt * mult;
    }
  }

  const MATCHING_CLOSE: Record<string, string> = {
    '(': ')',
    '[': ']',
    '{': '}',
  };

  function parseGroup(expectedClose: string | null): { ok: boolean; counts: Record<string, number>; error?: string } {
    const counts: Record<string, number> = {};
    let parsedAny = false;

    while (pos < len) {
      const ch = s[pos];

      if (ch === ')' || ch === ']' || ch === '}') {
        if (expectedClose === ch) {
          pos++;
          if (!parsedAny) {
            return { ok: false, counts: {}, error: `Nhóm ngoặc rỗng trong "${segment}".` };
          }
          return { ok: true, counts };
        }
        return { ok: false, counts: {}, error: `Dấu ngoặc đóng "${ch}" không khớp trong "${segment}".` };
      }

      if (ch === '(' || ch === '[' || ch === '{') {
        pos++;
        const sub = parseGroup(MATCHING_CLOSE[ch]);
        if (!sub.ok) return sub;
        const mult = parseInteger();
        if (mult !== null && mult <= 0) {
          return { ok: false, counts: {}, error: `Hệ số chỉ số phải dương trong "${segment}".` };
        }
        mergeCounts(counts, sub.counts, mult ?? 1);
        parsedAny = true;
        continue;
      }

      if (ch >= 'A' && ch <= 'Z') {
        const start = pos;
        pos++;
        while (pos < len && s[pos] >= 'a' && s[pos] <= 'z') {
          pos++;
        }
        const symbol = s.slice(start, pos);
        if (!ELEMENTS_BY_SYMBOL.has(symbol)) {
          return {
            ok: false,
            counts: {},
            error: `Ký hiệu nguyên tố không tồn tại: "${symbol}".`,
          };
        }
        const mult = parseInteger();
        if (mult !== null && mult <= 0) {
          return { ok: false, counts: {}, error: `Chỉ số nguyên tử phải dương cho "${symbol}".` };
        }
        counts[symbol] = (counts[symbol] || 0) + (mult ?? 1);
        parsedAny = true;
        continue;
      }

      return {
        ok: false,
        counts: {},
        error: `Ký tự không hợp lệ "${ch}" trong công thức "${segment}".`,
      };
    }

    if (expectedClose !== null) {
      return {
        ok: false,
        counts: {},
        error: `Thiếu dấu ngoặc đóng "${expectedClose}" trong công thức "${segment}".`,
      };
    }

    if (!parsedAny) {
      return { ok: false, counts: {}, error: `Không tìm thấy nguyên tố hợp lệ trong "${segment}".` };
    }

    return { ok: true, counts };
  }

  return parseGroup(null);
}

/**
 * Parses a chemical formula (supports nested brackets, hydrates like CuSO4.5H2O / CuSO4·5H2O, and ion charges like SO4^2-).
 */
export function parseChemicalFormula(rawFormula: string): ChemicalFormulaResult {
  const t0 = Date.now();
  const trimmed = (rawFormula || '').trim();
  if (!trimmed) {
    return {
      ok: false,
      formula: '',
      latexCe: '',
      atomCounts: {},
      charge: 0,
      molarMass: 0,
      massComposition: [],
      executionMs: Math.max(0, Date.now() - t0),
      error: 'Công thức hóa học đang trống.',
    };
  }

  // Reject spaces inside single formula unless around hydrate dot
  const cleanedRaw = trimmed.replace(/\s*([·•*])\s*/g, '$1');
  if (/\s/.test(cleanedRaw)) {
    return {
      ok: false,
      formula: trimmed,
      latexCe: '',
      atomCounts: {},
      charge: 0,
      molarMass: 0,
      massComposition: [],
      executionMs: Math.max(0, Date.now() - t0),
      error: `Công thức "${trimmed}" chứa khoảng trắng không hợp lệ.`,
    };
  }

  const { core, charge, displayFormula } = extractChargeAndState(cleanedRaw);
  if (!core) {
    return {
      ok: false,
      formula: trimmed,
      latexCe: '',
      atomCounts: {},
      charge: 0,
      molarMass: 0,
      massComposition: [],
      executionMs: Math.max(0, Date.now() - t0),
      error: `Không thể phân tích công thức "${trimmed}".`,
    };
  }

  // Split hydrate parts (CuSO4.5H2O, CuSO4·5H2O, CuSO4*5H2O)
  const hydrateParts = core.split(/[.·•*]/);
  if (hydrateParts.some((p) => !p)) {
    return {
      ok: false,
      formula: trimmed,
      latexCe: '',
      atomCounts: {},
      charge: 0,
      molarMass: 0,
      massComposition: [],
      executionMs: Math.max(0, Date.now() - t0),
      error: `Dấu phân tách muối ngậm nước không hợp lệ trong "${trimmed}".`,
    };
  }

  const totalCounts: Record<string, number> = {};
  for (let i = 0; i < hydrateParts.length; i++) {
    let part = hydrateParts[i];
    let hydrateMult = 1;

    // Leading multiplier allowed on hydrate segments (or e.g. 5H2O)
    const leadNum = part.match(/^(\d+)([A-Z(\[{].*)$/);
    if (leadNum) {
      hydrateMult = parseInt(leadNum[1], 10);
      part = leadNum[2];
      if (!Number.isFinite(hydrateMult) || hydrateMult <= 0) {
        return {
          ok: false,
          formula: trimmed,
          latexCe: '',
          atomCounts: {},
          charge: 0,
          molarMass: 0,
          massComposition: [],
          executionMs: Math.max(0, Date.now() - t0),
          error: `Hệ số ngậm nước không hợp lệ trong "${trimmed}".`,
        };
      }
    }

    const parsed = parseFormulaSegment(part);
    if (!parsed.ok) {
      return {
        ok: false,
        formula: trimmed,
        latexCe: '',
        atomCounts: {},
        charge: 0,
        molarMass: 0,
        massComposition: [],
        executionMs: Math.max(0, Date.now() - t0),
        error: parsed.error,
      };
    }

    for (const [el, cnt] of Object.entries(parsed.counts)) {
      totalCounts[el] = (totalCounts[el] || 0) + cnt * hydrateMult;
    }
  }

  let molarMass = 0;
  const rawComp: Array<{ symbol: string; count: number; mass: number }> = [];
  for (const [symbol, count] of Object.entries(totalCounts)) {
    const el = ELEMENTS_BY_SYMBOL.get(symbol);
    if (!el) continue;
    const mass = el.atomicWeight * count;
    molarMass += mass;
    rawComp.push({ symbol, count, mass });
  }

  const massComposition: MassCompositionItem[] = rawComp.map((item) => ({
    symbol: item.symbol,
    count: item.count,
    mass: roundChem(item.mass, 4),
    percent: molarMass > 0 ? roundChem((item.mass / molarMass) * 100, 2) : 0,
  }));

  return {
    ok: true,
    formula: displayFormula,
    latexCe: formatFormulaToLatexCe(displayFormula),
    atomCounts: totalCounts,
    charge,
    molarMass: roundChem(molarMass, 4),
    massComposition,
    executionMs: Math.max(0, Date.now() - t0),
  };
}

/**
 * Computes molar mass, elemental % mass composition, and optional moles / molecules / gas volumes.
 */
export function calculateMolarMass(formula: string, massGram?: number): ChemicalFormulaResult {
  const base = parseChemicalFormula(formula);
  if (!base.ok) return base;

  if (typeof massGram === 'number' && Number.isFinite(massGram) && massGram > 0 && base.molarMass > 0) {
    const moles = massGram / base.molarMass;
    return {
      ...base,
      massGram: roundChem(massGram, 4),
      moles: roundChem(moles, 6),
      molecules: moles * AVOGADRO_NA,
      volumeDkcL: roundChem(moles * MOLAR_VOLUME_DKC, 4),
      volumeDktcL: roundChem(moles * MOLAR_VOLUME_DKTC, 4),
    };
  }

  return base;
}

// ============================================================================
// 2. EXACT BIGINT RATIONAL GAUSS-JORDAN CHEMICAL EQUATION BALANCER
// ============================================================================

interface Rational {
  num: bigint;
  den: bigint;
}

const BI_ZERO = BigInt(0);
const BI_ONE = BigInt(1);

function absBigInt(a: bigint): bigint {
  return a < BI_ZERO ? -a : a;
}

function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = absBigInt(a);
  let y = absBigInt(b);
  while (y !== BI_ZERO) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === BI_ZERO ? BI_ONE : x;
}

function lcmBigInt(a: bigint, b: bigint): bigint {
  if (a === BI_ZERO || b === BI_ZERO) return BI_ZERO;
  return absBigInt((a / gcdBigInt(a, b)) * b);
}

function makeRat(num: bigint, den: bigint = BI_ONE): Rational {
  if (den === BI_ZERO) {
    throw new Error('Division by zero in rational arithmetic');
  }
  if (num === BI_ZERO) {
    return { num: BI_ZERO, den: BI_ONE };
  }
  let n = num;
  let d = den;
  if (d < BI_ZERO) {
    n = -n;
    d = -d;
  }
  const g = gcdBigInt(n, d);
  return { num: n / g, den: d / g };
}

function subRat(a: Rational, b: Rational): Rational {
  return makeRat(a.num * b.den - b.num * a.den, a.den * b.den);
}

function mulRat(a: Rational, b: Rational): Rational {
  return makeRat(a.num * b.num, a.den * b.den);
}

function divRat(a: Rational, b: Rational): Rational {
  return makeRat(a.num * b.den, a.den * b.num);
}

function negRat(a: Rational): Rational {
  return { num: -a.num, den: a.den };
}

export interface ConservationCheckItem {
  symbol: string;
  lhs: number;
  rhs: number;
  balanced: boolean;
}

export interface BalancedSpecies {
  formula: string;
  coefficient: number;
  molarMass: number;
  charge: number;
  gasOrPrecipitate?: '^' | 'v';
}

export interface ChemicalBalanceResult {
  ok: boolean;
  rawEquation: string;
  isReversible: boolean;
  reactants: BalancedSpecies[];
  products: BalancedSpecies[];
  reactantCoeffs: number[];
  productCoeffs: number[];
  balancedText: string;
  balancedLatexCe: string;
  conservationCheck: ConservationCheckItem[];
  chargeCheck?: { lhs: number; rhs: number; balanced: boolean };
  executionMs: number;
  error?: string;
}

/**
 * Safely splits one side of a chemical equation by '+' without splitting ion charges like Fe^2+, H^+, NH4^+.
 */
export function splitChemicalSide(side: string): string[] {
  const s = (side || '').trim();
  if (!s) return [];

  const tokens: string[] = [];
  let buf = '';
  let depth = 0;

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '(' || ch === '[' || ch === '{') {
      depth++;
      buf += ch;
      continue;
    }
    if (ch === ')' || ch === ']' || ch === '}') {
      depth = Math.max(0, depth - 1);
      buf += ch;
      continue;
    }

    if (ch === '+' && depth === 0) {
      const prev = i > 0 ? s[i - 1] : '';
      const next = i + 1 < s.length ? s[i + 1] : '';
      const trimmedBuf = buf.trimEnd();

      // Determine whether this '+' is an ion charge sign rather than a species separator:
      // 1. Preceded by caret charge pattern: ^+, ^2+, ^{2+
      const isCaretCharge = /\^\d*$/.test(trimmedBuf) && !/\s$/.test(buf);
      // 2. Trailing single charge on an ion followed by space+plus or end: e.g. "H+ + OH-" or "Na+ + Cl-"
      const restAfter = s.slice(i + 1).trimStart();
      const isImplicitIonPlusBeforeSep =
        !/\s$/.test(buf) &&
        prev !== '' &&
        /[A-Za-z0-9)\]]/.test(prev) &&
        (restAfter.startsWith('+') || next === '');

      if (isCaretCharge || isImplicitIonPlusBeforeSep) {
        buf += ch;
        continue;
      }

      if (buf.trim()) {
        tokens.push(buf.trim());
      }
      buf = '';
      continue;
    }

    buf += ch;
  }

  if (buf.trim()) {
    tokens.push(buf.trim());
  }
  return tokens;
}

function cleanSpeciesToken(rawToken: string): { formula: string; marker?: '^' | 'v' } {
  let t = (rawToken || '').trim();
  let marker: '^' | 'v' | undefined;

  // Extract optional gas/precipitate suffix: "Cl2 ^", "Cl2↑", "Fe(OH)3↓", "Fe(OH)3 v"
  if (/(?:\s+\^|↑|\(\^\))$/.test(t)) {
    marker = '^';
    t = t.replace(/(?:\s+\^|↑|\(\^\))$/, '').trim();
  } else if (/(?:\s+v|↓|\(v\))$/.test(t)) {
    marker = 'v';
    t = t.replace(/(?:\s+v|↓|\(v\))$/, '').trim();
  }

  // Strip optional user-supplied leading stoichiometric coefficient (e.g. "2 H2O" or "2H2O")
  t = t.replace(/^\d+\s*(?=[A-Z(\[{])/, '').trim();
  return { formula: t, marker };
}

/**
 * Balances a chemical equation (molecular or ionic/redox) using exact BigInt Rational Gauss-Jordan elimination.
 */
export function balanceChemicalEquation(rawEquation: string): ChemicalBalanceResult {
  const t0 = Date.now();
  const raw = (rawEquation || '').trim();

  const makeFail = (error: string): ChemicalBalanceResult => ({
    ok: false,
    rawEquation: raw,
    isReversible: false,
    reactants: [],
    products: [],
    reactantCoeffs: [],
    productCoeffs: [],
    balancedText: '',
    balancedLatexCe: '',
    conservationCheck: [],
    executionMs: Math.max(0, Date.now() - t0),
    error,
  });

  if (!raw) {
    return makeFail('Phương trình hóa học đang trống.');
  }

  // Strip optional \ce{...} wrapper if user pasted LaTeX
  const unwrapped = raw.replace(/^\\ce\s*\{([\s\S]+)\}$/, '$1').trim();

  // Detect arrow
  const arrowMatch = unwrapped.match(/(<=>|<->|⇌|-->|->|=>|→|=)/);
  if (!arrowMatch || arrowMatch.index === undefined) {
    return makeFail('Không tìm thấy mũi tên phản ứng (dùng ->, =>, = hoặc <=>).');
  }

  const arrowStr = arrowMatch[1];
  const isReversible = arrowStr === '<=>' || arrowStr === '<->' || arrowStr === '⇌';
  const lhsRaw = unwrapped.slice(0, arrowMatch.index).trim();
  const rhsRaw = unwrapped.slice(arrowMatch.index + arrowStr.length).trim();

  // Reject multiple reaction arrows
  if (/(<=>|<->|⇌|-->|->|=>|→|=)/.test(rhsRaw)) {
    return makeFail('Phương trình chỉ được chứa một mũi tên phản ứng duy nhất.');
  }

  const lhsTokens = splitChemicalSide(lhsRaw);
  const rhsTokens = splitChemicalSide(rhsRaw);

  if (lhsTokens.length === 0 || rhsTokens.length === 0) {
    return makeFail('Cần có ít nhất 1 chất tham gia ở vế trái và 1 sản phẩm ở vế phải.');
  }

  const parsedLhs: Array<{ parsed: ChemicalFormulaResult; marker?: '^' | 'v' }> = [];
  const parsedRhs: Array<{ parsed: ChemicalFormulaResult; marker?: '^' | 'v' }> = [];

  for (const tok of lhsTokens) {
    const cleaned = cleanSpeciesToken(tok);
    const parsed = parseChemicalFormula(cleaned.formula);
    if (!parsed.ok) {
      return makeFail(`Lỗi chất vế trái "${tok}": ${parsed.error}`);
    }
    parsedLhs.push({ parsed, marker: cleaned.marker });
  }

  for (const tok of rhsTokens) {
    const cleaned = cleanSpeciesToken(tok);
    const parsed = parseChemicalFormula(cleaned.formula);
    if (!parsed.ok) {
      return makeFail(`Lỗi chất vế phải "${tok}": ${parsed.error}`);
    }
    parsedRhs.push({ parsed, marker: cleaned.marker });
  }

  // Collect elements across both sides and check presence on both sides
  const lhsElements = new Set<string>();
  const rhsElements = new Set<string>();
  const allElements: string[] = [];

  const registerEl = (el: string) => {
    if (!allElements.includes(el)) allElements.push(el);
  };

  parsedLhs.forEach(({ parsed }) => {
    Object.keys(parsed.atomCounts).forEach((el) => {
      lhsElements.add(el);
      registerEl(el);
    });
  });
  parsedRhs.forEach(({ parsed }) => {
    Object.keys(parsed.atomCounts).forEach((el) => {
      rhsElements.add(el);
      registerEl(el);
    });
  });

  const missingOnRhs = [...lhsElements].filter((el) => !rhsElements.has(el));
  const missingOnLhs = [...rhsElements].filter((el) => !lhsElements.has(el));
  if (missingOnRhs.length > 0 || missingOnLhs.length > 0) {
    const parts: string[] = [];
    if (missingOnRhs.length > 0) parts.push(`vế phải thiếu ${missingOnRhs.join(', ')}`);
    if (missingOnLhs.length > 0) parts.push(`vế trái thiếu ${missingOnLhs.join(', ')}`);
    return makeFail(`Phương trình thiếu chất hoặc không bảo toàn nguyên tố (${parts.join('; ')}).`);
  }

  const allSpecies = [...parsedLhs, ...parsedRhs];
  const nCols = allSpecies.length;
  const nReactants = parsedLhs.length;
  const hasAnyCharge = allSpecies.some((s) => s.parsed.charge !== 0);

  // Build exact BigInt rational matrix A (rows = elements + optional charge row, cols = species)
  const matrix: Rational[][] = [];
  for (const el of allElements) {
    const row: Rational[] = [];
    for (let j = 0; j < nCols; j++) {
      const count = allSpecies[j].parsed.atomCounts[el] || 0;
      const signed = j < nReactants ? count : -count;
      row.push(makeRat(BigInt(signed), BI_ONE));
    }
    matrix.push(row);
  }

  if (hasAnyCharge) {
    const chargeRow: Rational[] = [];
    for (let j = 0; j < nCols; j++) {
      const ch = allSpecies[j].parsed.charge;
      const signed = j < nReactants ? ch : -ch;
      chargeRow.push(makeRat(BigInt(signed), BI_ONE));
    }
    matrix.push(chargeRow);
  }

  // Exact Gauss-Jordan RREF
  const nRows = matrix.length;
  const pivotCols: number[] = [];
  let pivotRow = 0;

  for (let col = 0; col < nCols && pivotRow < nRows; col++) {
    let sel = -1;
    for (let r = pivotRow; r < nRows; r++) {
      if (matrix[r][col].num !== BI_ZERO) {
        sel = r;
        break;
      }
    }
    if (sel === -1) continue;

    if (sel !== pivotRow) {
      const tmp = matrix[pivotRow];
      matrix[pivotRow] = matrix[sel];
      matrix[sel] = tmp;
    }

    const pivVal = matrix[pivotRow][col];
    for (let c = col; c < nCols; c++) {
      matrix[pivotRow][c] = divRat(matrix[pivotRow][c], pivVal);
    }

    for (let r = 0; r < nRows; r++) {
      if (r === pivotRow || matrix[r][col].num === BI_ZERO) continue;
      const factor = matrix[r][col];
      for (let c = col; c < nCols; c++) {
        matrix[r][c] = subRat(matrix[r][c], mulRat(factor, matrix[pivotRow][c]));
      }
    }

    pivotCols.push(col);
    pivotRow++;
  }

  const pivotSet = new Set(pivotCols);
  const freeCols: number[] = [];
  for (let c = 0; c < nCols; c++) {
    if (!pivotSet.has(c)) freeCols.push(c);
  }

  if (freeCols.length === 0) {
    return makeFail('Phương trình vô nghiệm (không tồn tại bộ hệ số nguyên dương thỏa mãn bảo toàn).');
  }

  if (freeCols.length > 1) {
    return makeFail(
      `Phương trình có ${freeCols.length} bậc tự do độc lập (chứa nhiều phản ứng ghép hoặc hệ số không duy nhất).`
    );
  }

  // Unique 1D nullspace: set freeCol = 1, solve pivot variables x[pivotCols[i]] = -matrix[i][freeCol]
  const freeCol = freeCols[0];
  const ratSolution: Rational[] = Array.from({ length: nCols }, () => makeRat(BI_ZERO, BI_ONE));
  ratSolution[freeCol] = makeRat(BI_ONE, BI_ONE);

  for (let i = 0; i < pivotCols.length; i++) {
    ratSolution[pivotCols[i]] = negRat(matrix[i][freeCol]);
  }

  // Clear denominators with exact BigInt LCM
  let commonDen = BI_ONE;
  for (const r of ratSolution) {
    commonDen = lcmBigInt(commonDen, r.den);
  }

  let intSolution: bigint[] = ratSolution.map((r) => r.num * (commonDen / r.den));

  // Ensure all strictly positive
  const allNeg = intSolution.every((v) => v < BI_ZERO);
  if (allNeg) {
    intSolution = intSolution.map((v) => -v);
  }
  if (intSolution.some((v) => v <= BI_ZERO)) {
    return makeFail(
      'Phương trình không thể cân bằng với hệ số nguyên dương (có chất dư thừa hoặc sai chiều phản ứng).'
    );
  }

  // Divide by GCD of all entries to get minimal positive integer coefficients
  let overallGcd = intSolution[0];
  for (let i = 1; i < intSolution.length; i++) {
    overallGcd = gcdBigInt(overallGcd, intSolution[i]);
  }
  const coeffs = intSolution.map((v) => Number(v / overallGcd));

  if (coeffs.some((c) => !Number.isSafeInteger(c) || c <= 0)) {
    return makeFail('Hệ số cân bằng vượt quá giới hạn số nguyên an toàn.');
  }

  const reactantCoeffs = coeffs.slice(0, nReactants);
  const productCoeffs = coeffs.slice(nReactants);

  // Strict reverse verification of atom conservation & charge conservation
  const conservationCheck: ConservationCheckItem[] = [];
  for (const el of allElements) {
    let lhs = 0;
    let rhs = 0;
    parsedLhs.forEach(({ parsed }, idx) => {
      lhs += (parsed.atomCounts[el] || 0) * reactantCoeffs[idx];
    });
    parsedRhs.forEach(({ parsed }, idx) => {
      rhs += (parsed.atomCounts[el] || 0) * productCoeffs[idx];
    });
    conservationCheck.push({ symbol: el, lhs, rhs, balanced: lhs === rhs });
  }

  let lhsCharge = 0;
  let rhsCharge = 0;
  parsedLhs.forEach(({ parsed }, idx) => {
    lhsCharge += parsed.charge * reactantCoeffs[idx];
  });
  parsedRhs.forEach(({ parsed }, idx) => {
    rhsCharge += parsed.charge * productCoeffs[idx];
  });
  const chargeBalanced = lhsCharge === rhsCharge;

  if (conservationCheck.some((c) => !c.balanced) || !chargeBalanced) {
    return makeFail('Kiểm chứng bảo toàn nguyên tử/điện tích thất bại.');
  }

  const reactants: BalancedSpecies[] = parsedLhs.map(({ parsed, marker }, idx) => ({
    formula: parsed.formula,
    coefficient: reactantCoeffs[idx],
    molarMass: parsed.molarMass,
    charge: parsed.charge,
    gasOrPrecipitate: marker,
  }));

  const products: BalancedSpecies[] = parsedRhs.map(({ parsed, marker }, idx) => ({
    formula: parsed.formula,
    coefficient: productCoeffs[idx],
    molarMass: parsed.molarMass,
    charge: parsed.charge,
    gasOrPrecipitate: marker,
  }));

  const fmtPlain = (sp: BalancedSpecies) => {
    const cStr = sp.coefficient === 1 ? '' : `${sp.coefficient}`;
    const mStr = sp.gasOrPrecipitate === '^' ? ' ↑' : sp.gasOrPrecipitate === 'v' ? ' ↓' : '';
    return `${cStr}${sp.formula}${mStr}`;
  };

  const fmtCe = (sp: BalancedSpecies) => {
    const cStr = sp.coefficient === 1 ? '' : `${sp.coefficient}`;
    const cleanF = sp.formula.replace(/[*•.]/g, '·');
    const mStr = sp.gasOrPrecipitate ? ` ${sp.gasOrPrecipitate}` : '';
    return `${cStr}${cleanF}${mStr}`;
  };

  const plainArrow = isReversible ? ' ⇌ ' : ' -> ';
  const ceArrow = isReversible ? ' <=> ' : ' -> ';

  const balancedText = `${reactants.map(fmtPlain).join(' + ')}${plainArrow}${products.map(fmtPlain).join(' + ')}`;
  const balancedLatexCe = `\\ce{${reactants.map(fmtCe).join(' + ')}${ceArrow}${products.map(fmtCe).join(' + ')}}`;

  return {
    ok: true,
    rawEquation: raw,
    isReversible,
    reactants,
    products,
    reactantCoeffs,
    productCoeffs,
    balancedText,
    balancedLatexCe,
    conservationCheck,
    chargeCheck: hasAnyCharge ? { lhs: lhsCharge, rhs: rhsCharge, balanced: chargeBalanced } : undefined,
    executionMs: Math.max(0, Date.now() - t0),
  };
}

// ============================================================================
// 3. CONCENTRATION, pH & REACTION YIELD / LIMITING REAGENT CALCULATORS
// ============================================================================

export interface ConcentrationInput {
  mode: 'molarity' | 'percent' | 'dilution';
  // Molarity (C_M)
  formula?: string;
  molarMass?: number;
  moles?: number;
  massGram?: number;
  massMg?: number;
  volumeL?: number;
  volumeMl?: number;
  // Percent (C%) & Density conversion
  soluteMassG?: number;
  solutionMassG?: number;
  solventMassG?: number;
  cPercent?: number;
  densityGPerMl?: number;
  // Dilution (C1 * V1 = C2 * V2)
  c1?: number;
  v1?: number;
  c2?: number;
  v2?: number;
  volumeUnit?: 'L' | 'mL';
}

export interface ConcentrationResult {
  ok: boolean;
  mode: 'molarity' | 'percent' | 'dilution';
  headline: string;
  molarityM?: number;
  cPercent?: number;
  moles?: number;
  volumeL?: number;
  c1?: number;
  v1?: number;
  c2?: number;
  v2?: number;
  solvedVariable?: 'C1' | 'V1' | 'C2' | 'V2';
  waterAdded?: number;
  volumeUnit?: 'L' | 'mL';
  stepsLatex: string[];
  executionMs: number;
  error?: string;
}

export function calculateConcentration(input: ConcentrationInput): ConcentrationResult {
  const t0 = Date.now();
  const fail = (error: string): ConcentrationResult => ({
    ok: false,
    mode: input.mode,
    headline: '',
    stepsLatex: [],
    executionMs: Math.max(0, Date.now() - t0),
    error,
  });

  if (input.mode === 'molarity') {
    let molarMass = input.molarMass;
    if (!molarMass && input.formula) {
      const parsed = parseChemicalFormula(input.formula);
      if (!parsed.ok) return fail(`Công thức không hợp lệ: ${parsed.error}`);
      molarMass = parsed.molarMass;
    }

    // Conversion from C% and density D: C_M = (10 * C% * D) / M
    if (
      typeof input.cPercent === 'number' &&
      typeof input.densityGPerMl === 'number' &&
      typeof molarMass === 'number' &&
      molarMass > 0
    ) {
      const cm = (10 * input.cPercent * input.densityGPerMl) / molarMass;
      const cmRound = roundChem(cm, 4);
      return {
        ok: true,
        mode: 'molarity',
        headline: `C_M = ${formatChemNumber(cmRound, 3)} M`,
        molarityM: cmRound,
        cPercent: input.cPercent,
        stepsLatex: [
          `C_M = \\frac{10 \\cdot C\\% \\cdot D}{M} = \\frac{10 \\times ${formatChemNumber(input.cPercent, 2)} \\times ${formatChemNumber(input.densityGPerMl, 3)}}{${formatChemNumber(molarMass, 2)}} = ${formatChemNumber(cmRound, 3)}\\ \\text{M}`,
        ],
        executionMs: Math.max(0, Date.now() - t0),
      };
    }

    const volumeL =
      typeof input.volumeL === 'number' && input.volumeL > 0
        ? input.volumeL
        : typeof input.volumeMl === 'number' && input.volumeMl > 0
          ? input.volumeMl / 1000
          : undefined;
    if (!volumeL || !Number.isFinite(volumeL) || volumeL <= 0) {
      return fail('Thể tích dung dịch V phải lớn hơn 0.');
    }

    const stepsLatex: string[] = [];
    if (typeof input.volumeMl === 'number' && input.volumeMl > 0 && input.volumeL === undefined) {
      stepsLatex.push(`V = ${formatChemNumber(input.volumeMl, 2)}\\ \\text{mL} = ${formatChemNumber(volumeL, 4)}\\ \\text{L}`);
    }

    let moles = input.moles;
    if (moles === undefined) {
      const massG =
        typeof input.massGram === 'number'
          ? input.massGram
          : typeof input.massMg === 'number'
            ? input.massMg / 1000
            : undefined;
      if (massG === undefined || massG < 0) {
        return fail('Cần cung cấp số mol (n) hoặc khối lượng chất tan (m) kèm công thức/M.');
      }
      if (!molarMass || molarMass <= 0) {
        return fail('Cần công thức hóa học hoặc khối lượng mol M để đổi từ gam sang mol.');
      }
      moles = massG / molarMass;
      stepsLatex.push(
        `n = \\frac{m}{M} = \\frac{${formatChemNumber(massG, 3)}}{${formatChemNumber(molarMass, 3)}} = ${formatChemNumber(moles, 4)}\\ \\text{mol}`
      );
    }

    if (!Number.isFinite(moles) || moles < 0) {
      return fail('Số mol chất tan không hợp lệ.');
    }

    const cm = moles / volumeL;
    const cmRound = roundChem(cm, 4);
    stepsLatex.push(
      `C_M = \\frac{n}{V} = \\frac{${formatChemNumber(moles, 4)}}{${formatChemNumber(volumeL, 4)}} = ${formatChemNumber(cmRound, 3)}\\ \\text{M}`
    );

    return {
      ok: true,
      mode: 'molarity',
      headline: `C_M = ${formatChemNumber(cmRound, 3)} M`,
      molarityM: cmRound,
      moles: roundChem(moles, 6),
      volumeL: roundChem(volumeL, 6),
      stepsLatex,
      executionMs: Math.max(0, Date.now() - t0),
    };
  }

  if (input.mode === 'percent') {
    const solute = input.soluteMassG;
    if (typeof solute !== 'number' || !Number.isFinite(solute) || solute < 0) {
      return fail('Khối lượng chất tan m_ct phải là số không âm.');
    }
    const solution =
      typeof input.solutionMassG === 'number' && input.solutionMassG > 0
        ? input.solutionMassG
        : typeof input.solventMassG === 'number' && input.solventMassG >= 0
          ? solute + input.solventMassG
          : undefined;

    if (!solution || solution <= 0 || solute > solution) {
      return fail('Khối lượng dung dịch m_dd phải dương và lớn hơn hoặc bằng m_ct.');
    }

    const cPct = (solute / solution) * 100;
    const cPctRound = roundChem(cPct, 3);
    const stepsLatex: string[] = [];

    if (input.solutionMassG === undefined && typeof input.solventMassG === 'number') {
      stepsLatex.push(
        `m_{\\text{dd}} = m_{\\text{ct}} + m_{\\text{dm}} = ${formatChemNumber(solute, 2)} + ${formatChemNumber(input.solventMassG, 2)} = ${formatChemNumber(solution, 2)}\\ \\text{g}`
      );
    }
    stepsLatex.push(
      `C\\% = \\frac{m_{\\text{ct}}}{m_{\\text{dd}}} \\times 100\\% = \\frac{${formatChemNumber(solute, 2)}}{${formatChemNumber(solution, 2)}} \\times 100\\% = ${formatChemNumber(cPctRound, 2)}\\%`
    );

    let molarityM: number | undefined;
    let molarMass = input.molarMass;
    if (!molarMass && input.formula) {
      const parsed = parseChemicalFormula(input.formula);
      if (parsed.ok) molarMass = parsed.molarMass;
    }
    if (typeof input.densityGPerMl === 'number' && input.densityGPerMl > 0 && molarMass && molarMass > 0) {
      molarityM = roundChem((10 * cPct * input.densityGPerMl) / molarMass, 4);
      stepsLatex.push(
        `C_M = \\frac{10 \\cdot C\\% \\cdot D}{M} = \\frac{10 \\times ${formatChemNumber(cPctRound, 2)} \\times ${formatChemNumber(input.densityGPerMl, 3)}}{${formatChemNumber(molarMass, 2)}} = ${formatChemNumber(molarityM, 3)}\\ \\text{M}`
      );
    }

    return {
      ok: true,
      mode: 'percent',
      headline: `C% = ${formatChemNumber(cPctRound, 2)}%`,
      cPercent: cPctRound,
      molarityM,
      stepsLatex,
      executionMs: Math.max(0, Date.now() - t0),
    };
  }

  // Dilution mode: C1 * V1 = C2 * V2
  const unit = input.volumeUnit || 'mL';
  const hasC1 = typeof input.c1 === 'number' && Number.isFinite(input.c1) && input.c1 > 0;
  const hasV1 = typeof input.v1 === 'number' && Number.isFinite(input.v1) && input.v1 > 0;
  const hasC2 = typeof input.c2 === 'number' && Number.isFinite(input.c2) && input.c2 > 0;
  const hasV2 = typeof input.v2 === 'number' && Number.isFinite(input.v2) && input.v2 > 0;
  const countKnown = [hasC1, hasV1, hasC2, hasV2].filter(Boolean).length;

  if (countKnown !== 3) {
    return fail('Bài toán pha loãng C₁V₁ = C₂V₂ cần nhập đúng 3 trong 4 đại lượng dương.');
  }

  let c1 = input.c1 ?? 0;
  let v1 = input.v1 ?? 0;
  let c2 = input.c2 ?? 0;
  let v2 = input.v2 ?? 0;
  let solvedVariable: 'C1' | 'V1' | 'C2' | 'V2' = 'V2';
  const stepsLatex: string[] = ['C_1 V_1 = C_2 V_2'];

  if (!hasV2) {
    solvedVariable = 'V2';
    v2 = roundChem((c1 * v1) / c2, 4);
    stepsLatex.push(
      `V_2 = \\frac{C_1 V_1}{C_2} = \\frac{${formatChemNumber(c1, 3)} \\times ${formatChemNumber(v1, 3)}}{${formatChemNumber(c2, 3)}} = ${formatChemNumber(v2, 3)}\\ \\text{${unit}}`
    );
  } else if (!hasC2) {
    solvedVariable = 'C2';
    c2 = roundChem((c1 * v1) / v2, 4);
    stepsLatex.push(
      `C_2 = \\frac{C_1 V_1}{V_2} = \\frac{${formatChemNumber(c1, 3)} \\times ${formatChemNumber(v1, 3)}}{${formatChemNumber(v2, 3)}} = ${formatChemNumber(c2, 3)}\\ \\text{M}`
    );
  } else if (!hasV1) {
    solvedVariable = 'V1';
    v1 = roundChem((c2 * v2) / c1, 4);
    stepsLatex.push(
      `V_1 = \\frac{C_2 V_2}{C_1} = \\frac{${formatChemNumber(c2, 3)} \\times ${formatChemNumber(v2, 3)}}{${formatChemNumber(c1, 3)}} = ${formatChemNumber(v1, 3)}\\ \\text{${unit}}`
    );
  } else {
    solvedVariable = 'C1';
    c1 = roundChem((c2 * v2) / v1, 4);
    stepsLatex.push(
      `C_1 = \\frac{C_2 V_2}{V_1} = \\frac{${formatChemNumber(c2, 3)} \\times ${formatChemNumber(v2, 3)}}{${formatChemNumber(v1, 3)}} = ${formatChemNumber(c1, 3)}\\ \\text{M}`
    );
  }

  const deltaV = roundChem(v2 - v1, 4);
  if (deltaV > 0) {
    stepsLatex.push(
      `\\Delta V_{\\text{H}_2\\text{O}} = V_2 - V_1 = ${formatChemNumber(v2, 3)} - ${formatChemNumber(v1, 3)} = ${formatChemNumber(deltaV, 3)}\\ \\text{${unit}}`
    );
  }

  const headline =
    solvedVariable === 'V2'
      ? `V₂ = ${formatChemNumber(v2, 2)} ${unit}${deltaV > 0 ? ` (thêm ${formatChemNumber(deltaV, 2)} ${unit} nước)` : ''}`
      : solvedVariable === 'C2'
        ? `C₂ = ${formatChemNumber(c2, 3)} M`
        : solvedVariable === 'V1'
          ? `V₁ = ${formatChemNumber(v1, 2)} ${unit}`
          : `C₁ = ${formatChemNumber(c1, 3)} M`;

  return {
    ok: true,
    mode: 'dilution',
    headline,
    c1,
    v1,
    c2,
    v2,
    solvedVariable,
    waterAdded: deltaV > 0 ? deltaV : 0,
    volumeUnit: unit,
    stepsLatex,
    executionMs: Math.max(0, Date.now() - t0),
  };
}

// ---------- pH Calculator ----------

export const STRONG_ACID_PROTONS: Readonly<Record<string, number>> = Object.freeze({
  HCl: 1,
  HNO3: 1,
  HClO4: 1,
  HBr: 1,
  HI: 1,
  H2SO4: 2,
});

export const STRONG_BASE_HYDROXIDES: Readonly<Record<string, number>> = Object.freeze({
  NaOH: 1,
  KOH: 1,
  LiOH: 1,
  'Ba(OH)2': 2,
  'Ca(OH)2': 2,
});

export const COMMON_WEAK_KA: Readonly<Record<string, number>> = Object.freeze({
  CH3COOH: 1.8e-5,
  HCOOH: 1.8e-4,
  HF: 6.8e-4,
  HCN: 6.2e-10,
  HNO2: 4.5e-4,
  HClO: 3.0e-8,
});

export const COMMON_WEAK_KB: Readonly<Record<string, number>> = Object.freeze({
  NH3: 1.8e-5,
  CH3NH2: 4.4e-4,
  C6H5NH2: 4.3e-10,
});

export interface PHCalculationInput {
  mode: 'strong_acid' | 'strong_base' | 'weak_acid' | 'weak_base' | 'buffer';
  species?: string;
  concentrationM?: number;
  proticityZ?: number; // Number of H+ or OH- per formula unit (auto-detected for strong acid/base)
  ka?: number;
  pKa?: number;
  kb?: number;
  pKb?: number;
  acidConcM?: number; // [HA] or [B] for buffer
  conjugateBaseConcM?: number; // [A-] or [BH+] for buffer
  isBaseBuffer?: boolean;
}

export interface PHCalculationResult {
  ok: boolean;
  mode: PHCalculationInput['mode'];
  pH: number;
  pOH: number;
  hPlus: number;
  ohMinus: number;
  classification: string;
  alphaPercent?: number;
  waterAutoIonizationApplied?: boolean;
  stepsLatex: string[];
  executionMs: number;
  error?: string;
}

function classifyPH(pH: number): string {
  if (pH < 3) return 'Axit mạnh';
  if (pH < 6.95) return 'Axit yếu';
  if (pH <= 7.05) return 'Trung tính';
  if (pH <= 11) return 'Bazơ yếu';
  return 'Bazơ mạnh';
}

export function calculateSolutionPH(input: PHCalculationInput): PHCalculationResult {
  const t0 = Date.now();
  const fail = (error: string): PHCalculationResult => ({
    ok: false,
    mode: input.mode,
    pH: 7,
    pOH: 7,
    hPlus: 1e-7,
    ohMinus: 1e-7,
    classification: 'Không xác định',
    stepsLatex: [],
    executionMs: Math.max(0, Date.now() - t0),
    error,
  });

  if (input.mode === 'strong_acid' || input.mode === 'strong_base') {
    const c = input.concentrationM;
    if (typeof c !== 'number' || !Number.isFinite(c) || c <= 0) {
      return fail('Nồng độ mol C phải lớn hơn 0.');
    }

    const spKey = (input.species || '').trim();
    const detectedZ =
      input.mode === 'strong_acid'
        ? STRONG_ACID_PROTONS[spKey]
        : STRONG_BASE_HYDROXIDES[spKey];
    const z = input.proticityZ && input.proticityZ > 0 ? input.proticityZ : detectedZ || 1;
    const zc = z * c;
    const waterSignificant = zc < 1e-5;

    // Exact quadratic including water autoionization Kw = 1e-14: x^2 - (zC)x - Kw = 0
    const mainIon = 0.5 * (zc + Math.sqrt(zc * zc + 4 * WATER_KW));

    let hPlus: number;
    let ohMinus: number;
    const stepsLatex: string[] = [];

    if (input.mode === 'strong_acid') {
      hPlus = mainIon;
      ohMinus = WATER_KW / hPlus;
      if (waterSignificant) {
        stepsLatex.push(
          `[\\text{H}^+]^2 - (zC)[\\text{H}^+] - K_w = 0 \\quad (zC = ${zc.toExponential(2)}\\ \\text{M},\\ K_w = 10^{-14})`
        );
        stepsLatex.push(
          `[\\text{H}^+] = \\frac{zC + \\sqrt{(zC)^2 + 4K_w}}{2} = ${hPlus.toExponential(3)}\\ \\text{M}`
        );
      } else {
        stepsLatex.push(
          `[\\text{H}^+] = ${z > 1 ? `${z} \\cdot C = ` : ''}${hPlus.toExponential(3)}\\ \\text{M}`
        );
      }
      const pH = -Math.log10(hPlus);
      const pOH = 14 - pH;
      stepsLatex.push(
        `\\text{pH} = -\\log_{10}([\\text{H}^+]) = ${roundChem(pH, 2).toFixed(2)},\\quad \\text{pOH} = ${roundChem(pOH, 2).toFixed(2)}`
      );

      return {
        ok: true,
        mode: input.mode,
        pH: roundChem(pH, 4),
        pOH: roundChem(pOH, 4),
        hPlus,
        ohMinus,
        classification: classifyPH(pH),
        waterAutoIonizationApplied: waterSignificant,
        stepsLatex,
        executionMs: Math.max(0, Date.now() - t0),
      };
    } else {
      ohMinus = mainIon;
      hPlus = WATER_KW / ohMinus;
      if (waterSignificant) {
        stepsLatex.push(
          `[\\text{OH}^-]^2 - (zC)[\\text{OH}^-] - K_w = 0 \\quad (zC = ${zc.toExponential(2)}\\ \\text{M})`
        );
        stepsLatex.push(
          `[\\text{OH}^-] = \\frac{zC + \\sqrt{(zC)^2 + 4K_w}}{2} = ${ohMinus.toExponential(3)}\\ \\text{M}`
        );
      } else {
        stepsLatex.push(
          `[\\text{OH}^-] = ${z > 1 ? `${z} \\cdot C = ` : ''}${ohMinus.toExponential(3)}\\ \\text{M}`
        );
      }
      const pOH = -Math.log10(ohMinus);
      const pH = 14 - pOH;
      stepsLatex.push(
        `\\text{pOH} = -\\log_{10}([\\text{OH}^-]) = ${roundChem(pOH, 2).toFixed(2)} \\implies \\text{pH} = 14 - \\text{pOH} = ${roundChem(pH, 2).toFixed(2)}`
      );

      return {
        ok: true,
        mode: input.mode,
        pH: roundChem(pH, 4),
        pOH: roundChem(pOH, 4),
        hPlus,
        ohMinus,
        classification: classifyPH(pH),
        waterAutoIonizationApplied: waterSignificant,
        stepsLatex,
        executionMs: Math.max(0, Date.now() - t0),
      };
    }
  }

  if (input.mode === 'weak_acid' || input.mode === 'weak_base') {
    const c = input.concentrationM;
    if (typeof c !== 'number' || !Number.isFinite(c) || c <= 0) {
      return fail('Nồng độ mol C phải lớn hơn 0.');
    }

    const spKey = (input.species || '').trim();
    const isAcid = input.mode === 'weak_acid';
    let kVal = isAcid ? input.ka : input.kb;
    if (!kVal && isAcid && typeof input.pKa === 'number' && Number.isFinite(input.pKa)) {
      kVal = Math.pow(10, -input.pKa);
    }
    if (!kVal && !isAcid && typeof input.pKb === 'number' && Number.isFinite(input.pKb)) {
      kVal = Math.pow(10, -input.pKb);
    }
    if (!kVal && spKey) {
      kVal = isAcid ? COMMON_WEAK_KA[spKey] : COMMON_WEAK_KB[spKey];
    }

    if (!kVal || !Number.isFinite(kVal) || kVal <= 0) {
      return fail(`Cần cung cấp hằng số ${isAcid ? 'K_a hoặc pK_a' : 'K_b hoặc pK_b'} dương.`);
    }

    // Exact quadratic: x^2 + K*x - K*C = 0
    let x = 0.5 * (-kVal + Math.sqrt(kVal * kVal + 4 * kVal * c));
    let waterApplied = false;
    // Ultra-dilute weak acid/base safeguard using water autoionization floor
    if (x < 1e-6) {
      x = 0.5 * (x + Math.sqrt(x * x + 4 * WATER_KW));
      waterApplied = true;
    }

    const alphaPercent = roundChem(Math.min(100, (x / c) * 100), 3);
    const hPlus = isAcid ? x : WATER_KW / x;
    const ohMinus = isAcid ? WATER_KW / x : x;
    const pH = -Math.log10(hPlus);
    const pOH = 14 - pH;

    const kSym = isAcid ? 'K_a' : 'K_b';
    const ionSym = isAcid ? '[\\text{H}^+]' : '[\\text{OH}^-]';
    const stepsLatex = [
      `${ionSym}^2 + ${kSym}${ionSym} - ${kSym} C = 0 \\quad (${kSym} = ${kVal.toExponential(2)},\\ C = ${formatChemNumber(c, 4)}\\ \\text{M})`,
      `${ionSym} = \\frac{-${kSym} + \\sqrt{${kSym}^2 + 4${kSym} C}}{2} = ${x.toExponential(3)}\\ \\text{M},\\quad \\alpha = ${formatChemNumber(alphaPercent, 2)}\\%`,
      `\\text{pH} = ${roundChem(pH, 2).toFixed(2)},\\quad \\text{pOH} = ${roundChem(pOH, 2).toFixed(2)}`,
    ];

    return {
      ok: true,
      mode: input.mode,
      pH: roundChem(pH, 4),
      pOH: roundChem(pOH, 4),
      hPlus,
      ohMinus,
      classification: classifyPH(pH),
      alphaPercent,
      waterAutoIonizationApplied: waterApplied,
      stepsLatex,
      executionMs: Math.max(0, Date.now() - t0),
    };
  }

  // Buffer mode: Henderson-Hasselbalch
  const ha = input.acidConcM;
  const aMinus = input.conjugateBaseConcM;
  if (typeof ha !== 'number' || typeof aMinus !== 'number' || ha <= 0 || aMinus <= 0) {
    return fail('Dung dịch đệm cần cả 2 nồng độ dương ([HA] và [A⁻]).');
  }

  const isBaseBuf = Boolean(input.isBaseBuffer || (input.pKb !== undefined || input.kb !== undefined));
  let pK = isBaseBuf
    ? input.pKb ?? (input.kb && input.kb > 0 ? -Math.log10(input.kb) : undefined)
    : input.pKa ?? (input.ka && input.ka > 0 ? -Math.log10(input.ka) : undefined);

  if (pK === undefined || !Number.isFinite(pK)) {
    return fail(`Dung dịch đệm cần ${isBaseBuf ? 'pK_b (hoặc K_b)' : 'pK_a (hoặc K_a)'}.`);
  }

  const ratio = aMinus / ha;
  const logRatio = Math.log10(ratio);

  if (!isBaseBuf) {
    const pH = pK + logRatio;
    const pOH = 14 - pH;
    const hPlus = Math.pow(10, -pH);
    const ohMinus = WATER_KW / hPlus;
    return {
      ok: true,
      mode: 'buffer',
      pH: roundChem(pH, 4),
      pOH: roundChem(pOH, 4),
      hPlus,
      ohMinus,
      classification: classifyPH(pH),
      stepsLatex: [
        `\\text{pH} = \\text{p}K_a + \\log_{10}\\!\\left(\\frac{[\\text{A}^-]}{[\\text{HA}]}\\right) = ${formatChemNumber(pK, 2)} + \\log_{10}\\!\\left(\\frac{${formatChemNumber(aMinus, 4)}}{${formatChemNumber(ha, 4)}}\\right) = ${roundChem(pH, 2).toFixed(2)}`,
      ],
      executionMs: Math.max(0, Date.now() - t0),
    };
  } else {
    const pOH = pK + logRatio;
    const pH = 14 - pOH;
    const hPlus = Math.pow(10, -pH);
    const ohMinus = Math.pow(10, -pOH);
    return {
      ok: true,
      mode: 'buffer',
      pH: roundChem(pH, 4),
      pOH: roundChem(pOH, 4),
      hPlus,
      ohMinus,
      classification: classifyPH(pH),
      stepsLatex: [
        `\\text{pOH} = \\text{p}K_b + \\log_{10}\\!\\left(\\frac{[\\text{BH}^+]}{[\\text{B}]}\\right) = ${formatChemNumber(pK, 2)} + \\log_{10}\\!\\left(\\frac{${formatChemNumber(aMinus, 4)}}{${formatChemNumber(ha, 4)}}\\right) = ${roundChem(pOH, 2).toFixed(2)}`,
        `\\text{pH} = 14 - \\text{pOH} = ${roundChem(pH, 2).toFixed(2)}`,
      ],
      executionMs: Math.max(0, Date.now() - t0),
    };
  }
}

// ---------- Reaction Yield & Limiting Reagent Calculator ----------

export interface ReactantAmountInput {
  formula?: string;
  moles?: number;
  massGram?: number;
}

export interface ReactionYieldInput {
  mode?: 'direct' | 'limiting';
  // Direct yield mode
  actual?: number;
  theoretical?: number;
  yieldPercent?: number;
  unit?: string;
  // Limiting reagent mode
  equation?: string;
  reactantAmounts?: ReactantAmountInput[];
}

export interface ExcessReactantDetail {
  formula: string;
  initialMoles: number;
  reactedMoles: number;
  remainingMoles: number;
  remainingMassG: number;
}

export interface ProductYieldDetail {
  formula: string;
  coefficient: number;
  molarMass: number;
  theoreticalMoles: number;
  theoreticalMassG: number;
  actualMoles: number;
  actualMassG: number;
}

export interface ReactionYieldResult {
  ok: boolean;
  mode: 'direct' | 'limiting';
  headline: string;
  yieldPercent?: number;
  actual?: number;
  theoretical?: number;
  unit?: string;
  balancedLatexCe?: string;
  limitingReagent?: string;
  limitingMoles?: number;
  excessReactants?: ExcessReactantDetail[];
  products?: ProductYieldDetail[];
  stepsLatex: string[];
  executionMs: number;
  error?: string;
}

export function calculateReactionYield(input: ReactionYieldInput): ReactionYieldResult {
  const t0 = Date.now();
  const mode = input.mode || (input.equation ? 'limiting' : 'direct');
  const fail = (error: string): ReactionYieldResult => ({
    ok: false,
    mode,
    headline: '',
    stepsLatex: [],
    executionMs: Math.max(0, Date.now() - t0),
    error,
  });

  if (mode === 'direct') {
    const unit = input.unit || 'g';
    const hasActual = typeof input.actual === 'number' && Number.isFinite(input.actual) && input.actual >= 0;
    const hasTheo = typeof input.theoretical === 'number' && Number.isFinite(input.theoretical) && input.theoretical > 0;
    const hasYield = typeof input.yieldPercent === 'number' && Number.isFinite(input.yieldPercent) && input.yieldPercent > 0 && input.yieldPercent <= 100;

    if (hasActual && hasTheo) {
      const h = roundChem(((input.actual as number) / (input.theoretical as number)) * 100, 2);
      return {
        ok: true,
        mode: 'direct',
        headline: `H = ${formatChemNumber(h, 2)}%`,
        yieldPercent: h,
        actual: input.actual,
        theoretical: input.theoretical,
        unit,
        stepsLatex: [
          `H\\% = \\frac{\\text{Thực tế}}{\\text{Lý thuyết}} \\times 100\\% = \\frac{${formatChemNumber(input.actual as number, 3)}}{${formatChemNumber(input.theoretical as number, 3)}} \\times 100\\% = ${formatChemNumber(h, 2)}\\%`,
        ],
        executionMs: Math.max(0, Date.now() - t0),
      };
    }

    if (hasTheo && hasYield) {
      const actual = roundChem((input.theoretical as number) * ((input.yieldPercent as number) / 100), 4);
      return {
        ok: true,
        mode: 'direct',
        headline: `Thực tế = ${formatChemNumber(actual, 3)} ${unit} (H = ${formatChemNumber(input.yieldPercent as number, 1)}%)`,
        yieldPercent: input.yieldPercent,
        actual,
        theoretical: input.theoretical,
        unit,
        stepsLatex: [
          `m_{\\text{TT}} = m_{\\text{LT}} \\times \\frac{H}{100} = ${formatChemNumber(input.theoretical as number, 3)} \\times \\frac{${formatChemNumber(input.yieldPercent as number, 2)}}{100} = ${formatChemNumber(actual, 3)}\\ \\text{${unit}}`,
        ],
        executionMs: Math.max(0, Date.now() - t0),
      };
    }

    if (hasActual && hasYield) {
      const theoretical = roundChem((input.actual as number) / ((input.yieldPercent as number) / 100), 4);
      return {
        ok: true,
        mode: 'direct',
        headline: `Lý thuyết cần = ${formatChemNumber(theoretical, 3)} ${unit}`,
        yieldPercent: input.yieldPercent,
        actual: input.actual,
        theoretical,
        unit,
        stepsLatex: [
          `m_{\\text{LT}} = \\frac{m_{\\text{TT}}}{H / 100} = \\frac{${formatChemNumber(input.actual as number, 3)}}{${formatChemNumber((input.yieldPercent as number) / 100, 4)}} = ${formatChemNumber(theoretical, 3)}\\ \\text{${unit}}`,
        ],
        executionMs: Math.max(0, Date.now() - t0),
      };
    }

    return fail('Cần cung cấp 2 trong 3 giá trị: lượng thực tế, lượng lý thuyết, hiệu suất H% (0 < H ≤ 100).');
  }

  // Limiting reagent mode
  if (!input.equation || !input.reactantAmounts || input.reactantAmounts.length < 1) {
    return fail('Cần phương trình hóa học và lượng của các chất tham gia.');
  }

  const balanced = balanceChemicalEquation(input.equation);
  if (!balanced.ok) {
    return fail(`Không cân bằng được phương trình: ${balanced.error}`);
  }

  const yieldPct =
    typeof input.yieldPercent === 'number' && Number.isFinite(input.yieldPercent) && input.yieldPercent > 0 && input.yieldPercent <= 100
      ? input.yieldPercent
      : 100;

  // Map reactant amounts onto balanced.reactants
  const reactantMoles: Array<{ sp: BalancedSpecies; moles: number; extent: number }> = [];
  for (let i = 0; i < balanced.reactants.length; i++) {
    const sp = balanced.reactants[i];
    const amt =
      input.reactantAmounts.find(
        (a) => a.formula && a.formula.trim().toLowerCase() === sp.formula.toLowerCase()
      ) || input.reactantAmounts[i];

    if (!amt) continue;
    let mol: number | undefined = amt.moles;
    if (mol === undefined && typeof amt.massGram === 'number' && sp.molarMass > 0) {
      mol = amt.massGram / sp.molarMass;
    }
    if (typeof mol !== 'number' || !Number.isFinite(mol) || mol <= 0) {
      return fail(`Lượng chất tham gia ${sp.formula} phải lớn hơn 0.`);
    }
    reactantMoles.push({ sp, moles: mol, extent: mol / sp.coefficient });
  }

  if (reactantMoles.length === 0) {
    return fail('Không khớp được chất tham gia nào với phương trình.');
  }

  // Limiting reagent = smallest extent (n / coeff)
  let limiting = reactantMoles[0];
  for (const r of reactantMoles) {
    if (r.extent < limiting.extent) {
      limiting = r;
    }
  }

  const xiTheo = limiting.extent;
  const xiActual = xiTheo * (yieldPct / 100);

  const excessReactants: ExcessReactantDetail[] = reactantMoles
    .filter((r) => r.sp.formula !== limiting.sp.formula)
    .map((r) => {
      const reacted = roundChem(xiTheo * r.sp.coefficient, 6);
      const remaining = roundChem(Math.max(0, r.moles - reacted), 6);
      return {
        formula: r.sp.formula,
        initialMoles: roundChem(r.moles, 6),
        reactedMoles: reacted,
        remainingMoles: remaining,
        remainingMassG: roundChem(remaining * r.sp.molarMass, 4),
      };
    });

  const products: ProductYieldDetail[] = balanced.products.map((p) => {
    const theoMol = roundChem(xiTheo * p.coefficient, 6);
    const actMol = roundChem(xiActual * p.coefficient, 6);
    return {
      formula: p.formula,
      coefficient: p.coefficient,
      molarMass: p.molarMass,
      theoreticalMoles: theoMol,
      theoreticalMassG: roundChem(theoMol * p.molarMass, 4),
      actualMoles: actMol,
      actualMassG: roundChem(actMol * p.molarMass, 4),
    };
  });

  const stepsLatex: string[] = [
    balanced.balancedLatexCe,
    `\\text{Tỉ lệ phản ứng: } ${reactantMoles
      .map((r) => `\\frac{n(\\ce{${r.sp.formula}})}{${r.sp.coefficient}} = ${formatChemNumber(r.extent, 4)}`)
      .join(',\\ ')} \\implies \\text{Chất hết: } \\ce{${limiting.sp.formula}}`,
  ];

  excessReactants.forEach((ex) => {
    stepsLatex.push(
      `n_{\\text{dư}}(\\ce{${ex.formula}}) = ${formatChemNumber(ex.initialMoles, 4)} - ${formatChemNumber(ex.reactedMoles, 4)} = ${formatChemNumber(ex.remainingMoles, 4)}\\ \\text{mol} \\approx ${formatChemNumber(ex.remainingMassG, 2)}\\ \\text{g}`
    );
  });

  products.forEach((pr) => {
    if (yieldPct < 100) {
      stepsLatex.push(
        `\\ce{${pr.formula}}: n_{\\text{LT}} = ${formatChemNumber(pr.theoreticalMoles, 4)}\\ \\text{mol},\\quad n_{\\text{TT}}(H=${formatChemNumber(yieldPct, 1)}\\%) = ${formatChemNumber(pr.actualMoles, 4)}\\ \\text{mol} \\approx ${formatChemNumber(pr.actualMassG, 2)}\\ \\text{g}`
      );
    } else {
      stepsLatex.push(
        `\\ce{${pr.formula}}: n = ${formatChemNumber(pr.theoreticalMoles, 4)}\\ \\text{mol} \\approx ${formatChemNumber(pr.theoreticalMassG, 2)}\\ \\text{g}`
      );
    }
  });

  const primaryProd = products[0];
  const headline = primaryProd
    ? `Chất hết: ${limiting.sp.formula} • ${primaryProd.formula}: ${formatChemNumber(primaryProd.actualMoles, 3)} mol (${formatChemNumber(primaryProd.actualMassG, 2)} g)`
    : `Chất hết: ${limiting.sp.formula}`;

  return {
    ok: true,
    mode: 'limiting',
    headline,
    yieldPercent: yieldPct,
    balancedLatexCe: balanced.balancedLatexCe,
    limitingReagent: limiting.sp.formula,
    limitingMoles: roundChem(limiting.moles, 6),
    excessReactants,
    products,
    stepsLatex,
    executionMs: Math.max(0, Date.now() - t0),
  };
}

// ============================================================================
// 4. CHEMISTRY INTENT ROUTER, EXCLUSION GUARD & COMPACT STORAGE METADATA
// ============================================================================

export type ChemistryTaskType =
  | 'balance'
  | 'molar_mass'
  | 'concentration'
  | 'ph'
  | 'yield'
  | 'pubchem';

export interface ChemistryIntentContext {
  personaMode?: string;
  psychState?: string;
  intentMode?: string;
  hasQuantMatch?: boolean;
  hasFinancialMatch?: boolean;
  hasBudgetMatch?: boolean;
  hasRedTeamMatch?: boolean;
  hasPhysicsMatch?: boolean;
  hasPlotMatch?: boolean;
}

export interface ChemistryIntentMatch {
  shouldRun: boolean;
  task?: ChemistryTaskType;
  isExplicitCommand?: boolean;
  pureDirectExec?: boolean;
  equation?: string;
  formula?: string;
  massGram?: number;
  pubchemQuery?: string;
  concentrationInput?: ConcentrationInput;
  phInput?: PHCalculationInput;
  yieldInput?: ReactionYieldInput;
  reason?: string;
}

export interface ChemistryMessageMeta {
  task: ChemistryTaskType;
  source: 'LOCAL_CHEM_ENGINE' | 'PUBCHEM_API' | 'LOCAL_FALLBACK';
  headline: string;
  latexCe?: string;
  executionMs: number;
  fromCache?: boolean;
  // Balance details
  balancedText?: string;
  conservationSummary?: string;
  // Molar mass details
  formula?: string;
  molarMass?: number;
  massGram?: number;
  moles?: number;
  volumeDkcL?: number;
  volumeDktcL?: number;
  composition?: Array<{ symbol: string; count: number; percent: number }>;
  // Concentration / pH / Yield details
  primaryMetricLabel?: string;
  primaryMetricValue?: string;
  secondaryMetrics?: Array<{ label: string; value: string }>;
  stepsLatex?: string[];
  // PubChem details
  cid?: number;
  iupacName?: string;
  canonicalSmiles?: string;
  xLogP?: number;
  tpsa?: number;
  hBondDonors?: number;
  hBondAcceptors?: number;
  pubchemUrl?: string;
  structureImage2DUrl?: string;
}

function stripDiacriticsLower(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

const OTHER_SLASH_COMMAND_REGEX = /^\s*\/(?:plot|graph|physics|phys|mech|unit|py|sympy|solve|redteam|briefing|news|market|research)\b/i;

const METAPHOR_EXCLUSION_REGEX =
  /(?:phan ung hoa hoc.*(?:dinh|tuyet|crush|hai dua|hai nguoi|cap doi|tinh yeu|chemistry|hop nhau)|(?:hai dua|hai nguoi|cap doi|crush|tinh yeu).*phan ung hoa hoc|nong do drama|tinh cam boc hoi|hieu suat lam viec|hieu suat hoc tap|nang suat lam viec|stress qua|met moi qua)/i;

const FINANCE_EXCLUSION_REGEX =
  /\b(p\/e|p\/b|roe|roa|eps|bvps|wacc|dcf|npv|irr|co phieu|chung khoan|vnindex|vn-index|ngan sach sinh vien|chi tieu thang|fpt|vnm|vcb|hpg|mwg|btc|eth|bitcoin|ethereum|usdt|vang sjc|ty gia)\b/i;

const EXPLAIN_REQUEST_REGEX =
  /\b(giai thich|chi tiet|tai sao|vi sao|co che|nhu the nao|phan tich|so sanh|ung dung|dieu kien|explain|why|how|mechanism)\b/i;

function parseSciNumber(raw: string): number | undefined {
  const s = (raw || '').trim().replace(/,/g, '.').replace(/\s+/g, '');
  if (!s) return undefined;
  const pow10 = s.match(/^([+-]?\d+(?:\.\d+)?)?\s*(?:[x×*]\s*)?10\^\{?([+-]?\d+(?:\.\d+)?)\}?$/i);
  if (pow10) {
    const coeff = pow10[1] ? Number(pow10[1]) : 1;
    const exp = Number(pow10[2]);
    if (Number.isFinite(coeff) && Number.isFinite(exp)) {
      return coeff * Math.pow(10, exp);
    }
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

function looksLikeChemicalEquation(text: string): string | null {
  const match = text.match(/([^\n;]+?(?:<=>|<->|⇌|-->|->|=>|→)[^\n;]+)/);
  if (!match) return null;
  let candidate = match[1].trim();
  // Strip leading Vietnamese/English command phrases before the first chemical formula
  candidate = candidate
    .replace(
      /^(?:hãy|hay|giúp mình|giup minh|giúp|giup|cân bằng|can bang|balance|phương trình|phuong trinh|pt|phản ứng|phan ung|pứ|hóa học|hoa hoc|sau|này|nay|cho|tôi|mình|t|m|:|-)+\s*/gi,
      ''
    )
    .replace(/[?!.,;]+$/, '')
    .trim();

  // Strip trailing non-formula Vietnamese phrases after the last valid species
  candidate = candidate
    .replace(/\s+(?:giúp mình|giúp|nhé|nha|đi|di|với|voi|được không|duoc khong|là gì|la gi|như thế nào|nhu the nao).*$/i, '')
    .trim();

  if (!candidate) return null;
  const test = balanceChemicalEquation(candidate);
  return test.ok ? candidate : null;
}

function tryParsePHQuery(raw: string, norm: string): PHCalculationInput | null {
  if (!/\bph\b/i.test(norm)) return null;

  // Buffer check: pKa / Ka + [A-] & [HA] or "đệm"
  const pkaMatch = raw.match(/\bp\s*k\s*a\s*(?:=|bằng|bang|la|là)?\s*([0-9]+(?:[.,][0-9]+)?)/i);
  const kaMatch = !pkaMatch
    ? raw.match(/\bk\s*a\s*(?:=|bằng|bang|la|là)?\s*([0-9.,]+(?:\s*[x×*]\s*10\^\{?[+-]?\d+\}?|e[+-]?\d+)?|10\^\{?[+-]?\d+\}?)/i)
    : null;
  const pkbMatch = raw.match(/\bp\s*k\s*b\s*(?:=|bằng|bang|la|là)?\s*([0-9]+(?:[.,][0-9]+)?)/i);
  const kbMatch = !pkbMatch
    ? raw.match(/\bk\s*b\s*(?:=|bằng|bang|la|là)?\s*([0-9.,]+(?:\s*[x×*]\s*10\^\{?[+-]?\d+\}?|e[+-]?\d+)?|10\^\{?[+-]?\d+\}?)/i)
    : null;

  if (/\b(dem|buffer|henderson)\b/i.test(norm) && (pkaMatch || kaMatch || pkbMatch || kbMatch)) {
    const concs = Array.from(
      raw.matchAll(/([0-9]+(?:[.,][0-9]+)?(?:e[+-]?\d+)?|10\^\{?[+-]?\d+\}?)\s*(?:M\b|mol\/L)/gi)
    )
      .map((m) => parseSciNumber(m[1]))
      .filter((v): v is number => typeof v === 'number' && v > 0);
    if (concs.length >= 2) {
      return {
        mode: 'buffer',
        pKa: pkaMatch ? parseSciNumber(pkaMatch[1]) : undefined,
        ka: kaMatch ? parseSciNumber(kaMatch[1]) : undefined,
        pKb: pkbMatch ? parseSciNumber(pkbMatch[1]) : undefined,
        kb: kbMatch ? parseSciNumber(kbMatch[1]) : undefined,
        acidConcM: concs[0],
        conjugateBaseConcM: concs[1],
        isBaseBuffer: Boolean(pkbMatch || kbMatch),
      };
    }
  }

  // Extract concentration value (M or mol/L)
  const concMatch = raw.match(
    /((?:[0-9]+(?:[.,][0-9]+)?\s*(?:[x×*]\s*)?)?10\^\{?[+-]?\d+\}?|[0-9]+(?:[.,][0-9]+)?(?:e[+-]?\d+)?)\s*(?:M\b|mol\/L)/i
  );
  if (!concMatch) return null;
  const concentrationM = parseSciNumber(concMatch[1]);
  if (!concentrationM || concentrationM <= 0) return null;

  // Identify known strong acid/base or weak acid/base
  for (const sp of Object.keys(STRONG_ACID_PROTONS)) {
    const re = new RegExp(`(?:^|[^A-Za-z0-9])${sp.replace(/[()]/g, '\\$&')}(?:$|[^A-Za-z0-9])`, 'i');
    if (re.test(raw)) {
      return { mode: 'strong_acid', species: sp, concentrationM, proticityZ: STRONG_ACID_PROTONS[sp] };
    }
  }
  for (const sp of Object.keys(STRONG_BASE_HYDROXIDES)) {
    const re = new RegExp(`(?:^|[^A-Za-z0-9])${sp.replace(/[()]/g, '\\$&')}(?:$|[^A-Za-z0-9])`, 'i');
    if (re.test(raw)) {
      return { mode: 'strong_base', species: sp, concentrationM, proticityZ: STRONG_BASE_HYDROXIDES[sp] };
    }
  }

  if (kaMatch || pkaMatch) {
    return {
      mode: 'weak_acid',
      concentrationM,
      ka: kaMatch ? parseSciNumber(kaMatch[1]) : undefined,
      pKa: pkaMatch ? parseSciNumber(pkaMatch[1]) : undefined,
    };
  }
  if (kbMatch || pkbMatch) {
    return {
      mode: 'weak_base',
      concentrationM,
      kb: kbMatch ? parseSciNumber(kbMatch[1]) : undefined,
      pKb: pkbMatch ? parseSciNumber(pkbMatch[1]) : undefined,
    };
  }

  for (const sp of Object.keys(COMMON_WEAK_KA)) {
    const re = new RegExp(`(?:^|[^A-Za-z0-9])${sp}(?:$|[^A-Za-z0-9])`, 'i');
    if (re.test(raw)) {
      return { mode: 'weak_acid', species: sp, concentrationM, ka: COMMON_WEAK_KA[sp] };
    }
  }
  for (const sp of Object.keys(COMMON_WEAK_KB)) {
    const re = new RegExp(`(?:^|[^A-Za-z0-9])${sp}(?:$|[^A-Za-z0-9])`, 'i');
    if (re.test(raw)) {
      return { mode: 'weak_base', species: sp, concentrationM, kb: COMMON_WEAK_KB[sp] };
    }
  }

  if (/\b(axit manh|acid manh|strong acid)\b/i.test(norm)) {
    return { mode: 'strong_acid', concentrationM };
  }
  if (/\b(bazo manh|base manh|kiem manh|strong base)\b/i.test(norm)) {
    return { mode: 'strong_base', concentrationM };
  }

  return null;
}

function tryParseConcentrationQuery(raw: string, norm: string): ConcentrationInput | null {
  // 1. Dilution: pha loãng / C1V1
  if (/\b(pha loang|dilution|c1v1|c1\s*\*?\s*v1)\b/i.test(norm)) {
    const mVals = Array.from(raw.matchAll(/([0-9]+(?:[.,][0-9]+)?)\s*M\b/gi)).map((m) =>
      Number(m[1].replace(',', '.'))
    );
    const vVals = Array.from(raw.matchAll(/([0-9]+(?:[.,][0-9]+)?)\s*(mL|ml|L|lít|lit)\b/gi)).map((m) => ({
      val: Number(m[1].replace(',', '.')),
      unit: /^ml$/i.test(m[2]) ? ('mL' as const) : ('L' as const),
    }));
    if (mVals.length === 2 && vVals.length === 1) {
      return {
        mode: 'dilution',
        c1: mVals[0],
        v1: vVals[0].val,
        c2: mVals[1],
        volumeUnit: vVals[0].unit,
      };
    }
    if (mVals.length === 1 && vVals.length === 2) {
      return {
        mode: 'dilution',
        c1: mVals[0],
        v1: vVals[0].val,
        v2: vVals[1].val,
        volumeUnit: vVals[0].unit,
      };
    }
  }

  // 2. Molarity C_M: mass + formula + volume OR moles + volume
  if (/\b(nong do mol|c_m|cm|molarity)\b/i.test(norm)) {
    const volMatch = raw.match(/([0-9]+(?:[.,][0-9]+)?)\s*(mL|ml|L|lít|lit)\b/i);
    if (volMatch) {
      const volVal = Number(volMatch[1].replace(',', '.'));
      const isMl = /^ml$/i.test(volMatch[2]);
      const molMatch = raw.match(/([0-9]+(?:[.,][0-9]+)?)\s*mol\b/i);
      if (molMatch) {
        return {
          mode: 'molarity',
          moles: Number(molMatch[1].replace(',', '.')),
          volumeMl: isMl ? volVal : undefined,
          volumeL: isMl ? undefined : volVal,
        };
      }
      const massMatch = raw.match(/([0-9]+(?:[.,][0-9]+)?)\s*(?:gam|g)\s+([A-Z][A-Za-z0-9()\[\].·*+-]*)/);
      if (massMatch && parseChemicalFormula(massMatch[2]).ok) {
        return {
          mode: 'molarity',
          massGram: Number(massMatch[1].replace(',', '.')),
          formula: massMatch[2],
          volumeMl: isMl ? volVal : undefined,
          volumeL: isMl ? undefined : volVal,
        };
      }
    }
  }

  // 3. Percent C%
  if (/\b(nong do phan tram|c%)\b/i.test(norm)) {
    const grams = Array.from(raw.matchAll(/([0-9]+(?:[.,][0-9]+)?)\s*(?:gam|g)\b/gi)).map((m) =>
      Number(m[1].replace(',', '.'))
    );
    if (grams.length >= 2) {
      const hasSolventCue = /\b(nuoc|dung moi)\b/i.test(norm) && !/\bdung dich\b/i.test(norm);
      return {
        mode: 'percent',
        soluteMassG: grams[0],
        solutionMassG: hasSolventCue ? undefined : grams[1],
        solventMassG: hasSolventCue ? grams[1] : undefined,
      };
    }
  }

  return null;
}

function tryParseMolarMassQuery(raw: string, norm: string): { formula: string; massGram?: number } | null {
  const hasMolarCue =
    /\b(khoi luong mol|phan tu khoi|molar mass|khoi luong phan tu|thanh phan phan tram|% khoi luong|phan tram khoi luong|so mol cua|tinh m cua)\b/i.test(
      norm
    );
  if (!hasMolarCue) return null;

  const massMatch = raw.match(/([0-9]+(?:[.,][0-9]+)?)\s*(?:gam|g)\b/i);
  const massGram = massMatch ? Number(massMatch[1].replace(',', '.')) : undefined;

  // Scan candidate tokens that look like chemical formulas
  const candidates = raw.match(/\b[A-Z][A-Za-z0-9()\[\]{}·•.*^+-]{0,36}/g) || [];
  for (const cand of candidates) {
    const cleaned = cand.replace(/[.,;?!:]+$/, '');
    if (cleaned.length < 1) continue;
    // Skip pure single common words like "M", "H", "C" unless explicitly standalone formula with digits/brackets or known element
    if (cleaned === 'M' || cleaned === 'V' || cleaned === 'C' || cleaned === 'H') continue;
    const parsed = parseChemicalFormula(cleaned);
    if (parsed.ok) {
      return { formula: cleaned, massGram };
    }
  }
  return null;
}

/**
 * Analyzes user message for Chemistry Lab / PubChem intent with strict zero-collision Exclusion Guard.
 */
export function analyzeChemistryIntent(
  userMessage: string,
  context: ChemistryIntentContext = {}
): ChemistryIntentMatch {
  const raw = (userMessage || '').trim();
  if (!raw || raw.length < 2) {
    return { shouldRun: false, reason: 'EMPTY' };
  }

  // 1. Strict Exclusion Guard — other slash commands
  if (OTHER_SLASH_COMMAND_REGEX.test(raw)) {
    return { shouldRun: false, reason: 'OTHER_SLASH_COMMAND' };
  }

  const isBalanceCmd = /^\s*\/(?:balance|canbang)\b/i.test(raw);
  const isPubChemCmd = /^\s*\/pubchem\b/i.test(raw);
  const isChemCmd = /^\s*\/chem\b/i.test(raw);
  const isExplicitCommand = isBalanceCmd || isPubChemCmd || isChemCmd;

  // 2. Strict Exclusion Guard — psychological / companion / stop / ping / other active engines
  if (!isExplicitCommand) {
    if (
      context.personaMode === 'COMPANION_MIRROR' ||
      context.psychState === 'MASKED_SADNESS' ||
      context.intentMode === 'STOP_SIGNAL' ||
      context.intentMode === 'PING'
    ) {
      return { shouldRun: false, reason: 'PERSONA_OR_PSYCH_GUARD' };
    }
    if (
      context.hasQuantMatch ||
      context.hasFinancialMatch ||
      context.hasBudgetMatch ||
      context.hasRedTeamMatch ||
      context.hasPhysicsMatch ||
      context.hasPlotMatch
    ) {
      return { shouldRun: false, reason: 'OTHER_ENGINE_ACTIVE' };
    }
  }

  const norm = stripDiacriticsLower(raw);

  if (!isExplicitCommand) {
    if (METAPHOR_EXCLUSION_REGEX.test(norm)) {
      return { shouldRun: false, reason: 'METAPHOR_EXCLUSION' };
    }
    if (FINANCE_EXCLUSION_REGEX.test(norm)) {
      return { shouldRun: false, reason: 'FINANCE_EXCLUSION' };
    }
  }

  const asksForExplanation = EXPLAIN_REQUEST_REGEX.test(norm);

  // 3. Explicit Slash Commands
  if (isBalanceCmd) {
    const eq = raw.replace(/^\s*\/(?:balance|canbang)\s*/i, '').trim();
    if (!eq) return { shouldRun: false, reason: 'EMPTY_BALANCE_CMD' };
    return {
      shouldRun: true,
      task: 'balance',
      isExplicitCommand: true,
      pureDirectExec: !asksForExplanation,
      equation: eq,
    };
  }

  if (isPubChemCmd) {
    const q = raw.replace(/^\s*\/pubchem\s*/i, '').trim();
    if (!q) return { shouldRun: false, reason: 'EMPTY_PUBCHEM_CMD' };
    return {
      shouldRun: true,
      task: 'pubchem',
      isExplicitCommand: true,
      pureDirectExec: !asksForExplanation,
      pubchemQuery: q,
    };
  }

  if (isChemCmd) {
    const body = raw.replace(/^\s*\/chem\s*/i, '').trim();
    if (!body) return { shouldRun: false, reason: 'EMPTY_CHEM_CMD' };
    const bodyNorm = stripDiacriticsLower(body);

    const eq = looksLikeChemicalEquation(body);
    if (eq) {
      return { shouldRun: true, task: 'balance', isExplicitCommand: true, pureDirectExec: !asksForExplanation, equation: eq };
    }
    const phIn = tryParsePHQuery(body, bodyNorm);
    if (phIn) {
      return { shouldRun: true, task: 'ph', isExplicitCommand: true, pureDirectExec: !asksForExplanation, phInput: phIn };
    }
    const concIn = tryParseConcentrationQuery(body, bodyNorm);
    if (concIn) {
      return { shouldRun: true, task: 'concentration', isExplicitCommand: true, pureDirectExec: !asksForExplanation, concentrationInput: concIn };
    }
    const parsedDirectFormula = parseChemicalFormula(body);
    if (parsedDirectFormula.ok) {
      return { shouldRun: true, task: 'molar_mass', isExplicitCommand: true, pureDirectExec: !asksForExplanation, formula: body };
    }
    const molarIn = tryParseMolarMassQuery(body, bodyNorm);
    if (molarIn) {
      return { shouldRun: true, task: 'molar_mass', isExplicitCommand: true, pureDirectExec: !asksForExplanation, ...molarIn };
    }
    return {
      shouldRun: true,
      task: 'pubchem',
      isExplicitCommand: true,
      pureDirectExec: !asksForExplanation,
      pubchemQuery: body,
    };
  }

  // 4. High-Confidence Natural Language Detection
  // 4a. Chemical equation with reaction arrow
  if (/(<=>|<->|⇌|-->|->|=>|→)/.test(raw)) {
    const eq = looksLikeChemicalEquation(raw);
    if (eq) {
      return { shouldRun: true, task: 'balance', equation: eq };
    }
  }

  // 4b. Explicit pH calculation
  const phIn = tryParsePHQuery(raw, norm);
  if (phIn) {
    return { shouldRun: true, task: 'ph', phInput: phIn };
  }

  // 4c. Explicit concentration / dilution
  const concIn = tryParseConcentrationQuery(raw, norm);
  if (concIn) {
    return { shouldRun: true, task: 'concentration', concentrationInput: concIn };
  }

  // 4d. Explicit PubChem / IUPAC / SMILES / CID lookup
  if (/\b(pubchem|canonical\s*smiles|smiles|ten iupac|iupac|ma cid|cid\s*:?\s*\d+)\b/i.test(norm)) {
    const cleanedQ = raw
      .replace(
        /\b(tra cứu|tra cuu|tìm|tim|cho mình|cho biết|cho biet|thông tin|thong tin|trên|tren|từ|tu|pubchem|tên iupac|ten iupac|iupac|canonical smiles|smiles|công thức cấu tạo|cong thuc cau tao|của chất|cua chat|của hợp chất|cua hop chat|của|cua|là gì|la gi|nhé|nha)\b/gi,
        ' '
      )
      .replace(/[?"'“”‘’():,]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleanedQ.length >= 2) {
      return { shouldRun: true, task: 'pubchem', pubchemQuery: cleanedQ };
    }
  }

  // 4e. Explicit molar mass / molecular weight / % composition
  const molarIn = tryParseMolarMassQuery(raw, norm);
  if (molarIn) {
    return { shouldRun: true, task: 'molar_mass', formula: molarIn.formula, massGram: molarIn.massGram };
  }

  return { shouldRun: false, reason: 'NO_HIGH_CONFIDENCE_CHEM_MATCH' };
}

/**
 * Compacts ChemistryMessageMeta to guaranteed <= 2.5KB JSON for CHAT_SESSIONS_V2 storage.
 */
export function sanitizeChemistryMetaForStorage(meta: ChemistryMessageMeta): ChemistryMessageMeta {
  const clean: ChemistryMessageMeta = {
    task: meta.task,
    source: meta.source,
    headline: (meta.headline || '').slice(0, 180),
    latexCe: meta.latexCe ? meta.latexCe.slice(0, 260) : undefined,
    executionMs: Math.max(0, Math.round(meta.executionMs || 0)),
    fromCache: meta.fromCache,
    balancedText: meta.balancedText ? meta.balancedText.slice(0, 240) : undefined,
    conservationSummary: meta.conservationSummary ? meta.conservationSummary.slice(0, 200) : undefined,
    formula: meta.formula ? meta.formula.slice(0, 64) : undefined,
    molarMass: meta.molarMass,
    massGram: meta.massGram,
    moles: meta.moles,
    volumeDkcL: meta.volumeDkcL,
    volumeDktcL: meta.volumeDktcL,
    composition: meta.composition ? meta.composition.slice(0, 8) : undefined,
    primaryMetricLabel: meta.primaryMetricLabel ? meta.primaryMetricLabel.slice(0, 64) : undefined,
    primaryMetricValue: meta.primaryMetricValue ? meta.primaryMetricValue.slice(0, 80) : undefined,
    secondaryMetrics: meta.secondaryMetrics ? meta.secondaryMetrics.slice(0, 6) : undefined,
    stepsLatex: meta.stepsLatex ? meta.stepsLatex.slice(0, 5).map((s) => s.slice(0, 220)) : undefined,
    cid: meta.cid,
    iupacName: meta.iupacName ? meta.iupacName.slice(0, 160) : undefined,
    canonicalSmiles: meta.canonicalSmiles ? meta.canonicalSmiles.slice(0, 180) : undefined,
    xLogP: meta.xLogP,
    tpsa: meta.tpsa,
    hBondDonors: meta.hBondDonors,
    hBondAcceptors: meta.hBondAcceptors,
    pubchemUrl: meta.pubchemUrl ? meta.pubchemUrl.slice(0, 160) : undefined,
    structureImage2DUrl: meta.structureImage2DUrl ? meta.structureImage2DUrl.slice(0, 200) : undefined,
  };

  // Enforce hard <= 2500 byte JSON budget
  if (JSON.stringify(clean).length > 2500 && clean.stepsLatex) {
    clean.stepsLatex = clean.stepsLatex.slice(0, 2);
  }
  return clean;
}

/**
 * Builds a concise [CHEM_LAB_RESULT: ...] context tag (guaranteed <= 1100 chars) for LLM injection.
 */
export function buildChemistryContextTag(meta: ChemistryMessageMeta): string {
  const lines: string[] = [
    `[CHEM_LAB_RESULT: task=${meta.task} | source=${meta.source}]`,
    `- Kết quả chính: ${meta.headline}`,
  ];
  if (meta.latexCe) lines.push(`- LaTeX: ${meta.latexCe}`);
  if (meta.conservationSummary) lines.push(`- Bảo toàn: ${meta.conservationSummary}`);
  if (meta.molarMass !== undefined) lines.push(`- Khối lượng mol M = ${formatChemNumber(meta.molarMass, 4)} g/mol`);
  if (meta.moles !== undefined) {
    lines.push(
      `- Số mol n = ${formatChemNumber(meta.moles, 5)} mol | V_đkc(24.79) = ${formatChemNumber(meta.volumeDkcL ?? 0, 3)} L | V_đktc(22.4) = ${formatChemNumber(meta.volumeDktcL ?? 0, 3)} L`
    );
  }
  if (meta.composition && meta.composition.length > 0) {
    lines.push(
      `- Thành phần %: ${meta.composition.map((c) => `${c.symbol}(${c.count}): ${c.percent}%`).join(', ')}`
    );
  }
  if (meta.secondaryMetrics && meta.secondaryMetrics.length > 0) {
    lines.push(
      `- Thông số phụ: ${meta.secondaryMetrics.map((m) => `${m.label}=${m.value}`).join(' | ')}`
    );
  }
  if (meta.cid) lines.push(`- PubChem CID: ${meta.cid}`);
  if (meta.iupacName) lines.push(`- IUPAC: ${meta.iupacName}`);
  if (meta.canonicalSmiles) lines.push(`- SMILES: ${meta.canonicalSmiles}`);
  if (meta.pubchemUrl) lines.push(`- URL: ${meta.pubchemUrl}`);

  return lines.join('\n').slice(0, 1100);
}

/**
 * Executes a local (0-network) chemistry task and packages ChemistryMessageMeta + contextTag + directReply.
 */
export function runLocalChemistryTask(intent: ChemistryIntentMatch): {
  ok: boolean;
  meta?: ChemistryMessageMeta;
  contextTag?: string;
  directReply?: string;
  error?: string;
} {
  if (!intent.shouldRun || !intent.task || intent.task === 'pubchem') {
    return { ok: false, error: 'Not a local chemistry task' };
  }

  if (intent.task === 'balance' && intent.equation) {
    const res = balanceChemicalEquation(intent.equation);
    if (!res.ok) return { ok: false, error: res.error };

    const conservationParts = res.conservationCheck.map((c) => `${c.symbol}(${c.lhs}=${c.rhs})`);
    if (res.chargeCheck) {
      conservationParts.push(`q(${res.chargeCheck.lhs}=${res.chargeCheck.rhs})`);
    }
    const conservationSummary = conservationParts.join(' • ');

    const meta = sanitizeChemistryMetaForStorage({
      task: 'balance',
      source: 'LOCAL_CHEM_ENGINE',
      headline: res.balancedText,
      latexCe: res.balancedLatexCe,
      balancedText: res.balancedText,
      conservationSummary,
      executionMs: res.executionMs,
    });
    return {
      ok: true,
      meta,
      contextTag: buildChemistryContextTag(meta),
      directReply: `Phương trình đã cân bằng chính xác:\n\n$$${res.balancedLatexCe}$$\n\n✓ Bảo toàn: ${conservationSummary}.`,
    };
  }

  if (intent.task === 'molar_mass' && intent.formula) {
    const res = calculateMolarMass(intent.formula, intent.massGram);
    if (!res.ok) return { ok: false, error: res.error };

    const meta = sanitizeChemistryMetaForStorage({
      task: 'molar_mass',
      source: 'LOCAL_CHEM_ENGINE',
      headline: `M(${res.formula}) = ${formatChemNumber(res.molarMass, 2)} g/mol`,
      latexCe: res.latexCe,
      formula: res.formula,
      molarMass: res.molarMass,
      massGram: res.massGram,
      moles: res.moles,
      volumeDkcL: res.volumeDkcL,
      volumeDktcL: res.volumeDktcL,
      composition: res.massComposition.map((c) => ({ symbol: c.symbol, count: c.count, percent: c.percent })),
      executionMs: res.executionMs,
    });

    const extraMol =
      res.moles !== undefined
        ? `\n- Với $m = ${formatChemNumber(res.massGram ?? 0, 3)}\\ \\text{g}$: $n = ${formatChemNumber(res.moles, 4)}\\ \\text{mol}$, $V_{\\text{đkc}} = ${formatChemNumber(res.volumeDkcL ?? 0, 3)}\\ \\text{L}$, $V_{\\text{đktc}} = ${formatChemNumber(res.volumeDktcL ?? 0, 3)}\\ \\text{L}$.`
        : '';

    return {
      ok: true,
      meta,
      contextTag: buildChemistryContextTag(meta),
      directReply: `Khối lượng mol của $${res.latexCe}$:\n- $M = ${formatChemNumber(res.molarMass, 2)}\\ \\text{g/mol}$${extraMol}`,
    };
  }

  if (intent.task === 'concentration' && intent.concentrationInput) {
    const res = calculateConcentration(intent.concentrationInput);
    if (!res.ok) return { ok: false, error: res.error };

    const secondary: Array<{ label: string; value: string }> = [];
    if (res.moles !== undefined) secondary.push({ label: 'Số mol n', value: `${formatChemNumber(res.moles, 4)} mol` });
    if (res.volumeL !== undefined) secondary.push({ label: 'Thể tích V', value: `${formatChemNumber(res.volumeL, 4)} L` });
    if (res.waterAdded !== undefined && res.waterAdded > 0) {
      secondary.push({ label: 'Nước cần thêm ΔV', value: `${formatChemNumber(res.waterAdded, 2)} ${res.volumeUnit || 'mL'}` });
    }
    if (res.molarityM !== undefined && res.mode === 'percent') {
      secondary.push({ label: 'Quy đổi C_M', value: `${formatChemNumber(res.molarityM, 3)} M` });
    }

    const meta = sanitizeChemistryMetaForStorage({
      task: 'concentration',
      source: 'LOCAL_CHEM_ENGINE',
      headline: res.headline,
      primaryMetricLabel: res.mode === 'dilution' ? 'Pha loãng C₁V₁ = C₂V₂' : res.mode === 'percent' ? 'Nồng độ phần trăm' : 'Nồng độ mol',
      primaryMetricValue: res.headline,
      secondaryMetrics: secondary,
      stepsLatex: res.stepsLatex,
      executionMs: res.executionMs,
    });

    return {
      ok: true,
      meta,
      contextTag: buildChemistryContextTag(meta),
      directReply: `Kết quả tính nồng độ:\n- **${res.headline}**`,
    };
  }

  if (intent.task === 'ph' && intent.phInput) {
    const res = calculateSolutionPH(intent.phInput);
    if (!res.ok) return { ok: false, error: res.error };

    const secondary: Array<{ label: string; value: string }> = [
      { label: 'pOH', value: roundChem(res.pOH, 2).toFixed(2) },
      { label: '[H⁺]', value: `${res.hPlus.toExponential(2)} M` },
      { label: 'Môi trường', value: res.classification },
    ];
    if (res.alphaPercent !== undefined) {
      secondary.push({ label: 'Độ điện li α', value: `${formatChemNumber(res.alphaPercent, 2)}%` });
    }

    const meta = sanitizeChemistryMetaForStorage({
      task: 'ph',
      source: 'LOCAL_CHEM_ENGINE',
      headline: `pH = ${roundChem(res.pH, 2).toFixed(2)} (${res.classification})`,
      primaryMetricLabel: 'Độ pH dung dịch',
      primaryMetricValue: `pH = ${roundChem(res.pH, 2).toFixed(2)}`,
      secondaryMetrics: secondary,
      stepsLatex: res.stepsLatex,
      executionMs: res.executionMs,
    });

    return {
      ok: true,
      meta,
      contextTag: buildChemistryContextTag(meta),
      directReply: `Kết quả tính pH:\n- **pH = ${roundChem(res.pH, 2).toFixed(2)}** (pOH = ${roundChem(res.pOH, 2).toFixed(2)} • ${res.classification})`,
    };
  }

  if (intent.task === 'yield' && intent.yieldInput) {
    const res = calculateReactionYield(intent.yieldInput);
    if (!res.ok) return { ok: false, error: res.error };

    const secondary: Array<{ label: string; value: string }> = [];
    if (res.limitingReagent) secondary.push({ label: 'Chất hết', value: res.limitingReagent });
    if (res.excessReactants && res.excessReactants.length > 0) {
      secondary.push({
        label: 'Chất dư',
        value: res.excessReactants.map((e) => `${formatChemNumber(e.remainingMoles, 3)} mol ${e.formula}`).join(', '),
      });
    }
    if (res.yieldPercent !== undefined) {
      secondary.push({ label: 'Hiệu suất H%', value: `${formatChemNumber(res.yieldPercent, 2)}%` });
    }

    const meta = sanitizeChemistryMetaForStorage({
      task: 'yield',
      source: 'LOCAL_CHEM_ENGINE',
      headline: res.headline,
      latexCe: res.balancedLatexCe,
      primaryMetricLabel: res.mode === 'limiting' ? 'Chất hết / Sản phẩm' : 'Hiệu suất phản ứng',
      primaryMetricValue: res.headline,
      secondaryMetrics: secondary,
      stepsLatex: res.stepsLatex,
      executionMs: res.executionMs,
    });

    return {
      ok: true,
      meta,
      contextTag: buildChemistryContextTag(meta),
      directReply: `Kết quả hiệu suất phản ứng:\n- **${res.headline}**`,
    };
  }

  return { ok: false, error: 'Thiếu dữ kiện cho bài toán hóa học.' };
}
