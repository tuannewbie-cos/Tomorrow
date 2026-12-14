// services/physicsPlotRouter.ts — Tomorrow v4.30 (Day 34 — Phase 3 STEM Lab)
// Zero-token (< 2ms) Interactive Physics & Function Plotter Intent Router:
// 1) Priority slash commands: /plot & /graph (FUNCTION, PROJECTILE, SHM, WAVE)
// 2) Vietnamese & English natural language detection with smart parameter extraction
// 3) Zero-Collision Priority Guards:
//    - 100% immune to STOP_SIGNAL, PING, COMPANION_MIRROR, MASKED_SADNESS, emotional metaphors
//    - 100% separated from Day 24 MarketChartCard (stocks, crypto, gold, MA20, RSI, timeframes)
//    - Never steals /py, /sympy, /solve, /redteam, /unit, /physics, /phys, /mech
// 4) Bounded context tag ([PHYSICS_PLOT_SPEC: ...] <= 900 chars) & Tier-1 Fact Verification source

import {
  buildPlotSpecFromPhysicsSeed,
  compileSafeMathExpression,
  expressionToSimpleLatex,
  formatPlotNumber,
  parseAndEvaluateMathExpression,
  samplePhysicsPlot,
  sanitizePlotSpecForStorage,
  type PhysicsPlotMode,
  type PhysicsPlotSpec,
  type SampledPhysicsPlot,
} from './physicsPlotterService';

export const MAX_PLOT_CONTEXT_TAG_CHARS = 900;

export const PLOT_MODE_LABELS: Record<PhysicsPlotMode, string> = {
  FUNCTION: 'Hàm số',
  PROJECTILE: 'Ném xiên',
  SHM: 'Dao động',
  WAVE: 'Sóng cơ',
};

export interface PhysicsPlotIntentContext {
  personaMode?: string;
  psychState?: string;
  intentMode?: string;
  hasChartMatch?: boolean;
  hasQuantMatch?: boolean;
  hasFinancialMatch?: boolean;
  hasBudgetMatch?: boolean;
  hasRedTeamMatch?: boolean;
}

export interface PhysicsPlotEvidenceSource {
  engineTag: 'local:physics-plotter';
  title: string;
  source: 'Local Interactive Plotter Engine (SVG)';
  tier: 1;
  category: 'LOCAL_PLOTTER_ENGINE';
}

export interface PhysicsPlotIntentMatch {
  trigger: 'SLASH_PLOT' | 'NATURAL_PLOT' | 'DAY33_SEED_HANDOFF';
  mode: PhysicsPlotMode;
  spec: PhysicsPlotSpec;
  sampled: SampledPhysicsPlot;
  contextTag: string;
  evidenceSource: PhysicsPlotEvidenceSource;
}

const OTHER_SLASH_GUARD = /^\s*\/(?:py|sympy|solve|redteam|unit|physics|phys|mech|chart|briefing|news|market)\b/i;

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

// Metaphorical / emotional idioms (matched against diacritics-stripped lowercase text)
const EMOTIONAL_METAPHOR_GUARD =
  /(?:cuoc\s+doi|len\s+xuong\s+nhu|nhu\s+do\s+thi|song\s+gio|dao\s+dong\s+tam\s+ly|tam\s+trang|tui\s+than|overthinking|met\s+qua|buon\s+qua|chan\s+qua|tram\s+cam|ap\s+luc\s+qua|:\s*\(|:\s*3)/i;

// Strict Day 24 MarketChartCard / Finance isolation guard (matched against diacritics-stripped lowercase text)
const FINANCE_CHART_GUARD =
  /(?:\b(?:fpt|vcb|vic|vhm|hpg|mwg|vnm|tcb|mbb|ssi|acb|bid|ctg|vpb|msn|pnj|btc|bitcoin|eth|ethereum|sol|solana|bnb|xrp|doge|usdt|nvda|aapl|msft|tsla|googl|amzn|meta|spy|qqq|vn-?index|vnindex|vn30|hnx|hose|sjc|xau|xauusd|gc=f|cl=f|ma20|ma50|sma|ema|rsi|macd|bollinger|candlestick|nen\s+nhat|co\s+phieu|chung\s+khoan|gia\s+vang|ty\s+gia|thi\s+truong|crypto|coin|forex|bctc|lai\s+kep|chi\s+tieu)\b|\b(?:1|3|6)\s*thang\b|\b1\s*nam\b|\b(?:1m|3m|6m|1y|1mo|3mo|6mo)\b)/i;

const PLOT_ACTION_CUE =
  /\b(?:ve|mo\s+phong|dung\s+do\s+thi|khao\s+sat\s+va\s+ve|plot|graph|sketch|visualize|hien\s+thi\s+do\s+thi)\b/i;

function stripDiacriticsLower(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function parseNumericToken(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().replace(/,/g, '.');
  const direct = Number(cleaned);
  if (Number.isFinite(direct)) return direct;
  // Support expressions like "2pi", "pi/2", "2*pi"
  const ev = parseAndEvaluateMathExpression(cleaned, 0, 0);
  if (ev.ok && typeof ev.value === 'number' && Number.isFinite(ev.value)) {
    return ev.value;
  }
  return undefined;
}

function extractRangeBracket(text: string): { range?: [number, number]; stripped: string } {
  const m = text.match(/\[\s*([^,\[\]]+)\s*,\s*([^,\[\]]+)\s*\]/);
  if (!m) return { stripped: text };
  const lo = parseNumericToken(m[1]);
  const hi = parseNumericToken(m[2]);
  if (lo !== undefined && hi !== undefined && hi > lo) {
    return {
      range: [lo, hi],
      stripped: (text.slice(0, m.index) + ' ' + text.slice((m.index || 0) + m[0].length)).trim(),
    };
  }
  return { stripped: text };
}

function parseProjectilePlot(body: string): PhysicsPlotSpec | null {
  const norm = stripDiacriticsLower(body);
  const isHorizontal = /\bnem\s+ngang\b/.test(norm);

  let v0 = parseNumericToken(
    body.match(/(?:v_?0|v₀|vận\s*tốc\s*(?:ban\s*đầu|đầu)?|van\s*toc\s*(?:ban\s*dau|dau)?)\s*(?:=|:|là|la)?\s*(\d+(?:[.,]\d+)?)/i)?.[1]
  );
  if (v0 === undefined) {
    v0 = parseNumericToken(body.match(/(\d+(?:[.,]\d+)?)\s*(?:m\/s|km\/h)/i)?.[1]);
  }
  const hasKmH = /\d+(?:[.,]\d+)?\s*km\/h/i.test(body);
  if (v0 !== undefined && hasKmH) {
    v0 = v0 / 3.6;
  }

  let angleDeg = parseNumericToken(
    body.match(/(?:angle|góc|goc|α|alpha)\s*(?:ném|nem|hợp|nghiêng)?\s*(?:=|:|là|la)?\s*(-?\d+(?:[.,]\d+)?)/i)?.[1] ||
      body.match(/(-?\d+(?:[.,]\d+)?)\s*(?:°|độ|deg)\b/i)?.[1]
  );
  if (angleDeg === undefined && isHorizontal) {
    angleDeg = 0;
  }

  const h0 =
    parseNumericToken(
      body.match(/(?:h_?0|h₀|\bh\b|độ\s*cao|do\s*cao)\s*(?:=|:|là|la)?\s*(\d+(?:[.,]\d+)?)/i)?.[1]
    ) ?? (isHorizontal ? 20 : 0);

  const g =
    parseNumericToken(body.match(/\bg\s*(?:=|:|là|la)?\s*(\d+(?:[.,]\d+)?)/i)?.[1]) ?? 9.81;

  // Defaults if user explicitly asked "/plot projectile" or "vẽ quỹ đạo ném xiên" with partial params
  const finalV0 = v0 ?? 25;
  const finalAngle = angleDeg ?? (isHorizontal ? 0 : 45);

  if (finalV0 <= 0 || g <= 0) return null;

  return buildPlotSpecFromPhysicsSeed({
    kind: 'projectile',
    params: { v0: finalV0, angleDeg: finalAngle, h0: Math.max(0, h0), g },
  });
}

function parseShmPlot(body: string): PhysicsPlotSpec | null {
  const norm = stripDiacriticsLower(body);
  const isDampedMention = /\b(?:tat\s+dan|damped|damping)\b/.test(norm);

  const ampMatch = body.match(/(?:\bA\b|biên\s*độ|bien\s*do)\s*(?:=|:|là|la)?\s*(\d+(?:[.,]\d+)?)\s*(cm|m|mm)?/i);
  const amplitude = parseNumericToken(ampMatch?.[1]) ?? 5;
  const unitLabel = ampMatch?.[2] ? ampMatch[2] : '';

  const omegaRaw = body.match(
    /(?:omega|ω|tần\s*số\s*góc|tan\s*so\s*goc)\s*(?:=|:|là|la)?\s*([0-9.,]+(?:\s*\*?\s*(?:pi|π))?|(?:pi|π)(?:\s*\/\s*[0-9.,]+)?)/i
  )?.[1];
  const omega = parseNumericToken(omegaRaw) ?? 2;

  const phiRaw = body.match(
    /(?:phi|φ|pha\s*ban\s*đầu|pha\s*ban\s*dau)\s*(?:=|:|là|la)?\s*(-?[0-9.,]+(?:\s*\*?\s*(?:pi|π)(?:\s*\/\s*[0-9.,]+)?)?|-?(?:pi|π)(?:\s*\/\s*[0-9.,]+)?)/i
  )?.[1];
  const phiRad = parseNumericToken(phiRaw) ?? 0;

  const dampRaw = body.match(/(?:damping|gamma|γ|hệ\s*số\s*tắt\s*dần|he\s*so\s*tat\s*dan)\s*(?:=|:|là|la)?\s*(\d+(?:[.,]\d+)?)/i)?.[1];
  const damping = parseNumericToken(dampRaw) ?? (isDampedMention ? 0.18 : 0);

  const durRaw = body.match(/(?:duration|t_?max|thời\s*gian)\s*(?:=|:)?\s*(\d+(?:[.,]\d+)?)/i)?.[1];
  const duration = parseNumericToken(durRaw);

  if (amplitude <= 0 || omega <= 0) return null;

  const phiStr =
    Math.abs(phiRad) < 1e-6
      ? ''
      : phiRad > 0
        ? ` + ${formatPlotNumber(phiRad, 2)}`
        : ` - ${formatPlotNumber(Math.abs(phiRad), 2)}`;
  const dampStr = damping > 0 ? `e^{-${formatPlotNumber(damping, 2)}t}` : '';
  const latexEquation = `x(t) = ${formatPlotNumber(amplitude, 2)}${dampStr}\\cos(${formatPlotNumber(omega, 2)}t${phiStr})`;

  return sanitizePlotSpecForStorage({
    mode: 'SHM',
    title: damping > 0 ? 'Dao động tắt dần x(t)' : 'Dao động điều hòa x(t)',
    xLabel: 't (s)',
    yLabel: unitLabel ? `x (${unitLabel})` : 'x',
    latexEquation,
    shm: {
      amplitude,
      omega,
      phiRad,
      ...(damping > 0 ? { damping } : {}),
      ...(duration !== undefined ? { duration } : {}),
    },
  });
}

function parseWavePlot(body: string): PhysicsPlotSpec | null {
  const norm = stripDiacriticsLower(body);
  const standing = /\b(?:standing|song\s+dung|giao\s+thoa)\b/.test(norm);

  const amplitude =
    parseNumericToken(body.match(/(?:\bA\b|biên\s*độ|bien\s*do)\s*(?:=|:|là|la)?\s*(\d+(?:[.,]\d+)?)/i)?.[1]) ?? 2;

  const wavelength =
    parseNumericToken(
      body.match(/(?:lambda|λ|bước\s*sóng|buoc\s*song)\s*(?:=|:|là|la)?\s*(\d+(?:[.,]\d+)?)/i)?.[1]
    ) ?? 4;

  const frequency =
    parseNumericToken(
      body.match(/(?:\bf\b|freq|frequency|tần\s*số|tan\s*so)\s*(?:=|:|là|la)?\s*(\d+(?:[.,]\d+)?)/i)?.[1]
    ) ??
    parseNumericToken(body.match(/(\d+(?:[.,]\d+)?)\s*hz\b/i)?.[1]) ??
    1.5;

  const phaseRad =
    parseNumericToken(body.match(/(?:phi|φ|phase)\s*(?:=|:)?\s*(-?\d+(?:[.,]\d+)?)/i)?.[1]) ?? 0;

  if (amplitude <= 0 || wavelength <= 0 || frequency <= 0) return null;

  const k = (2 * Math.PI) / wavelength;
  const omega = 2 * Math.PI * frequency;
  const latexEquation = standing
    ? `y(x,t) = ${formatPlotNumber(2 * amplitude, 2)}\\sin(${formatPlotNumber(k, 2)}x)\\cos(${formatPlotNumber(omega, 2)}t)`
    : `y(x,t) = ${formatPlotNumber(amplitude, 2)}\\sin(${formatPlotNumber(k, 2)}x - ${formatPlotNumber(omega, 2)}t)`;

  return sanitizePlotSpecForStorage({
    mode: 'WAVE',
    title: standing ? 'Mô phỏng Sóng dừng y(x, t)' : 'Mô phỏng Sóng cơ truyền y(x, t)',
    xLabel: 'x (m)',
    yLabel: 'y (m)',
    latexEquation,
    wave: {
      amplitude,
      wavelength,
      frequency,
      ...(Math.abs(phaseRad) > 1e-6 ? { phaseRad } : {}),
      standing,
    },
  });
}

function cleanSingleExpression(raw: string): string {
  return (raw || '')
    .trim()
    .replace(/^(?:hàm\s*số|ham\s*so|hàm|ham|đồ\s*thị|do\s*thi)\s+/i, '')
    .replace(/^(?:y|f\s*\(\s*x\s*\)|g\s*\(\s*x\s*\)|h\s*\(\s*x\s*\))\s*=\s*/i, '')
    .replace(/[.?!]+$/, '')
    .trim();
}

function parseFunctionPlot(body: string): PhysicsPlotSpec | null {
  const { range, stripped } = extractRangeBracket(body);

  // Strip natural language preamble & trailing range prose ("trên [-5, 5]", "với x từ -5 đến 5")
  let exprBody = stripped
    .replace(
      /^(?:hãy\s+|giúp\s+(?:mình|tôi|t|m)\s+)?(?:vẽ|ve|dựng|dung|khảo\s*sát\s*và\s*vẽ|plot|graph|draw|sketch)\s+(?:giúp\s+(?:mình|tôi|t)\s+)?(?:đồ\s*thị|do\s*thi)?\s*(?:hàm\s*số|ham\s*so|hàm|ham|đường\s*cong|duong\s*cong)?\s*/i,
      ''
    )
    .replace(/\b(?:trên\s*(?:đoạn|miền)?|tren\s*(?:doan|mien)?|for|on|with)\s*$/i, '')
    .trim();

  // Also check "trên đoạn -5 đến 5" or "từ -5 đến 5"
  let xRange: [number, number] = range || [-10, 10];
  const proseRange = exprBody.match(
    /\s+(?:trên\s*(?:đoạn|miền)?|tren\s*(?:doan|mien)?|từ|tu|from)\s*(-?[0-9.,]+(?:\s*\*?\s*(?:pi|π))?)\s*(?:đến|den|tới|toi|to)\s*(-?[0-9.,]+(?:\s*\*?\s*(?:pi|π))?)\s*$/i
  );
  if (proseRange) {
    const lo = parseNumericToken(proseRange[1]);
    const hi = parseNumericToken(proseRange[2]);
    if (lo !== undefined && hi !== undefined && hi > lo) {
      xRange = [lo, hi];
      exprBody = exprBody.slice(0, proseRange.index).trim();
    }
  }

  // Split multi-expressions by ",", ";", " và ", " and ", " vs "
  const rawParts = exprBody
    .split(/(?:\s*[,;]\s*|\s+(?:và|va|and|vs)\s+)/i)
    .map(cleanSingleExpression)
    .filter(Boolean)
    .slice(0, 3);

  if (rawParts.length === 0) return null;

  const validExprs: Array<{ expr: string; label: string }> = [];
  for (let i = 0; i < rawParts.length; i++) {
    const candidate = rawParts[i];
    const compiled = compileSafeMathExpression(candidate);
    if (!compiled.ok) {
      return null;
    }
    validExprs.push({
      expr: compiled.normalized,
      label: rawParts.length > 1 ? `f_${i + 1}(x) = ${compiled.normalized}` : `y = ${compiled.normalized}`,
    });
  }

  // Auto-choose nice xRange for pure trig functions when user didn't pass one
  if (
    !range &&
    !proseRange &&
    validExprs.every((e) => /\b(?:sin|cos|tan)\b/i.test(e.expr))
  ) {
    xRange = [-6.283, 6.283];
  }

  const latexEquation =
    validExprs.length === 1
      ? `y = ${expressionToSimpleLatex(validExprs[0].expr)}`
      : validExprs
          .map((e, i) => `f_${i + 1}(x) = ${expressionToSimpleLatex(e.expr)}`)
          .join(', \\quad ');

  return sanitizePlotSpecForStorage({
    mode: 'FUNCTION',
    title:
      validExprs.length === 1
        ? `Đồ thị y = ${validExprs[0].expr}`
        : `So sánh đồ thị (${validExprs.map((e) => e.expr).join(', ')})`,
    xLabel: 'x',
    yLabel: 'y',
    latexEquation,
    expressions: validExprs,
    xRange,
  });
}

export function buildPhysicsPlotContextTag(
  spec: PhysicsPlotSpec,
  sampled: SampledPhysicsPlot
): string {
  const modeVi = PLOT_MODE_LABELS[spec.mode] || spec.mode;
  const metricsStr = sampled.summaryMetrics
    .slice(0, 4)
    .map((m) => `${m.label}=${m.value}`)
    .join(' | ');
  const keyPtsStr = sampled.keyPoints
    .slice(0, 4)
    .map((kp) => kp.label)
    .join('; ');

  const rawTag = [
    `[PHYSICS_PLOT_SPEC: mode=${spec.mode} (${modeVi})`,
    `TITLE="${spec.title}"`,
    `EQ_LATEX=${spec.latexEquation}`,
    metricsStr ? `METRICS: ${metricsStr}` : '',
    keyPtsStr ? `KEY_POINTS: ${keyPtsStr}` : '',
    `RULE: Đồ thị SVG tương tác đã hiển thị trực tiếp bên dưới. Giữ chính xác 100% phương trình & đặc trưng trên, giải thích ngắn gọn trực giác toán-vật lý bằng LaTeX ($$...$$).]`,
  ]
    .filter(Boolean)
    .join(' | ');

  if (rawTag.length <= MAX_PLOT_CONTEXT_TAG_CHARS) {
    return rawTag;
  }
  return `${rawTag.slice(0, MAX_PLOT_CONTEXT_TAG_CHARS - 2)}…]`;
}

export function buildPhysicsPlotEvidenceSource(spec: PhysicsPlotSpec): PhysicsPlotEvidenceSource {
  return {
    engineTag: 'local:physics-plotter',
    title: `Interactive Physics Plotter (${PLOT_MODE_LABELS[spec.mode] || spec.mode})`,
    source: 'Local Interactive Plotter Engine (SVG)',
    tier: 1,
    category: 'LOCAL_PLOTTER_ENGINE',
  };
}

/**
 * Main Zero-Token Interactive Physics Plotter Intent Analyzer (< 2ms).
 * Returns null if not a math/physics plot request or blocked by Priority Guards.
 */
export function analyzePhysicsPlotIntent(
  userText: string,
  context?: PhysicsPlotIntentContext
): PhysicsPlotIntentMatch | null {
  const raw = (userText || '').trim();
  if (!raw || raw.length > 600) return null;

  // Hard exclusion for other slash commands (/py, /sympy, /solve, /redteam, /unit, /physics, ...)
  if (OTHER_SLASH_GUARD.test(raw)) {
    return null;
  }

  // 1. Priority Slash Commands: /plot or /graph
  const slashMatch = raw.match(/^\/(?:plot|graph)\s+(.+)$/i);
  if (slashMatch) {
    const body = slashMatch[1].trim();
    const normBody = stripDiacriticsLower(body);
    let spec: PhysicsPlotSpec | null = null;

    if (/^(?:projectile|nem\s+xien|nem\s+ngang)\b/.test(normBody)) {
      spec = parseProjectilePlot(body);
    } else if (/^(?:shm|dao\s+dong|oscillator)\b/.test(normBody)) {
      spec = parseShmPlot(body);
    } else if (/^(?:wave|song\b|standing\s+wave)\b/.test(normBody)) {
      spec = parseWavePlot(body);
    } else {
      spec = parseFunctionPlot(body);
    }

    if (!spec) return null;
    const sampled = samplePhysicsPlot(spec);
    if (!sampled.ok) return null;

    return {
      trigger: 'SLASH_PLOT',
      mode: spec.mode,
      spec,
      sampled,
      contextTag: buildPhysicsPlotContextTag(spec, sampled),
      evidenceSource: buildPhysicsPlotEvidenceSource(spec),
    };
  }

  // 2. Priority Guards for Natural Language Mode
  if (
    context?.intentMode === 'STOP_SIGNAL' ||
    context?.intentMode === 'PING' ||
    context?.personaMode === 'COMPANION_MIRROR' ||
    context?.psychState === 'MASKED_SADNESS' ||
    context?.psychState === 'STRESSED_OVERWHELMED' ||
    context?.hasChartMatch ||
    context?.hasQuantMatch ||
    context?.hasFinancialMatch ||
    context?.hasBudgetMatch ||
    context?.hasRedTeamMatch
  ) {
    return null;
  }

  const norm = stripDiacriticsLower(raw);
  const normClean = norm
    .replace(/[:;3<>()!?.,~^*_'"`]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normClean || CASUAL_EXACT_GUARD.has(normClean)) {
    return null;
  }

  if (EMOTIONAL_METAPHOR_GUARD.test(norm)) {
    return null;
  }

  if (FINANCE_CHART_GUARD.test(norm)) {
    return null;
  }

  // Must express an explicit plot/graph/simulation action
  if (!PLOT_ACTION_CUE.test(norm)) {
    return null;
  }

  let spec: PhysicsPlotSpec | null = null;

  if (/\b(?:nem\s+xien|nem\s+ngang|projectile|quy\s+dao\s+nem)\b/.test(norm)) {
    spec = parseProjectilePlot(raw);
  } else if (/\b(?:dao\s+dong\s+dieu\s+hoa|dao\s+dong\s+tat\s+dan|shm|con\s+lac\s+lo\s+xo)\b/.test(norm)) {
    spec = parseShmPlot(raw);
  } else if (/\b(?:song\s+dung|song\s+co|song\s+hinh\s+sin|song\s+truyen|buoc\s+song|standing\s+wave|sine\s+wave)\b/.test(norm)) {
    spec = parseWavePlot(raw);
  } else if (/\b(?:do\s+thi|ham\s+so|plot|graph)\b/.test(norm) || /\by\s*=/.test(norm)) {
    spec = parseFunctionPlot(raw);
  }

  if (!spec) return null;
  const sampled = samplePhysicsPlot(spec);
  if (!sampled.ok) return null;

  return {
    trigger: 'NATURAL_PLOT',
    mode: spec.mode,
    spec,
    sampled,
    contextTag: buildPhysicsPlotContextTag(spec, sampled),
    evidenceSource: buildPhysicsPlotEvidenceSource(spec),
  };
}
