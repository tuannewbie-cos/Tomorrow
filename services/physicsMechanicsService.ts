// services/physicsMechanicsService.ts — Tomorrow v4.29 (Day 33 — Phase 3 STEM Lab)
// Pure TypeScript (< 3ms, 0-token) SI Unit Converter with Dimensional Guard & Classical Mechanics Solver:
// 1) CODATA physical constants + unified PhysicsSolverResult contract (Chat, KaTeX, FactVerification, Day 34 Plotter)
// 2) Two-way SI Unit Converter across 12 physical dimensions with strict dimensional guard
// 3) 5 Core Mechanics Solvers: SUVAT Kinematics, Projectile Motion, 2D Forces & Inclined Plane, Torque & Rotation, Work/Power/Energy
// 4) Clean SymPy verification script generator compliant with Day 31 Sandbox Guard
// Runs identically in Browser/WKWebView and Node.js (train_simulator.js).

export type PhysicsDomain =
  | 'UNIT_CONVERSION'
  | 'KINEMATICS'
  | 'PROJECTILE'
  | 'FORCES'
  | 'INCLINED_PLANE'
  | 'TORQUE'
  | 'WORK_ENERGY';

export type PhysicalDimension =
  | 'length'
  | 'time'
  | 'mass'
  | 'velocity'
  | 'acceleration'
  | 'force'
  | 'angle'
  | 'energy'
  | 'power'
  | 'angular_velocity'
  | 'torque'
  | 'pressure';

export interface SIConversionStep {
  label: string;
  original: string;
  siValue: number;
  siUnit: string;
}

export interface PhysicsResultMetric {
  symbol: string;
  label: string;
  value: number;
  unit: string;
  formatted: string;
}

export interface PhysicsPlotSeed {
  kind: 'projectile' | 'suvat';
  params: Record<string, number>;
}

export interface PhysicsSolverResult {
  ok: boolean;
  domain: PhysicsDomain;
  title: string;
  conversions: SIConversionStep[];
  metrics: PhysicsResultMetric[];
  steps: string[]; // 2–5 concise clear steps
  latexFormula: string; // Main LaTeX formula for Day 32 KaTeX
  latexSummary: string; // LaTeX summary expression
  sympyScript: string; // Python/SymPy script compliant with Day 31 validatePythonCode
  plotSeed?: PhysicsPlotSeed; // Lightweight metadata prepared for Day 34 Interactive Plotter
  error?: string;
}

/**
 * Compact persisted metadata stored on ChatMessage.physicsMeta (CHAT_SESSIONS_V2 safe).
 */
export interface PhysicsMessageMeta {
  domain: PhysicsDomain;
  title: string;
  conversions: SIConversionStep[];
  metrics: PhysicsResultMetric[];
  steps: string[];
  latexFormula: string;
  latexSummary: string;
  sympyScript: string;
  plotSeed?: PhysicsPlotSeed;
  executionMs: number;
}

export interface PhysicalUnitConversionResult {
  ok: boolean;
  value?: number;
  fromValue: number;
  fromUnit: string;
  toUnit: string;
  dimension?: PhysicalDimension;
  siValue?: number;
  siUnit?: string;
  factor?: number;
  error?: string;
}

/**
 * Standard CODATA Physical Constants
 */
export const PHYSICS_CONSTANTS = {
  g: 9.81, // m/s^2 (default; overrideable to 9.8 or 10 per problem)
  G: 6.67430e-11, // N·m^2/kg^2
  c: 299792458, // m/s
  h: 6.62607015e-34, // J·s
  kB: 1.380649e-23, // J/K
  NA: 6.02214076e23, // mol^-1
  R: 8.314462618, // J/(mol·K)
} as const;

export const PHYSICS_DOMAIN_LABELS: Record<PhysicsDomain, string> = {
  UNIT_CONVERSION: 'Đổi đơn vị SI',
  KINEMATICS: 'Động học',
  PROJECTILE: 'Ném xiên',
  FORCES: 'Cân bằng lực',
  INCLINED_PLANE: 'Mặt phẳng nghiêng',
  TORQUE: 'Momen xoắn',
  WORK_ENERGY: 'Động/Thế năng',
};

interface UnitSpec {
  canonical: string;
  dimension: PhysicalDimension;
  siUnit: string;
  toSI: number; // multiply value by toSI to get SI base unit
}

const DIMENSION_LABELS_VI: Record<PhysicalDimension, string> = {
  length: 'Độ dài',
  time: 'Thời gian',
  mass: 'Khối lượng',
  velocity: 'Vận tốc',
  acceleration: 'Gia tốc',
  force: 'Lực',
  angle: 'Góc',
  energy: 'Năng lượng / Công',
  power: 'Công suất',
  angular_velocity: 'Tốc độ góc',
  torque: 'Momen xoắn',
  pressure: 'Áp suất',
};

export interface UnitCatalogGroup {
  dimension: PhysicalDimension;
  label: string;
  siUnit: string;
  units: string[];
}

export const SI_UNIT_GROUPS: UnitCatalogGroup[] = [
  { dimension: 'length', label: 'Độ dài', siUnit: 'm', units: ['mm', 'cm', 'dm', 'm', 'km', 'in', 'ft', 'mi'] },
  { dimension: 'time', label: 'Thời gian', siUnit: 's', units: ['ms', 's', 'min', 'h'] },
  { dimension: 'mass', label: 'Khối lượng', siUnit: 'kg', units: ['mg', 'g', 'kg', 'tấn', 'lb'] },
  { dimension: 'velocity', label: 'Vận tốc', siUnit: 'm/s', units: ['m/s', 'km/h', 'cm/s', 'mph'] },
  { dimension: 'acceleration', label: 'Gia tốc', siUnit: 'm/s^2', units: ['m/s^2', 'cm/s^2', 'g0'] },
  { dimension: 'force', label: 'Lực', siUnit: 'N', units: ['mN', 'N', 'kN', 'MN', 'kgf', 'lbf'] },
  { dimension: 'angle', label: 'Góc', siUnit: 'rad', units: ['rad', 'deg', '°'] },
  { dimension: 'energy', label: 'Năng lượng / Công', siUnit: 'J', units: ['J', 'kJ', 'MJ', 'cal', 'kcal', 'eV', 'Wh', 'kWh'] },
  { dimension: 'power', label: 'Công suất', siUnit: 'W', units: ['W', 'kW', 'MW', 'hp'] },
  { dimension: 'angular_velocity', label: 'Tốc độ góc', siUnit: 'rad/s', units: ['rad/s', 'rpm', 'rps'] },
  { dimension: 'torque', label: 'Momen xoắn', siUnit: 'N·m', units: ['N·m', 'kN·m', 'N·cm'] },
  { dimension: 'pressure', label: 'Áp suất', siUnit: 'Pa', units: ['Pa', 'kPa', 'MPa', 'bar', 'atm'] },
];

// Case-sensitive exact map checked FIRST to distinguish mN vs MN, mW vs MW, mJ vs MJ, MPa vs mPa, ms vs m/s, m vs min.
const CASE_SENSITIVE_UNITS: Record<string, UnitSpec> = {
  // Force (critical case sensitivity: mN vs MN)
  mN: { canonical: 'mN', dimension: 'force', siUnit: 'N', toSI: 1e-3 },
  MN: { canonical: 'MN', dimension: 'force', siUnit: 'N', toSI: 1e6 },
  N: { canonical: 'N', dimension: 'force', siUnit: 'N', toSI: 1 },
  kN: { canonical: 'kN', dimension: 'force', siUnit: 'N', toSI: 1e3 },
  // Energy
  J: { canonical: 'J', dimension: 'energy', siUnit: 'J', toSI: 1 },
  kJ: { canonical: 'kJ', dimension: 'energy', siUnit: 'J', toSI: 1e3 },
  MJ: { canonical: 'MJ', dimension: 'energy', siUnit: 'J', toSI: 1e6 },
  eV: { canonical: 'eV', dimension: 'energy', siUnit: 'J', toSI: 1.602176634e-19 },
  Wh: { canonical: 'Wh', dimension: 'energy', siUnit: 'J', toSI: 3600 },
  kWh: { canonical: 'kWh', dimension: 'energy', siUnit: 'J', toSI: 3.6e6 },
  // Power
  W: { canonical: 'W', dimension: 'power', siUnit: 'W', toSI: 1 },
  kW: { canonical: 'kW', dimension: 'power', siUnit: 'W', toSI: 1e3 },
  MW: { canonical: 'MW', dimension: 'power', siUnit: 'W', toSI: 1e6 },
  // Pressure
  Pa: { canonical: 'Pa', dimension: 'pressure', siUnit: 'Pa', toSI: 1 },
  kPa: { canonical: 'kPa', dimension: 'pressure', siUnit: 'Pa', toSI: 1e3 },
  MPa: { canonical: 'MPa', dimension: 'pressure', siUnit: 'Pa', toSI: 1e6 },
  // Time vs Length exact
  ms: { canonical: 'ms', dimension: 'time', siUnit: 's', toSI: 1e-3 },
  s: { canonical: 's', dimension: 'time', siUnit: 's', toSI: 1 },
  min: { canonical: 'min', dimension: 'time', siUnit: 's', toSI: 60 },
  h: { canonical: 'h', dimension: 'time', siUnit: 's', toSI: 3600 },
  m: { canonical: 'm', dimension: 'length', siUnit: 'm', toSI: 1 },
};

// Case-insensitive lookup for unambiguous units & Vietnamese/English aliases
const CASE_INSENSITIVE_UNITS: Record<string, UnitSpec> = {
  // Length -> m
  mm: { canonical: 'mm', dimension: 'length', siUnit: 'm', toSI: 1e-3 },
  cm: { canonical: 'cm', dimension: 'length', siUnit: 'm', toSI: 1e-2 },
  dm: { canonical: 'dm', dimension: 'length', siUnit: 'm', toSI: 0.1 },
  m: { canonical: 'm', dimension: 'length', siUnit: 'm', toSI: 1 },
  met: { canonical: 'm', dimension: 'length', siUnit: 'm', toSI: 1 },
  mét: { canonical: 'm', dimension: 'length', siUnit: 'm', toSI: 1 },
  meter: { canonical: 'm', dimension: 'length', siUnit: 'm', toSI: 1 },
  meters: { canonical: 'm', dimension: 'length', siUnit: 'm', toSI: 1 },
  km: { canonical: 'km', dimension: 'length', siUnit: 'm', toSI: 1000 },
  in: { canonical: 'in', dimension: 'length', siUnit: 'm', toSI: 0.0254 },
  inch: { canonical: 'in', dimension: 'length', siUnit: 'm', toSI: 0.0254 },
  inches: { canonical: 'in', dimension: 'length', siUnit: 'm', toSI: 0.0254 },
  ft: { canonical: 'ft', dimension: 'length', siUnit: 'm', toSI: 0.3048 },
  foot: { canonical: 'ft', dimension: 'length', siUnit: 'm', toSI: 0.3048 },
  feet: { canonical: 'ft', dimension: 'length', siUnit: 'm', toSI: 0.3048 },
  mi: { canonical: 'mi', dimension: 'length', siUnit: 'm', toSI: 1609.344 },
  mile: { canonical: 'mi', dimension: 'length', siUnit: 'm', toSI: 1609.344 },
  miles: { canonical: 'mi', dimension: 'length', siUnit: 'm', toSI: 1609.344 },

  // Time -> s
  ms: { canonical: 'ms', dimension: 'time', siUnit: 's', toSI: 1e-3 },
  s: { canonical: 's', dimension: 'time', siUnit: 's', toSI: 1 },
  sec: { canonical: 's', dimension: 'time', siUnit: 's', toSI: 1 },
  giây: { canonical: 's', dimension: 'time', siUnit: 's', toSI: 1 },
  giay: { canonical: 's', dimension: 'time', siUnit: 's', toSI: 1 },
  min: { canonical: 'min', dimension: 'time', siUnit: 's', toSI: 60 },
  mins: { canonical: 'min', dimension: 'time', siUnit: 's', toSI: 60 },
  phút: { canonical: 'min', dimension: 'time', siUnit: 's', toSI: 60 },
  phut: { canonical: 'min', dimension: 'time', siUnit: 's', toSI: 60 },
  h: { canonical: 'h', dimension: 'time', siUnit: 's', toSI: 3600 },
  hr: { canonical: 'h', dimension: 'time', siUnit: 's', toSI: 3600 },
  giờ: { canonical: 'h', dimension: 'time', siUnit: 's', toSI: 3600 },
  gio: { canonical: 'h', dimension: 'time', siUnit: 's', toSI: 3600 },

  // Mass -> kg
  mg: { canonical: 'mg', dimension: 'mass', siUnit: 'kg', toSI: 1e-6 },
  g: { canonical: 'g', dimension: 'mass', siUnit: 'kg', toSI: 1e-3 },
  gram: { canonical: 'g', dimension: 'mass', siUnit: 'kg', toSI: 1e-3 },
  gam: { canonical: 'g', dimension: 'mass', siUnit: 'kg', toSI: 1e-3 },
  kg: { canonical: 'kg', dimension: 'mass', siUnit: 'kg', toSI: 1 },
  tấn: { canonical: 'tấn', dimension: 'mass', siUnit: 'kg', toSI: 1000 },
  tan: { canonical: 'tấn', dimension: 'mass', siUnit: 'kg', toSI: 1000 },
  ton: { canonical: 'ton', dimension: 'mass', siUnit: 'kg', toSI: 1000 },
  tonne: { canonical: 'ton', dimension: 'mass', siUnit: 'kg', toSI: 1000 },
  lb: { canonical: 'lb', dimension: 'mass', siUnit: 'kg', toSI: 0.45359237 },
  lbs: { canonical: 'lb', dimension: 'mass', siUnit: 'kg', toSI: 0.45359237 },
  pound: { canonical: 'lb', dimension: 'mass', siUnit: 'kg', toSI: 0.45359237 },

  // Velocity -> m/s
  'm/s': { canonical: 'm/s', dimension: 'velocity', siUnit: 'm/s', toSI: 1 },
  'm.s^-1': { canonical: 'm/s', dimension: 'velocity', siUnit: 'm/s', toSI: 1 },
  'm·s^-1': { canonical: 'm/s', dimension: 'velocity', siUnit: 'm/s', toSI: 1 },
  'km/h': { canonical: 'km/h', dimension: 'velocity', siUnit: 'm/s', toSI: 1000 / 3600 },
  kmh: { canonical: 'km/h', dimension: 'velocity', siUnit: 'm/s', toSI: 1000 / 3600 },
  'km/giờ': { canonical: 'km/h', dimension: 'velocity', siUnit: 'm/s', toSI: 1000 / 3600 },
  'km/gio': { canonical: 'km/h', dimension: 'velocity', siUnit: 'm/s', toSI: 1000 / 3600 },
  'cm/s': { canonical: 'cm/s', dimension: 'velocity', siUnit: 'm/s', toSI: 0.01 },
  mph: { canonical: 'mph', dimension: 'velocity', siUnit: 'm/s', toSI: 0.44704 },

  // Acceleration -> m/s^2
  'm/s^2': { canonical: 'm/s^2', dimension: 'acceleration', siUnit: 'm/s^2', toSI: 1 },
  'm/s2': { canonical: 'm/s^2', dimension: 'acceleration', siUnit: 'm/s^2', toSI: 1 },
  'm/s²': { canonical: 'm/s^2', dimension: 'acceleration', siUnit: 'm/s^2', toSI: 1 },
  'cm/s^2': { canonical: 'cm/s^2', dimension: 'acceleration', siUnit: 'm/s^2', toSI: 0.01 },
  'cm/s2': { canonical: 'cm/s^2', dimension: 'acceleration', siUnit: 'm/s^2', toSI: 0.01 },
  'cm/s²': { canonical: 'cm/s^2', dimension: 'acceleration', siUnit: 'm/s^2', toSI: 0.01 },
  g0: { canonical: 'g0', dimension: 'acceleration', siUnit: 'm/s^2', toSI: 9.80665 },

  // Force -> N
  n: { canonical: 'N', dimension: 'force', siUnit: 'N', toSI: 1 },
  newton: { canonical: 'N', dimension: 'force', siUnit: 'N', toSI: 1 },
  kn: { canonical: 'kN', dimension: 'force', siUnit: 'N', toSI: 1e3 },
  kgf: { canonical: 'kgf', dimension: 'force', siUnit: 'N', toSI: 9.80665 },
  lbf: { canonical: 'lbf', dimension: 'force', siUnit: 'N', toSI: 4.4482216152605 },

  // Angle -> rad
  rad: { canonical: 'rad', dimension: 'angle', siUnit: 'rad', toSI: 1 },
  radian: { canonical: 'rad', dimension: 'angle', siUnit: 'rad', toSI: 1 },
  deg: { canonical: 'deg', dimension: 'angle', siUnit: 'rad', toSI: Math.PI / 180 },
  degree: { canonical: 'deg', dimension: 'angle', siUnit: 'rad', toSI: Math.PI / 180 },
  degrees: { canonical: 'deg', dimension: 'angle', siUnit: 'rad', toSI: Math.PI / 180 },
  '°': { canonical: '°', dimension: 'angle', siUnit: 'rad', toSI: Math.PI / 180 },
  độ: { canonical: '°', dimension: 'angle', siUnit: 'rad', toSI: Math.PI / 180 },
  do: { canonical: '°', dimension: 'angle', siUnit: 'rad', toSI: Math.PI / 180 },

  // Energy -> J
  j: { canonical: 'J', dimension: 'energy', siUnit: 'J', toSI: 1 },
  joule: { canonical: 'J', dimension: 'energy', siUnit: 'J', toSI: 1 },
  kj: { canonical: 'kJ', dimension: 'energy', siUnit: 'J', toSI: 1e3 },
  mj: { canonical: 'MJ', dimension: 'energy', siUnit: 'J', toSI: 1e6 },
  cal: { canonical: 'cal', dimension: 'energy', siUnit: 'J', toSI: 4.184 },
  kcal: { canonical: 'kcal', dimension: 'energy', siUnit: 'J', toSI: 4184 },
  ev: { canonical: 'eV', dimension: 'energy', siUnit: 'J', toSI: 1.602176634e-19 },
  wh: { canonical: 'Wh', dimension: 'energy', siUnit: 'J', toSI: 3600 },
  kwh: { canonical: 'kWh', dimension: 'energy', siUnit: 'J', toSI: 3.6e6 },

  // Power -> W
  w: { canonical: 'W', dimension: 'power', siUnit: 'W', toSI: 1 },
  watt: { canonical: 'W', dimension: 'power', siUnit: 'W', toSI: 1 },
  kw: { canonical: 'kW', dimension: 'power', siUnit: 'W', toSI: 1e3 },
  mw: { canonical: 'MW', dimension: 'power', siUnit: 'W', toSI: 1e6 },
  hp: { canonical: 'hp', dimension: 'power', siUnit: 'W', toSI: 745.6998715822702 },

  // Angular velocity -> rad/s
  'rad/s': { canonical: 'rad/s', dimension: 'angular_velocity', siUnit: 'rad/s', toSI: 1 },
  rpm: { canonical: 'rpm', dimension: 'angular_velocity', siUnit: 'rad/s', toSI: (2 * Math.PI) / 60 },
  'vòng/phút': { canonical: 'rpm', dimension: 'angular_velocity', siUnit: 'rad/s', toSI: (2 * Math.PI) / 60 },
  'vong/phut': { canonical: 'rpm', dimension: 'angular_velocity', siUnit: 'rad/s', toSI: (2 * Math.PI) / 60 },
  rps: { canonical: 'rps', dimension: 'angular_velocity', siUnit: 'rad/s', toSI: 2 * Math.PI },

  // Torque -> N·m
  'n·m': { canonical: 'N·m', dimension: 'torque', siUnit: 'N·m', toSI: 1 },
  nm: { canonical: 'N·m', dimension: 'torque', siUnit: 'N·m', toSI: 1 },
  'n.m': { canonical: 'N·m', dimension: 'torque', siUnit: 'N·m', toSI: 1 },
  'n*m': { canonical: 'N·m', dimension: 'torque', siUnit: 'N·m', toSI: 1 },
  'kn·m': { canonical: 'kN·m', dimension: 'torque', siUnit: 'N·m', toSI: 1e3 },
  knm: { canonical: 'kN·m', dimension: 'torque', siUnit: 'N·m', toSI: 1e3 },
  'kn.m': { canonical: 'kN·m', dimension: 'torque', siUnit: 'N·m', toSI: 1e3 },
  'n·cm': { canonical: 'N·cm', dimension: 'torque', siUnit: 'N·m', toSI: 0.01 },
  ncm: { canonical: 'N·cm', dimension: 'torque', siUnit: 'N·m', toSI: 0.01 },
  'n.cm': { canonical: 'N·cm', dimension: 'torque', siUnit: 'N·m', toSI: 0.01 },

  // Pressure -> Pa
  pa: { canonical: 'Pa', dimension: 'pressure', siUnit: 'Pa', toSI: 1 },
  kpa: { canonical: 'kPa', dimension: 'pressure', siUnit: 'Pa', toSI: 1e3 },
  mpa: { canonical: 'MPa', dimension: 'pressure', siUnit: 'Pa', toSI: 1e6 },
  bar: { canonical: 'bar', dimension: 'pressure', siUnit: 'Pa', toSI: 1e5 },
  atm: { canonical: 'atm', dimension: 'pressure', siUnit: 'Pa', toSI: 101325 },
};

function cleanUnitToken(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/²/g, '^2')
    .replace(/[·⋅•]/g, '·');
}

export function resolvePhysicalUnit(unitRaw: string): UnitSpec | null {
  const cleaned = cleanUnitToken(unitRaw);
  if (!cleaned) return null;
  if (CASE_SENSITIVE_UNITS[cleaned]) {
    return CASE_SENSITIVE_UNITS[cleaned];
  }
  const lower = cleaned.toLowerCase();
  if (CASE_INSENSITIVE_UNITS[lower]) {
    return CASE_INSENSITIVE_UNITS[lower];
  }
  return null;
}

export function roundPhysics(value: number, decimals = 6): number {
  if (!Number.isFinite(value)) return 0;
  if (Math.abs(value) < 1e-12) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function formatPhysicsNumber(value: number, maxDecimals = 4): string {
  if (!Number.isFinite(value)) return 'NaN';
  if (Math.abs(value) < 1e-12) return '0';
  const abs = Math.abs(value);
  if ((abs >= 1e7 || abs < 1e-4) && abs !== 0) {
    return value.toExponential(4).replace(/\.?0+e/, 'e').replace('e+', 'e');
  }
  const rounded = roundPhysics(value, maxDecimals);
  return String(rounded);
}

function formatMetric(symbol: string, label: string, value: number, unit: string, maxDecimals = 4): PhysicsResultMetric {
  const cleanVal = roundPhysics(value, 6);
  const numStr = formatPhysicsNumber(cleanVal, maxDecimals);
  return {
    symbol,
    label,
    value: cleanVal,
    unit,
    formatted: unit ? `${numStr} ${unit}` : numStr,
  };
}

function toPuUnit(unit: string): string {
  if (unit === '°' || unit === 'deg') return '°';
  return unit;
}

function puExpr(value: number, unit: string, maxDecimals = 4): string {
  const numStr = formatPhysicsNumber(value, maxDecimals);
  if (!unit) return numStr;
  return `\\pu{${numStr} ${toPuUnit(unit)}}`;
}

function normalizeAngleDeg(deg: number): number {
  const mod = ((deg % 360) + 360) % 360;
  return Math.abs(mod - 360) < 1e-9 || Math.abs(mod) < 1e-9 ? 0 : roundPhysics(mod, 4);
}

/**
 * Core SI Unit Converter with Dimensional Guard.
 * If toUnit is omitted, converts directly to the dimension's base SI unit.
 */
export function convertPhysicalUnit(
  value: number,
  fromUnit: string,
  toUnit?: string
): PhysicalUnitConversionResult {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return {
      ok: false,
      fromValue: value,
      fromUnit,
      toUnit: toUnit || '',
      error: 'INVALID_VALUE: Giá trị đầu vào không hợp lệ.',
    };
  }

  const fromSpec = resolvePhysicalUnit(fromUnit);
  if (!fromSpec) {
    return {
      ok: false,
      fromValue: value,
      fromUnit,
      toUnit: toUnit || '',
      error: `UNKNOWN_UNIT: Không nhận diện được đơn vị nguồn "${fromUnit}".`,
    };
  }

  const targetSpec = toUnit && toUnit.trim() ? resolvePhysicalUnit(toUnit) : resolvePhysicalUnit(fromSpec.siUnit);
  if (!targetSpec) {
    return {
      ok: false,
      fromValue: value,
      fromUnit: fromSpec.canonical,
      toUnit: toUnit || fromSpec.siUnit,
      error: `UNKNOWN_UNIT: Không nhận diện được đơn vị đích "${toUnit}".`,
    };
  }

  if (fromSpec.dimension !== targetSpec.dimension) {
    return {
      ok: false,
      fromValue: value,
      fromUnit: fromSpec.canonical,
      toUnit: targetSpec.canonical,
      error: `DIMENSION_MISMATCH: Không thể đổi "${fromSpec.canonical}" (${DIMENSION_LABELS_VI[fromSpec.dimension]}) sang "${targetSpec.canonical}" (${DIMENSION_LABELS_VI[targetSpec.dimension]}).`,
    };
  }

  const siValue = value * fromSpec.toSI;
  const convertedValue = siValue / targetSpec.toSI;
  const factor = fromSpec.toSI / targetSpec.toSI;

  return {
    ok: true,
    value: roundPhysics(convertedValue, 8),
    fromValue: value,
    fromUnit: fromSpec.canonical,
    toUnit: targetSpec.canonical,
    dimension: fromSpec.dimension,
    siValue: roundPhysics(siValue, 8),
    siUnit: fromSpec.siUnit,
    factor,
  };
}

function convertInputToSI(
  label: string,
  value: number,
  unit: string | undefined,
  expectedDimension: PhysicalDimension,
  conversions: SIConversionStep[]
): { ok: true; siValue: number; siUnit: string } | { ok: false; error: string } {
  if (!Number.isFinite(value)) {
    return { ok: false, error: `INVALID_VALUE: Tham số "${label}" không phải số hữu hạn.` };
  }
  if (!unit || !unit.trim()) {
    const defaultSI = SI_UNIT_GROUPS.find((g) => g.dimension === expectedDimension)?.siUnit || '';
    return { ok: true, siValue: value, siUnit: defaultSI };
  }
  const spec = resolvePhysicalUnit(unit);
  if (!spec) {
    return { ok: false, error: `UNKNOWN_UNIT: Đơn vị "${unit}" của ${label} không được hỗ trợ.` };
  }
  if (spec.dimension !== expectedDimension) {
    return {
      ok: false,
      error: `DIMENSION_MISMATCH: ${label} dùng đơn vị "${spec.canonical}" (${DIMENSION_LABELS_VI[spec.dimension]}) không khớp thứ nguyên ${DIMENSION_LABELS_VI[expectedDimension]}.`,
    };
  }
  const siValue = roundPhysics(value * spec.toSI, 8);
  if (spec.canonical !== spec.siUnit) {
    conversions.push({
      label,
      original: `${formatPhysicsNumber(value)} ${spec.canonical}`,
      siValue,
      siUnit: spec.siUnit,
    });
  }
  return { ok: true, siValue, siUnit: spec.siUnit };
}

/**
 * SymPy Verification Script Generator (strictly compliant with Day 31 Sandbox Guard:
 * only `import sympy as sp`, no os/sys/js/open/eval/exec).
 */
export function buildSymPyVerificationScript(
  domain: PhysicsDomain,
  params: Record<string, number | string | undefined>
): string {
  const num = (k: string, fallback = 0): string => {
    const v = params[k];
    if (typeof v === 'number' && Number.isFinite(v)) {
      return String(roundPhysics(v, 8));
    }
    return String(fallback);
  };

  switch (domain) {
    case 'UNIT_CONVERSION':
      return [
        'import sympy as sp',
        `val = sp.Float("${num('fromValue')}")`,
        `factor = sp.Float("${num('factor', 1)}")`,
        'res = sp.simplify(val * factor)',
        'print("Converted =", sp.N(res, 8))',
        'print("LaTeX:", sp.latex(sp.N(res, 6)))',
      ].join('\n');

    case 'KINEMATICS':
      return [
        'import sympy as sp',
        `v0, v, a, t, s = sp.Float("${num('v0')}"), sp.Float("${num('v')}"), sp.Float("${num('a')}"), sp.Float("${num('t')}"), sp.Float("${num('s')}")`,
        'check_v = sp.simplify(v - (v0 + a * t))',
        'check_s = sp.simplify(s - (v0 * t + sp.Rational(1, 2) * a * t**2))',
        'print("v =", v, "| s =", s, "| residuals:", float(check_v), float(check_s))',
        'print("LaTeX:", sp.latex(sp.Eq(sp.Symbol("s"), sp.N(v0 * t + sp.Rational(1, 2) * a * t**2, 6))))',
      ].join('\n');

    case 'PROJECTILE':
      return [
        'import sympy as sp',
        `v0, deg, h0, g = sp.Float("${num('v0')}"), sp.Float("${num('angleDeg')}"), sp.Float("${num('h0')}"), sp.Float("${num('g', 9.81)}")`,
        'alpha = deg * sp.pi / 180',
        'v0x = v0 * sp.cos(alpha)',
        'v0y = v0 * sp.sin(alpha)',
        'Hmax = h0 + v0y**2 / (2 * g)',
        'T = (v0y + sp.sqrt(v0y**2 + 2 * g * h0)) / g',
        'L = v0x * T',
        'print("H_max =", sp.N(Hmax, 6), "| T =", sp.N(T, 6), "| L =", sp.N(L, 6))',
        'print("LaTeX:", sp.latex(sp.N(L, 6)))',
      ].join('\n');

    case 'FORCES':
      return [
        'import sympy as sp',
        `Fx, Fy, m = sp.Float("${num('Fx')}"), sp.Float("${num('Fy')}"), sp.Float("${num('mass', 0)}")`,
        'Fnet = sp.sqrt(Fx**2 + Fy**2)',
        'theta = sp.atan2(Fy, Fx) * 180 / sp.pi',
        'print("F_net =", sp.N(Fnet, 6), "N | theta =", sp.N(theta, 5), "deg")',
        'if m > 0: print("a =", sp.N(Fnet / m, 6), "m/s^2")',
        'print("LaTeX:", sp.latex(sp.N(Fnet, 6)))',
      ].join('\n');

    case 'INCLINED_PLANE':
      return [
        'import sympy as sp',
        `m, deg, mu, Fapp, g = sp.Float("${num('mass')}"), sp.Float("${num('angleDeg')}"), sp.Float("${num('mu')}"), sp.Float("${num('appliedForce')}"), sp.Float("${num('g', 9.81)}")`,
        'theta = deg * sp.pi / 180',
        'Px = m * g * sp.sin(theta)',
        'N = m * g * sp.cos(theta)',
        'Fms_max = mu * N',
        'Fdrive = Fapp - Px if Fapp != 0 else Px',
        'Fnet = sp.Integer(0) if abs(Fdrive) <= Fms_max else (abs(Fdrive) - Fms_max)',
        'a = Fnet / m',
        'print("Px =", sp.N(Px, 6), "| N =", sp.N(N, 6), "| Fms_max =", sp.N(Fms_max, 6), "| a =", sp.N(a, 6))',
        'print("LaTeX:", sp.latex(sp.N(a, 6)))',
      ].join('\n');

    case 'TORQUE':
      return [
        'import sympy as sp',
        `tau_net, r_target, I_val = sp.Float("${num('tauNet')}"), sp.Float("${num('rTarget', 0)}"), sp.Float("${num('momentOfInertia', 0)}")`,
        'print("tau_net =", sp.N(tau_net, 6), "N*m")',
        'if r_target > 0: print("F_eq =", sp.N(abs(tau_net) / r_target, 6), "N")',
        'if I_val > 0: print("alpha =", sp.N(tau_net / I_val, 6), "rad/s^2")',
        'print("LaTeX:", sp.latex(sp.N(tau_net, 6)))',
      ].join('\n');

    case 'WORK_ENERGY':
      return [
        'import sympy as sp',
        `m, v, h, k, dx, g = sp.Float("${num('mass', 0)}"), sp.Float("${num('velocity', 0)}"), sp.Float("${num('height', 0)}"), sp.Float("${num('springK', 0)}"), sp.Float("${num('deltaX', 0)}"), sp.Float("${num('g', 9.81)}")`,
        'Wd = sp.Rational(1, 2) * m * v**2',
        'Wt = m * g * h',
        'Wdh = sp.Rational(1, 2) * k * dx**2',
        'W = Wd + Wt + Wdh',
        'v_ground = sp.sqrt(v**2 + 2 * g * h) if h >= 0 else sp.Integer(0)',
        'print("Wd =", sp.N(Wd, 6), "| Wt =", sp.N(Wt, 6), "| W =", sp.N(W, 6), "| v_ground =", sp.N(v_ground, 6))',
        'print("LaTeX:", sp.latex(sp.N(W, 6)))',
      ].join('\n');
  }
}

function makeErrorResult(domain: PhysicsDomain, title: string, error: string): PhysicsSolverResult {
  return {
    ok: false,
    domain,
    title,
    conversions: [],
    metrics: [],
    steps: [],
    latexFormula: '',
    latexSummary: '',
    sympyScript: '',
    error,
  };
}

/**
 * Full Unit Conversion Solver returning a unified PhysicsSolverResult with \pu{...} LaTeX.
 */
export function solveUnitConversion(
  value: number,
  fromUnit: string,
  toUnit?: string
): PhysicsSolverResult {
  const conv = convertPhysicalUnit(value, fromUnit, toUnit);
  if (!conv.ok || conv.value === undefined || !conv.dimension || conv.siValue === undefined || !conv.siUnit) {
    return makeErrorResult(
      'UNIT_CONVERSION',
      'Quy đổi đơn vị SI',
      conv.error || 'Không thể quy đổi đơn vị.'
    );
  }

  const dimLabel = DIMENSION_LABELS_VI[conv.dimension];
  const steps: string[] = [
    `Nhận diện đại lượng: ${dimLabel} (đơn vị SI chuẩn: ${conv.siUnit}).`,
  ];
  if (conv.fromUnit !== conv.siUnit && conv.toUnit !== conv.siUnit) {
    steps.push(
      `Đổi trung gian về SI: ${formatPhysicsNumber(conv.fromValue)} ${conv.fromUnit} = ${formatPhysicsNumber(conv.siValue, 6)} ${conv.siUnit}.`
    );
  }
  steps.push(
    `Quy đổi đích: ${formatPhysicsNumber(conv.fromValue)} ${conv.fromUnit} = ${formatPhysicsNumber(conv.value, 6)} ${conv.toUnit}.`
  );

  const conversions: SIConversionStep[] = [
    {
      label: dimLabel,
      original: `${formatPhysicsNumber(conv.fromValue)} ${conv.fromUnit}`,
      siValue: conv.siValue,
      siUnit: conv.siUnit,
    },
  ];

  const metrics: PhysicsResultMetric[] = [
    formatMetric('x_{\\text{out}}', `Giá trị (${conv.toUnit})`, conv.value, conv.toUnit, 6),
  ];
  if (conv.toUnit !== conv.siUnit) {
    metrics.push(formatMetric('x_{\\text{SI}}', `Giá trị SI (${conv.siUnit})`, conv.siValue, conv.siUnit, 6));
  }

  const latexFormula = `x_{\\text{đích}} = x_{\\text{nguồn}} \\cdot k_{\\text{SI}}`;
  const latexSummary = `${puExpr(conv.fromValue, conv.fromUnit, 6)} = ${puExpr(conv.value, conv.toUnit, 6)}`;

  return {
    ok: true,
    domain: 'UNIT_CONVERSION',
    title: `Đổi đơn vị ${dimLabel} (${conv.fromUnit} → ${conv.toUnit})`,
    conversions,
    metrics,
    steps,
    latexFormula,
    latexSummary,
    sympyScript: buildSymPyVerificationScript('UNIT_CONVERSION', {
      fromValue: conv.fromValue,
      factor: conv.factor,
    }),
  };
}

// ==================== A. SUVAT KINEMATICS ====================

export interface SUVATInput {
  v0?: number;
  v?: number;
  a?: number;
  t?: number;
  s?: number;
  v0Unit?: string;
  vUnit?: string;
  aUnit?: string;
  tUnit?: string;
  sUnit?: string;
  units?: {
    v0?: string;
    v?: string;
    a?: string;
    t?: string;
    s?: string;
  };
}

export function solveSUVAT(input: SUVATInput): PhysicsSolverResult {
  const title = 'Chuyển động thẳng biến đổi đều (SUVAT)';
  const conversions: SIConversionStep[] = [];

  const convertOpt = (
    label: string,
    val: number | undefined,
    unit: string | undefined,
    dim: PhysicalDimension
  ): { ok: true; val?: number } | { ok: false; error: string } => {
    if (val === undefined || val === null || Number.isNaN(val)) return { ok: true, val: undefined };
    const r = convertInputToSI(label, val, unit, dim, conversions);
    if (!r.ok) return r;
    return { ok: true, val: r.siValue };
  };

  const rV0 = convertOpt('v₀', input.v0, input.v0Unit ?? input.units?.v0, 'velocity');
  if (!rV0.ok) return makeErrorResult('KINEMATICS', title, rV0.error);
  const rV = convertOpt('v', input.v, input.vUnit ?? input.units?.v, 'velocity');
  if (!rV.ok) return makeErrorResult('KINEMATICS', title, rV.error);
  const rA = convertOpt('a', input.a, input.aUnit ?? input.units?.a, 'acceleration');
  if (!rA.ok) return makeErrorResult('KINEMATICS', title, rA.error);
  const rT = convertOpt('t', input.t, input.tUnit ?? input.units?.t, 'time');
  if (!rT.ok) return makeErrorResult('KINEMATICS', title, rT.error);
  const rS = convertOpt('s', input.s, input.sUnit ?? input.units?.s, 'length');
  if (!rS.ok) return makeErrorResult('KINEMATICS', title, rS.error);

  let v0 = rV0.val;
  let v = rV.val;
  let a = rA.val;
  let t = rT.val;
  let s = rS.val;

  const knownCount = [v0, v, a, t, s].filter((x) => x !== undefined).length;
  if (knownCount < 3) {
    return makeErrorResult(
      'KINEMATICS',
      title,
      'Cần nhập ít nhất 3 trong 5 đại lượng (v₀, v, a, t, s) để giải hệ SUVAT.'
    );
  }
  if (t !== undefined && t < 0) {
    return makeErrorResult('KINEMATICS', title, 'Thời gian t phải lớn hơn hoặc bằng 0.');
  }

  const steps: string[] = [];
  if (conversions.length > 0) {
    steps.push(
      `Đổi đơn vị về SI: ${conversions.map((c) => `${c.original} = ${formatPhysicsNumber(c.siValue)} ${c.siUnit}`).join('; ')}.`
    );
  }

  // Solve missing variables from known triples
  if (v0 !== undefined && a !== undefined && t !== undefined) {
    if (v === undefined) {
      v = v0 + a * t;
      steps.push(`Áp dụng v = v₀ + at = ${formatPhysicsNumber(v0)} + (${formatPhysicsNumber(a)})·${formatPhysicsNumber(t)} = ${formatPhysicsNumber(v)} m/s.`);
    }
    if (s === undefined) {
      s = v0 * t + 0.5 * a * t * t;
      steps.push(`Áp dụng s = v₀t + ½at² = ${formatPhysicsNumber(s)} m.`);
    }
  } else if (v0 !== undefined && v !== undefined && t !== undefined) {
    if (t === 0) return makeErrorResult('KINEMATICS', title, 'Thời gian t = 0 không thể xác định gia tốc a.');
    if (a === undefined) {
      a = (v - v0) / t;
      steps.push(`Áp dụng a = (v - v₀)/t = (${formatPhysicsNumber(v)} - ${formatPhysicsNumber(v0)}) / ${formatPhysicsNumber(t)} = ${formatPhysicsNumber(a)} m/s².`);
    }
    if (s === undefined) {
      s = 0.5 * (v0 + v) * t;
      steps.push(`Áp dụng s = ½(v₀ + v)t = ${formatPhysicsNumber(s)} m.`);
    }
  } else if (v0 !== undefined && v !== undefined && a !== undefined) {
    if (Math.abs(a) < 1e-12) {
      return makeErrorResult('KINEMATICS', title, 'Gia tốc a = 0: cần thêm thời gian t hoặc quãng đường s để xác định nghiệm duy nhất.');
    }
    if (t === undefined) {
      t = (v - v0) / a;
      if (t < -1e-9) {
        return makeErrorResult('KINEMATICS', title, `Nghiệm thời gian t = ${formatPhysicsNumber(t)} s < 0 không hợp lý vật lý (xem lại dấu gia tốc a).`);
      }
      t = Math.max(0, t);
      steps.push(`Từ v = v₀ + at ⇒ t = (v - v₀)/a = (${formatPhysicsNumber(v)} - ${formatPhysicsNumber(v0)}) / (${formatPhysicsNumber(a)}) = ${formatPhysicsNumber(t)} s.`);
    }
    if (s === undefined) {
      s = (v * v - v0 * v0) / (2 * a);
      steps.push(`Từ v² - v₀² = 2as ⇒ s = (${formatPhysicsNumber(v)}² - ${formatPhysicsNumber(v0)}²) / (2·${formatPhysicsNumber(a)}) = ${formatPhysicsNumber(s)} m.`);
    }
  } else if (v0 !== undefined && v !== undefined && s !== undefined) {
    if (Math.abs(v0 + v) < 1e-12) {
      return makeErrorResult('KINEMATICS', title, 'Tổng v₀ + v = 0 nên không xác định được thời gian t từ s = ½(v₀ + v)t.');
    }
    if (t === undefined) {
      t = (2 * s) / (v0 + v);
      if (t < -1e-9) {
        return makeErrorResult('KINEMATICS', title, `Thời gian t = ${formatPhysicsNumber(t)} s < 0 không hợp lý vật lý.`);
      }
      t = Math.max(0, t);
      steps.push(`Từ s = ½(v₀ + v)t ⇒ t = 2s / (v₀ + v) = ${formatPhysicsNumber(t)} s.`);
    }
    if (a === undefined) {
      if (Math.abs(s) < 1e-12) {
        a = t > 0 ? (v - v0) / t : 0;
      } else {
        a = (v * v - v0 * v0) / (2 * s);
      }
      steps.push(`Từ v² - v₀² = 2as ⇒ a = ${formatPhysicsNumber(a)} m/s².`);
    }
  } else if (v0 !== undefined && a !== undefined && s !== undefined) {
    if (Math.abs(a) < 1e-12) {
      if (Math.abs(v0) < 1e-12) {
        return makeErrorResult('KINEMATICS', title, 'v₀ = 0 và a = 0: vật đứng yên không thể đi được quãng đường khác 0.');
      }
      t = s / v0;
      if (t < 0) return makeErrorResult('KINEMATICS', title, 'Thời gian t < 0 không hợp lý vật lý.');
      v = v0;
      steps.push(`Chuyển động thẳng đều (a = 0): t = s/v₀ = ${formatPhysicsNumber(t)} s, v = ${formatPhysicsNumber(v)} m/s.`);
    } else {
      const disc = v0 * v0 + 2 * a * s;
      if (disc < -1e-9) {
        return makeErrorResult(
          'KINEMATICS',
          title,
          `Phương trình bậc 2 vô nghiệm thực (Δ = v₀² + 2as = ${formatPhysicsNumber(disc)} < 0).`
        );
      }
      const sqrtD = Math.sqrt(Math.max(0, disc));
      const roots = [(-v0 + sqrtD) / a, (-v0 - sqrtD) / a].filter((r) => r >= -1e-9).map((r) => Math.max(0, r));
      if (roots.length === 0) {
        return makeErrorResult('KINEMATICS', title, 'Không có nghiệm thời gian vật lý t ≥ 0.');
      }
      roots.sort((x, y) => x - y);
      t = roots[0];
      v = v0 + a * t;
      steps.push(`Giải ½at² + v₀t - s = 0 với Δ = v₀² + 2as = ${formatPhysicsNumber(disc)} ≥ 0 ⇒ chọn nghiệm vật lý t = ${formatPhysicsNumber(t)} s.`);
      steps.push(`Vận tốc tương ứng: v = v₀ + at = ${formatPhysicsNumber(v)} m/s.`);
    }
  } else if (v0 !== undefined && t !== undefined && s !== undefined) {
    if (t === 0) return makeErrorResult('KINEMATICS', title, 'Thời gian t = 0 không thể xác định gia tốc a.');
    a = (2 * (s - v0 * t)) / (t * t);
    v = v0 + a * t;
    steps.push(`Từ s = v₀t + ½at² ⇒ a = 2(s - v₀t)/t² = ${formatPhysicsNumber(a)} m/s².`);
    steps.push(`Vận tốc cuối: v = v₀ + at = ${formatPhysicsNumber(v)} m/s.`);
  } else if (v !== undefined && a !== undefined && t !== undefined) {
    v0 = v - a * t;
    s = v * t - 0.5 * a * t * t;
    steps.push(`Từ v = v₀ + at ⇒ v₀ = v - at = ${formatPhysicsNumber(v0)} m/s.`);
    steps.push(`Quãng đường: s = vt - ½at² = ${formatPhysicsNumber(s)} m.`);
  } else if (v !== undefined && a !== undefined && s !== undefined) {
    if (Math.abs(a) < 1e-12) {
      if (Math.abs(v) < 1e-12) return makeErrorResult('KINEMATICS', title, 'v = 0 và a = 0: không xác định được t.');
      v0 = v;
      t = s / v;
      if (t < 0) return makeErrorResult('KINEMATICS', title, 'Thời gian t < 0 không hợp lý vật lý.');
      steps.push(`Chuyển động đều: v₀ = ${formatPhysicsNumber(v0)} m/s, t = ${formatPhysicsNumber(t)} s.`);
    } else {
      const disc = v * v - 2 * a * s;
      if (disc < -1e-9) {
        return makeErrorResult('KINEMATICS', title, `Vô nghiệm thực (v² - 2as = ${formatPhysicsNumber(disc)} < 0).`);
      }
      const sqrtD = Math.sqrt(Math.max(0, disc));
      const roots = [(v - sqrtD) / a, (v + sqrtD) / a].filter((r) => r >= -1e-9).map((r) => Math.max(0, r));
      if (roots.length === 0) {
        return makeErrorResult('KINEMATICS', title, 'Không có nghiệm thời gian vật lý t ≥ 0.');
      }
      roots.sort((x, y) => x - y);
      t = roots[0];
      v0 = v - a * t;
      steps.push(`Giải ½at² - vt + s = 0 ⇒ chọn nghiệm vật lý t = ${formatPhysicsNumber(t)} s, v₀ = ${formatPhysicsNumber(v0)} m/s.`);
    }
  } else if (v !== undefined && t !== undefined && s !== undefined) {
    if (t === 0) return makeErrorResult('KINEMATICS', title, 'Thời gian t = 0 không thể xác định gia tốc a.');
    a = (2 * (v * t - s)) / (t * t);
    v0 = v - a * t;
    steps.push(`Từ s = vt - ½at² ⇒ a = 2(vt - s)/t² = ${formatPhysicsNumber(a)} m/s², v₀ = ${formatPhysicsNumber(v0)} m/s.`);
  } else if (a !== undefined && t !== undefined && s !== undefined) {
    if (t === 0) return makeErrorResult('KINEMATICS', title, 'Thời gian t = 0 không thể xác định v₀.');
    v0 = (s - 0.5 * a * t * t) / t;
    v = v0 + a * t;
    steps.push(`Từ s = v₀t + ½at² ⇒ v₀ = (s - ½at²)/t = ${formatPhysicsNumber(v0)} m/s, v = ${formatPhysicsNumber(v)} m/s.`);
  }

  if (v0 === undefined || v === undefined || a === undefined || t === undefined || s === undefined) {
    return makeErrorResult('KINEMATICS', title, 'Không đủ dữ kiện độc lập để giải hệ SUVAT.');
  }

  const metrics: PhysicsResultMetric[] = [
    formatMetric('v_0', 'Vận tốc đầu', v0, 'm/s'),
    formatMetric('v', 'Vận tốc cuối', v, 'm/s'),
    formatMetric('a', 'Gia tốc', a, 'm/s^2'),
    formatMetric('t', 'Thời gian', t, 's'),
    formatMetric('s', 'Quãng đường', s, 'm'),
  ];

  const latexFormula = `v = v_0 + at, \\quad s = v_0 t + \\frac{1}{2}at^2, \\quad v^2 - v_0^2 = 2as`;
  const latexSummary = `v_0 = ${puExpr(v0, 'm/s')},\\; v = ${puExpr(v, 'm/s')},\\; a = ${puExpr(a, 'm/s^2')},\\; t = ${puExpr(t, 's')},\\; s = ${puExpr(s, 'm')}`;

  return {
    ok: true,
    domain: 'KINEMATICS',
    title,
    conversions,
    metrics,
    steps: steps.slice(0, 5),
    latexFormula,
    latexSummary,
    sympyScript: buildSymPyVerificationScript('KINEMATICS', { v0, v, a, t, s }),
    plotSeed: {
      kind: 'suvat',
      params: {
        v0: roundPhysics(v0, 6),
        v: roundPhysics(v, 6),
        a: roundPhysics(a, 6),
        t: roundPhysics(t, 6),
        s: roundPhysics(s, 6),
      },
    },
  };
}

// ==================== B. PROJECTILE MOTION ====================

export interface ProjectileInput {
  v0: number;
  angleDeg: number;
  h0?: number;
  g?: number;
  v0Unit?: string;
  h0Unit?: string;
  angleUnit?: string;
}

export function solveProjectileMotion(input: ProjectileInput): PhysicsSolverResult {
  const title = input.angleDeg === 0 ? 'Chuyển động Ném ngang' : 'Chuyển động Ném xiên';
  const conversions: SIConversionStep[] = [];

  const rV0 = convertInputToSI('v₀', input.v0, input.v0Unit, 'velocity', conversions);
  if (!rV0.ok) return makeErrorResult('PROJECTILE', title, rV0.error);
  const rH0 = convertInputToSI('h₀', input.h0 ?? 0, input.h0Unit, 'length', conversions);
  if (!rH0.ok) return makeErrorResult('PROJECTILE', title, rH0.error);

  const angleUnit = input.angleUnit || 'deg';
  const rAngle = convertInputToSI('α', input.angleDeg, angleUnit, 'angle', conversions);
  if (!rAngle.ok) return makeErrorResult('PROJECTILE', title, rAngle.error);

  const v0 = rV0.siValue;
  const h0 = rH0.siValue;
  const alphaRad = rAngle.siValue;
  const angleDeg = roundPhysics((alphaRad * 180) / Math.PI, 4);
  const g = input.g ?? PHYSICS_CONSTANTS.g;

  if (v0 < 0) return makeErrorResult('PROJECTILE', title, 'Vận tốc ban đầu v₀ không được âm.');
  if (h0 < 0) return makeErrorResult('PROJECTILE', title, 'Độ cao ban đầu h₀ phải ≥ 0.');
  if (g <= 0) return makeErrorResult('PROJECTILE', title, 'Gia tốc trọng trường g phải > 0.');
  if (angleDeg < -90 || angleDeg > 90) {
    return makeErrorResult('PROJECTILE', title, 'Góc ném α phải nằm trong đoạn [-90°, 90°].');
  }

  const v0x = roundPhysics(v0 * Math.cos(alphaRad), 8);
  const v0y = roundPhysics(v0 * Math.sin(alphaRad), 8);
  const tPeak = v0y > 0 ? v0y / g : 0;
  const Hmax = h0 + (v0y > 0 ? (v0y * v0y) / (2 * g) : 0);
  const disc = v0y * v0y + 2 * g * h0;
  const T = (v0y + Math.sqrt(Math.max(0, disc))) / g;
  const L = v0x * T;
  const vyImpact = v0y - g * T;
  const vImpact = Math.hypot(v0x, vyImpact);
  const impactAngleDeg = Math.atan2(vyImpact, v0x) * (180 / Math.PI);

  const steps: string[] = [
    `Phân tích vận tốc đầu (g = ${formatPhysicsNumber(g)} m/s²): v₀x = v₀cos(${formatPhysicsNumber(angleDeg)}°) = ${formatPhysicsNumber(v0x)} m/s, v₀y = v₀sin(${formatPhysicsNumber(angleDeg)}°) = ${formatPhysicsNumber(v0y)} m/s.`,
    `Thời gian lên đỉnh t_đỉnh = ${formatPhysicsNumber(tPeak)} s ⇒ Độ cao cực đại H_max = h₀ + v₀y²/(2g) = ${formatPhysicsNumber(Hmax)} m.`,
    `Thời gian bay toàn phần T = (v₀y + √(v₀y² + 2gh₀))/g = ${formatPhysicsNumber(T)} s.`,
    `Tầm xa L = v₀x·T = ${formatPhysicsNumber(L)} m; vận tốc chạm đất v = ${formatPhysicsNumber(vImpact)} m/s (góc ${formatPhysicsNumber(impactAngleDeg)}°).`,
  ];

  const cosSq = Math.cos(alphaRad) * Math.cos(alphaRad);
  const hasParabola = v0 > 1e-9 && cosSq > 1e-6;
  const latexFormula = hasParabola
    ? `y(x) = h_0 + x\\tan\\alpha - \\frac{g}{2v_0^2\\cos^2\\alpha}x^2`
    : `H_{\\max} = h_0 + \\frac{v_{0y}^2}{2g}, \\quad T = \\frac{v_{0y} + \\sqrt{v_{0y}^2 + 2gh_0}}{g}`;

  const latexSummary = `H_{\\max} = ${puExpr(Hmax, 'm')},\\quad T = ${puExpr(T, 's')},\\quad L = ${puExpr(L, 'm')},\\quad v_{\\text{chạm}} = ${puExpr(vImpact, 'm/s')}`;

  const metrics: PhysicsResultMetric[] = [
    formatMetric('v_{0x}', 'Vận tốc ngang v₀x', v0x, 'm/s'),
    formatMetric('v_{0y}', 'Vận tốc đứng v₀y', v0y, 'm/s'),
    formatMetric('H_{\\max}', 'Độ cao cực đại', Hmax, 'm'),
    formatMetric('T', 'Thời gian bay', T, 's'),
    formatMetric('L', 'Tầm xa', L, 'm'),
    formatMetric('v_{\\text{chạm}}', 'Vận tốc chạm đất', vImpact, 'm/s'),
    formatMetric('\\theta_{\\text{chạm}}', 'Góc chạm đất', impactAngleDeg, '°', 2),
  ];

  return {
    ok: true,
    domain: 'PROJECTILE',
    title,
    conversions,
    metrics,
    steps,
    latexFormula,
    latexSummary,
    sympyScript: buildSymPyVerificationScript('PROJECTILE', { v0, angleDeg, h0, g }),
    plotSeed: {
      kind: 'projectile',
      params: {
        v0: roundPhysics(v0, 6),
        angleDeg: roundPhysics(angleDeg, 4),
        h0: roundPhysics(h0, 6),
        g: roundPhysics(g, 4),
        range: roundPhysics(L, 6),
        maxHeight: roundPhysics(Hmax, 6),
        flightTime: roundPhysics(T, 6),
      },
    },
  };
}

// ==================== C1. 2D FORCE EQUILIBRIUM ====================

export interface ForceVectorInput {
  magnitude: number;
  unit?: string;
  angleDeg: number;
  angleUnit?: string;
  label?: string;
}

export interface ForceEquilibriumInput {
  forces: ForceVectorInput[];
  mass?: number;
  massUnit?: string;
}

export function solveForceEquilibrium(input: ForceEquilibriumInput): PhysicsSolverResult {
  const title = 'Hợp lực 2D & Cân bằng Lực';
  if (!input.forces || input.forces.length === 0) {
    return makeErrorResult('FORCES', title, 'Cần nhập ít nhất 1 lực tác dụng.');
  }

  const conversions: SIConversionStep[] = [];
  let Fx = 0;
  let Fy = 0;

  for (let idx = 0; idx < input.forces.length; idx++) {
    const f = input.forces[idx];
    const lbl = f.label || `F${idx + 1}`;
    const rF = convertInputToSI(lbl, f.magnitude, f.unit, 'force', conversions);
    if (!rF.ok) return makeErrorResult('FORCES', title, rF.error);
    if (rF.siValue < 0) return makeErrorResult('FORCES', title, `Độ lớn lực ${lbl} phải ≥ 0.`);
    const angleRad =
      f.angleUnit === 'rad' ? f.angleDeg : (f.angleDeg * Math.PI) / 180;
    Fx += rF.siValue * Math.cos(angleRad);
    Fy += rF.siValue * Math.sin(angleRad);
  }

  Fx = roundPhysics(Fx, 8);
  Fy = roundPhysics(Fy, 8);
  const Fnet = roundPhysics(Math.hypot(Fx, Fy), 8);
  const isEquilibrium = Fnet < 1e-9;
  const thetaNetDeg = isEquilibrium ? 0 : normalizeAngleDeg((Math.atan2(Fy, Fx) * 180) / Math.PI);
  const thetaEqDeg = isEquilibrium ? 0 : normalizeAngleDeg(thetaNetDeg + 180);

  let massSI: number | undefined;
  if (input.mass !== undefined && input.mass !== null) {
    const rM = convertInputToSI('m', input.mass, input.massUnit, 'mass', conversions);
    if (!rM.ok) return makeErrorResult('FORCES', title, rM.error);
    if (rM.siValue <= 0) return makeErrorResult('FORCES', title, 'Khối lượng m phải > 0.');
    massSI = rM.siValue;
  }

  const accel = massSI ? Fnet / massSI : undefined;

  const steps: string[] = [
    `Chiếu ${input.forces.length} lực lên hai trục Oxy: Fx = ∑Fᵢcosθᵢ = ${formatPhysicsNumber(Fx)} N, Fy = ∑Fᵢsinθᵢ = ${formatPhysicsNumber(Fy)} N.`,
    `Độ lớn hợp lực: F_net = √(Fx² + Fy²) = ${formatPhysicsNumber(Fnet)} N${isEquilibrium ? ' (Hệ cân bằng lực!)' : `, hướng θ = ${formatPhysicsNumber(thetaNetDeg, 2)}°`}.`,
    isEquilibrium
      ? 'Trạng thái cân bằng: ∑F = 0 (không cần thêm lực cân bằng).'
      : `Lực cân bằng cần bổ sung: F_eq = ${formatPhysicsNumber(Fnet)} N theo hướng ${formatPhysicsNumber(thetaEqDeg, 2)}°.`,
  ];
  if (accel !== undefined && massSI !== undefined) {
    steps.push(`Theo định luật II Newton (m = ${formatPhysicsNumber(massSI)} kg): a = F_net / m = ${formatPhysicsNumber(accel)} m/s².`);
  }

  const metrics: PhysicsResultMetric[] = [
    formatMetric('F_x', 'Thành phần Fx', Fx, 'N'),
    formatMetric('F_y', 'Thành phần Fy', Fy, 'N'),
    formatMetric('F_{\\text{net}}', 'Hợp lực F_net', Fnet, 'N'),
    formatMetric('\\theta_{\\text{net}}', 'Góc hợp lực', thetaNetDeg, '°', 2),
    formatMetric('F_{\\text{eq}}', 'Lực cân bằng', Fnet, 'N'),
    formatMetric('\\theta_{\\text{eq}}', 'Góc lực cân bằng', thetaEqDeg, '°', 2),
  ];
  if (accel !== undefined) {
    metrics.push(formatMetric('a', 'Gia tốc', accel, 'm/s^2'));
  }

  const latexFormula = `F_{\\text{net}} = \\sqrt{\\left(\\sum F_i\\cos\\theta_i\\right)^2 + \\left(\\sum F_i\\sin\\theta_i\\right)^2}`;
  const latexSummary = isEquilibrium
    ? `\\sum \\vec{F} = \\pu{0 N} \\quad (\\text{Cân bằng})`
    : `F_{\\text{net}} = ${puExpr(Fnet, 'N')},\\; \\theta = ${puExpr(thetaNetDeg, '°', 2)},\\; F_{\\text{eq}} = ${puExpr(Fnet, 'N')} \\angle ${puExpr(thetaEqDeg, '°', 2)}${accel !== undefined ? `,\\; a = ${puExpr(accel, 'm/s^2')}` : ''}`;

  return {
    ok: true,
    domain: 'FORCES',
    title,
    conversions,
    metrics,
    steps,
    latexFormula,
    latexSummary,
    sympyScript: buildSymPyVerificationScript('FORCES', { Fx, Fy, mass: massSI ?? 0 }),
  };
}

// ==================== C2. INCLINED PLANE ====================

export interface InclinedPlaneInput {
  mass: number;
  massUnit?: string;
  angleDeg: number;
  angleUnit?: string;
  mu?: number;
  appliedForce?: number; // positive = pulling up the incline, negative = pushing down
  appliedForceUnit?: string;
  g?: number;
}

export function solveInclinedPlane(input: InclinedPlaneInput): PhysicsSolverResult {
  const title = 'Mặt phẳng nghiêng có ma sát';
  const conversions: SIConversionStep[] = [];

  const rM = convertInputToSI('m', input.mass, input.massUnit, 'mass', conversions);
  if (!rM.ok) return makeErrorResult('INCLINED_PLANE', title, rM.error);
  const rA = convertInputToSI('θ', input.angleDeg, input.angleUnit || 'deg', 'angle', conversions);
  if (!rA.ok) return makeErrorResult('INCLINED_PLANE', title, rA.error);
  const rF = convertInputToSI('F_kéo', input.appliedForce ?? 0, input.appliedForceUnit, 'force', conversions);
  if (!rF.ok) return makeErrorResult('INCLINED_PLANE', title, rF.error);

  const m = rM.siValue;
  const thetaRad = rA.siValue;
  const angleDeg = roundPhysics((thetaRad * 180) / Math.PI, 4);
  const mu = input.mu ?? 0;
  const appliedForce = rF.siValue;
  const g = input.g ?? PHYSICS_CONSTANTS.g;

  if (m <= 0) return makeErrorResult('INCLINED_PLANE', title, 'Khối lượng m phải > 0.');
  if (angleDeg <= 0 || angleDeg >= 90) {
    return makeErrorResult('INCLINED_PLANE', title, 'Góc nghiêng θ phải nằm trong khoảng (0°, 90°).');
  }
  if (mu < 0) return makeErrorResult('INCLINED_PLANE', title, 'Hệ số ma sát μ phải ≥ 0.');
  if (g <= 0) return makeErrorResult('INCLINED_PLANE', title, 'Gia tốc trọng trường g phải > 0.');

  const P = m * g;
  const Px = P * Math.sin(thetaRad);
  const N = P * Math.cos(thetaRad);
  const FmsMax = mu * N;

  // Driving force along slope: positive means down-slope when appliedForce === 0;
  // when appliedForce !== 0, positive Fdrive = appliedForce - Px means up-slope.
  let isSliding = false;
  let FmsActual = 0;
  let Fnet = 0;
  let accel = 0;
  let motionLabel = 'Đứng yên cân bằng';

  if (Math.abs(appliedForce) < 1e-12) {
    if (Px <= FmsMax + 1e-12) {
      isSliding = false;
      FmsActual = Px;
      Fnet = 0;
      accel = 0;
      motionLabel = `Đứng yên cân bằng (Px ≤ F_ms,max; μ = ${formatPhysicsNumber(mu)} ≥ tan ${formatPhysicsNumber(angleDeg)}° = ${formatPhysicsNumber(Math.tan(thetaRad))})`;
    } else {
      isSliding = true;
      FmsActual = FmsMax;
      Fnet = Px - FmsMax;
      accel = Fnet / m;
      motionLabel = 'Trượt xuống dốc';
    }
  } else {
    const FdriveUp = appliedForce - Px;
    if (Math.abs(FdriveUp) <= FmsMax + 1e-12) {
      isSliding = false;
      FmsActual = Math.abs(FdriveUp);
      Fnet = 0;
      accel = 0;
      motionLabel = 'Đứng yên cân bằng dưới lực kéo';
    } else {
      isSliding = true;
      FmsActual = FmsMax;
      Fnet = Math.abs(FdriveUp) - FmsMax;
      accel = Fnet / m;
      motionLabel = FdriveUp > 0 ? 'Trượt lên dốc' : 'Trượt xuống dốc';
    }
  }

  const steps: string[] = [
    `Phân tích trọng lực P = mg = ${formatPhysicsNumber(P)} N: thành phần trượt Px = mg·sin(${formatPhysicsNumber(angleDeg)}°) = ${formatPhysicsNumber(Px)} N, phản lực N = mg·cos(${formatPhysicsNumber(angleDeg)}°) = ${formatPhysicsNumber(N)} N.`,
    `Lực ma sát cực đại: F_ms,max = μN = ${formatPhysicsNumber(mu)}·${formatPhysicsNumber(N)} = ${formatPhysicsNumber(FmsMax)} N.`,
    `Trạng thái: ${motionLabel}. Hợp lực dọc dốc F_net = ${formatPhysicsNumber(Fnet)} N ⇒ gia tốc a = F_net/m = ${formatPhysicsNumber(accel)} m/s².`,
  ];

  const metrics: PhysicsResultMetric[] = [
    formatMetric('P', 'Trọng lực', P, 'N'),
    formatMetric('P_x', 'Thành phần trượt Px', Px, 'N'),
    formatMetric('N', 'Phản lực pháp tuyến', N, 'N'),
    formatMetric('F_{ms,\\max}', 'Ma sát cực đại', FmsMax, 'N'),
    formatMetric('F_{ms}', 'Ma sát thực tế', FmsActual, 'N'),
    formatMetric('a', isSliding ? `Gia tốc (${motionLabel})` : 'Gia tốc (Đứng yên)', accel, 'm/s^2'),
  ];

  const latexFormula = `P_x = mg\\sin\\theta,\\; N = mg\\cos\\theta,\\; F_{ms,\\max} = \\mu N,\\; a = \\frac{F_{\\text{net}}}{m}`;
  const latexSummary = `P_x = ${puExpr(Px, 'N')},\\; N = ${puExpr(N, 'N')},\\; F_{ms,\\max} = ${puExpr(FmsMax, 'N')},\\; a = ${puExpr(accel, 'm/s^2')}`;

  return {
    ok: true,
    domain: 'INCLINED_PLANE',
    title,
    conversions,
    metrics,
    steps,
    latexFormula,
    latexSummary,
    sympyScript: buildSymPyVerificationScript('INCLINED_PLANE', {
      mass: m,
      angleDeg,
      mu,
      appliedForce,
      g,
    }),
  };
}

// ==================== D. TORQUE & RIGID BODY ROTATION ====================

export interface TorqueForceEntry {
  r: number;
  rUnit?: string;
  F: number;
  FUnit?: string;
  angleDeg?: number;
  direction?: 'CCW' | 'CW';
  label?: string;
}

export interface TorqueInput {
  // Single-force convenience
  r?: number;
  rUnit?: string;
  F?: number;
  FUnit?: string;
  angleDeg?: number;
  direction?: 'CCW' | 'CW';
  // Multi-force support
  forces?: TorqueForceEntry[];
  // Optional rigid-body / equilibrium parameters
  rTarget?: number;
  rTargetUnit?: string;
  momentOfInertia?: number; // kg·m^2
  omega?: number;
  omegaUnit?: string;
}

export function solveTorqueAndRotation(input: TorqueInput): PhysicsSolverResult {
  const title = 'Momen xoắn & Cân bằng Vật rắn';
  const conversions: SIConversionStep[] = [];

  const entries: TorqueForceEntry[] =
    input.forces && input.forces.length > 0
      ? input.forces
      : input.r !== undefined && input.F !== undefined
        ? [
            {
              r: input.r,
              rUnit: input.rUnit,
              F: input.F,
              FUnit: input.FUnit,
              angleDeg: input.angleDeg ?? 90,
              direction: input.direction ?? 'CCW',
              label: 'τ₁',
            },
          ]
        : [];

  if (entries.length === 0) {
    return makeErrorResult('TORQUE', title, 'Cần nhập ít nhất 1 cặp cánh tay đòn r và lực F.');
  }

  let tauNet = 0;
  const termNotes: string[] = [];

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const lbl = e.label || `Lực ${i + 1}`;
    const rConv = convertInputToSI(`r${i + 1}`, e.r, e.rUnit, 'length', conversions);
    if (!rConv.ok) return makeErrorResult('TORQUE', title, rConv.error);
    const fConv = convertInputToSI(`F${i + 1}`, e.F, e.FUnit, 'force', conversions);
    if (!fConv.ok) return makeErrorResult('TORQUE', title, fConv.error);
    if (rConv.siValue < 0 || fConv.siValue < 0) {
      return makeErrorResult('TORQUE', title, `Cánh tay đòn r và độ lớn lực F của ${lbl} phải ≥ 0.`);
    }
    const angDeg = e.angleDeg ?? 90;
    const sign = e.direction === 'CW' ? -1 : 1;
    const tauI = sign * rConv.siValue * fConv.siValue * Math.sin((angDeg * Math.PI) / 180);
    tauNet += tauI;
    termNotes.push(`${lbl}: ${sign < 0 ? '-' : '+'}${formatPhysicsNumber(Math.abs(tauI))} N·m`);
  }

  tauNet = roundPhysics(tauNet, 8);
  const isEquilibrium = Math.abs(tauNet) < 1e-9;

  let rTargetSI: number | undefined;
  let fEq: number | undefined;
  if (input.rTarget !== undefined && input.rTarget > 0) {
    const rtConv = convertInputToSI('r_target', input.rTarget, input.rTargetUnit, 'length', conversions);
    if (!rtConv.ok) return makeErrorResult('TORQUE', title, rtConv.error);
    rTargetSI = rtConv.siValue;
    fEq = Math.abs(tauNet) / rTargetSI;
  }

  let alpha: number | undefined;
  let wRot: number | undefined;
  if (input.momentOfInertia !== undefined && input.momentOfInertia > 0) {
    alpha = tauNet / input.momentOfInertia;
    if (input.omega !== undefined) {
      const omConv = convertInputToSI('ω', input.omega, input.omegaUnit, 'angular_velocity', conversions);
      if (!omConv.ok) return makeErrorResult('TORQUE', title, omConv.error);
      wRot = 0.5 * input.momentOfInertia * omConv.siValue * omConv.siValue;
    }
  }

  const steps: string[] = [];
  if (conversions.length > 0) {
    steps.push(
      `Quy đổi SI: ${conversions.map((c) => `${c.original} = ${formatPhysicsNumber(c.siValue)} ${c.siUnit}`).join('; ')}.`
    );
  }
  steps.push(`Áp dụng τ = ±r·F·sinθ (ngược chiều kim đồng hồ dương): ${termNotes.join('; ')}.`);
  steps.push(
    `Tổng momen xoắn: ∑τ = ${formatPhysicsNumber(tauNet)} N·m${isEquilibrium ? ' (Vật rắn cân bằng quay!)' : tauNet > 0 ? ' (quay ngược chiều kim đồng hồ CCW).' : ' (quay cùng chiều kim đồng hồ CW).'}`
  );
  if (fEq !== undefined && rTargetSI !== undefined) {
    const opposeDir = tauNet > 0 ? 'CW' : 'CCW';
    steps.push(`Để cân bằng quay tại r = ${formatPhysicsNumber(rTargetSI)} m cần lực vuông góc F_eq = |∑τ|/r = ${formatPhysicsNumber(fEq)} N (chiều ${opposeDir}).`);
  }
  if (alpha !== undefined) {
    steps.push(`Gia tốc góc α = ∑τ/I = ${formatPhysicsNumber(alpha)} rad/s²${wRot !== undefined ? `; Động năng quay W_rot = ½Iω² = ${formatPhysicsNumber(wRot)} J.` : '.'}`);
  }

  const metrics: PhysicsResultMetric[] = [
    formatMetric('\\tau', entries.length > 1 ? 'Tổng momen ∑τ' : 'Momen xoắn τ', tauNet, 'N·m'),
  ];
  if (fEq !== undefined) {
    metrics.push(formatMetric('F_{\\text{eq}}', 'Lực cân bằng tại r₂', fEq, 'N'));
  }
  if (alpha !== undefined) {
    metrics.push(formatMetric('\\alpha', 'Gia tốc góc', alpha, 'rad/s^2'));
  }
  if (wRot !== undefined) {
    metrics.push(formatMetric('W_{\\text{rot}}', 'Động năng quay', wRot, 'J'));
  }

  const latexFormula = `\\tau = r F \\sin\\theta, \\quad \\sum \\tau = I\\alpha`;
  const latexSummary = [
    `${entries.length > 1 ? '\\sum\\tau' : '\\tau'} = ${puExpr(tauNet, 'N·m')}`,
    fEq !== undefined ? `F_{\\text{eq}} = ${puExpr(fEq, 'N')}` : '',
    alpha !== undefined ? `\\alpha = ${puExpr(alpha, 'rad/s^2')}` : '',
    wRot !== undefined ? `W_{\\text{rot}} = ${puExpr(wRot, 'J')}` : '',
  ]
    .filter(Boolean)
    .join(',\\quad ');

  return {
    ok: true,
    domain: 'TORQUE',
    title,
    conversions,
    metrics,
    steps: steps.slice(0, 5),
    latexFormula,
    latexSummary,
    sympyScript: buildSymPyVerificationScript('TORQUE', {
      tauNet,
      rTarget: rTargetSI ?? 0,
      momentOfInertia: input.momentOfInertia ?? 0,
    }),
  };
}

// ==================== E. WORK, POWER & MECHANICAL ENERGY ====================

export interface WorkEnergyInput {
  mass?: number;
  massUnit?: string;
  velocity?: number;
  velocityUnit?: string;
  height?: number;
  heightUnit?: string;
  targetHeight?: number;
  targetHeightUnit?: string;
  springK?: number; // N/m
  deltaX?: number;
  deltaXUnit?: string;
  force?: number;
  forceUnit?: string;
  distance?: number;
  distanceUnit?: string;
  angleDeg?: number;
  time?: number;
  timeUnit?: string;
  g?: number;
}

export function solveWorkEnergy(input: WorkEnergyInput): PhysicsSolverResult {
  const title = 'Công, Công suất & Cơ năng';
  const conversions: SIConversionStep[] = [];
  const g = input.g ?? PHYSICS_CONSTANTS.g;
  if (g <= 0) return makeErrorResult('WORK_ENERGY', title, 'Gia tốc trọng trường g phải > 0.');

  const optConv = (
    label: string,
    val: number | undefined,
    unit: string | undefined,
    dim: PhysicalDimension
  ): { ok: true; val?: number } | { ok: false; error: string } => {
    if (val === undefined || val === null || Number.isNaN(val)) return { ok: true, val: undefined };
    const r = convertInputToSI(label, val, unit, dim, conversions);
    if (!r.ok) return r;
    return { ok: true, val: r.siValue };
  };

  const rM = optConv('m', input.mass, input.massUnit, 'mass');
  if (!rM.ok) return makeErrorResult('WORK_ENERGY', title, rM.error);
  const rV = optConv('v', input.velocity, input.velocityUnit, 'velocity');
  if (!rV.ok) return makeErrorResult('WORK_ENERGY', title, rV.error);
  const rH = optConv('h', input.height, input.heightUnit, 'length');
  if (!rH.ok) return makeErrorResult('WORK_ENERGY', title, rH.error);
  const rH2 = optConv('h₂', input.targetHeight, input.targetHeightUnit, 'length');
  if (!rH2.ok) return makeErrorResult('WORK_ENERGY', title, rH2.error);
  const rDx = optConv('Δx', input.deltaX, input.deltaXUnit, 'length');
  if (!rDx.ok) return makeErrorResult('WORK_ENERGY', title, rDx.error);
  const rF = optConv('F', input.force, input.forceUnit, 'force');
  if (!rF.ok) return makeErrorResult('WORK_ENERGY', title, rF.error);
  const rS = optConv('s', input.distance, input.distanceUnit, 'length');
  if (!rS.ok) return makeErrorResult('WORK_ENERGY', title, rS.error);
  const rT = optConv('t', input.time, input.timeUnit, 'time');
  if (!rT.ok) return makeErrorResult('WORK_ENERGY', title, rT.error);

  const m = rM.val;
  const v = rV.val;
  const h = rH.val;
  const h2 = rH2.val;
  const k = input.springK;
  const dx = rDx.val;
  const F = rF.val;
  const s = rS.val;
  const t = rT.val;
  const angleDeg = input.angleDeg ?? 0;

  if (m !== undefined && m < 0) return makeErrorResult('WORK_ENERGY', title, 'Khối lượng m phải ≥ 0.');
  if (k !== undefined && k < 0) return makeErrorResult('WORK_ENERGY', title, 'Độ cứng lò xo k phải ≥ 0.');
  if (t !== undefined && t <= 0) return makeErrorResult('WORK_ENERGY', title, 'Thời gian t phải > 0.');

  const metrics: PhysicsResultMetric[] = [];
  const steps: string[] = [];
  const summaryTerms: string[] = [];

  if (conversions.length > 0) {
    steps.push(
      `Quy đổi SI: ${conversions.map((c) => `${c.original} = ${formatPhysicsNumber(c.siValue)} ${c.siUnit}`).join('; ')}.`
    );
  }

  let Wd: number | undefined;
  let Wt: number | undefined;
  let Wdh: number | undefined;

  if (m !== undefined && v !== undefined) {
    Wd = 0.5 * m * v * v;
    metrics.push(formatMetric('W_d', 'Động năng', Wd, 'J'));
    summaryTerms.push(`W_d = ${puExpr(Wd, 'J')}`);
    steps.push(`Động năng: W_d = ½mv² = 0.5·${formatPhysicsNumber(m)}·${formatPhysicsNumber(v)}² = ${formatPhysicsNumber(Wd)} J.`);
  }
  if (m !== undefined && h !== undefined) {
    Wt = m * g * h;
    metrics.push(formatMetric('W_t', 'Thế năng trọng trường', Wt, 'J'));
    summaryTerms.push(`W_t = ${puExpr(Wt, 'J')}`);
    steps.push(`Thế năng trọng trường (g = ${formatPhysicsNumber(g)} m/s²): W_t = mgh = ${formatPhysicsNumber(m)}·${formatPhysicsNumber(g)}·${formatPhysicsNumber(h)} = ${formatPhysicsNumber(Wt)} J.`);
  }
  if (k !== undefined && dx !== undefined) {
    Wdh = 0.5 * k * dx * dx;
    metrics.push(formatMetric('W_{dh}', 'Thế năng đàn hồi', Wdh, 'J'));
    summaryTerms.push(`W_{dh} = ${puExpr(Wdh, 'J')}`);
    steps.push(`Thế năng đàn hồi: W_dh = ½k(Δx)² = 0.5·${formatPhysicsNumber(k)}·${formatPhysicsNumber(dx)}² = ${formatPhysicsNumber(Wdh)} J.`);
  }

  const energyCount = [Wd, Wt, Wdh].filter((x) => x !== undefined).length;
  if (energyCount > 0) {
    const Wtotal = (Wd ?? 0) + (Wt ?? 0) + (Wdh ?? 0);
    if (energyCount > 1) {
      metrics.push(formatMetric('W', 'Tổng cơ năng', Wtotal, 'J'));
      summaryTerms.push(`W = ${puExpr(Wtotal, 'J')}`);
    }
    if (m !== undefined && h !== undefined) {
      const v0 = v ?? 0;
      const targetH = h2 ?? 0;
      const radicand = v0 * v0 + 2 * g * (h - targetH);
      if (radicand >= 0) {
        const vFinal = Math.sqrt(radicand);
        const vLabel = targetH === 0 ? 'Vận tốc chạm đất' : `Vận tốc tại h = ${formatPhysicsNumber(targetH)} m`;
        metrics.push(formatMetric('v_{\\text{cuối}}', vLabel, vFinal, 'm/s'));
        summaryTerms.push(`v_{\\text{cuối}} = ${puExpr(vFinal, 'm/s')}`);
        steps.push(`Bảo toàn cơ năng tại h₂ = ${formatPhysicsNumber(targetH)} m: v = √(v₀² + 2g(h - h₂)) = ${formatPhysicsNumber(vFinal)} m/s.`);
      }
      if (v !== undefined && v > 0) {
        const hMax = h + (v * v) / (2 * g);
        metrics.push(formatMetric('h_{\\max}', 'Độ cao cực đại', hMax, 'm'));
      }
    }
  }

  if (F !== undefined && s !== undefined) {
    const work = F * s * Math.cos((angleDeg * Math.PI) / 180);
    metrics.push(formatMetric('A', 'Công cơ học', work, 'J'));
    summaryTerms.push(`A = ${puExpr(work, 'J')}`);
    steps.push(`Công cơ học: A = F·s·cos(${formatPhysicsNumber(angleDeg)}°) = ${formatPhysicsNumber(work)} J.`);
    if (t !== undefined) {
      const power = work / t;
      metrics.push(formatMetric('P', 'Công suất trung bình', power, 'W'));
      summaryTerms.push(`P = ${puExpr(power, 'W')}`);
      steps.push(`Công suất: P = A/t = ${formatPhysicsNumber(work)} / ${formatPhysicsNumber(t)} = ${formatPhysicsNumber(power)} W.`);
    }
  } else if (F !== undefined && v !== undefined) {
    const power = F * v * Math.cos((angleDeg * Math.PI) / 180);
    metrics.push(formatMetric('P', 'Công suất tức thời', power, 'W'));
    summaryTerms.push(`P = ${puExpr(power, 'W')}`);
    steps.push(`Công suất tức thời: P = F·v·cos(${formatPhysicsNumber(angleDeg)}°) = ${formatPhysicsNumber(power)} W.`);
  }

  if (metrics.length === 0) {
    return makeErrorResult(
      'WORK_ENERGY',
      title,
      'Cần nhập đủ bộ dữ liệu (VD: m & v, m & h, k & Δx, hoặc F & s) để tính năng lượng / công.'
    );
  }

  const latexFormula = `W = \\frac{1}{2}mv^2 + mgh + \\frac{1}{2}k(\\Delta x)^2, \\quad A = Fs\\cos\\alpha, \\quad P = \\frac{A}{t}`;

  return {
    ok: true,
    domain: 'WORK_ENERGY',
    title,
    conversions,
    metrics,
    steps: steps.slice(0, 5),
    latexFormula,
    latexSummary: summaryTerms.slice(0, 4).join(',\\quad '),
    sympyScript: buildSymPyVerificationScript('WORK_ENERGY', {
      mass: m ?? 0,
      velocity: v ?? 0,
      height: h ?? 0,
      springK: k ?? 0,
      deltaX: dx ?? 0,
      g,
    }),
  };
}
