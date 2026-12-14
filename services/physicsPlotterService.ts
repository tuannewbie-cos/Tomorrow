// services/physicsPlotterService.ts — Tomorrow v4.30 (Day 34 — Phase 3 STEM Lab)
// Pure TypeScript (< 3ms, 0-token, 0-eval) Interactive Math & Physics Plotter Engine:
// 1) Zero-eval Tokenizer + Recursive Descent Math Parser with strict security allowlist
// 2) Compact PhysicsPlotSpec (<= 1500 bytes persisted in CHAT_SESSIONS_V2, zero point arrays stored)
// 3) 4 Local Physics Samplers & Analyzers: FUNCTION (asymptote-aware + roots/extrema),
//    PROJECTILE (1-to-1 Day 33 plotSeed interop), SHM (damped/undamped x/v/a), WAVE (traveling/standing)
// 4) NaN-proof SVG Geometry Mapper (buildSvgPlotGeometry) + standalone .SVG exporter
// Runs identically in Browser/WKWebView and Node.js (train_simulator.js).

import type { PhysicsPlotSeed } from './physicsMechanicsService';

export type PhysicsPlotMode = 'FUNCTION' | 'PROJECTILE' | 'SHM' | 'WAVE';

export interface PhysicsPlotSpec {
  mode: PhysicsPlotMode;
  title: string;
  xLabel: string;
  yLabel: string;
  latexEquation: string; // Chuẩn LaTeX render bằng KaTeX (Ngày 32)
  // Chế độ FUNCTION (1–3 đường)
  expressions?: Array<{ expr: string; label?: string }>;
  xRange?: [number, number]; // Mặc định [-10, 10]
  // Chế độ PROJECTILE (tương thích 1-1 với plotSeed Ngày 33)
  projectile?: { v0: number; angleDeg: number; h0: number; g: number };
  // Chế độ SHM (Dao động điều hòa / tắt dần)
  shm?: { amplitude: number; omega: number; phiRad: number; damping?: number; duration?: number };
  // Chế độ WAVE (Sóng truyền / Sóng dừng)
  wave?: {
    amplitude: number;
    wavelength: number;
    frequency: number;
    phaseRad?: number;
    standing?: boolean;
    xMax?: number;
  };
}

export interface MathEvalResult {
  ok: boolean;
  value?: number;
  error?: 'INVALID_EXPRESSION' | 'NON_FINITE';
  message?: string;
}

export interface CompiledMathExpression {
  ok: true;
  normalized: string;
  evaluate: (x: number, t?: number) => number;
}

export interface FailedMathExpression {
  ok: false;
  error: 'INVALID_EXPRESSION';
  message: string;
}

export type MathCompileResult = CompiledMathExpression | FailedMathExpression;

export interface PlotSamplePoint {
  x: number;
  y: number;
  t?: number;
  vx?: number;
  vy?: number;
  speed?: number;
  v?: number;
  a?: number;
  keRatio?: number;
  peRatio?: number;
}

export interface PlotSeries {
  id: string;
  label: string;
  role: 'primary' | 'secondary' | 'tertiary' | 'reference';
  dashed?: boolean;
  points: PlotSamplePoint[];
  segments: PlotSamplePoint[][];
}

export interface PlotKeyPoint {
  x: number;
  y: number;
  label: string;
  kind: 'root' | 'extrema' | 'y_intercept' | 'start' | 'peak' | 'landing' | 'node' | 'antinode';
}

export interface PlotSummaryMetric {
  label: string;
  value: string;
}

export interface SampledPhysicsPlot {
  ok: boolean;
  spec: PhysicsPlotSpec;
  series: PlotSeries[];
  keyPoints: PlotKeyPoint[];
  summaryMetrics: PlotSummaryMetric[];
  xDomain: [number, number];
  yDomain: [number, number];
  timeSec?: number;
  error?: string;
}

export interface SamplePlotOptions {
  samples?: number;
  timeSec?: number;
  showOptimal45?: boolean;
  shmLayers?: { x?: boolean; v?: boolean; a?: boolean };
}

export interface SvgTick {
  value: number;
  pos: number;
  label: string;
}

export interface SvgMappedSeries {
  id: string;
  label: string;
  role: PlotSeries['role'];
  dashed?: boolean;
  pathSegments: string[];
  pathD: string;
  screenPoints: Array<{ sx: number; sy: number; point: PlotSamplePoint }>;
}

export interface SvgMappedKeyPoint {
  sx: number;
  sy: number;
  keyPoint: PlotKeyPoint;
}

export interface SvgPlotGeometry {
  width: number;
  height: number;
  plotLeft: number;
  plotRight: number;
  plotTop: number;
  plotBottom: number;
  plotWidth: number;
  plotHeight: number;
  xDomain: [number, number];
  yDomain: [number, number];
  xTicks: SvgTick[];
  yTicks: SvgTick[];
  originX: number | null;
  originY: number | null;
  series: SvgMappedSeries[];
  keyPoints: SvgMappedKeyPoint[];
  mapX: (x: number) => number;
  mapY: (y: number) => number;
  unmapX: (sx: number) => number;
}

export interface ShmStateAtTime {
  t: number;
  x: number;
  v: number;
  a: number;
  keRatio: number;
  peRatio: number;
  envelope: number;
}

// ==================== 1. ZERO-EVAL SAFE MATH PARSER ====================

const MAX_EXPRESSION_LENGTH = 180;
const MAX_AST_DEPTH = 32;

const SAFE_FUNCTIONS = new Map<string, (v: number) => number>([
  ['sin', Math.sin],
  ['cos', Math.cos],
  ['tan', Math.tan],
  ['asin', Math.asin],
  ['acos', Math.acos],
  ['atan', Math.atan],
  ['sinh', Math.sinh],
  ['cosh', Math.cosh],
  ['tanh', Math.tanh],
  ['sqrt', Math.sqrt],
  ['abs', Math.abs],
  ['ln', Math.log],
  ['log', (v: number) => (typeof Math.log10 === 'function' ? Math.log10(v) : Math.log(v) / Math.LN10)],
  ['exp', Math.exp],
  ['floor', Math.floor],
  ['ceil', Math.ceil],
]);

const SAFE_CONSTANTS = new Map<string, number>([
  ['pi', Math.PI],
  ['π', Math.PI],
  ['e', Math.E],
]);

const SAFE_VARIABLES = new Set<string>(['x', 't']);

const BLOCKED_IDENTIFIERS = new Set<string>([
  'process',
  'window',
  'global',
  'globalthis',
  'document',
  'eval',
  'function',
  'constructor',
  '__proto__',
  'prototype',
  'fetch',
  'require',
  'import',
  'alert',
  'console',
]);

type TokenType = 'NUMBER' | 'FUNC' | 'CONST' | 'VAR' | 'OP' | 'LPAREN' | 'RPAREN';

interface MathToken {
  type: TokenType;
  value: string;
  num?: number;
}

type AstNode =
  | { kind: 'num'; value: number }
  | { kind: 'var'; name: 'x' | 't' }
  | { kind: 'unary'; op: '+' | '-'; arg: AstNode }
  | { kind: 'binary'; op: '+' | '-' | '*' | '/' | '^'; left: AstNode; right: AstNode }
  | { kind: 'call'; fnName: string; arg: AstNode };

function normalizeMathInput(raw: string): string {
  return (raw || '')
    .trim()
    .replace(/−|–|—/g, '-')
    .replace(/×|·/g, '*')
    .replace(/÷/g, '/')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3');
}

function tokenizeMathExpression(raw: string): { ok: true; tokens: MathToken[]; normalized: string } | FailedMathExpression {
  const normalized = normalizeMathInput(raw);
  if (!normalized || normalized.length > MAX_EXPRESSION_LENGTH) {
    return {
      ok: false,
      error: 'INVALID_EXPRESSION',
      message: 'Biểu thức trống hoặc quá dài.',
    };
  }

  // Hard security reject: any forbidden character (quotes, brackets, braces, semicolons, assignment, underscores, etc.)
  if (/[;=\[\]{}"'`\\$!@#%&|<>?:~_]/.test(normalized)) {
    return {
      ok: false,
      error: 'INVALID_EXPRESSION',
      message: 'Chứa ký tự không hợp lệ cho biểu thức toán học.',
    };
  }

  const rawTokens: MathToken[] = [];
  let i = 0;
  const len = normalized.length;

  while (i < len) {
    const ch = normalized[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Number literal (digits with at most one decimal dot)
    if (/[0-9]/.test(ch) || (ch === '.' && i + 1 < len && /[0-9]/.test(normalized[i + 1]))) {
      let start = i;
      let dotCount = 0;
      while (i < len && (/[0-9]/.test(normalized[i]) || normalized[i] === '.')) {
        if (normalized[i] === '.') dotCount++;
        if (dotCount > 1) {
          return { ok: false, error: 'INVALID_EXPRESSION', message: 'Số thập phân không hợp lệ.' };
        }
        i++;
      }
      const slice = normalized.slice(start, i);
      const parsed = Number(slice);
      if (!Number.isFinite(parsed)) {
        return { ok: false, error: 'INVALID_EXPRESSION', message: 'Hằng số không hợp lệ.' };
      }
      rawTokens.push({ type: 'NUMBER', value: slice, num: parsed });
      continue;
    }

    // Reject standalone dot (e.g. process.exit)
    if (ch === '.') {
      return {
        ok: false,
        error: 'INVALID_EXPRESSION',
        message: 'Không cho phép truy cập thuộc tính bằng dấu chấm.',
      };
    }

    // Operators and parentheses
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      rawTokens.push({ type: 'OP', value: ch });
      i++;
      continue;
    }
    if (ch === '(') {
      rawTokens.push({ type: 'LPAREN', value: '(' });
      i++;
      continue;
    }
    if (ch === ')') {
      rawTokens.push({ type: 'RPAREN', value: ')' });
      i++;
      continue;
    }

    // Pi symbol
    if (ch === 'π') {
      rawTokens.push({ type: 'CONST', value: 'π', num: Math.PI });
      i++;
      continue;
    }

    // Identifiers: functions, constants, variables
    if (/[a-zA-Z]/.test(ch)) {
      let start = i;
      while (i < len && /[a-zA-Z]/.test(normalized[i])) {
        i++;
      }
      const ident = normalized.slice(start, i).toLowerCase();

      if (BLOCKED_IDENTIFIERS.has(ident)) {
        return {
          ok: false,
          error: 'INVALID_EXPRESSION',
          message: `Định danh bị chặn vì an toàn: ${ident}`,
        };
      }

      if (SAFE_FUNCTIONS.has(ident)) {
        rawTokens.push({ type: 'FUNC', value: ident });
        continue;
      }
      if (SAFE_CONSTANTS.has(ident)) {
        rawTokens.push({ type: 'CONST', value: ident, num: SAFE_CONSTANTS.get(ident)! });
        continue;
      }
      if (SAFE_VARIABLES.has(ident)) {
        rawTokens.push({ type: 'VAR', value: ident });
        continue;
      }

      // Support concise implicit math like "pix" or "ex" ONLY when cleanly decomposed into known tokens?
      // Security-first: reject unknown multi-letter identifiers so strings like "alert" or "foo" always fail.
      return {
        ok: false,
        error: 'INVALID_EXPRESSION',
        message: `Hàm hoặc biến không được hỗ trợ: ${ident}`,
      };
    }

    // Anything else is rejected
    return {
      ok: false,
      error: 'INVALID_EXPRESSION',
      message: `Ký tự không được hỗ trợ: ${ch}`,
    };
  }

  if (rawTokens.length === 0) {
    return { ok: false, error: 'INVALID_EXPRESSION', message: 'Biểu thức rỗng.' };
  }

  // Insert smart implicit multiplication tokens:
  // 2x -> 2*x, 3sin(x) -> 3*sin(x), 2(x+1) -> 2*(x+1), (x+1)(x-1) -> (x+1)*(x-1), 2pi -> 2*pi, x sin(x) -> x*sin(x)
  const tokens: MathToken[] = [];
  for (let idx = 0; idx < rawTokens.length; idx++) {
    const cur = rawTokens[idx];
    if (idx > 0) {
      const prev = rawTokens[idx - 1];
      const prevCanEndTerm =
        prev.type === 'NUMBER' ||
        prev.type === 'VAR' ||
        prev.type === 'CONST' ||
        prev.type === 'RPAREN';
      const curCanStartTerm =
        cur.type === 'NUMBER' ||
        cur.type === 'VAR' ||
        cur.type === 'CONST' ||
        cur.type === 'FUNC' ||
        cur.type === 'LPAREN';

      if (prevCanEndTerm && curCanStartTerm) {
        tokens.push({ type: 'OP', value: '*' });
      }
    }
    tokens.push(cur);
  }

  return { ok: true, tokens, normalized };
}

function parseTokensToAst(tokens: MathToken[]): { ok: true; ast: AstNode } | FailedMathExpression {
  let pos = 0;

  const peek = (): MathToken | undefined => tokens[pos];
  const consume = (): MathToken => tokens[pos++];

  const parseExpression = (depth: number): AstNode => {
    if (depth > MAX_AST_DEPTH) throw new Error('DEPTH_EXCEEDED');
    let left = parseTerm(depth + 1);
    while (true) {
      const tok = peek();
      if (tok && tok.type === 'OP' && (tok.value === '+' || tok.value === '-')) {
        consume();
        const right = parseTerm(depth + 1);
        left = { kind: 'binary', op: tok.value, left, right };
      } else {
        break;
      }
    }
    return left;
  };

  const parseTerm = (depth: number): AstNode => {
    if (depth > MAX_AST_DEPTH) throw new Error('DEPTH_EXCEEDED');
    let left = parseUnary(depth + 1);
    while (true) {
      const tok = peek();
      if (tok && tok.type === 'OP' && (tok.value === '*' || tok.value === '/')) {
        consume();
        const right = parseUnary(depth + 1);
        left = { kind: 'binary', op: tok.value, left, right };
      } else {
        break;
      }
    }
    return left;
  };

  // Unary precedence below power so -x^2 === -(x^2), while 2^-3 === 2^(-3)
  const parseUnary = (depth: number): AstNode => {
    if (depth > MAX_AST_DEPTH) throw new Error('DEPTH_EXCEEDED');
    const tok = peek();
    if (tok && tok.type === 'OP' && (tok.value === '+' || tok.value === '-')) {
      consume();
      const arg = parseUnary(depth + 1);
      return { kind: 'unary', op: tok.value, arg };
    }
    return parsePower(depth + 1);
  };

  // Right-associative exponentiation: a^b^c === a^(b^c)
  const parsePower = (depth: number): AstNode => {
    if (depth > MAX_AST_DEPTH) throw new Error('DEPTH_EXCEEDED');
    const base = parsePrimary(depth + 1);
    const tok = peek();
    if (tok && tok.type === 'OP' && tok.value === '^') {
      consume();
      const exponent = parseUnary(depth + 1);
      return { kind: 'binary', op: '^', left: base, right: exponent };
    }
    return base;
  };

  const parsePrimary = (depth: number): AstNode => {
    if (depth > MAX_AST_DEPTH) throw new Error('DEPTH_EXCEEDED');
    const tok = peek();
    if (!tok) throw new Error('UNEXPECTED_EOF');

    if (tok.type === 'NUMBER' || tok.type === 'CONST') {
      consume();
      return { kind: 'num', value: tok.num! };
    }

    if (tok.type === 'VAR') {
      consume();
      return { kind: 'var', name: tok.value === 't' ? 't' : 'x' };
    }

    if (tok.type === 'FUNC') {
      consume();
      const next = peek();
      if (!next || next.type !== 'LPAREN') {
        throw new Error('EXPECTED_FUNC_PAREN');
      }
      consume(); // '('
      const arg = parseExpression(depth + 1);
      const close = peek();
      if (!close || close.type !== 'RPAREN') {
        throw new Error('EXPECTED_CLOSE_PAREN');
      }
      consume(); // ')'
      return { kind: 'call', fnName: tok.value, arg };
    }

    if (tok.type === 'LPAREN') {
      consume();
      const inner = parseExpression(depth + 1);
      const close = peek();
      if (!close || close.type !== 'RPAREN') {
        throw new Error('EXPECTED_CLOSE_PAREN');
      }
      consume();
      return inner;
    }

    throw new Error('UNEXPECTED_TOKEN');
  };

  try {
    const ast = parseExpression(0);
    if (pos !== tokens.length) {
      return {
        ok: false,
        error: 'INVALID_EXPRESSION',
        message: 'Cú pháp biểu thức dư token không hợp lệ.',
      };
    }
    return { ok: true, ast };
  } catch {
    return {
      ok: false,
      error: 'INVALID_EXPRESSION',
      message: 'Cú pháp biểu thức toán học không hợp lệ.',
    };
  }
}

function evalAstNode(node: AstNode, x: number, t: number): number {
  switch (node.kind) {
    case 'num':
      return node.value;
    case 'var':
      return node.name === 't' ? t : x;
    case 'unary': {
      const v = evalAstNode(node.arg, x, t);
      return node.op === '-' ? -v : v;
    }
    case 'binary': {
      const l = evalAstNode(node.left, x, t);
      const r = evalAstNode(node.right, x, t);
      switch (node.op) {
        case '+':
          return l + r;
        case '-':
          return l - r;
        case '*':
          return l * r;
        case '/':
          return r === 0 ? Number.NaN : l / r;
        case '^':
          return Math.pow(l, r);
      }
      return Number.NaN;
    }
    case 'call': {
      const fn = SAFE_FUNCTIONS.get(node.fnName);
      if (!fn) return Number.NaN;
      const argVal = evalAstNode(node.arg, x, t);
      return fn(argVal);
    }
  }
}

export function compileSafeMathExpression(expr: string): MathCompileResult {
  const tokenized = tokenizeMathExpression(expr);
  if (!tokenized.ok) return tokenized;
  const parsed = parseTokensToAst(tokenized.tokens);
  if (!parsed.ok) return parsed;
  const { ast } = parsed;
  return {
    ok: true,
    normalized: tokenized.normalized,
    evaluate: (x: number, t: number = x) => evalAstNode(ast, x, t),
  };
}

/**
 * Zero-eval safe mathematical expression evaluator.
 * Rejects any unsafe JS identifiers/symbols cleanly without throwing.
 */
export function parseAndEvaluateMathExpression(
  expr: string,
  x: number = 0,
  t: number = x
): MathEvalResult {
  const compiled = compileSafeMathExpression(expr);
  if (!compiled.ok) {
    return { ok: false, error: 'INVALID_EXPRESSION', message: compiled.message };
  }
  const value = compiled.evaluate(x, t);
  if (!Number.isFinite(value)) {
    return { ok: false, error: 'NON_FINITE', value: Number.NaN };
  }
  return { ok: true, value };
}

// ==================== 2. FORMATTING & SPEC HELPERS ====================

export function formatPlotNumber(val: number, digits = 3): string {
  if (!Number.isFinite(val)) return '—';
  if (Math.abs(val) < 1e-10) return '0';
  const abs = Math.abs(val);
  if (abs >= 1e5 || (abs > 0 && abs < 1e-3)) {
    return val.toExponential(2);
  }
  const factor = Math.pow(10, digits);
  const rounded = Math.round(val * factor) / factor;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

export function expressionToSimpleLatex(expr: string): string {
  const cleaned = normalizeMathInput(expr);
  return cleaned
    .replace(/\bpi\b|π/gi, '\\pi')
    .replace(/\bsqrt\(([^()]+)\)/gi, '\\sqrt{$1}')
    .replace(/\b(sin|cos|tan|asin|acos|atan|sinh|cosh|tanh|ln|log|exp)\b/gi, '\\$1')
    .replace(/\*/g, ' \\cdot ');
}

export function sanitizePlotSpecForStorage(spec: PhysicsPlotSpec): PhysicsPlotSpec {
  const clean: PhysicsPlotSpec = {
    mode: spec.mode,
    title: String(spec.title || 'Đồ thị Vật lý').slice(0, 96),
    xLabel: String(spec.xLabel || 'x').slice(0, 32),
    yLabel: String(spec.yLabel || 'y').slice(0, 32),
    latexEquation: String(spec.latexEquation || '').slice(0, 260),
  };

  if (spec.mode === 'FUNCTION' && Array.isArray(spec.expressions)) {
    clean.expressions = spec.expressions.slice(0, 3).map((e) => ({
      expr: String(e.expr || '').slice(0, 120),
      ...(e.label ? { label: String(e.label).slice(0, 48) } : {}),
    }));
    if (spec.xRange && spec.xRange.length === 2) {
      clean.xRange = [
        Number.isFinite(spec.xRange[0]) ? spec.xRange[0] : -10,
        Number.isFinite(spec.xRange[1]) ? spec.xRange[1] : 10,
      ];
    }
  } else if (spec.mode === 'PROJECTILE' && spec.projectile) {
    clean.projectile = {
      v0: Number(spec.projectile.v0) || 20,
      angleDeg: Number(spec.projectile.angleDeg) || 45,
      h0: Math.max(0, Number(spec.projectile.h0) || 0),
      g: Math.max(0.1, Number(spec.projectile.g) || 9.81),
    };
  } else if (spec.mode === 'SHM' && spec.shm) {
    clean.shm = {
      amplitude: Math.max(0.01, Number(spec.shm.amplitude) || 5),
      omega: Math.max(0.05, Number(spec.shm.omega) || 2),
      phiRad: Number(spec.shm.phiRad) || 0,
      ...(spec.shm.damping !== undefined ? { damping: Math.max(0, Number(spec.shm.damping) || 0) } : {}),
      ...(spec.shm.duration !== undefined ? { duration: Math.min(30, Math.max(2, Number(spec.shm.duration) || 10)) } : {}),
    };
  } else if (spec.mode === 'WAVE' && spec.wave) {
    clean.wave = {
      amplitude: Math.max(0.05, Number(spec.wave.amplitude) || 2),
      wavelength: Math.max(0.1, Number(spec.wave.wavelength) || 4),
      frequency: Math.max(0.05, Number(spec.wave.frequency) || 1.5),
      ...(spec.wave.phaseRad !== undefined ? { phaseRad: Number(spec.wave.phaseRad) || 0 } : {}),
      standing: Boolean(spec.wave.standing),
      ...(spec.wave.xMax !== undefined ? { xMax: Math.max(0.5, Number(spec.wave.xMax) || 10) } : {}),
    };
  }

  return clean;
}

/**
 * Day 33 -> Day 34 Handoff: converts PhysicsPlotSeed (from solveProjectileMotion)
 * into a ready-to-render PhysicsPlotSpec.
 */
export function buildPlotSpecFromPhysicsSeed(plotSeed?: PhysicsPlotSeed | null): PhysicsPlotSpec | null {
  if (!plotSeed || plotSeed.kind !== 'projectile' || !plotSeed.params) {
    return null;
  }
  const v0 = Number(plotSeed.params.v0);
  const angleDeg = Number(plotSeed.params.angleDeg);
  const h0 = Number(plotSeed.params.h0 ?? 0);
  const g = Number(plotSeed.params.g ?? 9.81);

  if (!Number.isFinite(v0) || v0 <= 0 || !Number.isFinite(angleDeg) || !Number.isFinite(g) || g <= 0) {
    return null;
  }

  const isHorizontal = Math.abs(angleDeg) < 1e-6;
  const title = isHorizontal ? 'Quỹ đạo Ném ngang' : 'Quỹ đạo Ném xiên';
  const latexEquation = isHorizontal
    ? `y(x) = ${formatPlotNumber(h0, 2)} - \\frac{${formatPlotNumber(g, 2)}}{2 \\cdot ${formatPlotNumber(v0, 2)}^2} x^2`
    : `y(x) = ${h0 > 0 ? `${formatPlotNumber(h0, 2)} + ` : ''}x\\tan(${formatPlotNumber(angleDeg, 1)}^\\circ) - \\frac{${formatPlotNumber(g, 2)}}{2 \\cdot ${formatPlotNumber(v0, 2)}^2 \\cos^2(${formatPlotNumber(angleDeg, 1)}^\\circ)} x^2`;

  return sanitizePlotSpecForStorage({
    mode: 'PROJECTILE',
    title,
    xLabel: 'x (m)',
    yLabel: 'y (m)',
    latexEquation,
    projectile: { v0, angleDeg, h0: Math.max(0, h0), g },
  });
}

// ==================== 3. FOUR PHYSICS SAMPLERS & ANALYZERS ====================

export function evaluateShmAtTime(
  shm: NonNullable<PhysicsPlotSpec['shm']>,
  t: number
): ShmStateAtTime {
  const A = Math.max(1e-6, shm.amplitude);
  const omega = Math.max(1e-6, shm.omega);
  const phi = shm.phiRad ?? 0;
  const gamma = Math.max(0, shm.damping ?? 0);
  const safeT = Math.max(0, t);

  const envelope = A * Math.exp(-gamma * safeT);
  const phase = omega * safeT + phi;
  const cosP = Math.cos(phase);
  const sinP = Math.sin(phase);

  const x = envelope * cosP;
  const v = -envelope * (gamma * cosP + omega * sinP);
  const a =
    envelope *
    ((gamma * gamma - omega * omega) * cosP + 2 * gamma * omega * sinP);

  // Instantaneous normalized energy split (PE ~ x^2, KE ~ (v/omega)^2)
  const peRaw = x * x;
  const keRaw = (v / omega) * (v / omega);
  const totalE = peRaw + keRaw;
  const peRatio = totalE > 1e-12 ? peRaw / totalE : 0.5;
  const keRatio = totalE > 1e-12 ? keRaw / totalE : 0.5;

  return { t: safeT, x, v, a, keRatio, peRatio, envelope };
}

function computePercentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.max(0, Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1))));
  return sorted[idx];
}

function sampleFunctionMode(
  spec: PhysicsPlotSpec,
  options?: SamplePlotOptions
): SampledPhysicsPlot {
  const exprList = (spec.expressions || []).slice(0, 3);
  if (exprList.length === 0) {
    return {
      ok: false,
      spec,
      series: [],
      keyPoints: [],
      summaryMetrics: [],
      xDomain: [-10, 10],
      yDomain: [-10, 10],
      error: 'Không có biểu thức hàm số để vẽ.',
    };
  }

  let xMin = spec.xRange?.[0] ?? -10;
  let xMax = spec.xRange?.[1] ?? 10;
  if (!Number.isFinite(xMin) || !Number.isFinite(xMax) || xMax <= xMin) {
    xMin = -10;
    xMax = 10;
  }
  const sampleCount = Math.max(60, Math.min(400, options?.samples ?? 240));
  const step = (xMax - xMin) / (sampleCount - 1);

  const roles: Array<PlotSeries['role']> = ['primary', 'secondary', 'tertiary'];
  const series: PlotSeries[] = [];
  const allKeyPoints: PlotKeyPoint[] = [];
  const allFiniteY: number[] = [];

  for (let sIdx = 0; sIdx < exprList.length; sIdx++) {
    const item = exprList[sIdx];
    const compiled = compileSafeMathExpression(item.expr);
    if (!compiled.ok) {
      return {
        ok: false,
        spec,
        series: [],
        keyPoints: [],
        summaryMetrics: [],
        xDomain: [xMin, xMax],
        yDomain: [-10, 10],
        error: compiled.message,
      };
    }

    const rawPoints: Array<{ x: number; y: number }> = [];
    const finiteYForSeries: number[] = [];

    for (let i = 0; i < sampleCount; i++) {
      const x = xMin + i * step;
      const y = compiled.evaluate(x, x);
      if (Number.isFinite(y) && Math.abs(y) < 1e6) {
        rawPoints.push({ x, y });
        finiteYForSeries.push(y);
      } else {
        rawPoints.push({ x, y: Number.NaN });
      }
    }

    const sortedY = [...finiteYForSeries].sort((a, b) => a - b);
    const p10 = computePercentile(sortedY, 0.1);
    const p90 = computePercentile(sortedY, 0.9);
    const robustSpan = Math.max(2, p90 - p10);
    const clipLimit = Math.max(25, robustSpan * 4.5);
    const medianY = computePercentile(sortedY, 0.5);
    const jumpThreshold = Math.max(10, robustSpan * 2.2);

    // Split segments cleanly across NaN / Infinity / vertical asymptotes (e.g. 1/x, tan(x))
    const segments: PlotSamplePoint[][] = [];
    const validPoints: PlotSamplePoint[] = [];
    let currentSeg: PlotSamplePoint[] = [];

    for (let i = 0; i < rawPoints.length; i++) {
      const pt = rawPoints[i];
      const isOutlierAsymptote = !Number.isFinite(pt.y) || Math.abs(pt.y - medianY) > clipLimit;
      if (isOutlierAsymptote) {
        if (currentSeg.length > 0) {
          segments.push(currentSeg);
          currentSeg = [];
        }
        continue;
      }

      if (currentSeg.length > 0) {
        const prev = currentSeg[currentSeg.length - 1];
        const dy = Math.abs(pt.y - prev.y);
        const signFlip = (prev.y > 0 && pt.y < 0) || (prev.y < 0 && pt.y > 0);
        // Detect asymptote discontinuity: huge jump (especially with sign flip or probe midpoint divergence)
        let isDiscontinuous = false;
        if (dy > jumpThreshold) {
          const midX = 0.5 * (prev.x + pt.x);
          const midY = compiled.evaluate(midX, midX);
          if (
            !Number.isFinite(midY) ||
            Math.abs(midY - medianY) > clipLimit ||
            (signFlip && Math.abs(midY) > Math.max(Math.abs(prev.y), Math.abs(pt.y)) * 0.8)
          ) {
            isDiscontinuous = true;
          }
        }
        if (isDiscontinuous) {
          segments.push(currentSeg);
          currentSeg = [];
        }
      }

      const samplePt: PlotSamplePoint = { x: pt.x, y: pt.y };
      currentSeg.push(samplePt);
      validPoints.push(samplePt);
      allFiniteY.push(pt.y);
    }

    if (currentSeg.length > 0) {
      segments.push(currentSeg);
    }

    series.push({
      id: `fn-${sIdx}`,
      label: item.label || `f${exprList.length > 1 ? sIdx + 1 : ''}(x) = ${item.expr}`,
      role: roles[sIdx] || 'tertiary',
      dashed: sIdx === 1,
      points: validPoints,
      segments,
    });

    // Analyze key points (roots, extrema, y-intercept) for primary function (and roots for 2nd if clean)
    if (sIdx === 0) {
      // Y-intercept (0, f(0))
      if (xMin <= 0 && xMax >= 0) {
        const y0 = compiled.evaluate(0, 0);
        if (Number.isFinite(y0) && Math.abs(y0 - medianY) <= clipLimit) {
          allKeyPoints.push({
            x: 0,
            y: y0,
            label: `Giao Oy (0, ${formatPlotNumber(y0, 2)})`,
            kind: 'y_intercept',
          });
        }
      }

      const rootsFound: PlotKeyPoint[] = [];
      const extremaFound: PlotKeyPoint[] = [];

      for (const seg of segments) {
        for (let i = 0; i < seg.length; i++) {
          const cur = seg[i];
          // Near-exact root on grid
          if (Math.abs(cur.y) < 1e-7) {
            if (!rootsFound.some((r) => Math.abs(r.x - cur.x) < step * 1.5)) {
              rootsFound.push({
                x: cur.x,
                y: 0,
                label: `Nghiệm x ≈ ${formatPlotNumber(cur.x, 3)}`,
                kind: 'root',
              });
            }
          }
          // Sign-change bisection (12 steps)
          if (i > 0) {
            const prev = seg[i - 1];
            if ((prev.y < 0 && cur.y > 0) || (prev.y > 0 && cur.y < 0)) {
              let a = prev.x;
              let b = cur.x;
              let fa = prev.y;
              for (let iter = 0; iter < 12; iter++) {
                const mid = 0.5 * (a + b);
                const fm = compiled.evaluate(mid, mid);
                if (!Number.isFinite(fm)) break;
                if (Math.abs(fm) < 1e-10) {
                  a = mid;
                  b = mid;
                  break;
                }
                if ((fa < 0 && fm < 0) || (fa > 0 && fm > 0)) {
                  a = mid;
                  fa = fm;
                } else {
                  b = mid;
                }
              }
              const rootX = 0.5 * (a + b);
              const rootY = compiled.evaluate(rootX, rootX);
              if (
                Number.isFinite(rootY) &&
                Math.abs(rootY) < Math.max(0.5, robustSpan * 0.15) &&
                !rootsFound.some((r) => Math.abs(r.x - rootX) < step * 1.5)
              ) {
                rootsFound.push({
                  x: rootX,
                  y: 0,
                  label: `Nghiệm x ≈ ${formatPlotNumber(rootX, 3)}`,
                  kind: 'root',
                });
              }
            }
          }

          // Local extrema
          if (i > 0 && i < seg.length - 1) {
            const prev = seg[i - 1];
            const next = seg[i + 1];
            const isMax = cur.y > prev.y && cur.y > next.y;
            const isMin = cur.y < prev.y && cur.y < next.y;
            if ((isMax || isMin) && !extremaFound.some((e) => Math.abs(e.x - cur.x) < step * 2)) {
              extremaFound.push({
                x: cur.x,
                y: cur.y,
                label: `${isMax ? 'Cực đại' : 'Cực tiểu'} (${formatPlotNumber(cur.x, 2)}, ${formatPlotNumber(cur.y, 2)})`,
                kind: 'extrema',
              });
            }
          }
        }
      }

      allKeyPoints.push(...rootsFound.slice(0, 6), ...extremaFound.slice(0, 6));
    }
  }

  let yMin = -5;
  let yMax = 5;
  if (allFiniteY.length > 0) {
    const sortedAll = [...allFiniteY].sort((a, b) => a - b);
    const lo = computePercentile(sortedAll, 0.02);
    const hi = computePercentile(sortedAll, 0.98);
    yMin = lo;
    yMax = hi;
    if (Math.abs(yMax - yMin) < 1e-9) {
      yMin = yMin - 1;
      yMax = yMax + 1;
    } else {
      const pad = (yMax - yMin) * 0.1;
      yMin -= pad;
      yMax += pad;
    }
  }

  const rootCount = allKeyPoints.filter((k) => k.kind === 'root').length;
  const extremaCount = allKeyPoints.filter((k) => k.kind === 'extrema').length;
  const summaryMetrics: PlotSummaryMetric[] = [
    { label: 'Miền x', value: `[${formatPlotNumber(xMin, 2)}, ${formatPlotNumber(xMax, 2)}]` },
    { label: 'Số đường', value: `${series.length}` },
    { label: 'Nghiệm thực', value: rootCount > 0 ? `${rootCount} điểm` : 'Không có' },
    { label: 'Cực trị', value: extremaCount > 0 ? `${extremaCount} điểm` : 'Đơn điệu' },
  ];

  return {
    ok: true,
    spec,
    series,
    keyPoints: allKeyPoints,
    summaryMetrics,
    xDomain: [xMin, xMax],
    yDomain: [yMin, yMax],
  };
}

function sampleProjectileMode(
  spec: PhysicsPlotSpec,
  options?: SamplePlotOptions
): SampledPhysicsPlot {
  const p = spec.projectile;
  if (!p || !Number.isFinite(p.v0) || p.v0 <= 0 || !Number.isFinite(p.g) || p.g <= 0) {
    return {
      ok: false,
      spec,
      series: [],
      keyPoints: [],
      summaryMetrics: [],
      xDomain: [0, 10],
      yDomain: [0, 10],
      error: 'Tham số ném xiên không hợp lệ.',
    };
  }

  const v0 = p.v0;
  const angleDeg = Math.max(-85, Math.min(89, p.angleDeg));
  const h0 = Math.max(0, p.h0);
  const g = p.g;
  const alphaRad = (angleDeg * Math.PI) / 180;
  const v0x = v0 * Math.cos(alphaRad);
  const v0y = v0 * Math.sin(alphaRad);

  const tPeak = v0y > 0 ? v0y / g : 0;
  const Hmax = h0 + (v0y > 0 ? (v0y * v0y) / (2 * g) : 0);
  const disc = v0y * v0y + 2 * g * h0;
  const T = Math.max(1e-4, (v0y + Math.sqrt(Math.max(0, disc))) / g);
  const L = Math.max(0, v0x * T);
  const xPeak = v0x * tPeak;
  const vyImpact = v0y - g * T;
  const vImpact = Math.hypot(v0x, vyImpact);

  const sampleCount = Math.max(60, Math.min(240, options?.samples ?? 160));
  const points: PlotSamplePoint[] = [];
  for (let i = 0; i < sampleCount; i++) {
    const t = (i / (sampleCount - 1)) * T;
    const x = v0x * t;
    const y = Math.max(0, h0 + v0y * t - 0.5 * g * t * t);
    const vy = v0y - g * t;
    const speed = Math.hypot(v0x, vy);
    points.push({ x, y, t, vx: v0x, vy, speed });
  }

  const series: PlotSeries[] = [
    {
      id: 'projectile-main',
      label: `Quỹ đạo (${formatPlotNumber(angleDeg, 1)}°, v₀=${formatPlotNumber(v0, 2)} m/s)`,
      role: 'primary',
      points,
      segments: [points],
    },
  ];

  let maxRangeX = L;
  let maxHeightY = Hmax;

  // Optional 45° reference optimal trajectory
  if (options?.showOptimal45) {
    const rad45 = Math.PI / 4;
    const v45x = v0 * Math.cos(rad45);
    const v45y = v0 * Math.sin(rad45);
    const T45 = (v45y + Math.sqrt(Math.max(0, v45y * v45y + 2 * g * h0))) / g;
    const L45 = v45x * T45;
    const H45 = h0 + (v45y * v45y) / (2 * g);
    const refPoints: PlotSamplePoint[] = [];
    for (let i = 0; i < 100; i++) {
      const t = (i / 99) * T45;
      const x = v45x * t;
      const y = Math.max(0, h0 + v45y * t - 0.5 * g * t * t);
      const vy = v45y - g * t;
      refPoints.push({ x, y, t, vx: v45x, vy, speed: Math.hypot(v45x, vy) });
    }
    series.push({
      id: 'projectile-ref-45',
      label: 'Tham chiếu tối ưu 45°',
      role: 'reference',
      dashed: true,
      points: refPoints,
      segments: [refPoints],
    });
    maxRangeX = Math.max(maxRangeX, L45);
    maxHeightY = Math.max(maxHeightY, H45);
  }

  const keyPoints: PlotKeyPoint[] = [
    {
      x: 0,
      y: h0,
      label: `Xuất phát (0, ${formatPlotNumber(h0, 2)} m)`,
      kind: 'start',
    },
  ];
  if (v0y > 1e-6) {
    keyPoints.push({
      x: xPeak,
      y: Hmax,
      label: `Đỉnh (${formatPlotNumber(xPeak, 2)} m, ${formatPlotNumber(Hmax, 2)} m)`,
      kind: 'peak',
    });
  }
  keyPoints.push({
    x: L,
    y: 0,
    label: `Chạm đất (${formatPlotNumber(L, 2)} m, 0)`,
    kind: 'landing',
  });

  const safeMaxX = Math.max(1, maxRangeX) * 1.08;
  const safeMaxY = Math.max(1, maxHeightY) * 1.15;

  const summaryMetrics: PlotSummaryMetric[] = [
    { label: 'Độ cao H_max', value: `${formatPlotNumber(Hmax, 2)} m` },
    { label: 'Tầm xa L', value: `${formatPlotNumber(L, 2)} m` },
    { label: 'Thời gian T', value: `${formatPlotNumber(T, 2)} s` },
    { label: 'Vận tốc chạm', value: `${formatPlotNumber(vImpact, 2)} m/s` },
  ];

  return {
    ok: true,
    spec,
    series,
    keyPoints,
    summaryMetrics,
    xDomain: [0, safeMaxX],
    yDomain: [0, safeMaxY],
  };
}

function sampleShmMode(spec: PhysicsPlotSpec, options?: SamplePlotOptions): SampledPhysicsPlot {
  const s = spec.shm;
  if (!s || !Number.isFinite(s.amplitude) || s.amplitude <= 0 || !Number.isFinite(s.omega) || s.omega <= 0) {
    return {
      ok: false,
      spec,
      series: [],
      keyPoints: [],
      summaryMetrics: [],
      xDomain: [0, 10],
      yDomain: [-5, 5],
      error: 'Tham số dao động điều hòa không hợp lệ.',
    };
  }

  const A = s.amplitude;
  const omega = s.omega;
  const gamma = Math.max(0, s.damping ?? 0);
  const T = (2 * Math.PI) / omega;
  const freq = 1 / T;
  const vMax = A * omega;
  const aMax = A * omega * omega;
  const duration = Math.min(30, Math.max(2, s.duration ?? 2.5 * T));

  const layers = {
    x: options?.shmLayers?.x ?? true,
    v: options?.shmLayers?.v ?? false,
    a: options?.shmLayers?.a ?? false,
  };

  const sampleCount = Math.max(80, Math.min(320, options?.samples ?? 220));
  const xPoints: PlotSamplePoint[] = [];
  const vPoints: PlotSamplePoint[] = [];
  const aPoints: PlotSamplePoint[] = [];

  for (let i = 0; i < sampleCount; i++) {
    const t = (i / (sampleCount - 1)) * duration;
    const st = evaluateShmAtTime(s, t);
    xPoints.push({ x: t, y: st.x, t, v: st.v, a: st.a, keRatio: st.keRatio, peRatio: st.peRatio });
    vPoints.push({ x: t, y: st.v, t, v: st.v, a: st.a, keRatio: st.keRatio, peRatio: st.peRatio });
    aPoints.push({ x: t, y: st.a, t, v: st.v, a: st.a, keRatio: st.keRatio, peRatio: st.peRatio });
  }

  const series: PlotSeries[] = [];
  let maxAbsY = A;

  if (layers.x) {
    series.push({
      id: 'shm-x',
      label: 'Li độ x(t)',
      role: 'primary',
      points: xPoints,
      segments: [xPoints],
    });
  }
  if (layers.v) {
    series.push({
      id: 'shm-v',
      label: 'Vận tốc v(t)',
      role: 'secondary',
      dashed: true,
      points: vPoints,
      segments: [vPoints],
    });
    maxAbsY = Math.max(maxAbsY, vMax);
  }
  if (layers.a) {
    series.push({
      id: 'shm-a',
      label: 'Gia tốc a(t)',
      role: 'tertiary',
      dashed: true,
      points: aPoints,
      segments: [aPoints],
    });
    maxAbsY = Math.max(maxAbsY, aMax);
  }

  if (series.length === 0) {
    series.push({
      id: 'shm-x',
      label: 'Li độ x(t)',
      role: 'primary',
      points: xPoints,
      segments: [xPoints],
    });
  }

  // Mark peaks/troughs & initial state of x(t)
  const keyPoints: PlotKeyPoint[] = [];
  if (xPoints.length > 0) {
    keyPoints.push({
      x: 0,
      y: xPoints[0].y,
      label: `t=0: x=${formatPlotNumber(xPoints[0].y, 2)}`,
      kind: 'start',
    });
  }
  for (let i = 1; i < xPoints.length - 1 && keyPoints.length < 6; i++) {
    const prev = xPoints[i - 1];
    const cur = xPoints[i];
    const next = xPoints[i + 1];
    if ((cur.y > prev.y && cur.y > next.y) || (cur.y < prev.y && cur.y < next.y)) {
      keyPoints.push({
        x: cur.x,
        y: cur.y,
        label: `Biên (${formatPlotNumber(cur.x, 2)}s, ${formatPlotNumber(cur.y, 2)})`,
        kind: 'extrema',
      });
    }
  }

  const yBound = Math.max(1, maxAbsY) * 1.15;
  const summaryMetrics: PlotSummaryMetric[] = [
    { label: 'Chu kỳ T', value: `${formatPlotNumber(T, 3)} s` },
    { label: 'Tần số f', value: `${formatPlotNumber(freq, 3)} Hz` },
    { label: 'v_max', value: `${formatPlotNumber(vMax, 2)}` },
    { label: gamma > 0 ? 'Tắt dần γ' : 'a_max', value: gamma > 0 ? `${formatPlotNumber(gamma, 3)} s⁻¹` : `${formatPlotNumber(aMax, 2)}` },
  ];

  return {
    ok: true,
    spec,
    series,
    keyPoints,
    summaryMetrics,
    xDomain: [0, duration],
    yDomain: [-yBound, yBound],
  };
}

function sampleWaveMode(spec: PhysicsPlotSpec, options?: SamplePlotOptions): SampledPhysicsPlot {
  const w = spec.wave;
  if (
    !w ||
    !Number.isFinite(w.amplitude) ||
    w.amplitude <= 0 ||
    !Number.isFinite(w.wavelength) ||
    w.wavelength <= 0 ||
    !Number.isFinite(w.frequency) ||
    w.frequency <= 0
  ) {
    return {
      ok: false,
      spec,
      series: [],
      keyPoints: [],
      summaryMetrics: [],
      xDomain: [0, 10],
      yDomain: [-3, 3],
      error: 'Tham số sóng cơ không hợp lệ.',
    };
  }

  const A = w.amplitude;
  const lambda = w.wavelength;
  const freq = w.frequency;
  const phi = w.phaseRad ?? 0;
  const standing = Boolean(w.standing);
  const k = (2 * Math.PI) / lambda;
  const omega = 2 * Math.PI * freq;
  const speed = lambda * freq;
  const xMax = Math.max(lambda, w.xMax ?? 2.5 * lambda);
  const timeSec = options?.timeSec ?? 0;

  const sampleCount = Math.max(80, Math.min(320, options?.samples ?? 220));
  const points: PlotSamplePoint[] = [];

  for (let i = 0; i < sampleCount; i++) {
    const x = (i / (sampleCount - 1)) * xMax;
    const y = standing
      ? 2 * A * Math.sin(k * x) * Math.cos(omega * timeSec)
      : A * Math.sin(k * x - omega * timeSec + phi);
    points.push({ x, y, t: timeSec });
  }

  const series: PlotSeries[] = [
    {
      id: standing ? 'wave-standing' : 'wave-traveling',
      label: standing ? 'Sóng dừng y(x, t)' : 'Sóng truyền y(x, t)',
      role: 'primary',
      points,
      segments: [points],
    },
  ];

  // For standing wave, also include dashed static envelope ±2A sin(kx)
  const keyPoints: PlotKeyPoint[] = [];
  if (standing) {
    const envPos: PlotSamplePoint[] = [];
    for (let i = 0; i < 120; i++) {
      const x = (i / 119) * xMax;
      envPos.push({ x, y: Math.abs(2 * A * Math.sin(k * x)) });
    }
    series.push({
      id: 'wave-envelope',
      label: 'Đường bao bụng sóng',
      role: 'reference',
      dashed: true,
      points: envPos,
      segments: [envPos],
    });

    // Mark Nodes (x = n * lambda / 2) and Antinodes (x = (n + 0.5) * lambda / 2)
    const halfLambda = lambda / 2;
    for (let n = 0; n * halfLambda <= xMax + 1e-6 && keyPoints.length < 10; n++) {
      const nodeX = n * halfLambda;
      keyPoints.push({
        x: nodeX,
        y: 0,
        label: `Nút sóng x=${formatPlotNumber(nodeX, 2)} m`,
        kind: 'node',
      });
      const antiX = (n + 0.5) * halfLambda;
      if (antiX <= xMax - 1e-6 && keyPoints.length < 10) {
        const antiY = 2 * A * Math.sin(k * antiX) * Math.cos(omega * timeSec);
        keyPoints.push({
          x: antiX,
          y: antiY,
          label: `Bụng sóng x=${formatPlotNumber(antiX, 2)} m`,
          kind: 'antinode',
        });
      }
    }
  }

  const maxAmp = standing ? 2 * A : A;
  const yBound = Math.max(1, maxAmp) * 1.18;

  const summaryMetrics: PlotSummaryMetric[] = [
    { label: 'Bước sóng λ', value: `${formatPlotNumber(lambda, 2)} m` },
    { label: 'Tần số f', value: `${formatPlotNumber(freq, 2)} Hz` },
    { label: 'Tốc độ v = λf', value: `${formatPlotNumber(speed, 2)} m/s` },
    { label: 'Loại sóng', value: standing ? 'Sóng dừng' : 'Sóng truyền' },
  ];

  return {
    ok: true,
    spec,
    series,
    keyPoints,
    summaryMetrics,
    xDomain: [0, xMax],
    yDomain: [-yBound, yBound],
    timeSec,
  };
}

export function samplePhysicsPlot(
  spec: PhysicsPlotSpec,
  options?: SamplePlotOptions
): SampledPhysicsPlot {
  switch (spec.mode) {
    case 'FUNCTION':
      return sampleFunctionMode(spec, options);
    case 'PROJECTILE':
      return sampleProjectileMode(spec, options);
    case 'SHM':
      return sampleShmMode(spec, options);
    case 'WAVE':
      return sampleWaveMode(spec, options);
    default:
      return {
        ok: false,
        spec,
        series: [],
        keyPoints: [],
        summaryMetrics: [],
        xDomain: [-10, 10],
        yDomain: [-10, 10],
        error: 'Chế độ đồ thị không được hỗ trợ.',
      };
  }
}

// ==================== 4. NAN-PROOF SVG GEOMETRY MAPPER ====================

function generateNiceTicks(minVal: number, maxVal: number, targetCount = 5): number[] {
  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal) || maxVal <= minVal) {
    return [0];
  }
  const span = maxVal - minVal;
  const rawStep = span / Math.max(2, targetCount);
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  let niceNorm = 1;
  if (norm <= 1.5) niceNorm = 1;
  else if (norm <= 3) niceNorm = 2;
  else if (norm <= 7) niceNorm = 5;
  else niceNorm = 10;
  const step = niceNorm * mag;

  const first = Math.ceil(minVal / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let v = first; v <= maxVal + step * 1e-6 && ticks.length < 14; v += step) {
    ticks.push(Math.abs(v) < step * 1e-7 ? 0 : v);
  }
  return ticks.length > 0 ? ticks : [minVal, (minVal + maxVal) / 2, maxVal];
}

export interface SvgPadding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export function buildSvgPlotGeometry(
  sampled: SampledPhysicsPlot,
  width = 620,
  height = 250,
  padding: SvgPadding = { top: 18, right: 20, bottom: 32, left: 46 }
): SvgPlotGeometry {
  const safeW = Number.isFinite(width) && width > 80 ? width : 620;
  const safeH = Number.isFinite(height) && height > 80 ? height : 250;
  const plotLeft = padding.left;
  const plotRight = Math.max(plotLeft + 20, safeW - padding.right);
  const plotTop = padding.top;
  const plotBottom = Math.max(plotTop + 20, safeH - padding.bottom);
  const plotWidth = plotRight - plotLeft;
  const plotHeight = plotBottom - plotTop;

  let [xMin, xMax] = sampled.xDomain || [-10, 10];
  let [yMin, yMax] = sampled.yDomain || [-5, 5];

  if (!Number.isFinite(xMin) || !Number.isFinite(xMax)) {
    xMin = -10;
    xMax = 10;
  }
  if (Math.abs(xMax - xMin) < 1e-9) {
    xMin -= 1;
    xMax += 1;
  }
  if (!Number.isFinite(yMin) || !Number.isFinite(yMax)) {
    yMin = -5;
    yMax = 5;
  }
  if (Math.abs(yMax - yMin) < 1e-9) {
    yMin -= 1;
    yMax += 1;
  }

  const xSpan = xMax - xMin;
  const ySpan = yMax - yMin;

  const mapX = (x: number): number => {
    if (!Number.isFinite(x)) return plotLeft;
    return plotLeft + ((x - xMin) / xSpan) * plotWidth;
  };
  const mapY = (y: number): number => {
    if (!Number.isFinite(y)) return plotBottom;
    const clamped = Math.max(yMin - ySpan * 0.2, Math.min(yMax + ySpan * 0.2, y));
    return plotBottom - ((clamped - yMin) / ySpan) * plotHeight;
  };
  const unmapX = (sx: number): number => {
    const clamped = Math.max(plotLeft, Math.min(plotRight, sx));
    return xMin + ((clamped - plotLeft) / plotWidth) * xSpan;
  };

  const xTicks: SvgTick[] = generateNiceTicks(xMin, xMax, 6).map((v) => ({
    value: v,
    pos: Math.round(mapX(v) * 100) / 100,
    label: formatPlotNumber(v, 2),
  }));

  const yTicks: SvgTick[] = generateNiceTicks(yMin, yMax, 5).map((v) => ({
    value: v,
    pos: Math.round(mapY(v) * 100) / 100,
    label: formatPlotNumber(v, 2),
  }));

  const originX = xMin <= 0 && xMax >= 0 ? Math.round(mapX(0) * 100) / 100 : null;
  const originY = yMin <= 0 && yMax >= 0 ? Math.round(mapY(0) * 100) / 100 : null;

  const mappedSeries: SvgMappedSeries[] = (sampled.series || []).map((ser) => {
    const pathSegments: string[] = [];
    for (const seg of ser.segments) {
      if (seg.length === 0) continue;
      const cmds: string[] = [];
      for (let i = 0; i < seg.length; i++) {
        const pt = seg[i];
        if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
        const sx = Math.round(mapX(pt.x) * 100) / 100;
        const sy = Math.round(mapY(pt.y) * 100) / 100;
        if (!Number.isFinite(sx) || !Number.isFinite(sy)) continue;
        cmds.push(`${cmds.length === 0 ? 'M' : 'L'} ${sx} ${sy}`);
      }
      if (cmds.length >= 2) {
        pathSegments.push(cmds.join(' '));
      }
    }

    const screenPoints = ser.points
      .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
      .map((point) => ({
        sx: Math.round(mapX(point.x) * 100) / 100,
        sy: Math.round(mapY(point.y) * 100) / 100,
        point,
      }));

    return {
      id: ser.id,
      label: ser.label,
      role: ser.role,
      dashed: ser.dashed,
      pathSegments,
      pathD: pathSegments.join(' '),
      screenPoints,
    };
  });

  const mappedKeyPoints: SvgMappedKeyPoint[] = (sampled.keyPoints || [])
    .filter((kp) => Number.isFinite(kp.x) && Number.isFinite(kp.y))
    .map((keyPoint) => ({
      sx: Math.round(mapX(keyPoint.x) * 100) / 100,
      sy: Math.round(mapY(keyPoint.y) * 100) / 100,
      keyPoint,
    }))
    .filter(
      (kp) =>
        kp.sx >= plotLeft - 2 &&
        kp.sx <= plotRight + 2 &&
        kp.sy >= plotTop - 2 &&
        kp.sy <= plotBottom + 2
    );

  return {
    width: safeW,
    height: safeH,
    plotLeft,
    plotRight,
    plotTop,
    plotBottom,
    plotWidth,
    plotHeight,
    xDomain: [xMin, xMax],
    yDomain: [yMin, yMax],
    xTicks,
    yTicks,
    originX,
    originY,
    series: mappedSeries,
    keyPoints: mappedKeyPoints,
    mapX,
    mapY,
    unmapX,
  };
}

// ==================== 5. STANDALONE .SVG EXPORT BUILDER ====================

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildStandaloneSvgMarkup(
  sampled: SampledPhysicsPlot,
  themeMode: 'dark' | 'light' = 'dark'
): string {
  const width = 720;
  const height = 340;
  const geom = buildSvgPlotGeometry(sampled, width, height, {
    top: 42,
    right: 26,
    bottom: 42,
    left: 54,
  });

  const isDark = themeMode === 'dark';
  const bg = isDark ? '#141417' : '#FFFFFF';
  const grid = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
  const axis = isDark ? 'rgba(255,255,255,0.32)' : 'rgba(0,0,0,0.32)';
  const txtPrimary = isDark ? '#F4F4F5' : '#111113';
  const txtMuted = isDark ? '#A1A1AA' : '#52525B';
  const primaryStroke = isDark ? '#F4F4F5' : '#111113';
  const emberAccent = isDark ? '#D97757' : '#C2593B';
  const secondaryStroke = isDark ? '#A1A1AA' : '#52525B';

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`
  );
  parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="${bg}" rx="12" />`);
  parts.push(
    `<text x="${geom.plotLeft}" y="24" fill="${txtPrimary}" font-family="ui-sans-serif, -apple-system, sans-serif" font-size="13" font-weight="600">${escapeXml(sampled.spec.title)}</text>`
  );

  // Grid & ticks
  for (const xt of geom.xTicks) {
    parts.push(
      `<line x1="${xt.pos}" y1="${geom.plotTop}" x2="${xt.pos}" y2="${geom.plotBottom}" stroke="${grid}" stroke-width="1" />`
    );
    parts.push(
      `<text x="${xt.pos}" y="${geom.plotBottom + 16}" fill="${txtMuted}" font-family="ui-monospace, Menlo, monospace" font-size="10" text-anchor="middle">${escapeXml(xt.label)}</text>`
    );
  }
  for (const yt of geom.yTicks) {
    parts.push(
      `<line x1="${geom.plotLeft}" y1="${yt.pos}" x2="${geom.plotRight}" y2="${yt.pos}" stroke="${grid}" stroke-width="1" />`
    );
    parts.push(
      `<text x="${geom.plotLeft - 8}" y="${yt.pos + 3.5}" fill="${txtMuted}" font-family="ui-monospace, Menlo, monospace" font-size="10" text-anchor="end">${escapeXml(yt.label)}</text>`
    );
  }

  // Axes
  if (geom.originX !== null) {
    parts.push(
      `<line x1="${geom.originX}" y1="${geom.plotTop}" x2="${geom.originX}" y2="${geom.plotBottom}" stroke="${axis}" stroke-width="1.4" />`
    );
  }
  if (geom.originY !== null) {
    parts.push(
      `<line x1="${geom.plotLeft}" y1="${geom.originY}" x2="${geom.plotRight}" y2="${geom.originY}" stroke="${axis}" stroke-width="1.4" />`
    );
  }

  // Axis labels
  parts.push(
    `<text x="${geom.plotRight}" y="${height - 10}" fill="${txtMuted}" font-family="ui-sans-serif, sans-serif" font-size="10.5" text-anchor="end">${escapeXml(sampled.spec.xLabel)}</text>`
  );
  parts.push(
    `<text x="${geom.plotLeft}" y="${geom.plotTop - 6}" fill="${txtMuted}" font-family="ui-sans-serif, sans-serif" font-size="10.5" text-anchor="start">${escapeXml(sampled.spec.yLabel)}</text>`
  );

  // Curves
  for (const s of geom.series) {
    const stroke =
      s.role === 'primary'
        ? primaryStroke
        : s.role === 'secondary'
          ? emberAccent
          : secondaryStroke;
    const sw = s.role === 'primary' ? '2.2' : '1.6';
    const dash = s.dashed ? ' stroke-dasharray="6 4"' : '';
    for (const segD of s.pathSegments) {
      parts.push(
        `<path d="${segD}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${dash} />`
      );
    }
  }

  // Key points
  for (const kp of geom.keyPoints) {
    const fill = kp.keyPoint.kind === 'peak' || kp.keyPoint.kind === 'extrema' ? emberAccent : primaryStroke;
    parts.push(`<circle cx="${kp.sx}" cy="${kp.sy}" r="3.6" fill="${fill}" stroke="${bg}" stroke-width="1.5" />`);
  }

  parts.push('</svg>');
  return parts.join('\n');
}
