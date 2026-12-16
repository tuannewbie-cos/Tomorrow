// services/periodicTableService.ts — Tomorrow v4.32 (Day 36 — Phase 3 STEM Lab)
// Pure TypeScript 118-Element IUPAC Periodic Table Engine (< 1ms, Node & Browser/WKWebView).
// Synchronized 100% with Day 35 ELEMENTS_BASIC_TABLE (atomicMass, symbol, Z, names).
// Includes Aufbau + 20 experimental exceptions electron configuration, Bohr shell distribution,
// multilingual accent-insensitive search, category/block/phase filtering, and Pauling bond polarity comparison.

import { ELEMENTS_BASIC_TABLE } from './chemistryEngineService';

export type ElementCategory =
  | 'alkali_metal'
  | 'alkaline_earth'
  | 'transition_metal'
  | 'post_transition'
  | 'metalloid'
  | 'reactive_nonmetal'
  | 'halogen'
  | 'noble_gas'
  | 'lanthanide'
  | 'actinide';

export interface PeriodicElement {
  Z: number;
  symbol: string;
  nameVi: string;
  nameEn: string;
  atomicMass: number;
  period: number;        // 1..7
  group: number | null;  // 1..18 (null cho f-block)
  gridRow: number;       // 1..7 cho bảng chính; 8 = Lanthanide (57..71), 9 = Actinide (89..103)
  gridCol: number;       // 1..18
  block: 's' | 'p' | 'd' | 'f';
  category: ElementCategory;
  phaseAtSTP: 'solid' | 'liquid' | 'gas';
  electronegativity: number | null; // Thang Pauling
  oxidationStates: string;          // VD: "+2, +3" cho Fe; "-2, +4, +6" cho S
  electronConfig: string;           // Dạng rút gọn chuẩn: "[Ar] 3d6 4s2"
  electronConfigLatex: string;      // Chuỗi KaTeX: "\\mathrm{[Ar]}\\,3d^{6}\\,4s^{2}"
  shells: number[];                 // Phân bố lớp K, L, M... (VD: Fe -> [2, 8, 14, 2])
}

export interface ElementFilterCriteria {
  search?: string;
  category?: ElementCategory | 'all' | 'f_block';
  block?: 's' | 'p' | 'd' | 'f' | 'all';
  phase?: 'solid' | 'liquid' | 'gas' | 'all';
}

export type BondClassification =
  | 'nonpolar_covalent'
  | 'polar_covalent'
  | 'ionic'
  | 'inert_or_unknown';

export interface ElementBondComparison {
  ok: boolean;
  elementA?: PeriodicElement;
  elementB?: PeriodicElement;
  deltaElectronegativity: number | null;
  classification: BondClassification;
  classificationVi: string;
  polarityNote: string;
  summary: string;
  error?: string;
}

export const CATEGORY_LABELS_VI: Readonly<Record<ElementCategory, string>> = Object.freeze({
  alkali_metal: 'Kim loại kiềm',
  alkaline_earth: 'Kim loại kiềm thổ',
  transition_metal: 'Kim loại chuyển tiếp',
  post_transition: 'Kim loại sau chuyển tiếp',
  metalloid: 'Á kim',
  reactive_nonmetal: 'Phi kim hoạt động',
  halogen: 'Halogen',
  noble_gas: 'Khí hiếm',
  lanthanide: 'Lanthanide',
  actinide: 'Actinide',
});

export const PHASE_LABELS_VI: Readonly<Record<'solid' | 'liquid' | 'gas', string>> = Object.freeze({
  solid: 'Rắn',
  liquid: 'Lỏng',
  gas: 'Khí',
});

// ============================================================================
// 1. AUFBAU ELECTRON CONFIGURATION + 20 EXPERIMENTAL EXCEPTIONS + BOHR SHELLS
// ============================================================================

interface SubshellSpec {
  n: number;
  l: 's' | 'p' | 'd' | 'f';
  cap: number;
  label: string;
}

const AUFBAU_ORDER: readonly SubshellSpec[] = [
  { n: 1, l: 's', cap: 2, label: '1s' },
  { n: 2, l: 's', cap: 2, label: '2s' },
  { n: 2, l: 'p', cap: 6, label: '2p' },
  { n: 3, l: 's', cap: 2, label: '3s' },
  { n: 3, l: 'p', cap: 6, label: '3p' },
  { n: 4, l: 's', cap: 2, label: '4s' },
  { n: 3, l: 'd', cap: 10, label: '3d' },
  { n: 4, l: 'p', cap: 6, label: '4p' },
  { n: 5, l: 's', cap: 2, label: '5s' },
  { n: 4, l: 'd', cap: 10, label: '4d' },
  { n: 5, l: 'p', cap: 6, label: '5p' },
  { n: 6, l: 's', cap: 2, label: '6s' },
  { n: 4, l: 'f', cap: 14, label: '4f' },
  { n: 5, l: 'd', cap: 10, label: '5d' },
  { n: 6, l: 'p', cap: 6, label: '6p' },
  { n: 7, l: 's', cap: 2, label: '7s' },
  { n: 5, l: 'f', cap: 14, label: '5f' },
  { n: 6, l: 'd', cap: 10, label: '6d' },
  { n: 7, l: 'p', cap: 6, label: '7p' },
];

const L_ORDER: Record<'s' | 'p' | 'd' | 'f', number> = { s: 0, p: 1, d: 2, f: 3 };

// Exact experimental valence adjustments (delta per subshell label; net sum = 0)
const AUFBAU_EXCEPTIONS: Readonly<Record<number, Readonly<Record<string, number>>>> = Object.freeze({
  24: { '4s': -1, '3d': 1 },         // Cr: [Ar] 3d5 4s1
  29: { '4s': -1, '3d': 1 },         // Cu: [Ar] 3d10 4s1
  41: { '5s': -1, '4d': 1 },         // Nb: [Kr] 4d4 5s1
  42: { '5s': -1, '4d': 1 },         // Mo: [Kr] 4d5 5s1
  44: { '5s': -1, '4d': 1 },         // Ru: [Kr] 4d7 5s1
  45: { '5s': -1, '4d': 1 },         // Rh: [Kr] 4d8 5s1
  46: { '5s': -2, '4d': 2 },         // Pd: [Kr] 4d10
  47: { '5s': -1, '4d': 1 },         // Ag: [Kr] 4d10 5s1
  57: { '4f': -1, '5d': 1 },         // La: [Xe] 5d1 6s2
  58: { '4f': -1, '5d': 1 },         // Ce: [Xe] 4f1 5d1 6s2
  64: { '4f': -1, '5d': 1 },         // Gd: [Xe] 4f7 5d1 6s2
  78: { '6s': -1, '5d': 1 },         // Pt: [Xe] 4f14 5d9 6s1
  79: { '6s': -1, '5d': 1 },         // Au: [Xe] 4f14 5d10 6s1
  89: { '5f': -1, '6d': 1 },         // Ac: [Rn] 6d1 7s2
  90: { '5f': -2, '6d': 2 },         // Th: [Rn] 6d2 7s2
  91: { '5f': -1, '6d': 1 },         // Pa: [Rn] 5f2 6d1 7s2
  92: { '5f': -1, '6d': 1 },         // U:  [Rn] 5f3 6d1 7s2
  93: { '5f': -1, '6d': 1 },         // Np: [Rn] 5f4 6d1 7s2
  96: { '5f': -1, '6d': 1 },         // Cm: [Rn] 5f7 6d1 7s2
  103: { '6d': -1, '7p': 1 },        // Lr: [Rn] 5f14 7s2 7p1
});

interface NobleCore {
  Z: number;
  symbol: string;
  subshells: ReadonlySet<string>;
}

const NOBLE_CORES: readonly NobleCore[] = [
  {
    Z: 86,
    symbol: 'Rn',
    subshells: new Set(['1s', '2s', '2p', '3s', '3p', '3d', '4s', '4p', '4d', '4f', '5s', '5p', '5d', '6s', '6p']),
  },
  {
    Z: 54,
    symbol: 'Xe',
    subshells: new Set(['1s', '2s', '2p', '3s', '3p', '3d', '4s', '4p', '4d', '5s', '5p']),
  },
  {
    Z: 36,
    symbol: 'Kr',
    subshells: new Set(['1s', '2s', '2p', '3s', '3p', '3d', '4s', '4p']),
  },
  {
    Z: 18,
    symbol: 'Ar',
    subshells: new Set(['1s', '2s', '2p', '3s', '3p']),
  },
  {
    Z: 10,
    symbol: 'Ne',
    subshells: new Set(['1s', '2s', '2p']),
  },
  {
    Z: 2,
    symbol: 'He',
    subshells: new Set(['1s']),
  },
];

export interface ElectronConfigResult {
  electronConfig: string;
  electronConfigLatex: string;
  fullConfig: string;
  shells: number[];
}

/**
 * Computes Aufbau electron configuration with exact experimental overrides for 20 elements,
 * condensed noble-gas notation (ordered by principal quantum number n ascending),
 * KaTeX markup, and Bohr shell occupancies (sum(shells) === Z).
 */
export function computeElectronConfig(Z: number): ElectronConfigResult {
  const atomicNum = Math.max(1, Math.min(118, Math.floor(Z)));
  const occ: Record<string, number> = {};

  let remaining = atomicNum;
  for (const sub of AUFBAU_ORDER) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, sub.cap);
    occ[sub.label] = take;
    remaining -= take;
  }

  // Apply exact experimental exception delta
  const override = AUFBAU_EXCEPTIONS[atomicNum];
  if (override) {
    for (const [label, delta] of Object.entries(override)) {
      occ[label] = (occ[label] || 0) + delta;
      if (occ[label] <= 0) {
        delete occ[label];
      }
    }
  }

  // Sort occupied subshells by principal quantum number n, then s < p < d < f
  const occupiedEntries = AUFBAU_ORDER.filter((s) => (occ[s.label] || 0) > 0)
    .map((s) => ({ ...s, count: occ[s.label] }))
    .sort((a, b) => (a.n !== b.n ? a.n - b.n : L_ORDER[a.l] - L_ORDER[b.l]));

  // Compute Bohr shell totals n = 1..maxN
  const maxN = occupiedEntries.reduce((mx, e) => Math.max(mx, e.n), 1);
  const shells: number[] = new Array(maxN).fill(0);
  for (const e of occupiedEntries) {
    shells[e.n - 1] += e.count;
  }

  const fullConfig = occupiedEntries.map((e) => `${e.label}${e.count}`).join(' ');

  // Choose largest strictly smaller noble gas core
  const core = NOBLE_CORES.find((c) => c.Z < atomicNum);
  const valenceEntries = core
    ? occupiedEntries.filter((e) => !core.subshells.has(e.label))
    : occupiedEntries;

  const valencePlain = valenceEntries.map((e) => `${e.label}${e.count}`).join(' ');
  const valenceLatex = valenceEntries.map((e) => `${e.n}${e.l}^{${e.count}}`).join('\\,');

  const electronConfig = core
    ? valencePlain
      ? `[${core.symbol}] ${valencePlain}`
      : `[${core.symbol}]`
    : valencePlain;

  const electronConfigLatex = core
    ? valenceLatex
      ? `\\mathrm{[${core.symbol}]}\\,${valenceLatex}`
      : `\\mathrm{[${core.symbol}]}`
    : valenceLatex;

  return {
    electronConfig,
    electronConfigLatex,
    fullConfig,
    shells,
  };
}

// ============================================================================
// 2. COMPLETE 118-ELEMENT PERIODIC METADATA (IUPAC 2024)
// ============================================================================

// Pauling electronegativity for Z = 1..118 (index 0 unused; null when undefined/noble gas)
const PAULING_EN: ReadonlyArray<number | null> = [
  null,
  2.20, null, // 1-2
  0.98, 1.57, 2.04, 2.55, 3.04, 3.44, 3.98, null, // 3-10
  0.93, 1.31, 1.61, 1.90, 2.19, 2.58, 3.16, null, // 11-18
  0.82, 1.00, 1.36, 1.54, 1.63, 1.66, 1.55, 1.83, 1.88, 1.91, 1.90, 1.65, 1.81, 2.01, 2.18, 2.55, 2.96, 3.00, // 19-36
  0.82, 0.95, 1.22, 1.33, 1.60, 2.16, 1.90, 2.20, 2.28, 2.20, 1.93, 1.69, 1.78, 1.96, 2.05, 2.10, 2.66, 2.60, // 37-54
  0.79, 0.89, // 55-56
  1.10, 1.12, 1.13, 1.14, 1.13, 1.17, 1.20, 1.20, 1.10, 1.22, 1.23, 1.24, 1.25, 1.10, 1.27, // 57-71 Lanthanides
  1.30, 1.50, 2.36, 1.90, 2.20, 2.20, 2.28, 2.54, 2.00, 1.62, 2.33, 2.02, 2.00, 2.20, 2.20, // 72-86
  0.70, 0.90, // 87-88
  1.10, 1.30, 1.50, 1.38, 1.36, 1.28, 1.13, 1.28, 1.30, 1.30, 1.30, 1.30, 1.30, 1.30, 1.30, // 89-103 Actinides
  null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, // 104-118
];

// Common oxidation states for Z = 1..118 (index 0 unused)
const OXIDATION_STATES: ReadonlyArray<string> = [
  '',
  '-1, +1', '0', // 1-2
  '+1', '+2', '+3', '-4, +2, +4', '-3, +3, +5', '-2', '-1', '0', // 3-10
  '+1', '+2', '+3', '-4, +4', '-3, +3, +5', '-2, +4, +6', '-1, +1, +5, +7', '0', // 11-18
  '+1', '+2', '+3', '+2, +3, +4', '+2, +3, +4, +5', '+2, +3, +6', '+2, +4, +7', '+2, +3', '+2, +3', '+2', '+1, +2', '+2', '+3', '+2, +4', '-3, +3, +5', '-2, +4, +6', '-1, +1, +5', '0, +2', // 19-36
  '+1', '+2', '+3', '+4', '+3, +5', '+4, +6', '+4, +7', '+3, +4, +8', '+3', '+2, +4', '+1', '+2', '+3', '+2, +4', '-3, +3, +5', '-2, +4, +6', '-1, +1, +5, +7', '0, +2, +4, +6', // 37-54
  '+1', '+2', // 55-56
  '+3', '+3, +4', '+3', '+3', '+3', '+2, +3', '+2, +3', '+3', '+3', '+3', '+3', '+3', '+3', '+2, +3', '+3', // 57-71
  '+4', '+5', '+4, +6', '+4, +7', '+4, +8', '+3, +4', '+2, +4', '+1, +3', '+1, +2', '+1, +3', '+2, +4', '+3, +5', '+2, +4', '-1, +1', '0, +2', // 72-86
  '+1', '+2', // 87-88
  '+3', '+4', '+4, +5', '+4, +6', '+3, +4, +5, +6', '+3, +4, +5, +6', '+3', '+3', '+3, +4', '+3', '+3', '+3', '+2, +3', '+2, +3', '+3', // 89-103
  '+4', '+5', '+6', '+7', '+8', '+1, +3', '+2, +4', '+3', '+2', '+1', '+2', '+1, +3', '+2', '-1, +1', '0, +2, +4', // 104-118
];

const GAS_ELEMENTS = new Set<number>([1, 2, 7, 8, 9, 10, 17, 18, 36, 54, 86]);
const LIQUID_ELEMENTS = new Set<number>([35, 80]);
const METALLOIDS = new Set<number>([5, 14, 32, 33, 51, 52, 84]);
const REACTIVE_NONMETALS = new Set<number>([1, 6, 7, 8, 15, 16, 34]);
const HALOGENS = new Set<number>([9, 17, 35, 53, 85, 117]);
const NOBLE_GASES = new Set<number>([2, 10, 18, 36, 54, 86, 118]);
const POST_TRANSITION = new Set<number>([13, 31, 49, 50, 81, 82, 83, 113, 114, 115, 116]);

function resolvePosition(Z: number): {
  period: number;
  group: number | null;
  gridRow: number;
  gridCol: number;
  block: 's' | 'p' | 'd' | 'f';
} {
  if (Z === 1) return { period: 1, group: 1, gridRow: 1, gridCol: 1, block: 's' };
  if (Z === 2) return { period: 1, group: 18, gridRow: 1, gridCol: 18, block: 's' };

  if (Z >= 3 && Z <= 4) return { period: 2, group: Z - 2, gridRow: 2, gridCol: Z - 2, block: 's' };
  if (Z >= 5 && Z <= 10) return { period: 2, group: Z + 8, gridRow: 2, gridCol: Z + 8, block: 'p' };

  if (Z >= 11 && Z <= 12) return { period: 3, group: Z - 10, gridRow: 3, gridCol: Z - 10, block: 's' };
  if (Z >= 13 && Z <= 18) return { period: 3, group: Z, gridRow: 3, gridCol: Z, block: 'p' };

  if (Z >= 19 && Z <= 36) {
    const col = Z - 18;
    const block = col <= 2 ? 's' : col <= 12 ? 'd' : 'p';
    return { period: 4, group: col, gridRow: 4, gridCol: col, block };
  }

  if (Z >= 37 && Z <= 54) {
    const col = Z - 36;
    const block = col <= 2 ? 's' : col <= 12 ? 'd' : 'p';
    return { period: 5, group: col, gridRow: 5, gridCol: col, block };
  }

  if (Z >= 55 && Z <= 56) return { period: 6, group: Z - 54, gridRow: 6, gridCol: Z - 54, block: 's' };
  if (Z >= 57 && Z <= 71) {
    // Lanthanides placed in row 8, columns 3..17
    return { period: 6, group: null, gridRow: 8, gridCol: 3 + (Z - 57), block: 'f' };
  }
  if (Z >= 72 && Z <= 86) {
    const col = Z - 68; // Hf(72) -> col 4, ..., Rn(86) -> col 18
    const block = col <= 12 ? 'd' : 'p';
    return { period: 6, group: col, gridRow: 6, gridCol: col, block };
  }

  if (Z >= 87 && Z <= 88) return { period: 7, group: Z - 86, gridRow: 7, gridCol: Z - 86, block: 's' };
  if (Z >= 89 && Z <= 103) {
    // Actinides placed in row 9, columns 3..17
    return { period: 7, group: null, gridRow: 9, gridCol: 3 + (Z - 89), block: 'f' };
  }

  // Z = 104..118
  const col = Z - 100; // Rf(104) -> col 4, ..., Og(118) -> col 18
  const block = col <= 12 ? 'd' : 'p';
  return { period: 7, group: col, gridRow: 7, gridCol: col, block };
}

function resolveCategory(Z: number, group: number | null): ElementCategory {
  if (Z >= 57 && Z <= 71) return 'lanthanide';
  if (Z >= 89 && Z <= 103) return 'actinide';
  if (NOBLE_GASES.has(Z)) return 'noble_gas';
  if (HALOGENS.has(Z)) return 'halogen';
  if (REACTIVE_NONMETALS.has(Z)) return 'reactive_nonmetal';
  if (METALLOIDS.has(Z)) return 'metalloid';
  if (POST_TRANSITION.has(Z)) return 'post_transition';
  if (group === 1 && Z !== 1) return 'alkali_metal';
  if (group === 2) return 'alkaline_earth';
  return 'transition_metal';
}

function resolvePhase(Z: number): 'solid' | 'liquid' | 'gas' {
  if (GAS_ELEMENTS.has(Z)) return 'gas';
  if (LIQUID_ELEMENTS.has(Z)) return 'liquid';
  return 'solid';
}

// Build frozen 118-element periodic table directly from Day 35 ELEMENTS_BASIC_TABLE
const ALL_PERIODIC_ELEMENTS: readonly PeriodicElement[] = Object.freeze(
  ELEMENTS_BASIC_TABLE.map((base) => {
    const pos = resolvePosition(base.z);
    const category = resolveCategory(base.z, pos.group);
    const phaseAtSTP = resolvePhase(base.z);
    const config = computeElectronConfig(base.z);
    return Object.freeze({
      Z: base.z,
      symbol: base.symbol,
      nameVi: base.nameVi,
      nameEn: base.nameEn,
      atomicMass: base.atomicWeight,
      period: pos.period,
      group: pos.group,
      gridRow: pos.gridRow,
      gridCol: pos.gridCol,
      block: pos.block,
      category,
      phaseAtSTP,
      electronegativity: PAULING_EN[base.z] ?? null,
      oxidationStates: OXIDATION_STATES[base.z] || '0',
      electronConfig: config.electronConfig,
      electronConfigLatex: config.electronConfigLatex,
      shells: config.shells,
    });
  })
);

function foldAccent(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

// Common Vietnamese alternative spellings (e.g. "oxy", "hidro", "cacbon", "carbon", "luu huynh")
const ELEMENT_ALIAS_MAP: Readonly<Record<string, number>> = Object.freeze({
  hydro: 1,
  hidro: 1,
  hydrogen: 1,
  heli: 2,
  liti: 3,
  lithium: 3,
  cacbon: 6,
  carbon: 6,
  nito: 7,
  nitrogen: 7,
  oxi: 8,
  oxy: 8,
  oxygen: 8,
  flo: 9,
  fluor: 9,
  natri: 11,
  sodium: 11,
  magie: 12,
  magnesi: 12,
  nhom: 13,
  aluminum: 13,
  aluminium: 13,
  silic: 14,
  silicon: 14,
  photpho: 15,
  phospho: 15,
  'luu huynh': 16,
  sulfur: 16,
  sulphur: 16,
  clo: 17,
  clor: 17,
  chlorine: 17,
  kali: 19,
  potassium: 19,
  canxi: 20,
  calcium: 20,
  crom: 24,
  chromium: 24,
  mangan: 25,
  sat: 26,
  iron: 26,
  dong: 29,
  copper: 29,
  kem: 30,
  zinc: 30,
  brom: 35,
  bac: 47,
  silver: 47,
  thiec: 50,
  tin: 50,
  iot: 53,
  iod: 53,
  iodine: 53,
  bari: 56,
  barium: 56,
  vonfram: 74,
  tungsten: 74,
  platin: 78,
  bachkim: 78,
  'bach kim': 78,
  vang: 79,
  gold: 79,
  'thuy ngan': 80,
  mercury: 80,
  chi: 82,
  lead: 82,
  urani: 92,
  uranium: 92,
});

const BY_Z = new Map<number, PeriodicElement>(ALL_PERIODIC_ELEMENTS.map((e) => [e.Z, e]));
const BY_SYMBOL_LOWER = new Map<string, PeriodicElement>(
  ALL_PERIODIC_ELEMENTS.map((e) => [e.symbol.toLowerCase(), e])
);

// ============================================================================
// 3. PUBLIC LOOKUP, FILTER & BOND COMPARISON API
// ============================================================================

export function getAllElements(): PeriodicElement[] {
  return [...ALL_PERIODIC_ELEMENTS];
}

export function getElementByZ(Z: number): PeriodicElement | null {
  return BY_Z.get(Math.floor(Z)) || null;
}

/**
 * Finds an element by atomic number ("26"), symbol ("Fe"), Vietnamese name ("sắt" / "sat"),
 * or English name ("iron"). Case- and accent-insensitive.
 */
export function findElementByQuery(query: string): PeriodicElement | null {
  const cleaned = (query || '').trim().replace(/^[#zZ=\s]+(?=\d+$)/, '').replace(/[?!.,;:"'()]+/g, '').trim();
  if (!cleaned) return null;

  // 1. Atomic number Z = 1..118
  if (/^\d{1,3}$/.test(cleaned)) {
    const z = parseInt(cleaned, 10);
    if (z >= 1 && z <= 118) return BY_Z.get(z) || null;
    return null;
  }

  // 2. Exact symbol match (case-insensitive)
  const lower = cleaned.toLowerCase();
  const bySym = BY_SYMBOL_LOWER.get(lower);
  if (bySym) return bySym;

  // 3. Exact folded name or alias match
  const folded = foldAccent(cleaned);
  if (ELEMENT_ALIAS_MAP[folded]) {
    return BY_Z.get(ELEMENT_ALIAS_MAP[folded]) || null;
  }

  for (const el of ALL_PERIODIC_ELEMENTS) {
    if (foldAccent(el.nameVi) === folded || el.nameEn.toLowerCase() === folded) {
      return el;
    }
  }

  // 4. Prefix match for queries >= 3 chars (e.g. "hydrog", "calci", "natr")
  if (folded.length >= 3) {
    for (const el of ALL_PERIODIC_ELEMENTS) {
      if (foldAccent(el.nameVi).startsWith(folded) || el.nameEn.toLowerCase().startsWith(folded)) {
        return el;
      }
    }
  }

  return null;
}

/**
 * Filters elements by search text, category, orbital block, and/or STP phase.
 */
export function filterElements(criteria: ElementFilterCriteria = {}): PeriodicElement[] {
  const q = foldAccent(criteria.search || '');
  const cat = criteria.category || 'all';
  const blk = criteria.block || 'all';
  const ph = criteria.phase || 'all';

  return ALL_PERIODIC_ELEMENTS.filter((el) => {
    if (cat !== 'all') {
      if (cat === 'f_block') {
        if (el.category !== 'lanthanide' && el.category !== 'actinide') return false;
      } else if (el.category !== cat) {
        return false;
      }
    }
    if (blk !== 'all' && el.block !== blk) return false;
    if (ph !== 'all' && el.phaseAtSTP !== ph) return false;

    if (q) {
      const zMatch = String(el.Z) === q;
      const symMatch = el.symbol.toLowerCase() === q || (q.length >= 2 && el.symbol.toLowerCase().includes(q));
      const viMatch = foldAccent(el.nameVi).includes(q);
      const enMatch = el.nameEn.toLowerCase().includes(q);
      const aliasZ = ELEMENT_ALIAS_MAP[q];
      const aliasMatch = aliasZ === el.Z;
      if (!zMatch && !symMatch && !viMatch && !enMatch && !aliasMatch) return false;
    }
    return true;
  });
}

/**
 * Compares Pauling electronegativity difference Δχ = |χ_A - χ_B| between two elements
 * and classifies chemical bonding:
 * - Δχ < 0.4: Cộng hóa trị không phân cực
 * - 0.4 <= Δχ <= 1.7: Cộng hóa trị phân cực
 * - Δχ > 1.7: Liên kết ion
 */
export function compareElementBonding(queryA: string, queryB: string): ElementBondComparison {
  const elA = findElementByQuery(queryA);
  const elB = findElementByQuery(queryB);

  if (!elA || !elB) {
    return {
      ok: false,
      deltaElectronegativity: null,
      classification: 'inert_or_unknown',
      classificationVi: 'Không xác định được nguyên tố',
      polarityNote: 'Vui lòng nhập đúng ký hiệu, số hiệu Z hoặc tên hai nguyên tố.',
      summary: 'Không tìm thấy đủ 2 nguyên tố để so sánh liên kết.',
      error: !elA ? `Không tìm thấy nguyên tố "${queryA}".` : `Không tìm thấy nguyên tố "${queryB}".`,
    };
  }

  if (elA.category === 'noble_gas' || elB.category === 'noble_gas') {
    const noble = elA.category === 'noble_gas' ? elA : elB;
    return {
      ok: true,
      elementA: elA,
      elementB: elB,
      deltaElectronegativity:
        elA.electronegativity !== null && elB.electronegativity !== null
          ? Math.round(Math.abs(elA.electronegativity - elB.electronegativity) * 100) / 100
          : null,
      classification: 'inert_or_unknown',
      classificationVi: 'Khí hiếm trơ hóa học (khó tạo liên kết thường)',
      polarityNote: `${noble.symbol} (${noble.nameVi}) thuộc nhóm khí hiếm có lớp vỏ ngoài bền vững.`,
      summary: `${elA.symbol} – ${elB.symbol}: có khí hiếm ${noble.symbol}, trơ hóa học ở điều kiện thường.`,
    };
  }

  if (elA.electronegativity === null || elB.electronegativity === null) {
    const missing = elA.electronegativity === null ? elA : elB;
    return {
      ok: true,
      elementA: elA,
      elementB: elB,
      deltaElectronegativity: null,
      classification: 'inert_or_unknown',
      classificationVi: 'Chưa có dữ liệu độ âm điện Pauling',
      polarityNote: `Nguyên tố ${missing.symbol} (Z = ${missing.Z}) chưa có giá trị độ âm điện Pauling chuẩn.`,
      summary: `${elA.symbol} – ${elB.symbol}: thiếu giá trị độ âm điện Pauling của ${missing.symbol}.`,
    };
  }

  const delta = Math.round(Math.abs(elA.electronegativity - elB.electronegativity) * 100) / 100;

  let classification: BondClassification;
  let classificationVi: string;
  if (delta < 0.4) {
    classification = 'nonpolar_covalent';
    classificationVi = 'Cộng hóa trị không phân cực';
  } else if (delta <= 1.7) {
    classification = 'polar_covalent';
    classificationVi = 'Cộng hóa trị phân cực';
  } else {
    classification = 'ionic';
    classificationVi = 'Liên kết ion';
  }

  const moreEN = elA.electronegativity >= elB.electronegativity ? elA : elB;
  const lessEN = moreEN === elA ? elB : elA;
  const polarityNote =
    delta === 0
      ? `Hai nguyên tử có cùng độ âm điện (${elA.electronegativity.toFixed(2)}), cặp electron dùng chung không lệch.`
      : classification === 'ionic'
        ? `${lessEN.symbol} (χ=${lessEN.electronegativity!.toFixed(2)}) có xu hướng nhường e tạo cation; ${moreEN.symbol} (χ=${moreEN.electronegativity!.toFixed(2)}) nhận e tạo anion.`
        : `Cặp electron dùng chung lệch về phía ${moreEN.symbol} (δ⁻, χ=${moreEN.electronegativity!.toFixed(2)}) so với ${lessEN.symbol} (δ⁺, χ=${lessEN.electronegativity!.toFixed(2)}).`;

  return {
    ok: true,
    elementA: elA,
    elementB: elB,
    deltaElectronegativity: delta,
    classification,
    classificationVi,
    polarityNote,
    summary: `${elA.symbol} (χ=${elA.electronegativity.toFixed(2)}) – ${elB.symbol} (χ=${elB.electronegativity.toFixed(2)}) → Δχ = ${delta.toFixed(2)} ⇒ ${classificationVi}`,
  };
}
