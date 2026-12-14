// services/physicsIntentRouter.ts — Tomorrow v4.29 (Day 33 — Phase 3 STEM Lab)
// Zero-token (< 2ms) Physics & Mechanics Intent Router:
// 1) Slash commands (/unit, /physics, /phys, /mech + optional --sympy)
// 2) Vietnamese & English natural-language mechanics problem extraction with auto g-detection
// 3) Strict Priority Guards (100% immune to STOP_SIGNAL, PING, emotional idioms, Finance Day 22-25, /py /sympy /solve)
// 4) Bounded context tag ([PHYSICS_SOLVER_RESULT: ...] <= 1200 chars) & Tier-1 Fact Verification source (LOCAL_PHYSICS_ENGINE)

import {
  PHYSICS_CONSTANTS,
  PHYSICS_DOMAIN_LABELS,
  formatPhysicsNumber,
  resolvePhysicalUnit,
  solveForceEquilibrium,
  solveInclinedPlane,
  solveProjectileMotion,
  solveSUVAT,
  solveTorqueAndRotation,
  solveUnitConversion,
  solveWorkEnergy,
  type ForceVectorInput,
  type PhysicsDomain,
  type PhysicsMessageMeta,
  type PhysicsSolverResult,
} from './physicsMechanicsService';

export const MAX_PHYSICS_CONTEXT_TAG_CHARS = 1200;

export interface PhysicsIntentContext {
  personaMode?: string;
  psychState?: string;
  intentMode?: string;
  hasQuantMatch?: boolean;
  hasFinancialMatch?: boolean;
  hasBudgetMatch?: boolean;
  hasRedTeamMatch?: boolean;
}

export interface PhysicsEvidenceSource {
  engineTag: 'local:physics-mechanics';
  title: string;
  source: 'Local Physics & Mechanics Engine (SI)';
  tier: 1;
  category: 'LOCAL_PHYSICS_ENGINE';
}

export interface PhysicsIntentMatch {
  mode: 'SLASH_UNIT' | 'SLASH_PHYSICS' | 'NATURAL_PHYSICS';
  domain: PhysicsDomain;
  result: PhysicsSolverResult;
  requestSympyCrossCheck: boolean;
  contextTag: string;
  evidenceSource: PhysicsEvidenceSource;
  messageMeta: PhysicsMessageMeta;
}

const CASUAL_EXACT_GUARD = new Set([
  'hi',
  'hello',
  'hey',
  'yo',
  'alo',
  'ok',
  'okk',
  'okkk',
  'oke',
  'okee',
  'okela',
  'uk',
  'uh',
  'uhm',
  'um',
  'cook',
  'sybau',
  'cut',
  'pp',
  'bye',
  'bai',
  'thanks',
  'tks',
  'ty',
  'cam on',
  'met qua',
  'buon qua',
  'chan qua',
  'ngu ngon',
]);

const EMOTIONAL_IDIOM_GUARD =
  /(?:áp\s+lực\s+quá|ap\s+luc\s+qua|mất\s+hết\s+động\s+lực|mat\s+het\s+dong\s+luc|hết\s+động\s+lực|het\s+dong\s+luc|cân\s+bằng\s+cuộc\s+sống|can\s+bang\s+cuoc\s+song|rơi\s+vào\s+trầm\s+cảm|roi\s+vao\s+tram\s+cam|năng\s+lượng\s+tiêu\s+cực|nang\s+luong\s+tieu\s+cuc|năng\s+lượng\s+tích\s+cực|nay\s+mệt\s+quá|nay\s+met\s+qua|nay\s+hơi\s+mệt|nay\s+hoi\s+met|tủi\s+thân|overthinking)/i;

const FINANCE_EXCLUSION_GUARD =
  /(?:\b(?:lãi\s+kép|lai\s+kep|lãi\s+suất|lai\s+suat|trả\s+góp|tra\s+gop|vay\s+vốn|vay\s+von|bctc|báo\s+cáo\s+tài\s+chính|bao\s+cao\s+tai\s+chinh|chi\s+tiêu|chi\s+tieu|ngân\s+sách|ngan\s+sach|hạn\s+mức|han\s+muc|cổ\s+phiếu|co\s+phieu|chứng\s+khoán|chung\s+khoan|dca|npv|irr|dcf|wacc|p\/e|p\/b|roe|roa|vnd|usd\/vnd|btc|eth|vn-?index)\b|\d+\s*(?:tr|triệu|trieu|tỷ|ty\s+đồng|củ)\b)/i;

const OTHER_SLASH_COMMAND_GUARD = /^\s*\/(?:py|sympy|solve|redteam|chart|briefing|news|market|plot|graph)\b/i;

function stripDiacriticsLower(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function parseLocaleNumber(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().replace(/,/g, '.');
  const val = Number(cleaned);
  return Number.isFinite(val) ? val : undefined;
}

function extractGravity(text: string): number {
  const match = text.match(/\bg\s*(?:=|≈|là|la|:)?\s*(\d+(?:[.,]\d+)?)/i);
  if (match) {
    const gVal = parseLocaleNumber(match[1]);
    if (gVal !== undefined && gVal > 0.1 && gVal < 100) {
      return gVal;
    }
  }
  return PHYSICS_CONSTANTS.g;
}

function tryParseUnitConversionText(text: string, allowDimensionMismatchResult: boolean): PhysicsSolverResult | null {
  const cleaned = text.trim();

  // Pattern 1: explicit "đổi/convert <num> <from> sang/to/-> <to>"
  const p1 = cleaned.match(
    /(?:^|\b)(?:đổi|doi|quy\s*đổi|quy\s*doi|chuyển|chuyen|convert)\s+(-?\d+(?:[.,]\d+)?)\s*([a-zA-Z°µμΩ²^0-9/·.*độậầớủ]+)\s*(?:sang|thành|thanh|ra|về|ve|to|into|->|=>|=)\s*([a-zA-Z°µμΩ²^0-9/·.*độậầớủ]+)/i
  );
  if (p1) {
    const val = parseLocaleNumber(p1[1]);
    const fromU = p1[2];
    const toU = p1[3];
    if (val !== undefined && resolvePhysicalUnit(fromU) && resolvePhysicalUnit(toU)) {
      const res = solveUnitConversion(val, fromU, toU);
      if (res.ok || allowDimensionMismatchResult) return res;
    }
  }

  // Pattern 2: "<num> <from> bằng bao nhiêu / to / sang / -> <to>"
  const p2 = cleaned.match(
    /(-?\d+(?:[.,]\d+)?)\s*([a-zA-Z°µμΩ²^0-9/·.*độậầớủ]+)\s*(?:bằng\s+bao\s+nhiêu|bang\s+bao\s+nhieu|là\s+bao\s+nhiêu|la\s+bao\s+nhieu|sang|to|->|=>)\s*([a-zA-Z°µμΩ²^0-9/·.*độậầớủ]+)/i
  );
  if (p2) {
    const val = parseLocaleNumber(p2[1]);
    const fromU = p2[2];
    const toU = p2[3];
    if (val !== undefined && resolvePhysicalUnit(fromU) && resolvePhysicalUnit(toU)) {
      const res = solveUnitConversion(val, fromU, toU);
      if (res.ok || allowDimensionMismatchResult) return res;
    }
  }

  // Pattern 3: bare "/unit 72 km/h to m/s" or "72 km/h" (to SI base)
  if (allowDimensionMismatchResult) {
    const p3 = cleaned.match(
      /^(-?\d+(?:[.,]\d+)?)\s*([a-zA-Z°µμΩ²^0-9/·.*độậầớủ]+)(?:\s+(?:to|sang|->|=>|ra)\s+([a-zA-Z°µμΩ²^0-9/·.*độậầớủ]+)|\s+([a-zA-Z°µμΩ²^0-9/·.*độậầớủ]+))?$/i
    );
    if (p3) {
      const val = parseLocaleNumber(p3[1]);
      const fromU = p3[2];
      const toU = p3[3] || p3[4];
      if (val !== undefined) {
        return solveUnitConversion(val, fromU, toU);
      }
    }
  }

  // Pattern 4: "đổi <num> <from> sang/về SI"
  const p4 = cleaned.match(
    /(?:đổi|doi|quy\s*đổi|chuyển|convert)\s+(-?\d+(?:[.,]\d+)?)\s*([a-zA-Z°µμΩ²^0-9/·.*độậầớủ]+)\s+(?:về|ve|sang|to)\s+(?:đơn\s*vị\s*)?si\b/i
  );
  if (p4) {
    const val = parseLocaleNumber(p4[1]);
    const fromU = p4[2];
    if (val !== undefined && resolvePhysicalUnit(fromU)) {
      return solveUnitConversion(val, fromU);
    }
  }

  return null;
}

function tryParseProjectile(text: string): PhysicsSolverResult | null {
  const norm = stripDiacriticsLower(text);
  const isProjectile =
    /\b(?:nem\s+xien|nem\s+ngang|projectile)\b/.test(norm) ||
    (/\b(?:tam\s+xa|do\s+cao\s+cuc\s+dai|thoi\s+gian\s+bay)\b/.test(norm) &&
      /(?:goc|°|deg|α|alpha)/.test(norm));
  if (!isProjectile) return null;

  const isHorizontal = /\bnem\s+ngang\b/.test(norm);

  // Extract v0 + optional unit
  let v0: number | undefined;
  let v0Unit = 'm/s';
  const v0Match =
    text.match(/(?:v_?0|v₀|vận\s*tốc\s*(?:ban\s*đầu|đầu)?|van\s*toc\s*(?:ban\s*dau|dau)?)\s*(?:=|là|la|:)?\s*(\d+(?:[.,]\d+)?)\s*(km\/h|kmh|m\/s|cm\/s|mph)?/i) ||
    text.match(/(\d+(?:[.,]\d+)?)\s*(km\/h|kmh|m\/s|cm\/s|mph)/i);
  if (v0Match) {
    v0 = parseLocaleNumber(v0Match[1]);
    if (v0Match[2]) v0Unit = v0Match[2];
  }

  // Extract angleDeg
  let angleDeg: number | undefined = isHorizontal ? 0 : undefined;
  const angMatch =
    text.match(/(?:góc|goc|α|alpha)\s*(?:ném|nem|hợp|nghiêng|nghieng)?\s*(?:=|là|la|:)?\s*(-?\d+(?:[.,]\d+)?)\s*(?:°|độ|do|deg|rad)?/i) ||
    text.match(/(-?\d+(?:[.,]\d+)?)\s*(?:°|độ|deg)\b/i);
  if (angMatch) {
    angleDeg = parseLocaleNumber(angMatch[1]);
  }

  if (v0 === undefined || angleDeg === undefined) return null;

  // Optional h0
  let h0 = 0;
  let h0Unit = 'm';
  const h0Match = text.match(/(?:h_?0|h₀|độ\s*cao\s*(?:ban\s*đầu)?|do\s*cao\s*(?:ban\s*dau)?)\s*(?:=|là|la|:)?\s*(\d+(?:[.,]\d+)?)\s*(km|m|cm|mm)?/i);
  if (h0Match) {
    const parsedH = parseLocaleNumber(h0Match[1]);
    if (parsedH !== undefined) {
      h0 = parsedH;
      if (h0Match[2]) h0Unit = h0Match[2];
    }
  }

  const g = extractGravity(text);
  const res = solveProjectileMotion({ v0, v0Unit, angleDeg, h0, h0Unit, g });
  return res.ok ? res : null;
}

function tryParseInclinedPlane(text: string): PhysicsSolverResult | null {
  const norm = stripDiacriticsLower(text);
  if (!/\b(?:mat\s+phang\s+nghieng|doc\s+nghieng|inclined\s+plane)\b/.test(norm)) {
    return null;
  }

  const mMatch =
    text.match(/(?:\bm\s*(?:=|là|la|:)?\s*|khối\s*lượng\s*|khoi\s*luong\s*|vật\s*(?:nặng\s*)?|vat\s*(?:nang\s*)?)(\d+(?:[.,]\d+)?)\s*(kg|g|tấn|tan|lb)\b/i);
  const angMatch =
    text.match(/(?:góc|goc|nghiêng|nghieng|θ|theta|α|alpha)\s*(?:=|là|la|:)?\s*(\d+(?:[.,]\d+)?)\s*(?:°|độ|do|deg)?/i) ||
    text.match(/(\d+(?:[.,]\d+)?)\s*(?:°|độ|deg)\b/i);

  const mass = parseLocaleNumber(mMatch?.[1]);
  const massUnit = mMatch?.[2] || 'kg';
  const angleDeg = parseLocaleNumber(angMatch?.[1]);
  if (mass === undefined || angleDeg === undefined) return null;

  const muMatch = text.match(/(?:hệ\s*số\s*ma\s*sát|he\s*so\s*ma\s*sat|μ|mu)\s*(?:trượt|truot|nghỉ|nghi)?\s*(?:=|là|la|:)?\s*(\d+(?:[.,]\d+)?)/i);
  const mu = parseLocaleNumber(muMatch?.[1]) ?? 0;

  const fMatch = text.match(/(?:lực\s*kéo|luc\s*keo|f_?keo|f_?kéo|f_?app)\s*(?:=|là|la|:)?\s*(-?\d+(?:[.,]\d+)?)\s*(kN|mN|MN|N)?/i);
  const appliedForce = parseLocaleNumber(fMatch?.[1]) ?? 0;
  const appliedForceUnit = fMatch?.[2] || 'N';

  const g = extractGravity(text);
  const res = solveInclinedPlane({ mass, massUnit, angleDeg, mu, appliedForce, appliedForceUnit, g });
  return res.ok ? res : null;
}

function tryParseForces2D(text: string): PhysicsSolverResult | null {
  const norm = stripDiacriticsLower(text);
  if (!/\b(?:hop\s+luc|can\s+bang\s+luc|force\s+equilibrium|net\s+force)\b/.test(norm)) {
    return null;
  }

  const forces: ForceVectorInput[] = [];
  const forceRegex =
    /(?:F_?(\d+)\s*(?:=|:)?\s*)?(\d+(?:[.,]\d+)?)\s*(kN|mN|MN|N)\b[^,.;\n]{0,24}?(?:góc|goc|∠|angle|θ\d*\s*=)\s*(-?\d+(?:[.,]\d+)?)\s*(?:°|độ|do|deg)?/gi;
  let m: RegExpExecArray | null;
  while ((m = forceRegex.exec(text)) !== null) {
    const mag = parseLocaleNumber(m[2]);
    const ang = parseLocaleNumber(m[4]);
    if (mag !== undefined && ang !== undefined) {
      forces.push({
        label: m[1] ? `F${m[1]}` : `F${forces.length + 1}`,
        magnitude: mag,
        unit: m[3],
        angleDeg: ang,
      });
    }
  }

  if (forces.length === 0) return null;

  const massMatch = text.match(/(?:\bm\s*(?:=|:)?\s*|khối\s*lượng\s*|khoi\s*luong\s*)(\d+(?:[.,]\d+)?)\s*(kg|g)\b/i);
  const mass = parseLocaleNumber(massMatch?.[1]);
  const massUnit = massMatch?.[2];

  const res = solveForceEquilibrium({ forces, mass, massUnit });
  return res.ok ? res : null;
}

function tryParseTorque(text: string): PhysicsSolverResult | null {
  const norm = stripDiacriticsLower(text);
  if (!/\b(?:momen\s+luc|momen\s+xoan|canh\s+tay\s+don|don\s+bay|torque)\b/.test(norm)) {
    return null;
  }

  const rMatch = text.match(/(?:cánh\s*tay\s*đòn|canh\s*tay\s*don|\br_?1?\s*(?:=|:)?)\s*(\d+(?:[.,]\d+)?)\s*(km|m|dm|cm|mm)\b/i);
  const fMatch = text.match(/(?:lực|luc|\bF_?1?\s*(?:=|:)?)\s*(\d+(?:[.,]\d+)?)\s*(kN|mN|MN|N)\b/i);
  const r = parseLocaleNumber(rMatch?.[1]);
  const F = parseLocaleNumber(fMatch?.[1]);
  if (r === undefined || F === undefined) return null;

  const angMatch = text.match(/(?:góc|goc|θ|theta|α)\s*(?:=|:)?\s*(\d+(?:[.,]\d+)?)\s*(?:°|độ|do|deg)?/i);
  const angleDeg = parseLocaleNumber(angMatch?.[1]) ?? 90;

  const r2Match = text.match(/(?:\br_?2|r_?target|khoảng\s*cách\s*r2)\s*(?:=|:)?\s*(\d+(?:[.,]\d+)?)\s*(km|m|dm|cm|mm)?/i);
  const rTarget = parseLocaleNumber(r2Match?.[1]);
  const rTargetUnit = r2Match?.[2] || rMatch?.[2] || 'm';

  const res = solveTorqueAndRotation({
    r,
    rUnit: rMatch?.[2] || 'm',
    F,
    FUnit: fMatch?.[2] || 'N',
    angleDeg,
    rTarget,
    rTargetUnit,
  });
  return res.ok ? res : null;
}

function tryParseWorkEnergy(text: string): PhysicsSolverResult | null {
  const norm = stripDiacriticsLower(text);
  const hasCue =
    /\b(?:dong\s+nang|the\s+nang|co\s+nang|roi\s+tu\s+do|roi\s+tu\s+do\s+cao|lo\s+xo|do\s+cung\s+k|cong\s+co\s+hoc|cong\s+suat|kinetic\s+energy|potential\s+energy)\b/.test(
      norm
    );
  if (!hasCue) return null;

  const mMatch =
    text.match(/(?:\bm\s*(?:=|:)?\s*|khối\s*lượng\s*|khoi\s*luong\s*|vật\s*(?:nặng\s*)?|vat\s*(?:nang\s*)?)(\d+(?:[.,]\d+)?)\s*(kg|g|tấn|tan|lb)\b/i);
  const vMatch =
    text.match(/(?:v_?0?\s*(?:=|:)?\s*|vận\s*tốc\s*|van\s*toc\s*)(\d+(?:[.,]\d+)?)\s*(km\/h|kmh|m\/s|cm\/s|mph)\b/i);
  const hMatch =
    text.match(/(?:\bh_?1?\s*(?:=|:)?\s*|độ\s*cao\s*|do\s*cao\s*)(\d+(?:[.,]\d+)?)\s*(km|m|dm|cm|mm)\b/i);
  const h2Match =
    text.match(/(?:\bh_?2\s*(?:=|:)?\s*|xuống\s*độ\s*cao\s*)(\d+(?:[.,]\d+)?)\s*(km|m|dm|cm|mm)\b/i);
  const kMatch =
    text.match(/(?:độ\s*cứng\s*k?\s*(?:=|:)?|\bk\s*(?:=|:))\s*(\d+(?:[.,]\d+)?)\s*(?:N\/m)?/i);
  const dxMatch =
    text.match(/(?:Δx|delta\s*x|dãn|dan|nén|nen|biến\s*dạng|bien\s*dang)\s*(?:=|:)?\s*(\d+(?:[.,]\d+)?)\s*(m|dm|cm|mm)\b/i);
  const fMatch =
    text.match(/(?:lực\s*(?:kéo\s*)?|luc\s*(?:keo\s*)?|\bF\s*(?:=|:))\s*(\d+(?:[.,]\d+)?)\s*(kN|mN|MN|N)\b/i);
  const sMatch =
    text.match(/(?:quãng\s*đường\s*|quang\s*duong\s*|\bs\s*(?:=|:))\s*(\d+(?:[.,]\d+)?)\s*(km|m|cm)\b/i);
  const tMatch =
    text.match(/(?:thời\s*gian\s*|thoi\s*gian\s*|trong\s*|\bt\s*(?:=|:))\s*(\d+(?:[.,]\d+)?)\s*(h|giờ|gio|min|phút|phut|s|giây|giay)\b/i);

  const g = extractGravity(text);
  const res = solveWorkEnergy({
    mass: parseLocaleNumber(mMatch?.[1]),
    massUnit: mMatch?.[2],
    velocity: parseLocaleNumber(vMatch?.[1]),
    velocityUnit: vMatch?.[2],
    height: parseLocaleNumber(hMatch?.[1]),
    heightUnit: hMatch?.[2],
    targetHeight: parseLocaleNumber(h2Match?.[1]),
    targetHeightUnit: h2Match?.[2],
    springK: parseLocaleNumber(kMatch?.[1]),
    deltaX: parseLocaleNumber(dxMatch?.[1]),
    deltaXUnit: dxMatch?.[2],
    force: parseLocaleNumber(fMatch?.[1]),
    forceUnit: fMatch?.[2],
    distance: parseLocaleNumber(sMatch?.[1]),
    distanceUnit: sMatch?.[2],
    time: parseLocaleNumber(tMatch?.[1]),
    timeUnit: tMatch?.[2],
    g,
  });
  return res.ok ? res : null;
}

function tryParseSUVAT(text: string): PhysicsSolverResult | null {
  const norm = stripDiacriticsLower(text);
  const hasCue =
    /\b(?:suvat|bien\s+doi\s+deu|gia\s+toc|ham\s+phanh|cham\s+dan\s+deu|nhanh\s+dan\s+deu|tu\s+trang\s+thai\s+nghi|v0\s*=)\b/.test(
      norm
    );
  if (!hasCue) return null;

  let v0: number | undefined;
  let v0Unit: string | undefined;
  let v: number | undefined;
  let vUnit: string | undefined;
  let a: number | undefined;
  let aUnit: string | undefined;
  let t: number | undefined;
  let tUnit: string | undefined;
  let s: number | undefined;
  let sUnit: string | undefined;

  if (/\b(?:tu\s+trang\s+thai\s+nghi|bat\s+dau\s+chuyen\s+dong|dung\s+yen)\b/.test(norm)) {
    v0 = 0;
  }
  const v0Match = text.match(/(?:v_?0|v₀|vận\s*tốc\s*(?:ban\s*đầu|đầu)|van\s*toc\s*(?:ban\s*dau|dau)|đang\s*chạy\s*(?:với\s*)?(?:vận\s*tốc\s*)?)\s*(?:=|:|là|la)?\s*(-?\d+(?:[.,]\d+)?)\s*(km\/h|kmh|m\/s|cm\/s|mph)?/i);
  if (v0Match) {
    v0 = parseLocaleNumber(v0Match[1]);
    v0Unit = v0Match[2];
  }

  if (/\b(?:dung\s+lai|dung\s+han|thi\s+dung)\b/.test(norm)) {
    v = 0;
  }
  const vMatch = text.match(/(?:\bv\s*(?:=|:)|vận\s*tốc\s*cuối\s*(?:=|:)?|đạt\s*vận\s*tốc\s*)\s*(-?\d+(?:[.,]\d+)?)\s*(km\/h|kmh|m\/s|cm\/s|mph)?/i);
  if (vMatch) {
    v = parseLocaleNumber(vMatch[1]);
    vUnit = vMatch[2];
  }

  const aMatch = text.match(/(?:gia\s*tốc\s*a?\s*(?:=|:|là|la)?|\ba\s*(?:=|:))\s*(-?\d+(?:[.,]\d+)?)\s*(m\/s\^?2|m\/s²|cm\/s\^?2|g0)?/i);
  if (aMatch) {
    a = parseLocaleNumber(aMatch[1]);
    aUnit = aMatch[2];
    if (a !== undefined && a > 0 && /\b(?:ham\s+phanh|cham\s+dan\s+deu)\b/.test(norm)) {
      a = -a;
    }
  }

  const tMatch = text.match(/(?:thời\s*gian\s*t?\s*(?:=|:)?|sau\s+|\bt\s*(?:=|:))\s*(\d+(?:[.,]\d+)?)\s*(h|giờ|gio|min|phút|phut|s|giây|giay)\b/i);
  if (tMatch) {
    t = parseLocaleNumber(tMatch[1]);
    tUnit = tMatch[2];
  }

  const sMatch = text.match(/(?:quãng\s*đường\s*s?\s*(?:=|:)?|\bs\s*(?:=|:))\s*(\d+(?:[.,]\d+)?)\s*(km|m|cm|mm)\b/i);
  if (sMatch) {
    s = parseLocaleNumber(sMatch[1]);
    sUnit = sMatch[2];
  }

  const knownCount = [v0, v, a, t, s].filter((x) => x !== undefined).length;
  if (knownCount < 3) return null;

  const res = solveSUVAT({ v0, v0Unit, v, vUnit, a, aUnit, t, tUnit, s, sUnit });
  return res.ok ? res : null;
}

export function buildPhysicsContextTag(result: PhysicsSolverResult): string {
  const domainVi = PHYSICS_DOMAIN_LABELS[result.domain];
  const convLine =
    result.conversions.length > 0
      ? `SI_CONV: ${result.conversions.map((c) => `${c.original}->${formatPhysicsNumber(c.siValue)} ${c.siUnit}`).join('; ')}`
      : '';
  const metricsLine = result.metrics
    .slice(0, 7)
    .map((m) => `${m.label}=${m.formatted}`)
    .join(' | ');
  const stepsLine = result.steps.slice(0, 3).join(' -> ');

  const rawTag = [
    `[PHYSICS_SOLVER_RESULT: domain=${result.domain} (${domainVi})`,
    `TITLE="${result.title}"`,
    convLine,
    `METRICS: ${metricsLine}`,
    `FORMULA_LATEX: ${result.latexFormula}`,
    `SUMMARY_LATEX: ${result.latexSummary}`,
    stepsLine ? `STEPS: ${stepsLine}` : '',
    `RULE: Giữ chính xác 100% các số liệu SI trên, trình bày công thức bằng LaTeX ($$...$$, \\pu{...}), giải thích trực giác vật lý ngắn gọn sắc sảo.]`,
  ]
    .filter(Boolean)
    .join(' | ');

  if (rawTag.length <= MAX_PHYSICS_CONTEXT_TAG_CHARS) {
    return rawTag;
  }
  return `${rawTag.slice(0, MAX_PHYSICS_CONTEXT_TAG_CHARS - 2)}…]`;
}

export function buildPhysicsEvidenceSource(result: PhysicsSolverResult): PhysicsEvidenceSource {
  return {
    engineTag: 'local:physics-mechanics',
    title: `Physics & Mechanics Engine (${PHYSICS_DOMAIN_LABELS[result.domain]})`,
    source: 'Local Physics & Mechanics Engine (SI)',
    tier: 1,
    category: 'LOCAL_PHYSICS_ENGINE',
  };
}

export function toPhysicsMessageMeta(
  result: PhysicsSolverResult,
  executionMs: number
): PhysicsMessageMeta {
  return {
    domain: result.domain,
    title: result.title,
    conversions: result.conversions.slice(0, 6),
    metrics: result.metrics.slice(0, 8),
    steps: result.steps.slice(0, 5),
    latexFormula: result.latexFormula.slice(0, 420),
    latexSummary: result.latexSummary.slice(0, 420),
    sympyScript: result.sympyScript.slice(0, 1200),
    plotSeed: result.plotSeed,
    executionMs: Math.max(0, Math.round(executionMs * 100) / 100),
  };
}

/**
 * Main Zero-Token Physics & Mechanics Intent Analyzer (< 2ms).
 * Returns null if the message does not match a solvable physics/unit query or hits a Priority Guard.
 */
export function analyzePhysicsIntent(
  userText: string,
  context?: PhysicsIntentContext
): PhysicsIntentMatch | null {
  const startMs = Date.now();
  const raw = (userText || '').trim();
  if (!raw || raw.length > 1500) return null;

  // Hard exclusion for other slash commands (/py, /sympy, /solve, /redteam, ...)
  if (OTHER_SLASH_COMMAND_GUARD.test(raw)) {
    return null;
  }

  // 1. Explicit /unit slash command
  const unitCmdMatch = raw.match(/^\/unit\s+(.+)$/i);
  if (unitCmdMatch) {
    const body = unitCmdMatch[1].trim();
    const res = tryParseUnitConversionText(body, true);
    if (!res) return null;
    const elapsed = Date.now() - startMs;
    return {
      mode: 'SLASH_UNIT',
      domain: res.domain,
      result: res,
      requestSympyCrossCheck: false,
      contextTag: res.ok ? buildPhysicsContextTag(res) : `[PHYSICS_SOLVER_RESULT: error="${res.error}"]`,
      evidenceSource: buildPhysicsEvidenceSource(res),
      messageMeta: toPhysicsMessageMeta(res, elapsed),
    };
  }

  // 2. Explicit /physics, /phys, /mech slash commands
  const physCmdMatch = raw.match(/^\/(?:physics|phys|mech)\s+(.+)$/i);
  if (physCmdMatch) {
    let body = physCmdMatch[1].trim();
    const requestSympyCrossCheck = /(?:^|\s)--sympy(?:\s|$)/i.test(body);
    body = body.replace(/(?:^|\s)--sympy(?=\s|$)/gi, ' ').trim();

    const solved =
      tryParseUnitConversionText(body, true) ||
      tryParseProjectile(body) ||
      tryParseInclinedPlane(body) ||
      tryParseForces2D(body) ||
      tryParseTorque(body) ||
      tryParseWorkEnergy(body) ||
      tryParseSUVAT(body);

    if (!solved) return null;
    const elapsed = Date.now() - startMs;
    return {
      mode: 'SLASH_PHYSICS',
      domain: solved.domain,
      result: solved,
      requestSympyCrossCheck,
      contextTag: solved.ok ? buildPhysicsContextTag(solved) : `[PHYSICS_SOLVER_RESULT: error="${solved.error}"]`,
      evidenceSource: buildPhysicsEvidenceSource(solved),
      messageMeta: toPhysicsMessageMeta(solved, elapsed),
    };
  }

  // 3. Priority Guards for Natural Language Mode (ZERO false positives on casual/emotional/finance)
  if (
    context?.intentMode === 'STOP_SIGNAL' ||
    context?.intentMode === 'PING' ||
    context?.personaMode === 'COMPANION_MIRROR' ||
    context?.psychState === 'MASKED_SADNESS' ||
    context?.psychState === 'STRESSED_OVERWHELMED' ||
    context?.hasQuantMatch ||
    context?.hasFinancialMatch ||
    context?.hasBudgetMatch ||
    context?.hasRedTeamMatch
  ) {
    return null;
  }

  const normalized = stripDiacriticsLower(raw)
    .replace(/[:;3<>()!?.,~^*_'"`]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized || CASUAL_EXACT_GUARD.has(normalized)) {
    return null;
  }
  if (EMOTIONAL_IDIOM_GUARD.test(raw)) {
    return null;
  }
  if (FINANCE_EXCLUSION_GUARD.test(raw)) {
    return null;
  }

  // Natural language mode requires at least 1 digit so we never guess blindly
  if (!/\d/.test(raw)) {
    return null;
  }

  const solved =
    tryParseUnitConversionText(raw, false) ||
    tryParseProjectile(raw) ||
    tryParseInclinedPlane(raw) ||
    tryParseForces2D(raw) ||
    tryParseTorque(raw) ||
    tryParseWorkEnergy(raw) ||
    tryParseSUVAT(raw);

  if (!solved || !solved.ok) return null;

  const elapsed = Date.now() - startMs;
  return {
    mode: 'NATURAL_PHYSICS',
    domain: solved.domain,
    result: solved,
    requestSympyCrossCheck: false,
    contextTag: buildPhysicsContextTag(solved),
    evidenceSource: buildPhysicsEvidenceSource(solved),
    messageMeta: toPhysicsMessageMeta(solved, elapsed),
  };
}
