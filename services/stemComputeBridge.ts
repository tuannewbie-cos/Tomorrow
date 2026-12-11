// services/stemComputeBridge.ts — Tomorrow v4.27 (Day 31 — Phase 3 STEM Lab)
// Zero-token (< 2ms) STEM Compute Intent Router, Safe Math-to-SymPy Translator,
// Context Tag Composer (<= 1200 chars), and Tier-1 Fact Verification Bridge.

import {
  executePythonInPyodide,
  validatePythonCode,
  type PyodideExecOptions,
  type PyodideExecResult,
  type PyodideSupportedPackage,
} from './pyodideRuntimeService';

export type StemComputeTaskType =
  | 'PYTHON_EXEC'
  | 'EQUATION_SOLVE'
  | 'DERIVATIVE'
  | 'INTEGRAL'
  | 'SIMPLIFY'
  | 'EXPAND'
  | 'LIMIT'
  | 'MATRIX_NUMPY';

export interface StemIntentContext {
  personaMode?: string;
  psychState?: string;
  intentMode?: string;
  hasQuantMatch?: boolean;
  hasFinancialMatch?: boolean;
  hasBudgetMatch?: boolean;
  hasRedTeamMatch?: boolean;
}

export interface StemComputeIntentResult {
  shouldRun: boolean;
  mode?: 'EXPLICIT_COMMAND' | 'NATURAL_SYMBOLIC';
  taskType?: StemComputeTaskType;
  taskLabel?: string;
  pureDirectExec?: boolean;
  pythonCode?: string;
  packages?: Array<PyodideSupportedPackage>;
  originalExpression?: string;
  skipReason?: string;
}

/**
 * Compact persisted metadata stored on ChatMessage.pyodideResult (CHAT_SESSIONS_V2 safe).
 */
export interface PyodideMessageResult {
  taskType: StemComputeTaskType;
  taskLabel: string;
  ok: boolean;
  resultText?: string;
  latex?: string;
  numericValue?: number;
  stdout: string;
  stderr: string;
  code: string;
  packagesUsed: string[];
  executionMs: number;
  timedOut?: boolean;
  blockedReason?: string;
  error?: string;
}

export interface StemComputeEvidenceSource {
  engineTag: 'local:pyodide-wasm';
  title: string;
  source: 'Pyodide WASM (SymPy/NumPy)';
  tier: 1;
  category: 'LOCAL_WASM_PYODIDE';
}

export interface StemComputeRunOutput {
  intent: StemComputeIntentResult;
  execResult: PyodideExecResult;
  messageMeta: PyodideMessageResult;
  contextTag: string;
  evidenceSource: StemComputeEvidenceSource;
}

export const MAX_PYODIDE_CONTEXT_TAG_CHARS = 1200;
export const MAX_PERSISTED_STDOUT_CHARS = 2000;
export const MAX_PERSISTED_STDERR_CHARS = 1000;
export const MAX_PERSISTED_CODE_CHARS = 2500;

const KNOWN_MATH_FUNCTIONS = new Set([
  'sin',
  'cos',
  'tan',
  'cot',
  'sec',
  'csc',
  'asin',
  'acos',
  'atan',
  'sinh',
  'cosh',
  'tanh',
  'log',
  'ln',
  'exp',
  'sqrt',
  'abs',
  'Abs',
  'factorial',
  'floor',
  'ceiling',
  'Eq',
]);

const CASUAL_SHORT_EXACT = new Set([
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
  'bye',
  'bai',
  'thanks',
  'tks',
  'ty',
  'cam on',
  'met qua',
  'nay met qua',
  'nay hoi met',
  'buon qua',
  'chan qua',
  'ngu ngon',
]);

const FINANCE_EXCLUSION_REGEX =
  /\b(\/redteam|lai kep|lãi kép|lai suat|lãi suất|tra gop|trả góp|vay von|vay vốn|vay ngan hang|vay ngân hàng|dca|npv|irr|dcf|wacc|bctc|bao cao tai chinh|báo cáo tài chính|can doi ke toan|cân đối kế toán|chi tieu|chi tiêu|ngan sach|ngân sách|han muc|hạn mức|co phieu|cổ phiếu|chung khoan|chứng khoán|ty gia|tỷ giá|gia vang|giá vàng|usd\/vnd|btc|eth|vn-?index|trieu|triệu|ty dong|tỷ đồng)\b/i;

const EMOTIONAL_CASUAL_REGEX =
  /(?:^|\s)(?:nay\s+hơi\s+mệt|nay\s+hoi\s+met|hơi\s+mệt|hoi\s+met|mệt\s+quá|met\s+qua|buồn\s+quá|buon\s+qua|chán\s+quá|chan\s+qua|tủi\s+thân|tui\s+than|overthinking|áp\s+lực\s+quá|ap\s+luc\s+qua)(?:\s|$|:3|:\(|🥺|😔)/i;

function stripDiacriticsLower(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function cleanTrailingQuestionFluff(expr: string): string {
  return expr
    .replace(
      /\s+(?:la gi|là gì|bang bao nhieu|bằng bao nhiêu|ra bao nhieu|ra bao nhiêu|giup minh|giúp mình|giup t|giúp t|voi|với|nha|nhé|nhe|di|đi|khong|không)\s*[?!.]*$/i,
      ''
    )
    .replace(/[?!.;,]+$/g, '')
    .trim();
}

/**
 * Safely converts human mathematical notation into valid Python/SymPy syntax.
 * Examples:
 * - "x^2 - 5x + 6" -> "x**2 - 5*x + 6"
 * - "3(x+1)" -> "3*(x+1)"
 * - "(x+1)(x-1)" -> "(x+1)*(x-1)"
 * - "√(x^2 + 1) + 2π" -> "sqrt(x**2 + 1) + 2*pi"
 */
export function normalizeMathExpressionToPython(rawExpr: string): string {
  if (!rawExpr || typeof rawExpr !== 'string') return '';

  let expr = cleanTrailingQuestionFluff(rawExpr)
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/[×·⋅]/g, '*')
    .replace(/÷/g, '/')
    .replace(/\\pi\b|π/gi, 'pi')
    .replace(/∞|\bvô\s*cực\b|\bvo\s*cuc\b|\binfinity\b|\binf\b/gi, 'oo')
    .replace(/√\s*\(/g, 'sqrt(')
    .replace(/√\s*([a-zA-Z0-9_]+)/g, 'sqrt($1)')
    .replace(/\bln\s*\(/gi, 'log(')
    .replace(/\btg\s*\(/gi, 'tan(')
    .replace(/\bcotg\s*\(/gi, 'cot(')
    .replace(/\barcsin\s*\(/gi, 'asin(')
    .replace(/\barccos\s*\(/gi, 'acos(')
    .replace(/\barctan\s*\(/gi, 'atan(')
    .replace(/\^/g, '**')
    .replace(/\s+/g, ' ')
    .trim();

  // Implicit multiplication:
  // 1) Number followed by variable/function/constant or '(' : 5x -> 5*x, 2sin(x) -> 2*sin(x), 3(x+1) -> 3*(x+1)
  expr = expr.replace(/(\d)\s*(?=[a-zA-Z(])/g, '$1*');

  // 2) ')' followed by '(' or digit or identifier: (x+1)(x-1) -> (x+1)*(x-1)
  expr = expr.replace(/\)\s*(?=[a-zA-Z0-9(])/g, ')*');

  // 3) Single variable followed by '(' when not a known math function: x(x+1) -> x*(x+1)
  expr = expr.replace(/\b([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/g, (match, ident: string) => {
    if (KNOWN_MATH_FUNCTIONS.has(ident) || KNOWN_MATH_FUNCTIONS.has(ident.toLowerCase())) {
      return `${ident}(`;
    }
    if (ident.length === 1) {
      return `${ident}*(`;
    }
    return match;
  });

  // 4) 'pi' followed by variable: pi x -> pi*x
  expr = expr.replace(/\bpi\s+([a-zA-Z])\b/g, 'pi*$1');

  return expr.trim();
}

function detectMathSymbols(pyExpr: string, preferredVar?: string): string[] {
  const reserved = new Set([
    ...Array.from(KNOWN_MATH_FUNCTIONS).map((f) => f.toLowerCase()),
    'pi',
    'oo',
    'e',
    'i',
    'true',
    'false',
    'and',
    'or',
    'not',
    'sp',
    'np',
  ]);
  const found = new Set<string>();
  const matches = pyExpr.match(/\b[a-zA-Z]\b/g) || [];
  for (const tok of matches) {
    if (!reserved.has(tok.toLowerCase())) {
      found.add(tok);
    }
  }
  if (preferredVar && /^[a-zA-Z]$/.test(preferredVar)) {
    found.add(preferredVar);
  }
  if (found.size === 0) {
    found.add('x');
  }
  return Array.from(found).slice(0, 6);
}

function buildSympyPreamble(symbols: string[]): string {
  const symDecl =
    symbols.length === 1
      ? `${symbols[0]} = sp.Symbol('${symbols[0]}')`
      : `${symbols.join(', ')} = sp.symbols('${symbols.join(' ')}')`;
  return [
    'import sympy as sp',
    'from sympy import sin, cos, tan, cot, sec, csc, asin, acos, atan, sinh, cosh, tanh, log, exp, sqrt, Abs, pi, E, I, oo, Eq',
    symDecl,
  ].join('\n');
}

function isSafeGeneratedScript(code: string): boolean {
  return validatePythonCode(code).safe;
}

function buildSolveScript(rawBody: string, preferredVar?: string): string | null {
  const cleaned = cleanTrailingQuestionFluff(rawBody);
  if (!cleaned) return null;

  const eqParts = cleaned.split('=');
  if (eqParts.length > 2) return null;

  let pyLhs = '';
  let pyRhs = '0';
  if (eqParts.length === 2) {
    pyLhs = normalizeMathExpressionToPython(eqParts[0]);
    pyRhs = normalizeMathExpressionToPython(eqParts[1] || '0');
  } else {
    pyLhs = normalizeMathExpressionToPython(eqParts[0]);
  }
  if (!pyLhs || !pyRhs) return null;

  const symbols = detectMathSymbols(`${pyLhs} ${pyRhs}`, preferredVar);
  const targetVar = preferredVar && symbols.includes(preferredVar) ? preferredVar : symbols[0];

  const script = [
    buildSympyPreamble(symbols),
    `eq = sp.Eq(${pyLhs}, ${pyRhs})`,
    `sol = sp.solve(eq, ${targetVar})`,
    `print(f"${targetVar} = {sol}")`,
    `__tomorrow_result__ = sol`,
    `sol`,
  ].join('\n');

  return isSafeGeneratedScript(script) ? script : null;
}

function buildDerivativeScript(rawExpr: string, varName?: string, order: number = 1): string | null {
  const pyExpr = normalizeMathExpressionToPython(rawExpr);
  if (!pyExpr) return null;
  const symbols = detectMathSymbols(pyExpr, varName);
  const targetVar = varName && symbols.includes(varName) ? varName : symbols[0];
  const safeOrder = Math.min(5, Math.max(1, Math.floor(order || 1)));

  const script = [
    buildSympyPreamble(symbols),
    `expr = ${pyExpr}`,
    `res = sp.simplify(sp.diff(expr, ${targetVar}, ${safeOrder}))`,
    `print(res)`,
    `__tomorrow_result__ = res`,
    `res`,
  ].join('\n');

  return isSafeGeneratedScript(script) ? script : null;
}

function buildIntegralScript(
  rawExpr: string,
  varName?: string,
  lowerBound?: string,
  upperBound?: string
): string | null {
  const pyExpr = normalizeMathExpressionToPython(rawExpr);
  if (!pyExpr) return null;
  const pyLow = lowerBound ? normalizeMathExpressionToPython(lowerBound) : '';
  const pyHigh = upperBound ? normalizeMathExpressionToPython(upperBound) : '';
  const symbols = detectMathSymbols(`${pyExpr} ${pyLow} ${pyHigh}`, varName);
  const targetVar = varName && symbols.includes(varName) ? varName : symbols[0];

  const integrateCall =
    pyLow && pyHigh
      ? `sp.integrate(expr, (${targetVar}, ${pyLow}, ${pyHigh}))`
      : `sp.integrate(expr, ${targetVar})`;

  const script = [
    buildSympyPreamble(symbols),
    `expr = ${pyExpr}`,
    `res = sp.simplify(${integrateCall})`,
    `print(res)`,
    `__tomorrow_result__ = res`,
    `res`,
  ].join('\n');

  return isSafeGeneratedScript(script) ? script : null;
}

function buildTransformScript(
  rawExpr: string,
  op: 'simplify' | 'expand' | 'factor'
): string | null {
  const pyExpr = normalizeMathExpressionToPython(rawExpr);
  if (!pyExpr) return null;
  const symbols = detectMathSymbols(pyExpr);
  const script = [
    buildSympyPreamble(symbols),
    `expr = ${pyExpr}`,
    `res = sp.${op}(expr)`,
    `print(res)`,
    `__tomorrow_result__ = res`,
    `res`,
  ].join('\n');

  return isSafeGeneratedScript(script) ? script : null;
}

function buildLimitScript(rawExpr: string, varName: string, targetRaw: string): string | null {
  const pyExpr = normalizeMathExpressionToPython(rawExpr);
  const pyTarget = normalizeMathExpressionToPython(targetRaw);
  if (!pyExpr || !pyTarget) return null;
  const symbols = detectMathSymbols(pyExpr, varName);
  const targetVar = symbols.includes(varName) ? varName : symbols[0];
  const script = [
    buildSympyPreamble(symbols),
    `expr = ${pyExpr}`,
    `res = sp.limit(expr, ${targetVar}, ${pyTarget})`,
    `print(res)`,
    `__tomorrow_result__ = res`,
    `res`,
  ].join('\n');

  return isSafeGeneratedScript(script) ? script : null;
}

function extractMatrixLiteral(text: string): string | null {
  const match = text.match(/\[\s*\[[\d\s.,+\-*/eE\[\]]+\]\s*\]/);
  return match ? match[0] : null;
}

function buildMatrixNumpyScript(text: string): { code: string; label: string } | null {
  const literal = extractMatrixLiteral(text);
  if (!literal) return null;
  const norm = stripDiacriticsLower(text);

  if (/\b(dinh thuc|det|determinant)\b/.test(norm)) {
    const code = [
      'import numpy as np',
      `A = np.array(${literal}, dtype=float)`,
      'det_val = round(float(np.linalg.det(A)), 8)',
      'print(f"det(A) = {det_val}")',
      '__tomorrow_result__ = det_val',
      'det_val',
    ].join('\n');
    return isSafeGeneratedScript(code) ? { code, label: 'Định thức ma trận (NumPy)' } : null;
  }

  if (/\b(nghich dao|inverse|inv)\b/.test(norm)) {
    const code = [
      'import numpy as np',
      `A = np.array(${literal}, dtype=float)`,
      'inv_A = np.round(np.linalg.inv(A), 6)',
      'print(inv_A)',
      '__tomorrow_result__ = inv_A.tolist()',
      'inv_A.tolist()',
    ].join('\n');
    return isSafeGeneratedScript(code) ? { code, label: 'Ma trận nghịch đảo (NumPy)' } : null;
  }

  if (/\b(tri rieng|eigen|eigenvalue)\b/.test(norm)) {
    const code = [
      'import numpy as np',
      `A = np.array(${literal}, dtype=float)`,
      'vals = np.round(np.linalg.eigvals(A), 6)',
      'print(vals)',
      '__tomorrow_result__ = vals.tolist()',
      'vals.tolist()',
    ].join('\n');
    return isSafeGeneratedScript(code) ? { code, label: 'Trị riêng ma trận (NumPy)' } : null;
  }

  return null;
}

/**
 * Deterministic zero-token STEM compute intent analyzer (< 2ms).
 * Enforces strict exclusion guards for emotional/casual turns and Phase 2 Finance routes.
 */
export function analyzeStemComputeIntent(
  userMessage: string,
  context: StemIntentContext = {}
): StemComputeIntentResult {
  const raw = (userMessage || '').trim();
  if (!raw) {
    return { shouldRun: false, skipReason: 'EMPTY_MESSAGE' };
  }

  // 1. Absolute Exclusion Guards (Psychology / Casual / Stop / Ping)
  const intentUpper = (context.intentMode || '').toUpperCase();
  const psychUpper = (context.psychState || '').toUpperCase();
  const personaUpper = (context.personaMode || '').toUpperCase();

  if (
    personaUpper === 'COMPANION_MIRROR' ||
    psychUpper === 'MASKED_SADNESS' ||
    intentUpper === 'STOP_SIGNAL' ||
    intentUpper === 'PING'
  ) {
    return { shouldRun: false, skipReason: 'COMPANION_OR_PSYCH_GUARD' };
  }

  // 2. Phase 2 Finance Exclusion Guards
  if (
    context.hasQuantMatch ||
    context.hasFinancialMatch ||
    context.hasBudgetMatch ||
    context.hasRedTeamMatch
  ) {
    return { shouldRun: false, skipReason: 'PHASE2_FINANCE_ROUTE' };
  }

  const normalized = stripDiacriticsLower(raw)
    .replace(/[:;3<>()!?.,~^*_'"`]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (CASUAL_SHORT_EXACT.has(normalized) || EMOTIONAL_CASUAL_REGEX.test(raw)) {
    return { shouldRun: false, skipReason: 'CASUAL_OR_EMOTIONAL_SHORT' };
  }

  // =========================================================================
  // MODE A: EXPLICIT COMMANDS (/py, /sympy, /solve, or fenced python + run)
  // =========================================================================
  const pyCmdMatch = raw.match(/^\/py(?:\s+([\s\S]+))$/i);
  if (pyCmdMatch) {
    let body = pyCmdMatch[1].trim();
    // Unwrap optional ```python ... ``` fence inside /py
    const fenced = body.match(/^```(?:python|py)?\s*\n([\s\S]*?)```([\s\S]*)$/i);
    let trailingQuestion = '';
    if (fenced) {
      body = fenced[1].trim();
      trailingQuestion = (fenced[2] || '').trim();
    }
    const asksExplanation =
      Boolean(trailingQuestion) &&
      /(?:giải thích|giai thich|tại sao|tai sao|explain|\?)/i.test(trailingQuestion);
    return {
      shouldRun: true,
      mode: 'EXPLICIT_COMMAND',
      taskType: 'PYTHON_EXEC',
      taskLabel: 'Thực thi Python (Pyodide WASM)',
      pureDirectExec: !asksExplanation,
      pythonCode: body,
      packages: ['sympy', 'numpy'],
      originalExpression: body.slice(0, 140),
    };
  }

  const solveCmdMatch = raw.match(/^\/solve\s+([\s\S]+)$/i);
  if (solveCmdMatch) {
    const expr = solveCmdMatch[1].trim();
    const script = buildSolveScript(expr);
    if (script) {
      return {
        shouldRun: true,
        mode: 'EXPLICIT_COMMAND',
        taskType: 'EQUATION_SOLVE',
        taskLabel: 'Giải phương trình (SymPy)',
        pureDirectExec: false,
        pythonCode: script,
        packages: ['sympy'],
        originalExpression: expr,
      };
    }
  }

  const sympyCmdMatch = raw.match(/^\/sympy\s+([\s\S]+)$/i);
  if (sympyCmdMatch) {
    const expr = sympyCmdMatch[1].trim();
    const script = expr.includes('=')
      ? buildSolveScript(expr)
      : buildTransformScript(expr, 'simplify');
    if (script) {
      return {
        shouldRun: true,
        mode: 'EXPLICIT_COMMAND',
        taskType: expr.includes('=') ? 'EQUATION_SOLVE' : 'SIMPLIFY',
        taskLabel: expr.includes('=') ? 'Giải phương trình (SymPy)' : 'Rút gọn biểu thức (SymPy)',
        pureDirectExec: false,
        pythonCode: script,
        packages: ['sympy'],
        originalExpression: expr,
      };
    }
  }

  // Fenced ```python ... ``` accompanied by an explicit run request
  const fencedPyMatch = raw.match(/```(?:python|py)\s*\n([\s\S]+?)```/i);
  if (
    fencedPyMatch &&
    /\b(chay thu|chạy thử|chay code|chạy code|chay doan|chạy đoạn|chay giup|chạy giúp|run code|run python|execute|thuc thi|thực thi)\b/i.test(
      raw
    )
  ) {
    const codeBody = fencedPyMatch[1].trim();
    return {
      shouldRun: true,
      mode: 'EXPLICIT_COMMAND',
      taskType: 'PYTHON_EXEC',
      taskLabel: 'Chạy mã Python cục bộ (Pyodide)',
      pureDirectExec: false,
      pythonCode: codeBody,
      packages: ['sympy', 'numpy'],
      originalExpression: codeBody.slice(0, 140),
    };
  }

  // Finance keyword exclusion before natural-language symbolic parsing
  if (FINANCE_EXCLUSION_REGEX.test(raw)) {
    return { shouldRun: false, skipReason: 'FINANCE_DOMAIN_GUARD' };
  }

  // =========================================================================
  // MODE B: HIGH-CONFIDENCE NATURAL SYMBOLIC MATH
  // =========================================================================

  // B1. Equation Solving: "giải phương trình x^2 - 5x + 6 = 0", "tìm x biết 2x + 4 = 10"
  const eqSolveRegex =
    /(?:giải\s+(?:phương\s+trình|phuong\s+trinh|pt)|giai\s+(?:phuong\s+trinh|pt)|tìm\s+([a-zA-Z])\s+biết|tim\s+([a-zA-Z])\s+biet|\bsolve(?:\s+for\s+([a-zA-Z]))?)\s*:?\s*([^\n?!;]+)/i;
  const eqMatch = raw.match(eqSolveRegex);
  if (eqMatch) {
    const prefVar = eqMatch[1] || eqMatch[2] || eqMatch[3];
    const body = (eqMatch[4] || '').trim();
    if (/[xXyYtTzZ0-9]/.test(body) && /[=+\-*/^]/.test(body)) {
      const script = buildSolveScript(body, prefVar);
      if (script) {
        return {
          shouldRun: true,
          mode: 'NATURAL_SYMBOLIC',
          taskType: 'EQUATION_SOLVE',
          taskLabel: 'Giải phương trình (SymPy)',
          pureDirectExec: false,
          pythonCode: script,
          packages: ['sympy'],
          originalExpression: cleanTrailingQuestionFluff(body),
        };
      }
    }
  }

  // B2. Integral (Definite & Indefinite): "tích phân của sin(x) từ 0 đến pi", "nguyên hàm của x^2"
  const integralRegex =
    /(?:tính\s+|tinh\s+)?(?:tích\s+phân|tich\s+phan|nguyên\s+hàm|nguyen\s+ham|integral)\s*(?:của|cua|of)?\s*:?\s*([^\n?!;]+)/i;
  const intMatch = raw.match(integralRegex);
  if (intMatch) {
    let body = cleanTrailingQuestionFluff(intMatch[1] || '');
    let lowerBound: string | undefined;
    let upperBound: string | undefined;
    let varName: string | undefined;

    const dxMatch = body.match(/\bd([a-zA-Z])\b/);
    if (dxMatch) {
      varName = dxMatch[1];
      body = body.replace(/\bd[a-zA-Z]\b/g, '').trim();
    }

    const boundsMatch = body.match(
      /\s+(?:từ|tu|from)\s+([^\s]+(?:\s*[+\-*/]\s*[^\s]+)?)\s+(?:đến|den|tới|toi|to)\s+([^\s?!.,]+(?:\s*[+\-*/]\s*[^\s?!.,]+)?)/i
    );
    if (boundsMatch) {
      lowerBound = boundsMatch[1].trim();
      upperBound = boundsMatch[2].trim();
      body = body.slice(0, boundsMatch.index).trim();
    }

    if (body && /[a-zA-Z0-9]/.test(body)) {
      const script = buildIntegralScript(body, varName, lowerBound, upperBound);
      if (script) {
        return {
          shouldRun: true,
          mode: 'NATURAL_SYMBOLIC',
          taskType: 'INTEGRAL',
          taskLabel: lowerBound && upperBound ? 'Tích phân xác định (SymPy)' : 'Tích phân / Nguyên hàm (SymPy)',
          pureDirectExec: false,
          pythonCode: script,
          packages: ['sympy'],
          originalExpression: cleanTrailingQuestionFluff(intMatch[1] || ''),
        };
      }
    }
  }

  // B3. Derivative: "đạo hàm của x^3 + 2x", "đạo hàm cấp 2 của sin(x)"
  const derivRegex =
    /(?:tính\s+|tinh\s+)?(?:đạo\s+hàm|dao\s+ham|derivative)(?:\s+(?:cấp|cap|bậc|bac)\s*(\d))?\s*(?:của|cua|of)?\s*:?\s*([^\n?!;]+)/i;
  const derivMatch = raw.match(derivRegex);
  if (derivMatch) {
    const order = derivMatch[1] ? Number(derivMatch[1]) : 1;
    let body = cleanTrailingQuestionFluff(derivMatch[2] || '');
    let varName: string | undefined;
    const theoMatch = body.match(/\s+(?:theo|with\s+respect\s+to)\s+([a-zA-Z])\b/i);
    if (theoMatch) {
      varName = theoMatch[1];
      body = body.slice(0, theoMatch.index).trim();
    }
    if (body && /[a-zA-Z0-9]/.test(body)) {
      const script = buildDerivativeScript(body, varName, order);
      if (script) {
        return {
          shouldRun: true,
          mode: 'NATURAL_SYMBOLIC',
          taskType: 'DERIVATIVE',
          taskLabel: order > 1 ? `Đạo hàm cấp ${order} (SymPy)` : 'Đạo hàm (SymPy)',
          pureDirectExec: false,
          pythonCode: script,
          packages: ['sympy'],
          originalExpression: body,
        };
      }
    }
  }

  // B4. Limit: "lim (sin(x)/x) khi x -> 0"
  const limRegex =
    /(?:\blim\b|giới\s+hạn|gioi\s+han)\s*(?:của|cua|of)?\s*([^\n?!;]+?)\s*(?:khi|as|with)\s*([a-zA-Z])\s*(?:->|→|tiến\s+(?:tới|đến)|tien\s+(?:toi|den))\s*([^\s?!.,]+)/i;
  const limMatch = raw.match(limRegex);
  if (limMatch) {
    const script = buildLimitScript(limMatch[1].trim(), limMatch[2].trim(), limMatch[3].trim());
    if (script) {
      return {
        shouldRun: true,
        mode: 'NATURAL_SYMBOLIC',
        taskType: 'LIMIT',
        taskLabel: 'Giới hạn (SymPy)',
        pureDirectExec: false,
        pythonCode: script,
        packages: ['sympy'],
        originalExpression: raw.slice(0, 120),
      };
    }
  }

  // B5. Simplify / Expand / Factor
  const simplifyMatch = raw.match(
    /(?:rút\s+gọn|rut\s+gon|simplify)\s*(?:biểu\s+thức|bieu\s+thuc)?\s*:?\s*([^\n?!;]+)/i
  );
  if (simplifyMatch) {
    const body = cleanTrailingQuestionFluff(simplifyMatch[1] || '');
    if (/[a-zA-Z]/.test(body) && /[+\-*/^()]/.test(body)) {
      const script = buildTransformScript(body, 'simplify');
      if (script) {
        return {
          shouldRun: true,
          mode: 'NATURAL_SYMBOLIC',
          taskType: 'SIMPLIFY',
          taskLabel: 'Rút gọn biểu thức (SymPy)',
          pureDirectExec: false,
          pythonCode: script,
          packages: ['sympy'],
          originalExpression: body,
        };
      }
    }
  }

  const expandMatch = raw.match(
    /(?:khai\s+triển|khai\s+trien|expand)\s*(?:biểu\s+thức|bieu\s+thuc)?\s*:?\s*([^\n?!;]+)/i
  );
  if (expandMatch) {
    const body = cleanTrailingQuestionFluff(expandMatch[1] || '');
    if (/[a-zA-Z]/.test(body) && /[+\-*/^()]/.test(body)) {
      const script = buildTransformScript(body, 'expand');
      if (script) {
        return {
          shouldRun: true,
          mode: 'NATURAL_SYMBOLIC',
          taskType: 'EXPAND',
          taskLabel: 'Khai triển biểu thức (SymPy)',
          pureDirectExec: false,
          pythonCode: script,
          packages: ['sympy'],
          originalExpression: body,
        };
      }
    }
  }

  // B6. Matrix / NumPy linear algebra
  const matrixSpec = buildMatrixNumpyScript(raw);
  if (matrixSpec) {
    return {
      shouldRun: true,
      mode: 'NATURAL_SYMBOLIC',
      taskType: 'MATRIX_NUMPY',
      taskLabel: matrixSpec.label,
      pureDirectExec: false,
      pythonCode: matrixSpec.code,
      packages: ['numpy'],
      originalExpression: raw.slice(0, 120),
    };
  }

  return { shouldRun: false, skipReason: 'NO_HIGH_CONFIDENCE_STEM_MATCH' };
}

/**
 * Compacts a Pyodide execution result into a storage-safe payload for CHAT_SESSIONS_V2.
 */
export function compactPyodideMessageResult(
  intent: StemComputeIntentResult,
  execResult: PyodideExecResult
): PyodideMessageResult {
  return {
    taskType: intent.taskType || 'PYTHON_EXEC',
    taskLabel: intent.taskLabel || 'Pyodide WASM',
    ok: execResult.ok,
    resultText: execResult.resultText
      ? execResult.resultText.slice(0, 1500)
      : undefined,
    latex: execResult.latex ? execResult.latex.slice(0, 600) : undefined,
    numericValue:
      typeof execResult.numericValue === 'number' && Number.isFinite(execResult.numericValue)
        ? execResult.numericValue
        : undefined,
    stdout: (execResult.stdout || '').slice(0, MAX_PERSISTED_STDOUT_CHARS),
    stderr: (execResult.stderr || '').slice(0, MAX_PERSISTED_STDERR_CHARS),
    code: (intent.pythonCode || '').slice(0, MAX_PERSISTED_CODE_CHARS),
    packagesUsed: Array.isArray(execResult.packagesUsed)
      ? execResult.packagesUsed.slice(0, 4)
      : [],
    executionMs: execResult.executionMs,
    timedOut: execResult.timedOut,
    blockedReason: execResult.blockedReason,
    error: execResult.error ? execResult.error.slice(0, 400) : undefined,
  };
}

/**
 * Builds the compact [PYODIDE_STEM_RESULT: ...] context tag strictly capped at <= 1200 chars.
 */
export function buildPyodideContextTag(
  intent: StemComputeIntentResult,
  execResult: PyodideExecResult,
  maxChars: number = MAX_PYODIDE_CONTEXT_TAG_CHARS
): string {
  const cap = Math.min(MAX_PYODIDE_CONTEXT_TAG_CHARS, Math.max(240, Math.floor(maxChars || MAX_PYODIDE_CONTEXT_TAG_CHARS)));
  if (!execResult.ok) return '';

  const taskLabel = (intent.taskLabel || intent.taskType || 'STEM').replace(/[\r\n]+/g, ' ').trim();
  const resultVal = (execResult.resultText || '').replace(/[\r\n]+/g, ' ').trim();
  const latexVal = (execResult.latex || '').replace(/[\r\n]+/g, ' ').trim();
  const numVal =
    typeof execResult.numericValue === 'number' && Number.isFinite(execResult.numericValue)
      ? String(execResult.numericValue)
      : '';
  const cleanStdout = (execResult.stdout || '').replace(/\r\n/g, '\n').trim();
  const stdoutDistinct =
    cleanStdout && cleanStdout !== resultVal
      ? cleanStdout.replace(/\n+/g, ' ; ').slice(0, 260)
      : '';

  const directive =
    'Trình bày lời giải từng bước rõ ràng khớp 100% với kết quả đã kiểm chứng từ Pyodide WASM.';

  const fields: string[] = [
    `task="${taskLabel}"`,
    `engine="Pyodide WASM (${(execResult.packagesUsed || ['sympy', 'numpy']).join('/')})"`,
  ];
  if (intent.originalExpression) {
    fields.push(`expr="${intent.originalExpression.replace(/[\r\n"]+/g, ' ').slice(0, 120)}"`);
  }
  if (resultVal) {
    fields.push(`result="${resultVal.slice(0, 320)}"`);
  }
  if (latexVal) {
    fields.push(`latex="${latexVal.slice(0, 220)}"`);
  }
  if (numVal) {
    fields.push(`numeric=${numVal}`);
  }
  if (stdoutDistinct) {
    fields.push(`stdout="${stdoutDistinct}"`);
  }
  fields.push(`ms=${execResult.executionMs}`);
  fields.push(`rule="${directive}"`);

  const tag = `[PYODIDE_STEM_RESULT: ${fields.join(' | ')}]`;
  if (tag.length <= cap) {
    return tag;
  }
  return `${tag.slice(0, cap - 4).trim()}...]`;
}

/**
 * Builds a Tier-1 evidence descriptor registered into factVerificationService.
 */
export function buildPyodideEvidenceSource(
  intent: StemComputeIntentResult
): StemComputeEvidenceSource {
  return {
    engineTag: 'local:pyodide-wasm',
    title: `Pyodide WASM (${intent.taskLabel || 'SymPy/NumPy'})`,
    source: 'Pyodide WASM (SymPy/NumPy)',
    tier: 1,
    category: 'LOCAL_WASM_PYODIDE',
  };
}

/**
 * Executes a validated STEM compute intent via Pyodide WASM with graceful degradation.
 */
export async function runStemCompute(
  intent: StemComputeIntentResult,
  options: PyodideExecOptions = {}
): Promise<StemComputeRunOutput | null> {
  if (!intent.shouldRun || !intent.pythonCode) {
    return null;
  }

  const execResult = await executePythonInPyodide(intent.pythonCode, {
    packages: options.packages || intent.packages || ['sympy', 'numpy'],
    timeoutMs: options.timeoutMs,
    captureLatex: options.captureLatex !== false,
  });

  const messageMeta = compactPyodideMessageResult(intent, execResult);
  const contextTag = execResult.ok ? buildPyodideContextTag(intent, execResult) : '';
  const evidenceSource = buildPyodideEvidenceSource(intent);

  return {
    intent,
    execResult,
    messageMeta,
    contextTag,
    evidenceSource,
  };
}
