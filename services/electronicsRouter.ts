// services/electronicsRouter.ts — Tomorrow v4.34 (Day 38 — Phase 3 STEM Lab)
// Deterministic (< 2ms, 0-token) Electronics Circuit Intent Router & Zero-Collision Guard.
// Supports explicit commands (/ohm, /divider, /phanap, /filter, /rc, /rlc, /led, /resistor, /vachmau, /cap, /tu, /circuit, /electronics)
// and high-confidence natural language queries in Vietnamese & English.

import {
  decodeCapacitorCode,
  decodeResistorColorCode,
  encodeResistorColorCode,
  formatEngValue,
  normalizeResistorColorToken,
  parseEngValue,
  solveFilterAndResonance,
  solveLedResistor,
  solveOhmLaw,
  solveVoltageDivider,
  type ElectronicsCalcResult,
  type ElectronicsToolKind,
  type FilterMode,
} from './electronicsCalculatorService';

export interface ElectronicsRouterContext {
  personaMode?: string;
  psychState?: string;
  intentMode?: string;
  hasQuantMatch?: boolean;
  hasFinancialMatch?: boolean;
  hasBudgetMatch?: boolean;
  hasRedTeamMatch?: boolean;
  hasPhysicsMatch?: boolean;
  hasPlotMatch?: boolean;
  hasChemistryCalcMatch?: boolean;
  hasMoleculeViewMatch?: boolean;
  hasBioMatch?: boolean;
}

export interface ElectronicsEvidenceSource {
  source: string;
  tier: 1;
  category: 'LOCAL_ELECTRONICS_CALC';
  engineTag: 'local:electronics-calculator';
  title: string;
}

export interface ElectronicsRouteDecision {
  shouldRun: boolean;
  reason?: string;
  isExplicitCommand?: boolean;
  pureLocalExec?: boolean;
  toolKind?: ElectronicsToolKind;
  result?: ElectronicsCalcResult;
  contextTag?: string;
  compactMeta?: ElectronicsCalcResult;
  directReply?: string;
  evidenceSource?: ElectronicsEvidenceSource;
}

const ELECTRONICS_EVIDENCE_SOURCE: ElectronicsEvidenceSource = {
  source: 'Electronics Circuit Engine (Local)',
  tier: 1,
  category: 'LOCAL_ELECTRONICS_CALC',
  engineTag: 'local:electronics-calculator',
  title: 'Electronics Circuit Engine (Local)',
};

// ============================================================================
// 1. HELPERS & ZERO-COLLISION EXCLUSION GUARDS
// ============================================================================

function foldVi(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

function utf8ByteLength(str: string): number {
  let bytes = 0;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}

export function isExplicitElectronicsCommand(text: string): boolean {
  return /^\s*\/(?:ohm|divider|phanap|filter|rc|rlc|led|resistor|vachmau|cap|tu|circuit|electronics)\b/i.test(
    text || ''
  );
}

const OTHER_EXPLICIT_COMMAND_PATTERN =
  /^\s*\/(?:py|sympy|solve|unit|physics|phys|mech|plot|graph|balance|canbang|pubchem|chem|ptable|element|mol|molecule|smiles|pubmed|ncbi|gene|bio|dna|rna|briefing|chart|budget|redteam|pinout|wire|wiring|noiday|schematic|block)\b/i;

const FINANCE_OR_OTHER_STEM_PATTERN =
  /(?:\b(?:co phieu|chung khoan|vn-?index|vnindex|gia\s+fpt|gia\s+vang|sjc|bitcoin|btc|eth|crypto|tien dien|hoa don dien|lai suat|dau tu|mua\s+co\s+phieu|chi\s+\d+\s*k|tiet kiem|ngan sach|bctc|pe|pb|roe|dcf|npv|irr|pubmed|pmid|ncbi|hardy[\s-]*weinberg|bang tuan hoan|pubchem|smiles|can bang phuong trinh|khoi luong mol|tinh\s+ph\b|nem xien|suvat|con lac|mat phang nghieng)\b|\b[atgc]{8,}\b)/i;

const EMOTIONAL_METAPHOR_PATTERN =
  /(?:doan mach|chap mach|het pin|tut pin|soc dien|ap luc qua tai|cang nhu day dan|met qua|buon qua|chan qua|stress|ap luc|khong muon lam gi|tu ky|khoc|dau dau qua|kiet suc|:\(|T_T|😭|😢)/i;

const HAS_REAL_ELECTRICAL_PARAM_PATTERN =
  /(?:\b\d+(?:[.,]\d+)?\s*(?:v|volt|volts|ma|a|amp|ohm|ohms|om|ω|kω|mω|k|m|uf|µf|μf|nf|pf|mh|uh|µh|h|hz|khz|mhz|w|mw)\b|\b\d+[kKmMuUµμnNpPrRvV]\d+\b|\b(?:1C|1E|1H|1J|2A|2D|2E|2G|2J|3A)?\d{3}[BCDFGJKMZ]?\b|\b\d*R\d+\b)/i;

const LONG_EXPLAIN_ASK_PATTERN =
  /(?:giai thich|tai sao|vi sao|so sanh|phan tich sau|nhu the nao|nguyen ly|cach chon|chi tiet|huong dan|why|explain|compare|how does)/i;

// ============================================================================
// 2. PARAMETER EXTRACTORS
// ============================================================================

function extractNamedParam(text: string, names: string[]): string | undefined {
  for (const name of names) {
    // e.g. Vin=12V, R1 = 4.7kΩ, Vs: 5V, If=20mA
    const rx = new RegExp(
      `(?:^|[\\s,;(])${name}\\s*[:=]\\s*([+-]?[\\d.,]+(?:[a-zA-ZµμΩωô]+[\\d]*)?)`,
      'i'
    );
    const m = text.match(rx);
    if (m && m[1]) return m[1].trim();
  }
  return undefined;
}

function extractUnitTokens(text: string): {
  volts: number[];
  amps: number[];
  ohms: number[];
  watts: number[];
  farads: number[];
  henrys: number[];
  hertz: number[];
} {
  const volts: number[] = [];
  const amps: number[] = [];
  const ohms: number[] = [];
  const watts: number[] = [];
  const farads: number[] = [];
  const henrys: number[] = [];
  const hertz: number[] = [];

  // Match number + prefix + explicit unit (including RKM forms like 4k7, 2R2, 3V3, 100nF, 10mH, 20mA, and "4.7k ohm")
  const tokenRx =
    /(?:^|[\s,;(=\/])(\d+(?:[.,]\d+)?\s*(?:(?:k|K|M|G|m|u|µ|μ|n|p)\s*)?(?:ohms?|ohm|ôm|om|Ω|ω|volts?|V|v|amps?|A|a|watts?|W|w|farads?|F|f|henrys?|H|h|Hz|hz|HZ)|\d+[kKmM]\d+(?:\s*(?:Ω|ohm|ôm))?|\d+[rR]\d+|\d+[vV]\d+|\d+[uµμnp]\d+[fF]?)(?=$|[\s,;.)?!/])/g;

  let m: RegExpExecArray | null;
  while ((m = tokenRx.exec(text)) !== null) {
    const tok = m[1].replace(/\s+/g, '');
    if (/(?:ohms?|ohm|ôm|om|Ω|ω)$/i.test(tok) || /^\d+[rR]\d+$/.test(tok) || /^\d+[kKmM]\d+$/.test(tok)) {
      const val = parseEngValue(tok, 'ohm');
      if (val !== null && val > 0) ohms.push(val);
    } else if (/(?:hz)$/i.test(tok)) {
      const val = parseEngValue(tok, 'Hz');
      if (val !== null && val > 0) hertz.push(val);
    } else if (/(?:farads?|F|f)$/.test(tok) || /^\d+[uµμnp]\d+[fF]?$/.test(tok)) {
      const val = parseEngValue(tok, 'F');
      if (val !== null && val > 0) farads.push(val);
    } else if (/(?:henrys?|H)$/.test(tok) || /^[0-9.,]+(?:m|u|µ|μ|n)H$/i.test(tok)) {
      const val = parseEngValue(tok, 'H');
      if (val !== null && val > 0) henrys.push(val);
    } else if (/(?:amps?|A)$/.test(tok) || /^[0-9.,]+(?:m|u|µ|μ)A$/i.test(tok)) {
      const val = parseEngValue(tok, 'A');
      if (val !== null && val > 0) amps.push(val);
    } else if (/(?:watts?|W)$/.test(tok) || /^[0-9.,]+(?:m|k)W$/i.test(tok)) {
      const val = parseEngValue(tok, 'W');
      if (val !== null && val > 0) watts.push(val);
    } else if (/(?:volts?|V|v)$/.test(tok) || /^\d+[vV]\d+$/.test(tok)) {
      const val = parseEngValue(tok, 'V');
      if (val !== null && val > 0) volts.push(val);
    }
  }

  return { volts, amps, ohms, watts, farads, henrys, hertz };
}

function extractColorBandsFromText(text: string): string[] {
  const folded = foldVi(text)
    .replace(/[.,;:/|()[\]{}?!+]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Multi-word Vietnamese color phrases first (longest match!)
  const phraseRx =
    /\b(vang kim|nhu vang|nhu bac|xanh la|xanh luc|xanh duong|xanh lam|xanh nuoc bien|khong mau|no band|black|brown|red|orange|yellow|green|blue|violet|purple|gray|grey|white|gold|silver|none|den|nau|do|cam|vang|luc|lam|tim|xam|ghi|trang|bac)\b/g;

  const found: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = phraseRx.exec(folded)) !== null) {
    const norm = normalizeResistorColorToken(m[1]);
    if (norm) found.push(norm);
  }
  return found;
}

function detectLedColorInText(text: string): string | undefined {
  const f = foldVi(text);
  if (/\bled\s+(?:hong\s*ngoai|ir)\b|\bhong\s*ngoai\b/.test(f)) return 'ir';
  if (/\bled\s+(?:uv|tim)\b/.test(f)) return 'uv';
  if (/\bled\s+(?:xanh\s*la|luc|green)\b/.test(f)) return 'green';
  if (/\bled\s+(?:xanh\s*duong|lam|blue)\b/.test(f)) return 'blue';
  if (/\bled\s+(?:trang|white)\b/.test(f)) return 'white';
  if (/\bled\s+(?:vang|yellow)\b/.test(f)) return 'yellow';
  if (/\bled\s+(?:cam|orange)\b/.test(f)) return 'orange';
  if (/\bled\s+(?:do|red)\b/.test(f)) return 'red';
  // Reverse order: "red led", "white led", "blue led"
  if (/\b(?:red)\s+led\b/.test(f)) return 'red';
  if (/\b(?:green)\s+led\b/.test(f)) return 'green';
  if (/\b(?:blue)\s+led\b/.test(f)) return 'blue';
  if (/\b(?:white)\s+led\b/.test(f)) return 'white';
  if (/\b(?:yellow)\s+led\b/.test(f)) return 'yellow';
  if (/\b(?:orange)\s+led\b/.test(f)) return 'orange';
  return undefined;
}

// ============================================================================
// 3. TOOL-SPECIFIC PARSERS
// ============================================================================

function parseAndSolveOhm(body: string): ElectronicsCalcResult | null {
  let V: string | number | undefined = extractNamedParam(body, ['V', 'U', 'Vin', 'Vs']);
  let I: string | number | undefined = extractNamedParam(body, ['I']);
  let R: string | number | undefined = extractNamedParam(body, ['R']);
  let P: string | number | undefined = extractNamedParam(body, ['P']);

  const units = extractUnitTokens(body);
  if (V === undefined && units.volts.length > 0) V = units.volts[0];
  if (I === undefined && units.amps.length > 0) I = units.amps[0];
  if (R === undefined && units.ohms.length > 0) R = units.ohms[0];
  if (P === undefined && units.watts.length > 0) P = units.watts[0];

  const count = [V, I, R, P].filter((x) => x !== undefined).length;
  if (count < 2) return null;
  return solveOhmLaw({ V, I, R, P });
}

function parseAndSolveDivider(body: string): ElectronicsCalcResult | null {
  const f = foldVi(body);
  let Vin: string | number | undefined = extractNamedParam(body, ['Vin', 'Vs', 'Uin', 'U', 'V']);
  let Vout: string | number | undefined = extractNamedParam(body, ['Vout', 'Vo', 'Uout']);
  let R1: string | number | undefined = extractNamedParam(body, ['R1']);
  let R2: string | number | undefined = extractNamedParam(body, ['R2']);
  let Rload: string | number | undefined = extractNamedParam(body, ['Rload', 'RL', 'Rtai']);

  // Natural language "từ 5V xuống 3.3V" or "12V xuống 3.3V"
  const fromToMatch = f.match(
    /(?:tu\s+)?(\d+(?:[.,]\d+)?\s*(?:v|volt)?)\s*(?:xuong|ve|thanh|->|→)\s*(\d+(?:[.,]\d+)?\s*(?:v|volt)?)/i
  );
  if (fromToMatch) {
    if (Vin === undefined) Vin = fromToMatch[1];
    if (Vout === undefined) Vout = fromToMatch[2];
  }

  const units = extractUnitTokens(body);
  if (Vin === undefined && units.volts.length >= 1) Vin = units.volts[0];
  if (Vout === undefined && units.volts.length >= 2 && R1 === undefined && R2 === undefined) {
    Vout = units.volts[1];
  } else if (Vout === undefined && units.volts.length >= 2 && (R1 === undefined || R2 === undefined)) {
    Vout = units.volts[1];
  }
  if (R1 === undefined && units.ohms.length >= 1) R1 = units.ohms[0];
  if (R2 === undefined && units.ohms.length >= 2 && Vout === undefined) R2 = units.ohms[1];
  if (Rload === undefined && units.ohms.length >= 3) Rload = units.ohms[2];

  if (Vin === undefined) return null;
  if (R1 !== undefined && R2 !== undefined) {
    return solveVoltageDivider({ Vin, R1, R2, Rload });
  }
  if (Vout !== undefined && (R1 !== undefined || R2 !== undefined)) {
    return solveVoltageDivider({ Vin, Vout, R1, R2, Rload });
  }
  return null;
}

function parseAndSolveFilter(body: string, forcedMode?: FilterMode): ElectronicsCalcResult | null {
  const f = foldVi(body);
  let R: string | number | undefined = extractNamedParam(body, ['R']);
  let L: string | number | undefined = extractNamedParam(body, ['L']);
  let C: string | number | undefined = extractNamedParam(body, ['C']);
  let testFreqHz: string | number | undefined = extractNamedParam(body, ['f', 'freq', 'ftest']);

  const units = extractUnitTokens(body);
  if (R === undefined && units.ohms.length > 0) R = units.ohms[0];
  if (L === undefined && units.henrys.length > 0) L = units.henrys[0];
  if (C === undefined && units.farads.length > 0) C = units.farads[0];
  if (testFreqHz === undefined && units.hertz.length > 0) testFreqHz = units.hertz[0];

  let mode: FilterMode = forcedMode || 'RC_LPF';
  if (!forcedMode) {
    if (L !== undefined || /\brlc\b|cong huong|resonance/i.test(f)) {
      mode = /song song|parallel/i.test(f) ? 'RLC_PARALLEL' : 'RLC_SERIES';
    } else if (/hpf|high[\s-]*pass|thong cao/i.test(f)) {
      mode = 'RC_HPF';
    } else {
      mode = 'RC_LPF';
    }
  } else if (forcedMode === 'RLC_SERIES' && /song song|parallel/i.test(f)) {
    mode = 'RLC_PARALLEL';
  } else if (forcedMode === 'RC_LPF' && /hpf|high[\s-]*pass|thong cao/i.test(f)) {
    mode = 'RC_HPF';
  }

  if (mode === 'RLC_SERIES' || mode === 'RLC_PARALLEL') {
    if (L === undefined || C === undefined) return null;
  } else {
    if (R === undefined || C === undefined) return null;
  }
  return solveFilterAndResonance({ mode, R, L, C, testFreqHz });
}

function parseAndSolveLed(body: string): ElectronicsCalcResult | null {
  const f = foldVi(body);
  let Vs: string | number | undefined = extractNamedParam(body, ['Vs', 'Vin', 'Vcc', 'Vnguon']);
  let Vf: string | number | undefined = extractNamedParam(body, ['Vf', 'Vled']);
  let If: string | number | undefined = extractNamedParam(body, ['If', 'Iled', 'I']);
  const ledColor = detectLedColorInText(body);

  let seriesCount = 1;
  let parallelBranches = 1;
  const seriesMatch = f.match(/(\d+)\s*(?:bong\s*)?(?:led|con\s*led)\b/);
  if (seriesMatch) {
    const n = Number(seriesMatch[1]);
    if (n >= 1 && n <= 20) {
      if (/song song|parallel/.test(f)) {
        parallelBranches = n;
      } else {
        seriesCount = n;
      }
    }
  }
  const nParam = extractNamedParam(body, ['n', 'series']);
  if (nParam && Number(nParam) >= 1) seriesCount = Math.floor(Number(nParam));
  const mParam = extractNamedParam(body, ['m', 'parallel']);
  if (mParam && Number(mParam) >= 1) parallelBranches = Math.floor(Number(mParam));

  // Look for explicit "nguồn 5V" / "nguồn 12V"
  if (Vs === undefined) {
    const srcMatch = f.match(/(?:nguon|source|pin|adapter)\s*(\d+(?:[.,]\d+)?\s*(?:v|volt)?)/i);
    if (srcMatch) Vs = srcMatch[1];
  }

  const units = extractUnitTokens(body);
  if (If === undefined && units.amps.length > 0) {
    If = units.amps[0];
  }

  // Distinguish Vs vs Vf from unlabeled voltages
  if (Vs === undefined && Vf === undefined) {
    if (units.volts.length >= 2) {
      // Larger voltage is typically Vs unless "nguồn X" was specified
      const sorted = [...units.volts].sort((a, b) => b - a);
      Vs = sorted[0];
      Vf = sorted[1];
    } else if (units.volts.length === 1) {
      Vs = units.volts[0];
    }
  } else if (Vs !== undefined && Vf === undefined) {
    const vsNum = parseEngValue(Vs, 'V');
    const otherV = units.volts.find((v) => vsNum === null || Math.abs(v - vsNum) > 1e-6);
    if (otherV !== undefined) Vf = otherV;
  } else if (Vs === undefined && Vf !== undefined) {
    const vfNum = parseEngValue(Vf, 'V');
    const otherV = units.volts.find((v) => vfNum === null || Math.abs(v - vfNum) > 1e-6);
    if (otherV !== undefined) Vs = otherV;
  }

  if (Vs === undefined) return null;
  return solveLedResistor({ Vs, Vf, ledColor, If, seriesCount, parallelBranches });
}

function parseAndSolveResistor(body: string): ElectronicsCalcResult | null {
  const f = foldVi(body);
  const bands = extractColorBandsFromText(body);
  if (bands.length >= 3 && bands.length <= 5) {
    return decodeResistorColorCode(bands);
  }

  // Encode direction: resistance value -> color bands
  const bandCount: 4 | 5 = /\b5\s*(?:vach|band)\b/i.test(f) ? 5 : 4;
  const tolMatch = body.match(/(?:±|\+\/-)?\s*(0\.05|0\.1|0\.25|0\.5|1|2|5|10|20)\s*%/);
  const tol = tolMatch ? Number(tolMatch[1]) : undefined;

  // Try direct unit token or bare RKM token (like "4k7", "220", "10k", "4.7k ohm")
  const units = extractUnitTokens(body);
  if (units.ohms.length > 0) {
    return encodeResistorColorCode(units.ohms[0], tol, bandCount);
  }

  const rToken = body.match(
    /(?:^|[\s=:])(\d+(?:[.,]\d+)?\s*(?:k|K|M|G|m)?(?:ohms?|ohm|ôm|om|Ω)?|\d+[kKmMrR]\d+)(?=$|[\s,?!])/
  );
  if (rToken && rToken[1]) {
    const val = parseEngValue(rToken[1], 'ohm');
    if (val !== null && val > 0) {
      return encodeResistorColorCode(val, tol, bandCount);
    }
  }
  return null;
}

function parseAndSolveCapacitor(body: string): ElectronicsCalcResult | null {
  // Find EIA capacitor code token: e.g., 2A473J, 104K, 104, 473, 4R7, 0R5, 222J
  const cleaned = body.trim();
  const candidates = cleaned.match(
    /\b(?:(?:1C|1E|1H|1J|2A|2D|2E|2G|2J|3A)\d{3}[BCDFGJKMZ]?|\d{3}[BCDFGJKMZ]?|\d*R\d+[BCDFGJKMZ]?)\b/gi
  );
  if (candidates && candidates.length > 0) {
    // Prefer longer/more specific token (e.g., 2A473J over 100)
    const sorted = [...candidates].sort((a, b) => b.length - a.length);
    for (const cand of sorted) {
      const res = decodeCapacitorCode(cand);
      if (res.ok) return res;
    }
  }
  return null;
}

// ============================================================================
// 4. CONTEXT TAG, COMPACT STORAGE SANITIZER & DIRECT 0-TOKEN REPLY
// ============================================================================

export function buildElectronicsContextTag(result: ElectronicsCalcResult): string {
  const metricPairs = result.metrics
    .slice(0, 5)
    .map((m) => `${m.label}: ${m.value}${m.sub ? ` (${m.sub})` : ''}`)
    .join(' | ');
  const warnPart =
    result.warnings && result.warnings.length > 0
      ? ` | WARNINGS: ${result.warnings.join('; ')}`
      : '';
  const body =
    `[ELECTRONICS_CIRCUIT_RESULT: kind=${result.kind} | title="${result.title}" | ` +
    `METRICS: ${metricPairs} | FORMULA: ${result.formulaLatex}${warnPart} | ` +
    `RULE: Giữ chính xác 100% các con số đã tính cục bộ trên, trình bày công thức bằng KaTeX ngắn gọn và nêu rõ giá trị E24/công suất an toàn.]`;

  if (body.length <= 1100) return body;
  return `${body.slice(0, 1094)}...]` ;
}

/**
 * Guarantees ChatMessage.electronicsResult strictly stays <= 1200 UTF-8 bytes in CHAT_SESSIONS_V2.
 */
export function sanitizeElectronicsMetadataForStorage(
  result: ElectronicsCalcResult
): ElectronicsCalcResult {
  const cleanVisual = result.visual
    ? {
        type: result.visual.type,
        ...(result.visual.bands ? { bands: result.visual.bands.slice(0, 5) } : {}),
        ...(result.visual.caption ? { caption: result.visual.caption.slice(0, 64) } : {}),
        ...(result.visual.fcHz !== undefined ? { fcHz: result.visual.fcHz } : {}),
        ...(result.visual.f0Hz !== undefined ? { f0Hz: result.visual.f0Hz } : {}),
        ...(result.visual.qFactor !== undefined ? { qFactor: result.visual.qFactor } : {}),
        ...(result.visual.filterMode ? { filterMode: result.visual.filterMode } : {}),
        ...(result.visual.params
          ? {
              params: Object.fromEntries(
                Object.entries(result.visual.params)
                  .slice(0, 5)
                  .map(([k, v]) => [k.slice(0, 10), String(v).slice(0, 22)])
              ),
            }
          : {}),
      }
    : undefined;

  const compact: ElectronicsCalcResult = {
    ok: result.ok,
    kind: result.kind,
    title: (result.title || '').slice(0, 64),
    ...(result.subtitle ? { subtitle: result.subtitle.slice(0, 72) } : {}),
    metrics: (result.metrics || []).slice(0, 4).map((m) => ({
      label: m.label.slice(0, 32),
      value: m.value.slice(0, 36),
      ...(m.sub ? { sub: m.sub.slice(0, 48) } : {}),
      ...(m.highlight ? { highlight: true } : {}),
    })),
    formulaLatex: (result.formulaLatex || '').slice(0, 140),
    summaryText: (result.summaryText || '').slice(0, 200),
    ...(result.warnings && result.warnings.length > 0
      ? { warnings: result.warnings.slice(0, 2).map((w) => w.slice(0, 110)) }
      : {}),
    ...(cleanVisual ? { visual: cleanVisual } : {}),
    ...(result.error ? { error: result.error.slice(0, 120) } : {}),
  };

  // Strict UTF-8 byte budget enforcement (<= 1200 bytes)
  if (utf8ByteLength(JSON.stringify(compact)) > 1200) {
    compact.summaryText = compact.summaryText.slice(0, 100);
    compact.metrics = compact.metrics.slice(0, 3).map((m) => ({
      label: m.label.slice(0, 24),
      value: m.value.slice(0, 24),
      ...(m.highlight ? { highlight: true } : {}),
    }));
    if (compact.warnings) {
      compact.warnings = compact.warnings.slice(0, 1).map((w) => w.slice(0, 80));
    }
  }
  if (utf8ByteLength(JSON.stringify(compact)) > 1200) {
    delete compact.subtitle;
    delete compact.warnings;
    if (compact.visual?.caption) delete compact.visual.caption;
  }

  return compact;
}

function buildDirectLocalReply(result: ElectronicsCalcResult): string {
  if (!result.ok) {
    return `⚡ **${result.title}** — ${result.error || result.summaryText}`;
  }
  const lines: string[] = [
    `⚡ **${result.title}** *(tính cục bộ 0-token)*`,
    '',
    result.summaryText,
    '',
    `$$${result.formulaLatex}$$`,
  ];
  if (result.warnings && result.warnings.length > 0) {
    lines.push('', ...result.warnings.map((w) => `> ⚠️ ${w}`));
  }
  return lines.join('\n');
}

// ============================================================================
// 5. MAIN ROUTER: routeElectronicsQuery
// ============================================================================

export function routeElectronicsQuery(
  userText: string,
  context: ElectronicsRouterContext = {}
): ElectronicsRouteDecision {
  const raw = (userText || '').trim();
  if (!raw || raw.length > 2000) {
    return { shouldRun: false, reason: 'EMPTY_OR_TOO_LONG' };
  }

  const explicit = isExplicitElectronicsCommand(raw);

  // Hard exclusion for other slash commands
  if (!explicit && OTHER_EXPLICIT_COMMAND_PATTERN.test(raw)) {
    return { shouldRun: false, reason: 'OTHER_EXPLICIT_COMMAND' };
  }

  // Hard exclusion for upstream already-matched tools or companion/psych/stop states (unless explicit command)
  if (!explicit) {
    if (
      context.personaMode === 'COMPANION_MIRROR' ||
      context.psychState === 'MASKED_SADNESS' ||
      context.intentMode === 'STOP_SIGNAL' ||
      context.intentMode === 'PING'
    ) {
      return { shouldRun: false, reason: 'COMPANION_OR_STOP_GUARD' };
    }

    if (
      context.hasQuantMatch ||
      context.hasFinancialMatch ||
      context.hasBudgetMatch ||
      context.hasRedTeamMatch ||
      context.hasPhysicsMatch ||
      context.hasPlotMatch ||
      context.hasChemistryCalcMatch ||
      context.hasMoleculeViewMatch ||
      context.hasBioMatch
    ) {
      return { shouldRun: false, reason: 'UPSTREAM_TOOL_OWNED' };
    }

    const folded = foldVi(raw);

    // Block financial/stock/utility-bill/other-STEM prompts
    if (FINANCE_OR_OTHER_STEM_PATTERN.test(folded)) {
      return { shouldRun: false, reason: 'FINANCE_OR_OTHER_STEM_GUARD' };
    }

    // Block emotional metaphors ("đầu óc căng như đoản mạch, hết pin quá :(") unless real electrical parameters are present
    if (EMOTIONAL_METAPHOR_PATTERN.test(folded) && !HAS_REAL_ELECTRICAL_PARAM_PATTERN.test(raw)) {
      return { shouldRun: false, reason: 'EMOTIONAL_METAPHOR_GUARD' };
    }
  }

  let result: ElectronicsCalcResult | null = null;

  // --- MODE 1: EXPLICIT SLASH COMMANDS ---
  if (explicit) {
    const cmdMatch = raw.match(
      /^\s*\/(ohm|divider|phanap|filter|rc|rlc|led|resistor|vachmau|cap|tu|circuit|electronics)\b\s*([\s\S]*)$/i
    );
    if (!cmdMatch) return { shouldRun: false, reason: 'MALFORMED_CMD' };

    const cmd = cmdMatch[1].toLowerCase();
    const body = (cmdMatch[2] || '').trim();
    if (!body) return { shouldRun: false, reason: 'EMPTY_CMD_BODY' };

    if (cmd === 'ohm') {
      result = parseAndSolveOhm(body);
    } else if (cmd === 'divider' || cmd === 'phanap') {
      result = parseAndSolveDivider(body);
    } else if (cmd === 'filter' || cmd === 'rc') {
      result = parseAndSolveFilter(body);
    } else if (cmd === 'rlc') {
      result = parseAndSolveFilter(body, 'RLC_SERIES');
    } else if (cmd === 'led') {
      result = parseAndSolveLed(body);
    } else if (cmd === 'resistor' || cmd === 'vachmau') {
      result = parseAndSolveResistor(body);
    } else if (cmd === 'cap' || cmd === 'tu') {
      result = parseAndSolveCapacitor(body);
    } else if (cmd === 'circuit' || cmd === 'electronics') {
      result =
        parseAndSolveLed(body) ||
        parseAndSolveDivider(body) ||
        parseAndSolveFilter(body) ||
        parseAndSolveResistor(body) ||
        parseAndSolveCapacitor(body) ||
        parseAndSolveOhm(body);
    }

    if (!result) {
      return { shouldRun: false, reason: 'UNPARSEABLE_CMD_PARAMS' };
    }

    const foldedBody = foldVi(body);
    const asksLongExplain = LONG_EXPLAIN_ASK_PATTERN.test(foldedBody) || body.length > 140;
    const pureLocalExec = !asksLongExplain;
    const compactMeta = sanitizeElectronicsMetadataForStorage(result);

    return {
      shouldRun: true,
      isExplicitCommand: true,
      pureLocalExec,
      toolKind: result.kind,
      result,
      contextTag: buildElectronicsContextTag(result),
      compactMeta,
      directReply: pureLocalExec ? buildDirectLocalReply(result) : undefined,
      evidenceSource: ELECTRONICS_EVIDENCE_SOURCE,
    };
  }

  // --- MODE 2: HIGH-CONFIDENCE NATURAL LANGUAGE PARSER ---
  const folded = foldVi(raw);

  // 2A. LED Current-Limiting Resistor
  if (
    /\bled\b/i.test(folded) &&
    /(?:han dong|dien tro|tro|nguon|mac|dung|can tro|tinh|\bvs\b|\bvf\b|\bif\b|\d+\s*v\b)/i.test(
      folded
    )
  ) {
    result = parseAndSolveLed(raw);
  }

  // 2B. Voltage Divider
  if (!result && /(?:phan ap|chia ap|voltage divider)/i.test(folded)) {
    result = parseAndSolveDivider(raw);
  }

  // 2C. RC / RLC Filter & Resonance
  if (
    !result &&
    /(?:loc rc|rc filter|mach rc|tan so cat|low[\s-]*pass|high[\s-]*pass|thong thap|thong cao|\brlc\b|cong huong|resonance)/i.test(
      folded
    )
  ) {
    result = parseAndSolveFilter(raw);
  }

  // 2D. Resistor Color Code (decode >= 3 colors OR encode value to bands)
  if (
    !result &&
    /(?:vach mau|ma mau|color code|giai ma dien tro|doc dien tro|dien tro.*(?:vach|mau))/i.test(
      folded
    )
  ) {
    result = parseAndSolveResistor(raw);
  } else if (!result && /\b(?:dien tro|resistor)\b/i.test(folded)) {
    const bands = extractColorBandsFromText(raw);
    if (bands.length >= 3 && bands.length <= 5) {
      result = decodeResistorColorCode(bands);
    }
  }

  // 2E. Capacitor EIA Code (avoid false positives on Vietnamese "tự"/"từ"/"tủ")
  if (
    !result &&
    (/(?:\btụ\b|\bcapacitor\b|\bmã\s*tụ\b)/i.test(raw) ||
      /(?:\btu\s+(?:dien|gom|hoa|film|my|smd)\b|\bma\s+tu\b)/i.test(folded) ||
      (/\btu\s+(?:(?:1C|1E|1H|1J|2A|2D|2E|2G|2J|3A)?\d{3}[BCDFGJKMZ]?|\d*R\d+)\b/i.test(raw) &&
        !/\b(?:tự|từ|tủ|tú|tũ)\b/i.test(raw)))
  ) {
    result = parseAndSolveCapacitor(raw);
  }

  // 2F. Ohm's Law & Power
  if (
    !result &&
    /(?:dinh luat ohm|ohm|cong suat mach|mach dien|tinh dong dien|tinh dien tro|tinh hieu dien the|tinh dien ap)/i.test(
      folded
    )
  ) {
    result = parseAndSolveOhm(raw);
  }

  if (!result || !result.ok) {
    // Allow explicit LED error (e.g. Vs <= Vf) to still surface clearly when user clearly asked LED calculation
    if (result && !result.ok && result.kind === 'LED_RESISTOR') {
      const compactMeta = sanitizeElectronicsMetadataForStorage(result);
      return {
        shouldRun: true,
        isExplicitCommand: false,
        pureLocalExec: false,
        toolKind: result.kind,
        result,
        contextTag: buildElectronicsContextTag(result),
        compactMeta,
        evidenceSource: ELECTRONICS_EVIDENCE_SOURCE,
      };
    }
    return { shouldRun: false, reason: 'NO_HIGH_CONF_ELECTRONICS_MATCH' };
  }

  const compactMeta = sanitizeElectronicsMetadataForStorage(result);
  return {
    shouldRun: true,
    isExplicitCommand: false,
    pureLocalExec: false,
    toolKind: result.kind,
    result,
    contextTag: buildElectronicsContextTag(result),
    compactMeta,
    evidenceSource: ELECTRONICS_EVIDENCE_SOURCE,
  };
}
