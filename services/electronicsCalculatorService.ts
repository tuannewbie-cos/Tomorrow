// services/electronicsCalculatorService.ts — Tomorrow v4.34 (Day 38 — Phase 3 STEM Lab)
// Pure TypeScript (< 2ms, 0-token, 0-eval, 0 external deps) Electronics & Circuit Calculation Engine.
// Supports SI engineering prefixes & RKM shorthand, E24 resistor matching, wattage safety derating (2x),
// Ohm's Law, Voltage Divider (forward + loaded + reverse design), RC/RLC Filter & Resonance,
// LED Current-Limiting Resistor, IEC 60062 Resistor Color Code (4/5-band encode & decode), and EIA Capacitor Code.

export type ElectronicsToolKind =
  | 'OHM_LAW'
  | 'VOLTAGE_DIVIDER'
  | 'RC_RLC_FILTER'
  | 'LED_RESISTOR'
  | 'RESISTOR_COLOR'
  | 'CAPACITOR_CODE';

export type ExpectedEngUnit = 'ohm' | 'V' | 'A' | 'W' | 'F' | 'H' | 'Hz';

export interface ElectronicsMetric {
  label: string;
  value: string;
  sub?: string;
  highlight?: boolean;
}

export interface ElectronicsVisualSpec {
  type: 'resistor_bands' | 'divider' | 'led' | 'filter_bode' | 'capacitor' | 'ohm';
  bands?: string[];
  caption?: string;
  fcHz?: number;
  f0Hz?: number;
  qFactor?: number;
  filterMode?: 'RC_LPF' | 'RC_HPF' | 'RLC_SERIES' | 'RLC_PARALLEL';
  params?: Record<string, string>;
}

export interface ElectronicsCalcResult {
  ok: boolean;
  kind: ElectronicsToolKind;
  title: string;
  subtitle?: string;
  metrics: ElectronicsMetric[];
  formulaLatex: string;
  summaryText: string;
  warnings?: string[];
  visual?: ElectronicsVisualSpec;
  /** Optional raw numeric values for programmatic inspection (stripped before storage). */
  raw?: Record<string, number | string | string[] | boolean>;
  error?: string;
}

// ============================================================================
// 1. SI ENGINEERING UNIT PARSER, FORMATTER, E24 SERIES & WATTAGE DERATING
// ============================================================================

const SI_PREFIX_MULT: Record<string, number> = {
  p: 1e-12,
  n: 1e-9,
  u: 1e-6,
  '\u00b5': 1e-6, // µ micro sign
  '\u03bc': 1e-6, // μ greek mu
  m: 1e-3,
  k: 1e3,
  K: 1e3,
  M: 1e6,
  G: 1e9,
};

const UNIT_TOKENS_REGEX = /^(?:ohms?|ohm|ôm|om|Ω|ω|r|R|v|V|volts?|a|A|amps?|w|W|watts?|f|F|farads?|h|H|henrys?|hz|Hz|HZ)?$/;

function roundClean(num: number, sigDigits = 10): number {
  if (!Number.isFinite(num)) return num;
  if (num === 0) return 0;
  return Number(num.toPrecision(sigDigits));
}

function formatNum(num: number, decimals = 2): string {
  if (!Number.isFinite(num)) return '0';
  if (Math.abs(num) < 1e-15) return '0';
  const fixed = num.toFixed(decimals);
  return fixed.replace(/\.?0+$/, '');
}

/**
 * Parse engineering value with case-sensitive SI prefixes and RKM electronic shorthand.
 * Examples: "4k7" -> 4700, "2R2" -> 2.2, "0R47" -> 0.47, "1M5" -> 1500000,
 * "100n" -> 1e-7, "4u7" -> 4.7e-6, "3V3" -> 3.3, "10mH" -> 0.01, "20mA" -> 0.02.
 */
export function parseEngValue(
  input: string | number | undefined | null,
  _expectedUnit?: ExpectedEngUnit
): number | null {
  if (input === undefined || input === null) return null;
  if (typeof input === 'number') {
    return Number.isFinite(input) ? input : null;
  }
  if (typeof input !== 'string') return null;

  const raw = input.trim();
  if (!raw || raw.length > 64) return null;

  // Reject NaN / Infinity text explicitly
  if (/^(?:[+-])?(?:nan|infinity|inf)$/i.test(raw)) return null;

  // Normalize decimal comma (when single comma acts as decimal, e.g. "4,7k" or "0,5A")
  let s = raw.replace(/\s+/g, '');
  if (/^[+-]?\d+,\d+(?:[a-zA-ZµμΩωôm]+)?$/i.test(s)) {
    s = s.replace(',', '.');
  }

  // Case 1: Pure number (including scientific notation like 1e-7, 2.5e3)
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s)) {
    const val = Number(s);
    return Number.isFinite(val) ? val : null;
  }

  // Case 2: RKM / inline unit-as-decimal notation:
  // Examples: 4k7, 4K7, 1M5, 4u7, 4µ7, 2n2, 3p3, 2R2, 0R47, 3V3, 1m5, 2G4
  // Optional trailing unit like 4k7Ω, 4u7F, 2n2F, 10m5H
  const rkmMatch = s.match(
    /^([+-]?\d+)([pnuµμmkKMG]|[rRvVaAwWfFhH])(\d+)(ohms?|ohm|ôm|om|Ω|ω|f|F|h|H|hz|Hz|v|V|a|A|w|W)?$/
  );
  if (rkmMatch) {
    const intPart = rkmMatch[1];
    const mid = rkmMatch[2];
    const fracPart = rkmMatch[3];
    const trailUnit = rkmMatch[4] || '';
    const baseNum = Number(`${intPart}.${fracPart}`);
    if (!Number.isFinite(baseNum)) return null;

    // If middle char is a bare base unit (R, r, V, v, A, a, W, w, F, f, H, h)
    if (mid in SI_PREFIX_MULT) {
      // e.g., 4k7, 1M5, 4u7, 2n2, 3p3, 1m5
      if (trailUnit && !UNIT_TOKENS_REGEX.test(trailUnit)) return null;
      return roundClean(baseNum * SI_PREFIX_MULT[mid]);
    }
    if (/^[rRvVaAwWfFhH]$/.test(mid)) {
      // e.g., 2R2, 0R47, 3V3, 1A5
      if (trailUnit) return null; // avoid nonsense like "3V3Hz"
      return roundClean(baseNum);
    }
  }

  // Case 3: Standard number + optional SI prefix + optional unit
  // Examples: "100nF", "100n", "10mH", "20mA", "4.7kΩ", "240ohm", "240ôm", "1.5MHz", "12V", "0.5A"
  const stdMatch = s.match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)([a-zA-ZµμΩωô]+)$/);
  if (stdMatch) {
    const numVal = Number(stdMatch[1]);
    const suffix = stdMatch[2];
    if (!Number.isFinite(numVal)) return null;

    // Direct unit without prefix (check exact unit strings first so "m" isn't confused with unit,
    // and "F", "H", "Hz", "V", "A", "W", "R", "ohm", "ôm", "Ω" parse directly)
    if (
      /^(?:ohms?|ohm|ôm|om|Ω|ω|R|r|V|v|volts?|A|a|amps?|W|w|watts?|F|f|farads?|H|h|henrys?|Hz|hz|HZ)$/.test(
        suffix
      )
    ) {
      return roundClean(numVal);
    }

    // Prefix + optional unit (case-sensitive first char!)
    const prefixChar = suffix[0];
    const restUnit = suffix.slice(1);
    if (prefixChar in SI_PREFIX_MULT) {
      if (restUnit === '' || UNIT_TOKENS_REGEX.test(restUnit)) {
        return roundClean(numVal * SI_PREFIX_MULT[prefixChar]);
      }
    }
  }

  return null;
}

/**
 * Formats a numeric value using the best SI engineering prefix so mantissa is in [1, 1000).
 * Example: formatEngValue(4700, 'Ω') -> "4.7 kΩ"
 */
export function formatEngValue(value: number, baseUnit: string, decimals = 2): string {
  if (!Number.isFinite(value)) return `0${baseUnit ? ` ${baseUnit}` : ''}`;
  if (value === 0) return `0${baseUnit ? ` ${baseUnit}` : ''}`;

  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);

  const prefixes: Array<{ exp: number; sym: string }> = [
    { exp: -12, sym: 'p' },
    { exp: -9, sym: 'n' },
    { exp: -6, sym: 'µ' },
    { exp: -3, sym: 'm' },
    { exp: 0, sym: '' },
    { exp: 3, sym: 'k' },
    { exp: 6, sym: 'M' },
    { exp: 9, sym: 'G' },
  ];

  // Handle extreme values outside [1e-12, 1e12)
  if (abs < 1e-13 || abs >= 1e12) {
    return `${sign}${abs.toExponential(decimals)}${baseUnit ? ` ${baseUnit}` : ''}`;
  }

  let chosen = prefixes[4]; // default ''
  for (let i = prefixes.length - 1; i >= 0; i--) {
    const scale = Math.pow(10, prefixes[i].exp);
    if (abs >= scale * (1 - 1e-9)) {
      chosen = prefixes[i];
      break;
    }
    if (i === 0) {
      chosen = prefixes[0];
    }
  }

  const scaled = abs / Math.pow(10, chosen.exp);
  // If rounding pushes 999.999 to 1000, step up one prefix if possible
  const roundedCheck = Number(scaled.toFixed(decimals));
  const idx = prefixes.indexOf(chosen);
  if (roundedCheck >= 1000 && idx < prefixes.length - 1) {
    const next = prefixes[idx + 1];
    const nextScaled = abs / Math.pow(10, next.exp);
    const unitPart = `${next.sym}${baseUnit}`;
    return `${sign}${formatNum(nextScaled, decimals)}${unitPart ? ` ${unitPart}` : ''}`;
  }

  const unitPart = `${chosen.sym}${baseUnit}`;
  return `${sign}${formatNum(scaled, decimals)}${unitPart ? ` ${unitPart}` : ''}`;
}

export const E24_BASE_VALUES: readonly number[] = [
  1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0,
  2.2, 2.4, 2.7, 3.0, 3.3, 3.6, 3.9, 4.3,
  4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1,
];

export interface E24MatchResult {
  nearest: number;
  nextHigher: number;
  errorPct: number;
}

export function findNearestE24(ohms: number): E24MatchResult {
  if (!Number.isFinite(ohms) || ohms <= 0) {
    return { nearest: 0, nextHigher: 0, errorPct: 0 };
  }

  const baseDecade = Math.floor(Math.log10(ohms));
  let nearest = ohms;
  let minDiff = Infinity;
  let nextHigher = Infinity;

  for (let dec = baseDecade - 1; dec <= baseDecade + 1; dec++) {
    const mult = Math.pow(10, dec);
    for (const base of E24_BASE_VALUES) {
      const cand = roundClean(base * mult, 6);
      const diff = Math.abs(cand - ohms);
      if (diff < minDiff) {
        minDiff = diff;
        nearest = cand;
      }
      if (cand >= ohms * (1 - 1e-9) && cand < nextHigher) {
        nextHigher = cand;
      }
    }
  }

  if (!Number.isFinite(nextHigher)) {
    nextHigher = nearest;
  }

  const errorPct = Number((((nearest - ohms) / ohms) * 100).toFixed(2));
  return { nearest, nextHigher, errorPct };
}

export interface ResistorWattageRecommendation {
  recommended: string;
  safetyNote?: string;
}

export function recommendResistorWattage(powerW: number): ResistorWattageRecommendation {
  if (!Number.isFinite(powerW) || powerW <= 0) {
    return { recommended: '1/8W' };
  }
  // Minimum 2x safety factor
  if (powerW <= 0.0625) {
    return { recommended: '1/8W' };
  }
  if (powerW <= 0.125) {
    return { recommended: '1/4W' };
  }
  if (powerW <= 0.25) {
    return {
      recommended: '1/2W',
      safetyNote: 'Nên dùng điện trở 1/2W (hệ số an toàn ≥ 2×) để tránh nóng linh kiện.',
    };
  }
  if (powerW <= 0.5) {
    return {
      recommended: '1W',
      safetyNote: 'Công suất tỏa nhiệt đáng kể: dùng điện trở 1W (≥ 2× công suất thực).',
    };
  }
  if (powerW <= 1.0) {
    return {
      recommended: '2W',
      safetyNote: 'Công suất cao: dùng điện trở công suất 2W và chừa khoảng thoáng tản nhiệt.',
    };
  }
  if (powerW <= 2.5) {
    return {
      recommended: '5W',
      safetyNote: 'Công suất rất lớn: dùng điện trở sứ 5W và kiểm tra nhiệt độ bề mặt.',
    };
  }
  return {
    recommended: '≥ 10W (Điện trở sứ / tản nhiệt)',
    safetyNote: `Công suất tỏa nhiệt ${formatEngValue(powerW, 'W')} vượt mức điện trở thường: bắt buộc dùng điện trở sứ công suất lớn hoặc gắn tản nhiệt.`,
  };
}

// ============================================================================
// 2. SOLVER 1: OHM'S LAW & POWER
// ============================================================================

export interface OhmLawInput {
  V?: number | string;
  I?: number | string;
  R?: number | string;
  P?: number | string;
}

export function solveOhmLaw(input: OhmLawInput): ElectronicsCalcResult {
  const parsedV = parseEngValue(input.V, 'V');
  const parsedI = parseEngValue(input.I, 'A');
  const parsedR = parseEngValue(input.R, 'ohm');
  const parsedP = parseEngValue(input.P, 'W');

  const entries: Array<{ key: 'V' | 'I' | 'R' | 'P'; val: number }> = [];
  const rawList: Array<{ key: 'V' | 'I' | 'R' | 'P'; val: number | null; provided: boolean }> = [
    { key: 'V', val: parsedV, provided: input.V !== undefined && input.V !== '' },
    { key: 'I', val: parsedI, provided: input.I !== undefined && input.I !== '' },
    { key: 'R', val: parsedR, provided: input.R !== undefined && input.R !== '' },
    { key: 'P', val: parsedP, provided: input.P !== undefined && input.P !== '' },
  ];

  for (const item of rawList) {
    if (item.provided) {
      if (item.val === null || !Number.isFinite(item.val) || item.val <= 0) {
        return {
          ok: false,
          kind: 'OHM_LAW',
          title: 'Định luật Ohm & Công suất',
          metrics: [],
          formulaLatex: 'V = I \\cdot R,\\quad P = V \\cdot I',
          summaryText: `Giá trị ${item.key} phải là số dương hợp lệ (> 0).`,
          error: `Giá trị ${item.key} không hợp lệ hoặc ≤ 0.`,
        };
      }
      entries.push({ key: item.key, val: item.val });
    }
  }

  if (entries.length < 2) {
    return {
      ok: false,
      kind: 'OHM_LAW',
      title: 'Định luật Ohm & Công suất',
      metrics: [],
      formulaLatex: 'V = I \\cdot R,\\quad P = V \\cdot I',
      summaryText: 'Cần cung cấp ít nhất 2 trong 4 đại lượng dương (V, I, R, P).',
      error: 'Thiếu dữ kiện: cần ít nhất 2 đại lượng dương trong {V, I, R, P}.',
    };
  }

  const warnings: string[] = [];
  const primaryA = entries[0];
  const primaryB = entries[1];
  const pairMap: Partial<Record<'V' | 'I' | 'R' | 'P', number>> = {
    [primaryA.key]: primaryA.val,
    [primaryB.key]: primaryB.val,
  };

  let V = 0;
  let I = 0;
  let R = 0;
  let P = 0;
  let formulaLatex = '';

  if (pairMap.V !== undefined && pairMap.I !== undefined) {
    V = pairMap.V;
    I = pairMap.I;
    R = V / I;
    P = V * I;
    formulaLatex = 'R = \\frac{V}{I},\\quad P = V \\cdot I';
  } else if (pairMap.V !== undefined && pairMap.R !== undefined) {
    V = pairMap.V;
    R = pairMap.R;
    I = V / R;
    P = (V * V) / R;
    formulaLatex = 'I = \\frac{V}{R},\\quad P = \\frac{V^2}{R}';
  } else if (pairMap.V !== undefined && pairMap.P !== undefined) {
    V = pairMap.V;
    P = pairMap.P;
    I = P / V;
    R = (V * V) / P;
    formulaLatex = 'I = \\frac{P}{V},\\quad R = \\frac{V^2}{P}';
  } else if (pairMap.I !== undefined && pairMap.R !== undefined) {
    I = pairMap.I;
    R = pairMap.R;
    V = I * R;
    P = I * I * R;
    formulaLatex = 'V = I \\cdot R,\\quad P = I^2 \\cdot R';
  } else if (pairMap.I !== undefined && pairMap.P !== undefined) {
    I = pairMap.I;
    P = pairMap.P;
    V = P / I;
    R = P / (I * I);
    formulaLatex = 'V = \\frac{P}{I},\\quad R = \\frac{P}{I^2}';
  } else if (pairMap.R !== undefined && pairMap.P !== undefined) {
    R = pairMap.R;
    P = pairMap.P;
    V = Math.sqrt(P * R);
    I = Math.sqrt(P / R);
    formulaLatex = 'V = \\sqrt{P \\cdot R},\\quad I = \\sqrt{\\frac{P}{R}}';
  }

  // Check if > 2 inputs were passed and contradict each other
  if (entries.length > 2) {
    const computed: Record<'V' | 'I' | 'R' | 'P', number> = { V, I, R, P };
    const mismatches: string[] = [];
    for (let idx = 2; idx < entries.length; idx++) {
      const extra = entries[idx];
      const expected = computed[extra.key];
      if (Math.abs(extra.val - expected) / Math.max(expected, 1e-12) > 0.02) {
        mismatches.push(extra.key);
      }
    }
    if (mismatches.length > 0) {
      warnings.push(
        `Phát hiện thông số dư mâu thuẫn (${mismatches.join(', ')}): ưu tiên cặp đầu (${primaryA.key}, ${primaryB.key}), vui lòng kiểm tra lại dữ kiện.`
      );
    }
  }

  const e24 = findNearestE24(R);
  const wattRec = recommendResistorWattage(P);
  if (wattRec.safetyNote) warnings.push(wattRec.safetyNote);

  const vStr = formatEngValue(V, 'V');
  const iStr = formatEngValue(I, 'A');
  const rStr = formatEngValue(R, 'Ω');
  const pStr = formatEngValue(P, 'W');

  return {
    ok: true,
    kind: 'OHM_LAW',
    title: 'Định luật Ohm & Công suất',
    subtitle: `Từ ${primaryA.key} và ${primaryB.key}`,
    metrics: [
      { label: 'Điện áp (V)', value: vStr, highlight: primaryA.key !== 'V' && primaryB.key !== 'V' },
      { label: 'Dòng điện (I)', value: iStr, highlight: primaryA.key !== 'I' && primaryB.key !== 'I' },
      {
        label: 'Điện trở (R)',
        value: rStr,
        sub: `E24 gần nhất: ${formatEngValue(e24.nearest, 'Ω')} (${e24.errorPct >= 0 ? '+' : ''}${e24.errorPct}%)`,
        highlight: primaryA.key !== 'R' && primaryB.key !== 'R',
      },
      {
        label: 'Công suất (P)',
        value: pStr,
        sub: `Gợi ý trở ≥ ${wattRec.recommended}`,
        highlight: primaryA.key !== 'P' && primaryB.key !== 'P',
      },
    ],
    formulaLatex,
    summaryText: `V = ${vStr}, I = ${iStr}, R = ${rStr} (E24: ${formatEngValue(e24.nearest, 'Ω')}), P = ${pStr} (khuyên dùng trở ${wattRec.recommended}).`,
    warnings: warnings.length > 0 ? warnings : undefined,
    visual: {
      type: 'ohm',
      caption: 'Mạch điện trở thuần cơ bản',
      params: { V: vStr, I: iStr, R: rStr, P: pStr },
    },
    raw: {
      V: roundClean(V, 8),
      I: roundClean(I, 8),
      R: roundClean(R, 8),
      P: roundClean(P, 8),
      e24Nearest: e24.nearest,
      recommendedWatt: wattRec.recommended,
    },
  };
}

// ============================================================================
// 3. SOLVER 2: VOLTAGE DIVIDER (FORWARD + LOADED + REVERSE DESIGN)
// ============================================================================

export interface VoltageDividerInput {
  Vin: number | string;
  R1?: number | string;
  R2?: number | string;
  Vout?: number | string;
  Rload?: number | string;
}

export function solveVoltageDivider(input: VoltageDividerInput): ElectronicsCalcResult {
  const Vin = parseEngValue(input.Vin, 'V');
  const R1 = parseEngValue(input.R1, 'ohm');
  const R2 = parseEngValue(input.R2, 'ohm');
  const VoutTarget = parseEngValue(input.Vout, 'V');
  const Rload = parseEngValue(input.Rload, 'ohm');

  if (Vin === null || Vin <= 0) {
    return {
      ok: false,
      kind: 'VOLTAGE_DIVIDER',
      title: 'Mạch Phân Áp Điện Trở',
      metrics: [],
      formulaLatex: 'V_{\\text{out}} = V_{\\text{in}} \\cdot \\frac{R_2}{R_1 + R_2}',
      summaryText: 'Điện áp nguồn Vin phải là số dương (> 0).',
      error: 'Vin không hợp lệ hoặc ≤ 0.',
    };
  }

  const warnings: string[] = [];

  // Mode A: Forward mode (Vin, R1, R2)
  if (R1 !== null && R2 !== null) {
    if (R1 <= 0 || R2 <= 0) {
      return {
        ok: false,
        kind: 'VOLTAGE_DIVIDER',
        title: 'Mạch Phân Áp Điện Trở',
        metrics: [],
        formulaLatex: 'V_{\\text{out}} = V_{\\text{in}} \\cdot \\frac{R_2}{R_1 + R_2}',
        summaryText: 'Giá trị R1 và R2 phải lớn hơn 0.',
        error: 'R1 hoặc R2 ≤ 0.',
      };
    }

    const ratio = R2 / (R1 + R2);
    const voutNoLoad = Vin * ratio;
    const iNoLoad = Vin / (R1 + R2);
    const p1 = iNoLoad * iNoLoad * R1;
    const p2 = iNoLoad * iNoLoad * R2;

    let voutLoaded = voutNoLoad;
    let r2Eff = R2;
    let dropPct = 0;
    const hasLoad = Rload !== null && Rload > 0;

    if (hasLoad && Rload !== null) {
      r2Eff = (R2 * Rload) / (R2 + Rload);
      voutLoaded = (Vin * r2Eff) / (R1 + r2Eff);
      dropPct = ((voutNoLoad - voutLoaded) / voutNoLoad) * 100;
      if (dropPct > 5) {
        warnings.push(
          `Tải ${formatEngValue(Rload, 'Ω')} kéo sụt áp ${formatNum(dropPct, 1)}% (còn ${formatEngValue(voutLoaded, 'V')}): nên thêm Op-Amp buffer hoặc chọn Rload ≥ 10·R2.`
        );
      }
    }

    const maxP = Math.max(p1, p2);
    const wattRec = recommendResistorWattage(maxP);
    if (wattRec.safetyNote) warnings.push(wattRec.safetyNote);

    const metrics: ElectronicsMetric[] = [
      {
        label: hasLoad ? 'Vout (Không tải)' : 'Điện áp ra (Vout)',
        value: formatEngValue(voutNoLoad, 'V'),
        sub: `Hệ số chia k = ${formatNum(ratio, 4)} (${formatNum(ratio * 100, 1)}%)`,
        highlight: !hasLoad,
      },
      ...(hasLoad
        ? [
            {
              label: 'Vout (Có tải)',
              value: formatEngValue(voutLoaded, 'V'),
              sub: `Sụt áp −${formatNum(dropPct, 2)}% (R2‖RL = ${formatEngValue(r2Eff, 'Ω')})`,
              highlight: true,
            },
          ]
        : []),
      {
        label: 'Dòng không tải (I)',
        value: formatEngValue(iNoLoad, 'A'),
        sub: `Tổng trở R1+R2 = ${formatEngValue(R1 + R2, 'Ω')}`,
      },
      {
        label: 'Công suất P1 / P2',
        value: `${formatEngValue(p1, 'W')} / ${formatEngValue(p2, 'W')}`,
        sub: `Khuyên dùng trở ≥ ${wattRec.recommended}`,
      },
    ];

    const formulaLatex = hasLoad
      ? 'V_{\\text{out,load}} = V_{\\text{in}} \\cdot \\frac{R_2 \\parallel R_L}{R_1 + (R_2 \\parallel R_L)}'
      : 'V_{\\text{out}} = V_{\\text{in}} \\cdot \\frac{R_2}{R_1 + R_2}';

    return {
      ok: true,
      kind: 'VOLTAGE_DIVIDER',
      title: 'Mạch Phân Áp Điện Trở',
      subtitle: hasLoad ? 'Chế độ tính xuôi (có tải R_load)' : 'Chế độ tính xuôi (không tải)',
      metrics,
      formulaLatex,
      summaryText: hasLoad
        ? `Vin = ${formatEngValue(Vin, 'V')}, R1 = ${formatEngValue(R1, 'Ω')}, R2 = ${formatEngValue(R2, 'Ω')} → Vout không tải = ${formatEngValue(voutNoLoad, 'V')}, có tải ${formatEngValue(Rload!, 'Ω')} còn ${formatEngValue(voutLoaded, 'V')} (sụt ${formatNum(dropPct, 2)}%).`
        : `Vin = ${formatEngValue(Vin, 'V')}, R1 = ${formatEngValue(R1, 'Ω')}, R2 = ${formatEngValue(R2, 'Ω')} → Vout = ${formatEngValue(voutNoLoad, 'V')} (k = ${formatNum(ratio, 3)}, I = ${formatEngValue(iNoLoad, 'A')}).`,
      warnings: warnings.length > 0 ? warnings : undefined,
      visual: {
        type: 'divider',
        caption: 'Sơ đồ chia áp R1 – R2',
        params: {
          Vin: formatEngValue(Vin, 'V'),
          R1: formatEngValue(R1, 'Ω'),
          R2: formatEngValue(R2, 'Ω'),
          Vout: formatEngValue(hasLoad ? voutLoaded : voutNoLoad, 'V'),
          ...(hasLoad && Rload ? { RL: formatEngValue(Rload, 'Ω') } : {}),
        },
      },
      raw: {
        Vin: roundClean(Vin, 8),
        R1: roundClean(R1, 8),
        R2: roundClean(R2, 8),
        Vout: roundClean(voutNoLoad, 8),
        VoutLoaded: roundClean(voutLoaded, 8),
        dropPct: Number(dropPct.toFixed(3)),
        ratio: Number(ratio.toFixed(6)),
        I: roundClean(iNoLoad, 8),
        P1: roundClean(p1, 8),
        P2: roundClean(p2, 8),
      },
    };
  }

  // Mode B: Reverse / Design mode (Vin, Vout, and one of R1 or R2)
  if (VoutTarget !== null && (R1 !== null || R2 !== null)) {
    if (VoutTarget <= 0 || VoutTarget >= Vin) {
      return {
        ok: false,
        kind: 'VOLTAGE_DIVIDER',
        title: 'Thiết kế Mạch Phân Áp',
        metrics: [],
        formulaLatex: '0 < V_{\\text{out}} < V_{\\text{in}}',
        summaryText: `Mạch phân áp thụ động chỉ giảm áp được trong khoảng 0 < Vout < Vin (${formatEngValue(Vin, 'V')}).`,
        error: `Vout (${formatEngValue(VoutTarget, 'V')}) phải thỏa 0 < Vout < Vin (${formatEngValue(Vin, 'V')}).`,
      };
    }

    const solvingFor = R1 !== null ? 'R2' : 'R1';
    const knownR = (R1 !== null ? R1 : R2)!;
    if (knownR <= 0) {
      return {
        ok: false,
        kind: 'VOLTAGE_DIVIDER',
        title: 'Thiết kế Mạch Phân Áp',
        metrics: [],
        formulaLatex: 'R_2 = R_1 \\cdot \\frac{V_{\\text{out}}}{V_{\\text{in}} - V_{\\text{out}}}',
        summaryText: 'Điện trở đã biết phải lớn hơn 0.',
        error: 'Điện trở đã biết ≤ 0.',
      };
    }

    const solvedExact =
      solvingFor === 'R2'
        ? (knownR * VoutTarget) / (Vin - VoutTarget)
        : (knownR * (Vin - VoutTarget)) / VoutTarget;

    const e24 = findNearestE24(solvedExact);
    const finalR1 = solvingFor === 'R2' ? knownR : e24.nearest;
    const finalR2 = solvingFor === 'R2' ? e24.nearest : knownR;
    const voutActual = (Vin * finalR2) / (finalR1 + finalR2);
    const voutErrPct = ((voutActual - VoutTarget) / VoutTarget) * 100;
    const iActual = Vin / (finalR1 + finalR2);
    const maxP = Math.max(iActual * iActual * finalR1, iActual * iActual * finalR2);
    const wattRec = recommendResistorWattage(maxP);
    if (wattRec.safetyNote) warnings.push(wattRec.safetyNote);

    const formulaLatex =
      solvingFor === 'R2'
        ? 'R_2 = R_1 \\cdot \\frac{V_{\\text{out}}}{V_{\\text{in}} - V_{\\text{out}}}'
        : 'R_1 = R_2 \\cdot \\frac{V_{\\text{in}} - V_{\\text{out}}}{V_{\\text{out}}}';

    return {
      ok: true,
      kind: 'VOLTAGE_DIVIDER',
      title: `Thiết kế Phân Áp (Tìm ${solvingFor})`,
      subtitle: `${formatEngValue(Vin, 'V')} → ${formatEngValue(VoutTarget, 'V')}`,
      metrics: [
        {
          label: `${solvingFor} lý thuyết`,
          value: formatEngValue(solvedExact, 'Ω'),
          highlight: true,
        },
        {
          label: `${solvingFor} chuẩn E24`,
          value: formatEngValue(e24.nearest, 'Ω'),
          sub: `Sai số trở ${e24.errorPct >= 0 ? '+' : ''}${e24.errorPct}%`,
          highlight: true,
        },
        {
          label: 'Vout thực tế (E24)',
          value: formatEngValue(voutActual, 'V'),
          sub: `Sai số áp ${voutErrPct >= 0 ? '+' : ''}${formatNum(voutErrPct, 2)}%`,
        },
        {
          label: 'Dòng tĩnh / Công suất',
          value: formatEngValue(iActual, 'A'),
          sub: `P_max = ${formatEngValue(maxP, 'W')} • Trở ≥ ${wattRec.recommended}`,
        },
      ],
      formulaLatex,
      summaryText: `Để chia ${formatEngValue(Vin, 'V')} xuống ${formatEngValue(VoutTarget, 'V')}, cần ${solvingFor} = ${formatEngValue(solvedExact, 'Ω')} → chọn E24 ${formatEngValue(e24.nearest, 'Ω')} (Vout thực tế ${formatEngValue(voutActual, 'V')}, sai số ${voutErrPct >= 0 ? '+' : ''}${formatNum(voutErrPct, 2)}%).`,
      warnings: warnings.length > 0 ? warnings : undefined,
      visual: {
        type: 'divider',
        caption: `Thiết kế tìm ${solvingFor}`,
        params: {
          Vin: formatEngValue(Vin, 'V'),
          R1: formatEngValue(finalR1, 'Ω'),
          R2: formatEngValue(finalR2, 'Ω'),
          Vout: formatEngValue(voutActual, 'V'),
        },
      },
      raw: {
        Vin: roundClean(Vin, 8),
        R1: roundClean(finalR1, 8),
        R2: roundClean(finalR2, 8),
        solvedExact: roundClean(solvedExact, 8),
        e24Nearest: e24.nearest,
        VoutActual: roundClean(voutActual, 8),
        voutErrPct: Number(voutErrPct.toFixed(3)),
      },
    };
  }

  return {
    ok: false,
    kind: 'VOLTAGE_DIVIDER',
    title: 'Mạch Phân Áp Điện Trở',
    metrics: [],
    formulaLatex: 'V_{\\text{out}} = V_{\\text{in}} \\cdot \\frac{R_2}{R_1 + R_2}',
    summaryText: 'Cần nhập (Vin, R1, R2) hoặc (Vin, Vout và 1 trong R1/R2).',
    error: 'Thiếu dữ kiện mạch phân áp.',
  };
}

// ============================================================================
// 4. SOLVER 3: RC FILTER & RLC RESONANCE
// ============================================================================

export type FilterMode = 'RC_LPF' | 'RC_HPF' | 'RLC_SERIES' | 'RLC_PARALLEL';

export interface FilterResonanceInput {
  mode: FilterMode;
  R?: number | string;
  L?: number | string;
  C?: number | string;
  testFreqHz?: number | string;
}

export function solveFilterAndResonance(input: FilterResonanceInput): ElectronicsCalcResult {
  const mode = input.mode;
  const R = parseEngValue(input.R, 'ohm');
  const L = parseEngValue(input.L, 'H');
  const C = parseEngValue(input.C, 'F');
  const testFreqHz = parseEngValue(input.testFreqHz, 'Hz');

  // RC Low-Pass / High-Pass Filter
  if (mode === 'RC_LPF' || mode === 'RC_HPF') {
    if (R === null || R <= 0 || C === null || C <= 0) {
      return {
        ok: false,
        kind: 'RC_RLC_FILTER',
        title: mode === 'RC_LPF' ? 'Mạch Lọc Thông Thấp RC' : 'Mạch Lọc Thông Cao RC',
        metrics: [],
        formulaLatex: 'f_c = \\frac{1}{2\\pi R C},\\quad \\tau = R \\cdot C',
        summaryText: 'Cần R > 0 và C > 0 để tính mạch lọc RC.',
        error: 'Thiếu hoặc sai giá trị R, C (> 0).',
      };
    }

    const tau = R * C;
    const fc = 1 / (2 * Math.PI * tau);
    const omegaC = 2 * Math.PI * fc;
    const isLpf = mode === 'RC_LPF';

    const metrics: ElectronicsMetric[] = [
      {
        label: 'Tần số cắt (−3 dB)',
        value: formatEngValue(fc, 'Hz'),
        sub: `ωc = ${formatEngValue(omegaC, 'rad/s')}`,
        highlight: true,
      },
      {
        label: 'Hằng số thời gian (τ)',
        value: formatEngValue(tau, 's'),
        sub: `5τ ≈ ${formatEngValue(5 * tau, 's')} (99.3%)`,
      },
      {
        label: 'Độ dốc suy giảm',
        value: isLpf ? '−20 dB/dec' : '+20 dB/dec (dải chắn)',
        sub: 'Bộ lọc bậc 1 thụ động',
      },
    ];

    let gainMag: number | undefined;
    let gainDb: number | undefined;
    let phaseDeg: number | undefined;

    if (testFreqHz !== null && testFreqHz > 0) {
      const ratio = testFreqHz / fc;
      gainMag = isLpf
        ? 1 / Math.sqrt(1 + ratio * ratio)
        : ratio / Math.sqrt(1 + ratio * ratio);
      gainDb = 20 * Math.log10(Math.max(gainMag, 1e-12));
      phaseDeg = isLpf
        ? (-Math.atan(ratio) * 180) / Math.PI
        : 90 - (Math.atan(ratio) * 180) / Math.PI;

      metrics.push({
        label: `Tại f = ${formatEngValue(testFreqHz, 'Hz')}`,
        value: `${formatNum(gainDb, 2)} dB`,
        sub: `|H(f)| = ${formatNum(gainMag, 4)} • φ = ${phaseDeg >= 0 ? '+' : ''}${formatNum(phaseDeg, 1)}°`,
        highlight: true,
      });
    }

    const formulaLatex = isLpf
      ? 'f_c = \\frac{1}{2\\pi R C},\\quad |H(f)| = \\frac{1}{\\sqrt{1 + (f/f_c)^2}}'
      : 'f_c = \\frac{1}{2\\pi R C},\\quad |H(f)| = \\frac{f/f_c}{\\sqrt{1 + (f/f_c)^2}}';

    return {
      ok: true,
      kind: 'RC_RLC_FILTER',
      title: isLpf ? 'Mạch Lọc Thông Thấp RC (LPF)' : 'Mạch Lọc Thông Cao RC (HPF)',
      subtitle: `R = ${formatEngValue(R, 'Ω')} • C = ${formatEngValue(C, 'F')}`,
      metrics,
      formulaLatex,
      summaryText:
        `Mạch lọc ${isLpf ? 'thông thấp' : 'thông cao'} RC (R = ${formatEngValue(R, 'Ω')}, C = ${formatEngValue(C, 'F')}) có tần số cắt fc = ${formatEngValue(fc, 'Hz')}, τ = ${formatEngValue(tau, 's')}` +
        (gainDb !== undefined && phaseDeg !== undefined && testFreqHz !== null
          ? `; tại ${formatEngValue(testFreqHz, 'Hz')}: ${formatNum(gainDb, 2)} dB, pha ${formatNum(phaseDeg, 1)}°.`
          : '.'),
      visual: {
        type: 'filter_bode',
        filterMode: mode,
        fcHz: roundClean(fc, 6),
        caption: `${isLpf ? 'RC Low-Pass' : 'RC High-Pass'} • fc = ${formatEngValue(fc, 'Hz')}`,
        params: {
          R: formatEngValue(R, 'Ω'),
          C: formatEngValue(C, 'F'),
          fc: formatEngValue(fc, 'Hz'),
          tau: formatEngValue(tau, 's'),
        },
      },
      raw: {
        fc: roundClean(fc, 8),
        tau: roundClean(tau, 10),
        omegaC: roundClean(omegaC, 8),
        ...(gainMag !== undefined ? { gainMag: roundClean(gainMag, 6) } : {}),
        ...(gainDb !== undefined ? { gainDb: roundClean(gainDb, 4) } : {}),
        ...(phaseDeg !== undefined ? { phaseDeg: roundClean(phaseDeg, 4) } : {}),
      },
    };
  }

  // RLC Series / Parallel Resonance
  if (L === null || L <= 0 || C === null || C <= 0) {
    return {
      ok: false,
      kind: 'RC_RLC_FILTER',
      title: 'Cộng Hưởng Mạch RLC',
      metrics: [],
      formulaLatex: 'f_0 = \\frac{1}{2\\pi\\sqrt{LC}}',
      summaryText: 'Cần L > 0 và C > 0 để tính cộng hưởng RLC.',
      error: 'Thiếu hoặc sai giá trị L, C (> 0).',
    };
  }

  const f0 = 1 / (2 * Math.PI * Math.sqrt(L * C));
  const omega0 = 2 * Math.PI * f0;
  const x0 = Math.sqrt(L / C);
  const isSeries = mode === 'RLC_SERIES';

  const metrics: ElectronicsMetric[] = [
    {
      label: 'Tần số cộng hưởng (f₀)',
      value: formatEngValue(f0, 'Hz'),
      sub: `ω₀ = ${formatEngValue(omega0, 'rad/s')}`,
      highlight: true,
    },
    {
      label: 'Trở kháng đặc tính (X_L = X_C)',
      value: formatEngValue(x0, 'Ω'),
      sub: 'Tại điểm cộng hưởng f₀',
    },
  ];

  let Q: number | undefined;
  let BW: number | undefined;
  let zeta: number | undefined;
  let dampingLabel = '';

  if (R !== null && R > 0) {
    Q = isSeries ? (1 / R) * Math.sqrt(L / C) : R * Math.sqrt(C / L);
    BW = f0 / Q;
    zeta = 1 / (2 * Q);
    if (Math.abs(zeta - 1) < 0.02) {
      dampingLabel = 'Tắt dần tới hạn';
    } else if (zeta < 1) {
      dampingLabel = 'Dao động tắt dần (Underdamped)';
    } else {
      dampingLabel = 'Quá tắt dần (Overdamped)';
    }

    metrics.push(
      {
        label: 'Hệ số phẩm chất (Q)',
        value: formatNum(Q, 3),
        sub: `Băng thông BW = ${formatEngValue(BW, 'Hz')}`,
        highlight: true,
      },
      {
        label: 'Hệ số tắt dần (ζ)',
        value: formatNum(zeta, 3),
        sub: dampingLabel,
      }
    );
  }

  const formulaLatex = isSeries
    ? 'f_0 = \\frac{1}{2\\pi\\sqrt{LC}},\\quad Q = \\frac{1}{R}\\sqrt{\\frac{L}{C}},\\quad BW = \\frac{f_0}{Q}'
    : 'f_0 = \\frac{1}{2\\pi\\sqrt{LC}},\\quad Q = R\\sqrt{\\frac{C}{L}},\\quad BW = \\frac{f_0}{Q}';

  return {
    ok: true,
    kind: 'RC_RLC_FILTER',
    title: isSeries ? 'Cộng Hưởng RLC Nối Tiếp' : 'Cộng Hưởng RLC Song Song',
    subtitle: `L = ${formatEngValue(L, 'H')} • C = ${formatEngValue(C, 'F')}${R && R > 0 ? ` • R = ${formatEngValue(R, 'Ω')}` : ''}`,
    metrics,
    formulaLatex,
    summaryText:
      `Mạch RLC ${isSeries ? 'nối tiếp' : 'song song'} có tần số cộng hưởng f₀ = ${formatEngValue(f0, 'Hz')}, XL = XC = ${formatEngValue(x0, 'Ω')}` +
      (Q !== undefined && BW !== undefined && zeta !== undefined
        ? `, Q = ${formatNum(Q, 2)}, BW = ${formatEngValue(BW, 'Hz')}, ζ = ${formatNum(zeta, 3)} (${dampingLabel}).`
        : '.'),
    visual: {
      type: 'filter_bode',
      filterMode: mode,
      f0Hz: roundClean(f0, 6),
      qFactor: Q !== undefined ? roundClean(Q, 4) : 2.5,
      caption: `${isSeries ? 'RLC Series' : 'RLC Parallel'} • f₀ = ${formatEngValue(f0, 'Hz')}`,
      params: {
        L: formatEngValue(L, 'H'),
        C: formatEngValue(C, 'F'),
        f0: formatEngValue(f0, 'Hz'),
        ...(Q !== undefined ? { Q: formatNum(Q, 2) } : {}),
      },
    },
    raw: {
      f0: roundClean(f0, 8),
      omega0: roundClean(omega0, 8),
      X0: roundClean(x0, 8),
      ...(Q !== undefined ? { Q: roundClean(Q, 6) } : {}),
      ...(BW !== undefined ? { BW: roundClean(BW, 8) } : {}),
      ...(zeta !== undefined ? { zeta: roundClean(zeta, 6) } : {}),
    },
  };
}

// ============================================================================
// 5. SOLVER 4: LED CURRENT-LIMITING RESISTOR
// ============================================================================

export const LED_VF_PRESETS: Record<string, { label: string; vf: number }> = {
  red: { label: 'LED Đỏ', vf: 2.0 },
  orange: { label: 'LED Cam', vf: 2.1 },
  yellow: { label: 'LED Vàng', vf: 2.1 },
  green: { label: 'LED Xanh lá', vf: 2.2 },
  blue: { label: 'LED Xanh dương', vf: 3.2 },
  white: { label: 'LED Trắng', vf: 3.2 },
  ir: { label: 'LED Hồng ngoại (IR)', vf: 1.2 },
  uv: { label: 'LED Tím (UV)', vf: 3.4 },
};

function resolveLedColorKey(raw?: string): string | undefined {
  if (!raw) return undefined;
  const f = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
  if (/^(red|do)$/.test(f)) return 'red';
  if (/^(orange|cam)$/.test(f)) return 'orange';
  if (/^(yellow|vang)$/.test(f)) return 'yellow';
  if (/^(green|xanh\s*la|luc)$/.test(f)) return 'green';
  if (/^(blue|xanh\s*duong|lam|xanh\s*nuoc\s*bien)$/.test(f)) return 'blue';
  if (/^(white|trang)$/.test(f)) return 'white';
  if (/^(ir|hong\s*ngoai)$/.test(f)) return 'ir';
  if (/^(uv|tim|violet)$/.test(f)) return 'uv';
  return undefined;
}

export interface LedResistorInput {
  Vs: number | string;
  Vf?: number | string;
  ledColor?: string;
  If?: number | string;
  seriesCount?: number;
  parallelBranches?: number;
}

export function solveLedResistor(input: LedResistorInput): ElectronicsCalcResult {
  const Vs = parseEngValue(input.Vs, 'V');
  const colorKey = resolveLedColorKey(input.ledColor);
  const preset = colorKey ? LED_VF_PRESETS[colorKey] : undefined;
  const parsedVf = parseEngValue(input.Vf, 'V');
  const Vf = parsedVf !== null ? parsedVf : preset ? preset.vf : 2.0;
  const parsedIf = parseEngValue(input.If, 'A');
  const If = parsedIf !== null ? parsedIf : 0.02; // default 20 mA
  const seriesCount = Math.max(1, Math.floor(Number(input.seriesCount ?? 1)));
  const parallelBranches = Math.max(1, Math.floor(Number(input.parallelBranches ?? 1)));

  if (Vs === null || Vs <= 0) {
    return {
      ok: false,
      kind: 'LED_RESISTOR',
      title: 'Điện Trở Hạn Dòng LED',
      metrics: [],
      formulaLatex: 'R = \\frac{V_s - n \\cdot V_f}{I_f}',
      summaryText: 'Điện áp nguồn Vs phải lớn hơn 0.',
      error: 'Vs không hợp lệ hoặc ≤ 0.',
    };
  }
  if (Vf <= 0 || If <= 0) {
    return {
      ok: false,
      kind: 'LED_RESISTOR',
      title: 'Điện Trở Hạn Dòng LED',
      metrics: [],
      formulaLatex: 'R = \\frac{V_s - n \\cdot V_f}{I_f}',
      summaryText: 'Điện áp thuận Vf và dòng LED If phải lớn hơn 0.',
      error: 'Vf hoặc If ≤ 0.',
    };
  }

  const totalVf = seriesCount * Vf;
  if (Vs <= totalVf) {
    return {
      ok: false,
      kind: 'LED_RESISTOR',
      title: 'Điện Trở Hạn Dòng LED',
      metrics: [],
      formulaLatex: 'V_s > n \\cdot V_f',
      summaryText: `Điện áp nguồn Vs (${formatEngValue(Vs, 'V')}) không đủ lớn hơn tổng áp thuận LED (${seriesCount} × ${formatNum(Vf, 2)}V = ${formatNum(totalVf, 2)}V) để LED dẫn dòng.`,
      error: `Điện áp nguồn Vs (${formatEngValue(Vs, 'V')}) ≤ tổng Vf (${formatNum(totalVf, 2)} V): LED không thể sáng.`,
    };
  }

  const totalIf = If * parallelBranches;
  const vDropR = Vs - totalVf;
  const rExact = vDropR / totalIf;
  const e24 = findNearestE24(rExact);
  const rSafeE24 = e24.nextHigher; // >= rExact to keep LED current safe
  const iActualTotal = vDropR / rSafeE24;
  const iActualPerBranch = iActualTotal / parallelBranches;
  const pR = vDropR * iActualTotal;
  const pLed = totalVf * iActualTotal;
  const efficiencyPct = (pLed / (pR + pLed)) * 100;
  const wattRec = recommendResistorWattage(pR);

  const warnings: string[] = [];
  if (parallelBranches > 1) {
    warnings.push(
      'Nên dùng điện trở hạn dòng riêng cho từng nhánh LED song song để tránh lệch dòng nhiệt (thermal runaway).'
    );
  }
  if (wattRec.safetyNote) warnings.push(wattRec.safetyNote);
  if (efficiencyPct < 45) {
    warnings.push(
      `Hiệu suất thấp (${formatNum(efficiencyPct, 1)}%): hơn nửa năng lượng tỏa nhiệt trên điện trở, cân nhắc mắc thêm LED nối tiếp hoặc hạ nguồn Vs.`
    );
  }

  const ledDesc = preset ? `${preset.label} (${formatNum(Vf, 1)}V)` : `Vf = ${formatNum(Vf, 2)}V`;
  const topoDesc =
    seriesCount > 1 || parallelBranches > 1
      ? `${seriesCount} nối tiếp × ${parallelBranches} nhánh`
      : '1 LED đơn';

  return {
    ok: true,
    kind: 'LED_RESISTOR',
    title: 'Điện Trở Hạn Dòng LED',
    subtitle: `Vs = ${formatEngValue(Vs, 'V')} • ${ledDesc} • ${topoDesc}`,
    metrics: [
      {
        label: 'R lý thuyết',
        value: formatEngValue(rExact, 'Ω'),
        sub: `Sụt áp trên R: ${formatEngValue(vDropR, 'V')}`,
      },
      {
        label: 'R chuẩn E24 an toàn',
        value: formatEngValue(rSafeE24, 'Ω'),
        sub: `Dòng thực tế: ${formatEngValue(iActualPerBranch, 'A')}/nhánh`,
        highlight: true,
      },
      {
        label: 'Công suất tỏa trên R',
        value: formatEngValue(pR, 'W'),
        sub: `Khuyên dùng trở ≥ ${wattRec.recommended}`,
        highlight: pR > 0.25,
      },
      {
        label: 'Công suất LED & Hiệu suất',
        value: formatEngValue(pLed, 'W'),
        sub: `Hiệu suất η = ${formatNum(efficiencyPct, 1)}%`,
      },
    ],
    formulaLatex:
      parallelBranches > 1
        ? 'R = \\frac{V_s - n \\cdot V_f}{m \\cdot I_f},\\quad P_R = (V_s - n \\cdot V_f) \\cdot I_{\\text{thực}}'
        : 'R = \\frac{V_s - n \\cdot V_f}{I_f},\\quad P_R = (V_s - n \\cdot V_f) \\cdot I_{\\text{thực}}',
    summaryText: `Nguồn ${formatEngValue(Vs, 'V')} cho ${topoDesc} (${ledDesc}, If = ${formatEngValue(If, 'A')}): R lý thuyết = ${formatEngValue(rExact, 'Ω')} → chọn E24 ${formatEngValue(rSafeE24, 'Ω')} (dòng thực ${formatEngValue(iActualPerBranch, 'A')}, P_R = ${formatEngValue(pR, 'W')}, khuyên dùng trở ${wattRec.recommended}).`,
    warnings: warnings.length > 0 ? warnings : undefined,
    visual: {
      type: 'led',
      caption: `Mạch LED hạn dòng (${topoDesc})`,
      params: {
        Vs: formatEngValue(Vs, 'V'),
        R: formatEngValue(rSafeE24, 'Ω'),
        Vf: `${formatNum(totalVf, 2)} V`,
        If: formatEngValue(iActualPerBranch, 'A'),
      },
    },
    raw: {
      Vs: roundClean(Vs, 8),
      Vf: roundClean(Vf, 8),
      totalVf: roundClean(totalVf, 8),
      If: roundClean(If, 8),
      rExact: roundClean(rExact, 8),
      e24Safe: rSafeE24,
      iActual: roundClean(iActualTotal, 8),
      pR: roundClean(pR, 8),
      pLed: roundClean(pLed, 8),
      efficiencyPct: Number(efficiencyPct.toFixed(2)),
      recommendedWatt: wattRec.recommended,
    },
  };
}

// ============================================================================
// 6. SOLVER 5: IEC 60062 RESISTOR COLOR CODE (4-BAND & 5-BAND DECODE/ENCODE)
// ============================================================================

export type ResistorColorId =
  | 'black'
  | 'brown'
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'blue'
  | 'violet'
  | 'gray'
  | 'white'
  | 'gold'
  | 'silver'
  | 'none';

export interface ResistorColorDef {
  id: ResistorColorId;
  viName: string;
  digit?: number;
  multiplier?: number;
  tolerancePct?: number;
  hex: string;
}

export const RESISTOR_COLOR_TABLE: Record<ResistorColorId, ResistorColorDef> = {
  black: { id: 'black', viName: 'Đen', digit: 0, multiplier: 1, hex: '#18181B' },
  brown: { id: 'brown', viName: 'Nâu', digit: 1, multiplier: 1e1, tolerancePct: 1, hex: '#7C3F1D' },
  red: { id: 'red', viName: 'Đỏ', digit: 2, multiplier: 1e2, tolerancePct: 2, hex: '#DC2626' },
  orange: { id: 'orange', viName: 'Cam', digit: 3, multiplier: 1e3, hex: '#EA580C' },
  yellow: { id: 'yellow', viName: 'Vàng', digit: 4, multiplier: 1e4, hex: '#EAB308' },
  green: { id: 'green', viName: 'Xanh lá', digit: 5, multiplier: 1e5, tolerancePct: 0.5, hex: '#16A34A' },
  blue: { id: 'blue', viName: 'Xanh dương', digit: 6, multiplier: 1e6, tolerancePct: 0.25, hex: '#2563EB' },
  violet: { id: 'violet', viName: 'Tím', digit: 7, multiplier: 1e7, tolerancePct: 0.1, hex: '#7C3AED' },
  gray: { id: 'gray', viName: 'Xám', digit: 8, multiplier: 1e8, tolerancePct: 0.05, hex: '#6B7280' },
  white: { id: 'white', viName: 'Trắng', digit: 9, multiplier: 1e9, hex: '#F4F4F5' },
  gold: { id: 'gold', viName: 'Vàng kim', multiplier: 0.1, tolerancePct: 5, hex: '#CA8A04' },
  silver: { id: 'silver', viName: 'Bạc', multiplier: 0.01, tolerancePct: 10, hex: '#9CA3AF' },
  none: { id: 'none', viName: 'Không màu', tolerancePct: 20, hex: '#D4D4D8' },
};

const DIGIT_TO_COLOR: ResistorColorId[] = [
  'black',
  'brown',
  'red',
  'orange',
  'yellow',
  'green',
  'blue',
  'violet',
  'gray',
  'white',
];

const EXP_TO_MULT_COLOR: Record<number, ResistorColorId> = {
  [-2]: 'silver',
  [-1]: 'gold',
  0: 'black',
  1: 'brown',
  2: 'red',
  3: 'orange',
  4: 'yellow',
  5: 'green',
  6: 'blue',
  7: 'violet',
  8: 'gray',
  9: 'white',
};

const TOL_TO_COLOR: Array<{ tol: number; id: ResistorColorId }> = [
  { tol: 0.05, id: 'gray' },
  { tol: 0.1, id: 'violet' },
  { tol: 0.25, id: 'blue' },
  { tol: 0.5, id: 'green' },
  { tol: 1, id: 'brown' },
  { tol: 2, id: 'red' },
  { tol: 5, id: 'gold' },
  { tol: 10, id: 'silver' },
  { tol: 20, id: 'none' },
];

export function normalizeResistorColorToken(raw: string): ResistorColorId | null {
  if (!raw || typeof raw !== 'string') return null;
  const f = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[-_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!f) return null;
  if (/^(?:vang\s*kim|nhu\s*vang|gold|gld)$/.test(f)) return 'gold';
  if (/^(?:bac|nhu\s*bac|silver|slv)$/.test(f)) return 'silver';
  if (/^(?:khong\s*mau|none|no\s*band)$/.test(f)) return 'none';
  if (/^(?:den|black|blk)$/.test(f)) return 'black';
  if (/^(?:nau|brown|brn)$/.test(f)) return 'brown';
  if (/^(?:do|red)$/.test(f)) return 'red';
  if (/^(?:cam|orange|org)$/.test(f)) return 'orange';
  if (/^(?:vang|yellow|yel)$/.test(f)) return 'yellow';
  if (/^(?:xanh\s*la|xanh\s*luc|luc|green|grn)$/.test(f)) return 'green';
  if (/^(?:xanh\s*duong|xanh\s*lam|xanh\s*nuoc\s*bien|lam|blue|blu)$/.test(f)) return 'blue';
  if (/^(?:tim|violet|purple|vio)$/.test(f)) return 'violet';
  if (/^(?:xam|ghi|gray|grey|gry)$/.test(f)) return 'gray';
  if (/^(?:trang|white|wht)$/.test(f)) return 'white';
  return null;
}

export function decodeResistorColorCode(bands: string[]): ElectronicsCalcResult {
  if (!Array.isArray(bands) || bands.length < 3 || bands.length > 5) {
    return {
      ok: false,
      kind: 'RESISTOR_COLOR',
      title: 'Giải Mã Vạch Màu Điện Trở',
      metrics: [],
      formulaLatex: 'R = (10 d_1 + d_2) \\times 10^m \\pm \\Delta\\%',
      summaryText: 'Cần cung cấp 4 vạch màu (hoặc 5 vạch màu chuẩn IEC 60062).',
      error: 'Số vạch màu phải là 3, 4 hoặc 5.',
    };
  }

  const normalized: ResistorColorId[] = [];
  for (const b of bands) {
    const id = normalizeResistorColorToken(b);
    if (!id) {
      return {
        ok: false,
        kind: 'RESISTOR_COLOR',
        title: 'Giải Mã Vạch Màu Điện Trở',
        metrics: [],
        formulaLatex: 'R = (10 d_1 + d_2) \\times 10^m',
        summaryText: `Không nhận diện được màu vạch "${b}".`,
        error: `Màu không hợp lệ: "${b}".`,
      };
    }
    normalized.push(id);
  }

  const is5Band = normalized.length === 5;
  const d1Def = RESISTOR_COLOR_TABLE[normalized[0]];
  const d2Def = RESISTOR_COLOR_TABLE[normalized[1]];
  const d3Def = is5Band ? RESISTOR_COLOR_TABLE[normalized[2]] : undefined;
  const multDef = RESISTOR_COLOR_TABLE[is5Band ? normalized[3] : normalized[2]];
  const tolDef =
    normalized.length === 3
      ? RESISTOR_COLOR_TABLE.none
      : RESISTOR_COLOR_TABLE[is5Band ? normalized[4] : normalized[3]];

  if (
    d1Def.digit === undefined ||
    d2Def.digit === undefined ||
    (is5Band && d3Def?.digit === undefined)
  ) {
    return {
      ok: false,
      kind: 'RESISTOR_COLOR',
      title: 'Giải Mã Vạch Màu Điện Trở',
      metrics: [],
      formulaLatex: 'R = d_1 d_2 \\times 10^m',
      summaryText: 'Các vạch chữ số đầu phải thuộc nhóm 10 màu chữ số (Đen → Trắng).',
      error: 'Vạch chữ số chứa màu không hợp lệ (VD: Vàng kim/Bạc không đứng ở vị trí chữ số).',
    };
  }

  if (multDef.multiplier === undefined) {
    return {
      ok: false,
      kind: 'RESISTOR_COLOR',
      title: 'Giải Mã Vạch Màu Điện Trở',
      metrics: [],
      formulaLatex: 'R = d_1 d_2 \\times 10^m',
      summaryText: 'Vạch hệ số nhân không hợp lệ.',
      error: 'Vạch hệ số nhân không hợp lệ.',
    };
  }

  const tolPct = tolDef.tolerancePct ?? 20;
  const sigVal = is5Band
    ? d1Def.digit * 100 + d2Def.digit * 10 + (d3Def?.digit ?? 0)
    : d1Def.digit * 10 + d2Def.digit;
  const ohms = roundClean(sigVal * multDef.multiplier, 8);
  const minOhms = roundClean(ohms * (1 - tolPct / 100), 8);
  const maxOhms = roundClean(ohms * (1 + tolPct / 100), 8);

  const viNames = normalized.map((c) => RESISTOR_COLOR_TABLE[c].viName).join(' – ');
  const multExp = Math.round(Math.log10(multDef.multiplier));
  const formulaLatex = `R = ${sigVal} \\times 10^{${multExp}} = ${formatEngValue(ohms, '\\Omega')} \\;(\\pm ${tolPct}\\%)`;

  return {
    ok: true,
    kind: 'RESISTOR_COLOR',
    title: `Giải Mã Điện Trở ${is5Band ? '5 Vạch' : '4 Vạch'}`,
    subtitle: viNames,
    metrics: [
      {
        label: 'Giá trị danh định',
        value: formatEngValue(ohms, 'Ω'),
        sub: `${formatNum(ohms, 2)} Ω`,
        highlight: true,
      },
      {
        label: 'Dung sai',
        value: `±${tolPct}%`,
        sub: `Vạch dung sai: ${tolDef.viName}`,
      },
      {
        label: 'Dải giá trị hợp lệ',
        value: `${formatEngValue(minOhms, 'Ω')} – ${formatEngValue(maxOhms, 'Ω')}`,
        sub: 'Min → Max theo dung sai',
      },
    ],
    formulaLatex,
    summaryText: `Điện trở ${is5Band ? '5' : '4'} vạch (${viNames}) có giá trị ${formatEngValue(ohms, 'Ω')} ±${tolPct}% (dải ${formatEngValue(minOhms, 'Ω')} – ${formatEngValue(maxOhms, 'Ω')}).`,
    visual: {
      type: 'resistor_bands',
      bands: normalized,
      caption: `${formatEngValue(ohms, 'Ω')} ±${tolPct}%`,
    },
    raw: {
      ohms,
      tolerancePct: tolPct,
      minOhms,
      maxOhms,
      bands: normalized,
      bandCount: is5Band ? 5 : 4,
    },
  };
}

export function encodeResistorColorCode(
  ohmsInput: number | string,
  tolerancePct?: number,
  bandCount: 4 | 5 = 4
): ElectronicsCalcResult {
  const ohms = parseEngValue(ohmsInput, 'ohm');
  if (ohms === null || ohms <= 0 || ohms > 999e9) {
    return {
      ok: false,
      kind: 'RESISTOR_COLOR',
      title: 'Tra Vạch Màu Điện Trở',
      metrics: [],
      formulaLatex: 'R = d_1 d_2 \\times 10^m',
      summaryText: 'Giá trị điện trở cần nằm trong khoảng dương hợp lệ (0.1 Ω – 999 GΩ).',
      error: 'Giá trị điện trở không hợp lệ.',
    };
  }

  const tol = tolerancePct ?? (bandCount === 5 ? 1 : 5);
  const tolMatch =
    TOL_TO_COLOR.reduce((best, cur) =>
      Math.abs(cur.tol - tol) < Math.abs(best.tol - tol) ? cur : best
    ) || TOL_TO_COLOR[6];

  const sigDigits = bandCount === 5 ? 3 : 2;
  const expBase = Math.floor(Math.log10(ohms));
  let multExp = expBase - (sigDigits - 1);
  let mantissa = Math.round(ohms / Math.pow(10, multExp));

  const maxMantissa = bandCount === 5 ? 999 : 99;
  const minMantissa = bandCount === 5 ? 100 : 10;
  if (mantissa > maxMantissa) {
    mantissa = Math.round(mantissa / 10);
    multExp += 1;
  } else if (mantissa < minMantissa && multExp > -2) {
    mantissa = Math.round(mantissa * 10);
    multExp -= 1;
  }

  if (multExp < -2 || multExp > 9) {
    return {
      ok: false,
      kind: 'RESISTOR_COLOR',
      title: 'Tra Vạch Màu Điện Trở',
      metrics: [],
      formulaLatex: 'R = d_1 d_2 \\times 10^m',
      summaryText: `Giá trị ${formatEngValue(ohms, 'Ω')} vượt ngoài dải hệ số nhân chuẩn IEC 60062 (10⁻² → 10⁹).`,
      error: 'Ngoài dải hệ số nhân chuẩn IEC 60062.',
    };
  }

  const digitsStr = String(mantissa).padStart(sigDigits, '0');
  const bandIds: ResistorColorId[] = [];
  for (let i = 0; i < sigDigits; i++) {
    bandIds.push(DIGIT_TO_COLOR[Number(digitsStr[i])]);
  }
  const multColor = EXP_TO_MULT_COLOR[multExp];
  bandIds.push(multColor);
  bandIds.push(tolMatch.id);

  const encodedOhms = roundClean(mantissa * Math.pow(10, multExp), 8);
  const viNames = bandIds.map((c) => RESISTOR_COLOR_TABLE[c].viName).join(' – ');
  const warnings: string[] = [];
  const encodeErr = Math.abs(encodedOhms - ohms) / ohms;
  if (encodeErr > 0.005) {
    warnings.push(
      `Loại ${bandCount} vạch làm tròn gần nhất thành ${formatEngValue(encodedOhms, 'Ω')} (sai lệch ${formatNum(encodeErr * 100, 2)}%).`
    );
  }

  return {
    ok: true,
    kind: 'RESISTOR_COLOR',
    title: `Vạch Màu Điện Trở ${bandCount} Vạch`,
    subtitle: `${formatEngValue(encodedOhms, 'Ω')} ±${tolMatch.tol}%`,
    metrics: [
      {
        label: 'Dải màu (Tiếng Việt)',
        value: viNames,
        sub: bandIds.join(' · '),
        highlight: true,
      },
      {
        label: 'Giá trị chuẩn',
        value: formatEngValue(encodedOhms, 'Ω'),
        sub: `Dung sai ±${tolMatch.tol}% (${RESISTOR_COLOR_TABLE[tolMatch.id].viName})`,
      },
      {
        label: 'Hệ số nhân',
        value: `× 10^${multExp}`,
        sub: `Vạch ${bandCount - 1}: ${RESISTOR_COLOR_TABLE[multColor].viName}`,
      },
    ],
    formulaLatex: `${formatEngValue(encodedOhms, '\\Omega')} = ${mantissa} \\times 10^{${multExp}}\\;(\\pm ${tolMatch.tol}\\%)`,
    summaryText: `Điện trở ${formatEngValue(encodedOhms, 'Ω')} (±${tolMatch.tol}%, ${bandCount} vạch) có dải màu: ${viNames}.`,
    warnings: warnings.length > 0 ? warnings : undefined,
    visual: {
      type: 'resistor_bands',
      bands: bandIds,
      caption: `${formatEngValue(encodedOhms, 'Ω')} ±${tolMatch.tol}%`,
    },
    raw: {
      ohms: encodedOhms,
      tolerancePct: tolMatch.tol,
      bands: bandIds,
      bandCount,
    },
  };
}

// ============================================================================
// 7. SOLVER 6: EIA CAPACITOR CODE DECODER
// ============================================================================

const CAP_VOLTAGE_PREFIXES: Record<string, string> = {
  '1C': '16V',
  '1E': '25V',
  '1H': '50V',
  '1J': '63V',
  '2A': '100V',
  '2D': '200V',
  '2E': '250V',
  '2G': '400V',
  '2J': '630V',
  '3A': '1kV',
};

const CAP_TOLERANCE_SUFFIXES: Record<string, string> = {
  B: '±0.1 pF',
  C: '±0.25 pF',
  D: '±0.5 pF',
  F: '±1%',
  G: '±2%',
  J: '±5%',
  K: '±10%',
  M: '±20%',
  Z: '+80% / −20%',
};

export function decodeCapacitorCode(codeRaw: string): ElectronicsCalcResult {
  if (!codeRaw || typeof codeRaw !== 'string') {
    return {
      ok: false,
      kind: 'CAPACITOR_CODE',
      title: 'Giải Mã Mã Tụ Điện (EIA)',
      metrics: [],
      formulaLatex: 'C = (10X + Y) \\times 10^N\\;\\text{pF}',
      summaryText: 'Vui lòng nhập mã tụ hợp lệ (VD: 104, 104K, 2A473J, 4R7).',
      error: 'Mã tụ rỗng.',
    };
  }

  let s = codeRaw.trim().toUpperCase().replace(/[\s\-_]+/g, '');
  if (!s || s.length > 16) {
    return {
      ok: false,
      kind: 'CAPACITOR_CODE',
      title: 'Giải Mã Mã Tụ Điện (EIA)',
      metrics: [],
      formulaLatex: 'C = (10X + Y) \\times 10^N\\;\\text{pF}',
      summaryText: `Mã tụ "${codeRaw}" không hợp lệ.`,
      error: 'Mã tụ vượt độ dài hoặc rỗng.',
    };
  }

  let voltageCode: string | undefined;
  let voltageLabel: string | undefined;
  let toleranceCode: string | undefined;
  let toleranceLabel: string | undefined;

  // Detect optional EIA voltage prefix (e.g., 2A473J -> prefix "2A", core "473J")
  if (s.length >= 5) {
    const maybePrefix = s.slice(0, 2);
    if (maybePrefix in CAP_VOLTAGE_PREFIXES) {
      voltageCode = maybePrefix;
      voltageLabel = CAP_VOLTAGE_PREFIXES[maybePrefix];
      s = s.slice(2);
    }
  }

  // Detect optional tolerance suffix
  const lastChar = s[s.length - 1];
  if (s.length >= 3 && lastChar in CAP_TOLERANCE_SUFFIXES) {
    toleranceCode = lastChar;
    toleranceLabel = CAP_TOLERANCE_SUFFIXES[lastChar];
    s = s.slice(0, -1);
  }

  let pF: number | null = null;
  let formulaLatex = '';

  // Format A: R decimal pF (e.g., 4R7 -> 4.7 pF, 0R5 -> 0.5 pF, R47 -> 0.47 pF)
  const rMatch = s.match(/^(\d*)R(\d+)$/);
  if (rMatch) {
    const intPart = rMatch[1] || '0';
    const fracPart = rMatch[2];
    pF = Number(`${intPart}.${fracPart}`);
    formulaLatex = `C = ${pF}\\;\\text{pF}`;
  } else if (/^\d{3}$/.test(s)) {
    // Format B: 3-digit EIA XYN
    const xy = Number(s.slice(0, 2));
    const n = Number(s[2]);
    if (n <= 7) {
      pF = roundClean(xy * Math.pow(10, n), 10);
      formulaLatex = `C = ${xy} \\times 10^{${n}}\\;\\text{pF} = ${formatEngValue(pF * 1e-12, 'F')}`;
    } else if (n === 8) {
      pF = roundClean(xy * 0.01, 10);
      formulaLatex = `C = ${xy} \\times 0.01\\;\\text{pF} = ${formatNum(pF, 4)}\\;\\text{pF}`;
    } else if (n === 9) {
      pF = roundClean(xy * 0.1, 10);
      formulaLatex = `C = ${xy} \\times 0.1\\;\\text{pF} = ${formatNum(pF, 3)}\\;\\text{pF}`;
    }
  } else if (/^\d{1,2}$/.test(s)) {
    // Format C: 1-2 digit direct pF (e.g., 22 -> 22 pF)
    pF = Number(s);
    formulaLatex = `C = ${pF}\\;\\text{pF}`;
  }

  if (pF === null || !Number.isFinite(pF) || pF <= 0) {
    return {
      ok: false,
      kind: 'CAPACITOR_CODE',
      title: 'Giải Mã Mã Tụ Điện (EIA)',
      metrics: [],
      formulaLatex: 'C = (10X + Y) \\times 10^N\\;\\text{pF}',
      summaryText: `Không thể giải mã mã tụ "${codeRaw}". Ví dụ hợp lệ: 104, 104K, 2A473J, 4R7.`,
      error: `Mã tụ không hợp lệ: "${codeRaw}".`,
    };
  }

  const nF = roundClean(pF / 1e3, 10);
  const uF = roundClean(pF / 1e6, 10);
  const farads = pF * 1e-12;
  const bestLabel = formatEngValue(farads, 'F');

  const formatCapUnit = (val: number, unit: string): string => {
    if (val >= 1e6 || (val > 0 && val < 1e-5)) {
      return `${val.toExponential(2)} ${unit}`;
    }
    return `${formatNum(val, val < 1 ? 6 : 2)} ${unit}`;
  };

  const metrics: ElectronicsMetric[] = [
    {
      label: 'Giá trị chuẩn',
      value: bestLabel,
      sub: [
        toleranceLabel ? `Dung sai ${toleranceLabel}` : 'Không ghi dung sai',
        voltageLabel ? `Điện áp ${voltageLabel}` : undefined,
      ]
        .filter(Boolean)
        .join(' • '),
      highlight: true,
    },
    { label: 'Picofarad (pF)', value: formatCapUnit(pF, 'pF') },
    { label: 'Nanofarad (nF)', value: formatCapUnit(nF, 'nF') },
    { label: 'Microfarad (µF)', value: formatCapUnit(uF, 'µF') },
  ];

  const cleanCode = codeRaw.trim().toUpperCase();
  const detailParts = [bestLabel];
  if (toleranceLabel) detailParts.push(toleranceLabel);
  if (voltageLabel) detailParts.push(voltageLabel);

  return {
    ok: true,
    kind: 'CAPACITOR_CODE',
    title: `Giải Mã Tụ Điện ${cleanCode}`,
    subtitle: [
      voltageCode ? `Áp ${voltageCode} = ${voltageLabel}` : undefined,
      `Mã điện dung ${s}`,
      toleranceCode ? `Dung sai ${toleranceCode} = ${toleranceLabel}` : undefined,
    ]
      .filter(Boolean)
      .join(' • '),
    metrics,
    formulaLatex,
    summaryText: `Tụ ${cleanCode} = ${detailParts.join(' ')} (${formatCapUnit(pF, 'pF')} = ${formatCapUnit(nF, 'nF')} = ${formatCapUnit(uF, 'µF')}).`,
    visual: {
      type: 'capacitor',
      caption: `Mã EIA: ${cleanCode}`,
      params: {
        Code: cleanCode,
        C: bestLabel,
        ...(toleranceLabel ? { Tol: toleranceLabel } : {}),
        ...(voltageLabel ? { Vmax: voltageLabel } : {}),
      },
    },
    raw: {
      code: cleanCode,
      pF,
      nF,
      uF,
      farads,
      ...(toleranceLabel ? { tolerance: toleranceLabel } : {}),
      ...(voltageLabel ? { voltage: voltageLabel } : {}),
    },
  };
}
