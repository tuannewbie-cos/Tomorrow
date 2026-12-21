// services/algorithmLabService.ts — Tomorrow v4.37 (Day 41 — Phase 3 STEM Lab)
// Pure TypeScript (< 5ms, 0-eval, 0 external packages, 100% offline-safe):
// 1. Static Big-O Time/Space Complexity Analyzer (Python / JS / TS / C / C++ / Java)
// 2. Algorithm & DSA Catalog (14 classic student algorithms), Mermaid Flowchart & DS SVG Geometry
// 3. Deterministic Line-by-Line Debug Tracer (6 core presets, <= 120 frames RAM-only) + Pyodide sys.settrace Wrapper

import { validatePythonCode } from './pyodideRuntimeService';

export const MAX_ALGO_CODE_CHARS = 25000;
export const MAX_FLOWCHART_NODES = 26;
export const MAX_DS_ITEMS = 15;
export const MAX_TRACE_FRAMES = 120;
export const DEFAULT_PYODIDE_TRACE_MAX_STEPS = 80;

// ============================================================================
// 1. TYPES & INTERFACES
// ============================================================================

export type ComplexityClass =
  | 'O(1)'
  | 'O(log n)'
  | 'O(n)'
  | 'O(n log n)'
  | 'O(n^2)'
  | 'O(n^3)'
  | 'O(2^n)';

export interface ComplexityHotspot {
  line: number;
  code: string;
  contribution: string;
  severity: 'info' | 'warn' | 'critical';
}

export interface ComplexityReport {
  ok: boolean;
  language: string;
  timeBest: string;
  timeAverage: string;
  timeWorst: string;
  spaceAux: string;
  dominantClass: ComplexityClass;
  recurrenceLatex?: string;
  hotspots: ComplexityHotspot[];
  optimizationHints: string[];
  confidence: 'HIGH' | 'MEDIUM';
  summaryText: string;
  error?: string;
}

export interface ComplexityCurvePoint {
  n: number;
  value: number;
  normalized: number; // 0..1
}

export interface ComplexityCurveSeries {
  id: ComplexityClass;
  label: string;
  points: ComplexityCurvePoint[];
}

export interface AlgorithmCatalogEntry {
  id: string;
  name: string;
  category: 'search' | 'sort' | 'graph' | 'dp' | 'technique' | 'ds';
  aliases: string[];
  timeBest: string;
  timeAverage: string;
  timeWorst: string;
  spaceAux: string;
  dominantClass: ComplexityClass;
  stable?: boolean;
  summary: string;
  sampleCode: string;
  sampleLanguage: 'python' | 'javascript';
  tracePresetId?: TracePresetId;
}

export interface DiagramNode {
  id: string;
  label: string;
  sublabel?: string;
  shape: 'rect' | 'diamond' | 'round' | 'circle' | 'box';
  x: number;
  y: number;
  width: number;
  height: number;
  level?: number;
}

export interface DiagramEdge {
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
}

export interface FlowchartResult {
  ok: boolean;
  title: string;
  language: string;
  mermaidCode: string;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  width: number;
  height: number;
  truncated: boolean;
  error?: string;
}

export type DataStructureKind =
  | 'array'
  | 'linked_list'
  | 'stack'
  | 'queue'
  | 'bst'
  | 'heap'
  | 'graph';

export interface DsComplexityNotes {
  access: string;
  search: string;
  insert: string;
  delete: string;
  space: string;
}

export interface DataStructureVisualResult {
  ok: boolean;
  kind: DataStructureKind;
  title: string;
  inputSummary: string;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  width: number;
  height: number;
  mermaidCode: string;
  complexityNotes: DsComplexityNotes;
  truncated: boolean;
  error?: string;
}

export type TracePresetId =
  | 'binary_search'
  | 'bubble_sort'
  | 'insertion_sort'
  | 'quick_sort'
  | 'bfs_graph'
  | 'dijkstra';

export interface TraceInputSpec {
  array?: number[];
  target?: number;
  startNode?: string;
  graphEdges?: string; // e.g. "A-B:4, A-C:2, B-D:5, C-D:1"
}

export interface TraceGraphNode {
  id: string;
  x: number;
  y: number;
}

export interface TraceGraphEdge {
  from: string;
  to: string;
  weight?: number;
}

export interface TraceFrame {
  stepIndex: number;
  activeLine: number; // 1-based line number in codeLines
  variables: Record<string, string>;
  arrayState?: number[];
  highlightIndices?: number[];
  swappedIndices?: number[];
  sortedIndices?: number[];
  foundIndex?: number;
  callStack?: string[];
  graphVisited?: string[];
  graphActiveNode?: string;
  note: string;
}

export interface TraceResult {
  ok: boolean;
  presetId: TracePresetId;
  algorithmName: string;
  language: string;
  inputSummary: string;
  codeLines: string[];
  frames: TraceFrame[];
  totalSteps: number;
  truncated: boolean;
  finalSummary: string;
  graphNodes?: TraceGraphNode[];
  graphEdges?: TraceGraphEdge[];
  error?: string;
}

export interface PyodideTraceWrapperResult {
  ok: boolean;
  wrappedCode?: string;
  codeLines?: string[];
  maxSteps: number;
  blockedReason?: string;
}

export interface PyodideParsedTrace {
  ok: boolean;
  codeLines: string[];
  frames: TraceFrame[];
  stdout: string;
  truncated: boolean;
  error?: string;
}

// ============================================================================
// 2. COMPLEXITY CLASS HELPERS & GROWTH CURVES
// ============================================================================

const COMPLEXITY_RANK: Record<ComplexityClass, number> = {
  'O(1)': 1,
  'O(log n)': 2,
  'O(n)': 3,
  'O(n log n)': 4,
  'O(n^2)': 5,
  'O(n^3)': 6,
  'O(2^n)': 7,
};

function maxComplexity(a: ComplexityClass, b: ComplexityClass): ComplexityClass {
  return COMPLEXITY_RANK[a] >= COMPLEXITY_RANK[b] ? a : b;
}

export function complexityClassToLatex(cls: ComplexityClass): string {
  switch (cls) {
    case 'O(1)':
      return 'O(1)';
    case 'O(log n)':
      return 'O(\\log n)';
    case 'O(n)':
      return 'O(n)';
    case 'O(n log n)':
      return 'O(n \\log n)';
    case 'O(n^2)':
      return 'O(n^2)';
    case 'O(n^3)':
      return 'O(n^3)';
    case 'O(2^n)':
      return 'O(2^n)';
  }
}

export function evaluateComplexityCurves(nMax: number = 32): ComplexityCurveSeries[] {
  const safeMax = Math.max(8, Math.min(64, Math.floor(nMax || 32)));
  const stepCount = 16;
  const ns: number[] = [];
  for (let i = 0; i <= stepCount; i++) {
    const val = Math.max(1, Math.round(1 + (i / stepCount) * (safeMax - 1)));
    if (ns.length === 0 || ns[ns.length - 1] !== val) {
      ns.push(val);
    }
  }

  // Cap ceiling at nMax^2 * 1.15 so O(2^n) rises sharply without flattening O(n) / O(n log n)
  const cap = Math.max(100, safeMax * safeMax * 1.1);

  const defs: Array<{ id: ComplexityClass; label: string; fn: (n: number) => number }> = [
    { id: 'O(1)', label: 'O(1)', fn: () => 4 },
    { id: 'O(log n)', label: 'O(log n)', fn: (n) => Math.log2(Math.max(1, n)) * 8 },
    { id: 'O(n)', label: 'O(n)', fn: (n) => n * 6 },
    { id: 'O(n log n)', label: 'O(n log n)', fn: (n) => n * Math.log2(Math.max(2, n)) * 3.5 },
    { id: 'O(n^2)', label: 'O(n²)', fn: (n) => n * n },
    { id: 'O(2^n)', label: 'O(2ⁿ)', fn: (n) => Math.min(cap, Math.pow(2, Math.min(n, 20))) },
  ];

  return defs.map((def) => ({
    id: def.id,
    label: def.label,
    points: ns.map((n) => {
      const raw = def.fn(n);
      const clamped = Number.isFinite(raw) ? Math.min(cap, Math.max(0, raw)) : cap;
      return {
        n,
        value: Math.round(clamped * 100) / 100,
        normalized: Math.round((clamped / cap) * 1000) / 1000,
      };
    }),
  }));
}

// ============================================================================
// 3. LANGUAGE DETECTION & COMMENT/STRING STRIPPER (LINE-PRESERVING)
// ============================================================================

export function detectCodeLanguage(code: string, hint?: string): string {
  const h = (hint || '').trim().toLowerCase();
  if (h && h !== 'auto') {
    if (h === 'py' || h === 'python3') return 'python';
    if (h === 'js' || h === 'node') return 'javascript';
    if (h === 'ts') return 'typescript';
    if (h === 'c++' || h === 'cc' || h === 'cxx') return 'cpp';
    if (['python', 'javascript', 'typescript', 'cpp', 'c', 'java'].includes(h)) return h;
  }

  const src = code || '';
  if (/\bdef\s+\w+\s*\(|\belif\b|\bprint\s*\(|\brange\s*\(|\bimport\s+\w+\s*$/m.test(src)) {
    return 'python';
  }
  if (/#include\s*<|std::|vector\s*<|cout\s*<<|int\s+main\s*\(/.test(src)) {
    return 'cpp';
  }
  if (/\bpublic\s+class\b|\bpublic\s+static\s+void\b|System\.out\.|Arrays\.sort/.test(src)) {
    return 'java';
  }
  if (/\binterface\s+\w+|:\s*(?:number|string|boolean)\b/.test(src)) {
    return 'typescript';
  }
  if (/\bfunction\s+\w+|\b(?:const|let|var)\s+\w+\s*=|=>|console\.log/.test(src)) {
    return 'javascript';
  }
  return 'python';
}

export function stripCommentsAndStrings(code: string, language: string): string {
  const src = (code || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const isPython = language === 'python';
  const out: string[] = [];
  let i = 0;
  const len = src.length;

  while (i < len) {
    const ch = src[i];
    const next = i + 1 < len ? src[i + 1] : '';
    const next2 = i + 2 < len ? src[i + 2] : '';

    if (isPython) {
      // Triple-quoted strings / docstrings
      if ((ch === '"' && next === '"' && next2 === '"') || (ch === "'" && next === "'" && next2 === "'")) {
        const quote = ch;
        out.push('""');
        i += 3;
        while (i < len) {
          if (src[i] === '\n') {
            out.push('\n');
            i++;
          } else if (src[i] === '\\' && i + 1 < len) {
            if (src[i + 1] === '\n') out.push('\n');
            i += 2;
          } else if (src[i] === quote && src[i + 1] === quote && src[i + 2] === quote) {
            i += 3;
            break;
          } else {
            i++;
          }
        }
        continue;
      }
      // Single-line # comment
      if (ch === '#') {
        while (i < len && src[i] !== '\n') {
          out.push(' ');
          i++;
        }
        continue;
      }
      // Single or double quoted string
      if (ch === '"' || ch === "'") {
        const quote = ch;
        out.push('""');
        i++;
        while (i < len && src[i] !== '\n') {
          if (src[i] === '\\' && i + 1 < len) {
            i += 2;
          } else if (src[i] === quote) {
            i++;
            break;
          } else {
            i++;
          }
        }
        continue;
      }
      out.push(ch);
      i++;
    } else {
      // C/C++/JS/TS/Java line comment //
      if (ch === '/' && next === '/') {
        while (i < len && src[i] !== '\n') {
          out.push(' ');
          i++;
        }
        continue;
      }
      // Block comment /* ... */
      if (ch === '/' && next === '*') {
        out.push('  ');
        i += 2;
        while (i < len) {
          if (src[i] === '\n') {
            out.push('\n');
            i++;
          } else if (src[i] === '*' && src[i + 1] === '/') {
            out.push('  ');
            i += 2;
            break;
          } else {
            out.push(' ');
            i++;
          }
        }
        continue;
      }
      // String or template literal
      if (ch === '"' || ch === "'" || ch === '`') {
        const quote = ch;
        out.push('""');
        i++;
        while (i < len) {
          if (src[i] === '\n') {
            out.push('\n');
            i++;
            if (quote !== '`') break;
          } else if (src[i] === '\\' && i + 1 < len) {
            if (src[i + 1] === '\n') out.push('\n');
            i += 2;
          } else if (src[i] === quote) {
            i++;
            break;
          } else {
            i++;
          }
        }
        continue;
      }
      out.push(ch);
      i++;
    }
  }

  return out.join('');
}

// ============================================================================
// 4. STATIC BIG-O COMPLEXITY ANALYZER
// ============================================================================

const LOG_LOOP_PATTERN =
  /(?:\*=\s*2|\/=\s*2|\/\/=\s*2|>>=\s*1|<<=\s*1|\b\w+\s*=\s*\w+\s*(?:\*|\/|\/\/)\s*2\b|\bmid\s*=|\(\s*(?:l|left|low|lo)\s*\+\s*(?:r|right|high|hi)\s*\)\s*(?:\/\/|\/|>>)|\b(?:l|left|low|lo)\s*=\s*mid\s*\+\s*1|\b(?:r|right|high|hi)\s*=\s*mid\s*-\s*1|\b(?:n|x|k|i)\s*=\s*(?:n|x|k|i)\s*(?:\/\/|\/)\s*2)/i;

const SORT_CALL_PATTERN =
  /(?:\.sort\s*\(|\bsorted\s*\(|\bstd::sort\s*\(|\bArrays\.sort\s*\(|\bqsort\s*\()/;

const MEMO_GUARD_PATTERN =
  /\b(?:memo|cache|dp|lru_cache|functools\.cache|@cache|@lru_cache|visited)\b/i;

function getIndent(line: string): number {
  let count = 0;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === ' ') count++;
    else if (line[i] === '\t') count += 4;
    else break;
  }
  return count;
}

function classifyLoopStack(stack: Array<{ kind: 'linear' | 'log' }>): ComplexityClass {
  let lin = 0;
  let log = 0;
  for (const item of stack) {
    if (item.kind === 'log') log++;
    else lin++;
  }
  if (lin === 0 && log === 0) return 'O(1)';
  if (lin === 0 && log >= 1) return 'O(log n)';
  if (lin === 1 && log === 0) return 'O(n)';
  if (lin === 1 && log >= 1) return 'O(n log n)';
  if (lin === 2) return 'O(n^2)';
  return 'O(n^3)';
}

function isConstantBoundLoop(trimmed: string): boolean {
  // e.g. range(3), range(10), i < 4 (small fixed constant <= 16)
  const pyConst = trimmed.match(/^for\s+\w+\s+in\s+range\s*\(\s*(\d+)\s*\)\s*:/);
  if (pyConst && Number(pyConst[1]) <= 16) return true;
  const cConst = trimmed.match(/^for\s*\([^;]*;\s*\w+\s*<=?\s*(\d+)\s*;/);
  if (cConst && Number(cConst[1]) <= 16) return true;
  return false;
}

export function analyzeCodeComplexity(
  code: string,
  language?: string
): ComplexityReport {
  const raw = (code || '').trim();
  if (!raw) {
    return {
      ok: false,
      language: language || 'python',
      timeBest: 'O(1)',
      timeAverage: 'O(1)',
      timeWorst: 'O(1)',
      spaceAux: 'O(1)',
      dominantClass: 'O(1)',
      hotspots: [],
      optimizationHints: [],
      confidence: 'MEDIUM',
      summaryText: 'Chưa có mã nguồn để phân tích độ phức tạp.',
      error: 'EMPTY_CODE',
    };
  }

  if (raw.length > MAX_ALGO_CODE_CHARS) {
    return {
      ok: false,
      language: language || 'python',
      timeBest: 'O(1)',
      timeAverage: 'O(1)',
      timeWorst: 'O(1)',
      spaceAux: 'O(1)',
      dominantClass: 'O(1)',
      hotspots: [],
      optimizationHints: [],
      confidence: 'MEDIUM',
      summaryText: `Mã nguồn vượt quá giới hạn an toàn (${MAX_ALGO_CODE_CHARS} ký tự).`,
      error: 'CODE_TOO_LONG',
    };
  }

  const lang = detectCodeLanguage(raw, language);
  const rawLines = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const cleaned = stripCommentsAndStrings(raw, lang);
  const cleanLines = cleaned.split('\n');

  const hotspots: ComplexityHotspot[] = [];
  const hints: string[] = [];
  const seenHotspotLines = new Set<number>();

  const pushHotspot = (
    line: number,
    contribution: string,
    severity: 'info' | 'warn' | 'critical'
  ) => {
    if (seenHotspotLines.has(line) || hotspots.length >= 6) return;
    seenHotspotLines.add(line);
    hotspots.push({
      line,
      code: (rawLines[line - 1] || '').trim().slice(0, 96),
      contribution,
      severity,
    });
  };

  let dominantTime: ComplexityClass = 'O(1)';
  let timeBestClass: ComplexityClass = 'O(1)';
  let spaceClass: ComplexityClass = 'O(1)';
  let recurrenceLatex: string | undefined;
  let hasEarlyExit = false;
  let hasLoopOrRecursion = false;
  let hasNestedLinear = false;

  // 1) Analyze Loops (Python indent-based vs Brace-based)
  if (lang === 'python') {
    interface PyLoopEntry {
      indent: number;
      kind: 'linear' | 'log';
      line: number;
    }
    const loopStack: PyLoopEntry[] = [];

    for (let idx = 0; idx < cleanLines.length; idx++) {
      const lineNo = idx + 1;
      const line = cleanLines[idx];
      const trimmed = line.trim();
      if (!trimmed) continue;

      const indent = getIndent(line);
      while (loopStack.length > 0 && indent <= loopStack[loopStack.length - 1].indent) {
        loopStack.pop();
      }

      if (/\b(?:break|return)\b/.test(trimmed) && loopStack.length > 0) {
        hasEarlyExit = true;
      }

      // Check Python list/dict/set comprehension on single line (e.g. [x for x in arr])
      const compMatches = trimmed.match(/\bfor\s+[a-zA-Z_]\w*\s+in\b/g);
      if (compMatches && !/^(?:async\s+)?for\b/.test(trimmed)) {
        hasLoopOrRecursion = true;
        const extraLoops: Array<{ kind: 'linear' | 'log' }> = compMatches.map(() => ({
          kind: 'linear',
        }));
        const cls = classifyLoopStack([...loopStack, ...extraLoops]);
        dominantTime = maxComplexity(dominantTime, cls);
        if (cls === 'O(n^2)' || cls === 'O(n^3)') {
          hasNestedLinear = true;
          pushHotspot(lineNo, `Comprehension lồng trong vòng lặp (+${cls})`, 'warn');
        } else {
          pushHotspot(lineNo, `List/Generator comprehension (+${cls})`, 'info');
        }
      }

      const isLoopHeader = /^(?:async\s+)?(?:for|while)\b/.test(trimmed) && trimmed.endsWith(':');
      if (isLoopHeader) {
        if (isConstantBoundLoop(trimmed)) {
          pushHotspot(lineNo, 'Vòng lặp cận hằng số nhỏ (O(1))', 'info');
          continue;
        }
        // Inspect loop body lines to classify linear vs logarithmic
        const bodyLines: string[] = [trimmed];
        for (let j = idx + 1; j < cleanLines.length; j++) {
          const bTrim = cleanLines[j].trim();
          if (!bTrim) continue;
          if (getIndent(cleanLines[j]) <= indent) break;
          bodyLines.push(bTrim);
        }
        const bodyJoined = bodyLines.join('\n');
        const kind: 'linear' | 'log' = LOG_LOOP_PATTERN.test(bodyJoined) ? 'log' : 'linear';

        loopStack.push({ indent, kind, line: lineNo });
        hasLoopOrRecursion = true;
        const cls = classifyLoopStack(loopStack);
        dominantTime = maxComplexity(dominantTime, cls);

        if (cls === 'O(n^2)' || cls === 'O(n^3)') {
          hasNestedLinear = true;
          pushHotspot(
            lineNo,
            `Vòng lặp lồng cấp ${loopStack.length} (+${cls})`,
            cls === 'O(n^3)' ? 'critical' : 'warn'
          );
        } else if (kind === 'log') {
          pushHotspot(
            lineNo,
            loopStack.length > 1
              ? `Vòng lặp chia đôi lồng tuyến tính (+${cls})`
              : 'Vòng lặp chia đôi / dịch bit (+O(log n))',
            'info'
          );
        } else {
          pushHotspot(lineNo, `Vòng lặp tuyến tính (+${cls})`, 'info');
        }
      }
    }
  } else {
    // Brace-based languages: JS / TS / C / C++ / Java
    interface BraceLoopEntry {
      startBraceDepth: number;
      enteredBlock: boolean;
      singleLinePending: boolean;
      kind: 'linear' | 'log';
      line: number;
    }
    const loopStack: BraceLoopEntry[] = [];
    let braceDepth = 0;

    for (let idx = 0; idx < cleanLines.length; idx++) {
      const lineNo = idx + 1;
      const trimmed = cleanLines[idx].trim();
      if (!trimmed) continue;

      const openCount = (trimmed.match(/\{/g) || []).length;
      const closeCount = (trimmed.match(/\}/g) || []).length;

      // Pop loops closed before/at start of this line
      const leadingCloses = (trimmed.match(/^\}+/) || [''])[0].length;
      if (leadingCloses > 0) {
        const tempDepth = Math.max(0, braceDepth - leadingCloses);
        while (
          loopStack.length > 0 &&
          loopStack[loopStack.length - 1].enteredBlock &&
          tempDepth <= loopStack[loopStack.length - 1].startBraceDepth
        ) {
          loopStack.pop();
        }
      }

      if (/\b(?:break|return)\b/.test(trimmed) && loopStack.length > 0) {
        hasEarlyExit = true;
      }

      const isLoopHeader = /^(?:for|while)\s*\(/.test(trimmed) || /^do\s*\{?$/.test(trimmed);
      if (isLoopHeader) {
        if (isConstantBoundLoop(trimmed)) {
          pushHotspot(lineNo, 'Vòng lặp cận hằng số nhỏ (O(1))', 'info');
        } else {
          // Look ahead through this loop's block to check for halving/doubling
          const bodyLines: string[] = [trimmed];
          let scanDepth = openCount - closeCount;
          let started = openCount > 0;
          for (let j = idx + 1; j < Math.min(cleanLines.length, idx + 45); j++) {
            const bt = cleanLines[j].trim();
            bodyLines.push(bt);
            const bo = (bt.match(/\{/g) || []).length;
            const bc = (bt.match(/\}/g) || []).length;
            if (bo > 0) started = true;
            scanDepth += bo - bc;
            if (started && scanDepth <= 0) break;
            if (!started && bt.endsWith(';')) break;
          }
          const kind: 'linear' | 'log' = LOG_LOOP_PATTERN.test(bodyLines.join('\n'))
            ? 'log'
            : 'linear';

          loopStack.push({
            startBraceDepth: braceDepth,
            enteredBlock: openCount > 0,
            singleLinePending: openCount === 0 && !trimmed.endsWith(';'),
            kind,
            line: lineNo,
          });
          hasLoopOrRecursion = true;
          const cls = classifyLoopStack(loopStack);
          dominantTime = maxComplexity(dominantTime, cls);

          if (cls === 'O(n^2)' || cls === 'O(n^3)') {
            hasNestedLinear = true;
            pushHotspot(
              lineNo,
              `Vòng lặp lồng cấp ${loopStack.length} (+${cls})`,
              cls === 'O(n^3)' ? 'critical' : 'warn'
            );
          } else if (kind === 'log') {
            pushHotspot(
              lineNo,
              loopStack.length > 1
                ? `Vòng lặp chia đôi lồng tuyến tính (+${cls})`
                : 'Vòng lặp chia đôi / nhân đôi (+O(log n))',
              'info'
            );
          } else {
            pushHotspot(lineNo, `Vòng lặp tuyến tính (+${cls})`, 'info');
          }
        }
      } else {
        // Check JS array HOF iterations (.forEach, .map, .filter, .reduce, .find, .includes)
        if (/\.(?:forEach|map|filter|reduce|some|every|find|indexOf|includes)\s*\(/.test(trimmed)) {
          hasLoopOrRecursion = true;
          const cls = classifyLoopStack([...loopStack, { kind: 'linear' }]);
          dominantTime = maxComplexity(dominantTime, cls);
          if (cls === 'O(n^2)' || cls === 'O(n^3)') {
            hasNestedLinear = true;
            pushHotspot(lineNo, `Hàm duyệt mảng lồng vòng lặp (+${cls})`, 'warn');
          }
        }
      }

      // Advance brace depth & pop completed loops
      braceDepth = Math.max(0, braceDepth + openCount - closeCount);
      for (const entry of loopStack) {
        if (!entry.enteredBlock && openCount > 0) {
          entry.enteredBlock = true;
          entry.singleLinePending = false;
        }
      }
      while (loopStack.length > 0) {
        const top = loopStack[loopStack.length - 1];
        if (top.enteredBlock && braceDepth <= top.startBraceDepth) {
          loopStack.pop();
        } else if (!isLoopHeader && top.singleLinePending && trimmed.endsWith(';')) {
          loopStack.pop();
        } else {
          break;
        }
      }
    }
  }

  // 2) Detect Built-in Sorts (.sort, sorted, std::sort, Arrays.sort, qsort)
  for (let idx = 0; idx < cleanLines.length; idx++) {
    if (SORT_CALL_PATTERN.test(cleanLines[idx])) {
      hasLoopOrRecursion = true;
      dominantTime = maxComplexity(dominantTime, 'O(n log n)');
      pushHotspot(idx + 1, 'Hàm sắp xếp chuẩn thư viện (+O(n log n))', 'info');
    }
  }

  // 3) Detect Recursion & Master Theorem
  const fnDefs: Array<{ name: string; line: number; bodyStart: number; bodyEnd: number }> = [];
  for (let idx = 0; idx < cleanLines.length; idx++) {
    const t = cleanLines[idx].trim();
    let fnName: string | null = null;
    if (lang === 'python') {
      const m = t.match(/^(?:async\s+)?def\s+([a-zA-Z_]\w*)\s*\(/);
      if (m) fnName = m[1];
    } else {
      const mJs =
        t.match(/^(?:export\s+)?(?:async\s+)?function\s+([a-zA-Z_]\w*)\s*\(/) ||
        t.match(/^(?:const|let|var)\s+([a-zA-Z_]\w*)\s*=\s*(?:async\s+)?(?:\([^)]*\)|\w+)\s*=>/);
      const mC = t.match(
        /^(?:public\s+|private\s+|protected\s+|static\s+|inline\s+)*(?:int|long|void|double|float|bool|boolean|string|auto|size_t|vector\s*<[^>]+>)\s+([a-zA-Z_]\w*)\s*\([^;]*\)\s*\{?$/
      );
      fnName = mJs?.[1] || mC?.[1] || null;
    }

    if (fnName && !['if', 'for', 'while', 'switch', 'catch', 'main'].includes(fnName)) {
      let bodyEnd = cleanLines.length - 1;
      if (lang === 'python') {
        const baseIndent = getIndent(cleanLines[idx]);
        for (let j = idx + 1; j < cleanLines.length; j++) {
          const bt = cleanLines[j].trim();
          if (!bt) continue;
          if (getIndent(cleanLines[j]) <= baseIndent) {
            bodyEnd = j - 1;
            break;
          }
        }
      } else {
        let depth = 0;
        let seenOpen = false;
        for (let j = idx; j < cleanLines.length; j++) {
          const bo = (cleanLines[j].match(/\{/g) || []).length;
          const bc = (cleanLines[j].match(/\}/g) || []).length;
          if (bo > 0) seenOpen = true;
          depth += bo - bc;
          if (seenOpen && depth <= 0) {
            bodyEnd = j;
            break;
          }
        }
      }
      fnDefs.push({ name: fnName, line: idx + 1, bodyStart: idx + 1, bodyEnd });
    }
  }

  for (const fn of fnDefs) {
    const bodyText = cleanLines.slice(fn.bodyStart, fn.bodyEnd + 1).join('\n');
    const callRegex = new RegExp(`\\b${fn.name}\\s*\\(`, 'g');
    const calls = bodyText.match(callRegex) || [];
    if (calls.length === 0) continue;

    hasLoopOrRecursion = true;
    const hasMemo = MEMO_GUARD_PATTERN.test(cleaned);
    const hasHalving =
      /(?:\/\s*2|\/\/\s*2|>>\s*1|\bmid\b|\bpivot\b|\bmerge\b|\bpartition\b|\bleft\b.*\bright\b)/i.test(
        bodyText
      );
    const hasLinearWork =
      /(?:\bfor\b|\bwhile\b|\bmerge\b|\bpartition\b|\.slice\s*\(|\[\s*:\s*mid|\[mid\s*:)/i.test(
        bodyText
      );

    if (calls.length >= 2) {
      if (hasHalving) {
        if (hasLinearWork) {
          dominantTime = maxComplexity(dominantTime, 'O(n log n)');
          spaceClass = maxComplexity(spaceClass, 'O(n)');
          recurrenceLatex = 'T(n) = 2T(n/2) + O(n) \\Rightarrow O(n \\log n)';
          pushHotspot(
            fn.line,
            `Đệ quy chia để trị 2 nhánh (${fn.name}): O(n log n)`,
            'info'
          );
        } else {
          dominantTime = maxComplexity(dominantTime, 'O(n)');
          spaceClass = maxComplexity(spaceClass, 'O(log n)');
          recurrenceLatex = 'T(n) = 2T(n/2) + O(1) \\Rightarrow O(n)';
          pushHotspot(fn.line, `Đệ quy 2 nhánh chia đôi (${fn.name}): O(n)`, 'info');
        }
      } else if (hasMemo) {
        dominantTime = maxComplexity(dominantTime, 'O(n)');
        spaceClass = maxComplexity(spaceClass, 'O(n)');
        recurrenceLatex = 'T_{\\text{memo}}(n) = O(n)';
        pushHotspot(fn.line, `Đệ quy có nhớ Memoization/DP (${fn.name}): O(n)`, 'info');
      } else {
        dominantTime = maxComplexity(dominantTime, 'O(2^n)');
        spaceClass = maxComplexity(spaceClass, 'O(n)');
        recurrenceLatex = 'T(n) = T(n-1) + T(n-2) + O(1) \\Rightarrow O(2^n)';
        pushHotspot(
          fn.line,
          `Đệ quy ${calls.length} nhánh không Memoization (${fn.name}) — bùng nổ O(2^n)`,
          'critical'
        );
        hints.push(
          `Hàm đệ quy \`${fn.name}\` gọi lại ${calls.length} nhánh không có bảng nhớ -> hãy thêm Memoization (\`@lru_cache\` / \`memo={}\`) hoặc Quy hoạch động Bottom-Up để giảm từ O(2^n) xuống O(n).`
        );
      }
    } else if (calls.length === 1) {
      if (hasHalving) {
        dominantTime = maxComplexity(dominantTime, 'O(log n)');
        spaceClass = maxComplexity(spaceClass, 'O(log n)');
        recurrenceLatex = 'T(n) = T(n/2) + O(1) \\Rightarrow O(\\log n)';
        pushHotspot(fn.line, `Đệ quy 1 nhánh chia đôi (${fn.name}): O(log n)`, 'info');
      } else {
        dominantTime = maxComplexity(dominantTime, 'O(n)');
        spaceClass = maxComplexity(spaceClass, 'O(n)');
        recurrenceLatex = 'T(n) = T(n-1) + O(1) \\Rightarrow O(n)';
        pushHotspot(fn.line, `Đệ quy tuyến tính 1 nhánh (${fn.name}): O(n), Stack O(n)`, 'info');
      }
    }
  }

  // 4) Auxiliary Space Complexity
  const has2DAlloc =
    /\[\s*\[[^\]]*\]\s*for\s+\w+\s+in\b|vector\s*<\s*vector\s*<|new\s+Array\([^)]*\)\s*\.fill\(.*Array|int\s+\w+\s*\[[^\]]+\]\s*\[[^\]]+\]/i.test(
      cleaned
    );
  const has1DAlloc =
    /\b(?:new\s+Array|Array\.from|new\s+Map|new\s+Set|vector\s*<|unordered_map|unordered_set|HashMap|HashSet|dict\s*\(|set\s*\(|deque\s*\()|\b(?:dp|memo|visited|cache|dist|queue|stack|res|result|output|left|right)\s*=\s*(?:\[|\{)|\[\s*(?:0|False|None|inf)\s*\]\s*\*/i.test(
      cleaned
    );

  if (has2DAlloc) {
    spaceClass = maxComplexity(spaceClass, 'O(n^2)');
  } else if (has1DAlloc) {
    spaceClass = maxComplexity(spaceClass, 'O(n)');
  }

  // 5) Best-case estimate & Optimization Hints
  if (dominantTime === 'O(1)') {
    timeBestClass = 'O(1)';
  } else if (dominantTime === 'O(log n)') {
    timeBestClass = 'O(1)';
  } else if (dominantTime === 'O(n)') {
    timeBestClass = hasEarlyExit ? 'O(1)' : 'O(n)';
  } else if (dominantTime === 'O(n log n)') {
    timeBestClass = 'O(n log n)';
  } else if (dominantTime === 'O(n^2)') {
    timeBestClass = hasEarlyExit ? 'O(n)' : 'O(n^2)';
  } else {
    timeBestClass = dominantTime;
  }

  if (hasNestedLinear && hints.length < 3) {
    hints.push(
      'Phát hiện vòng lặp lồng nhau O(n²): cân nhắc dùng Hash Map / Set để tra cứu O(1), hoặc sắp xếp trước + Two Pointers để hạ xuống O(n log n).'
    );
  }
  if (spaceClass === 'O(n^2)' && hints.length < 3) {
    hints.push(
      'Bộ nhớ phụ O(n²) do mảng 2 chiều: nếu bài toán DP chỉ phụ thuộc hàng trước, có thể nén xuống mảng 1 chiều O(n).'
    );
  }
  if (dominantTime === 'O(n)' && !hasEarlyExit && hints.length < 3) {
    hints.push(
      'Độ phức tạp O(n) đã đạt mức tối ưu tuyến tính; nếu dữ liệu đã được sắp xếp, có thể cân nhắc Binary Search O(log n).'
    );
  }
  if (dominantTime === 'O(1)' && hints.length === 0) {
    hints.push('Thuật toán chạy trong thời gian hằng số O(1) và không có nút thắt vòng lặp.');
  }

  const timeBest = complexityClassToLatex(timeBestClass);
  const timeAverage = complexityClassToLatex(dominantTime);
  const timeWorst = complexityClassToLatex(dominantTime);
  const spaceAux = complexityClassToLatex(spaceClass);

  const confidence: 'HIGH' | 'MEDIUM' =
    hasLoopOrRecursion || rawLines.length <= 15 ? 'HIGH' : 'MEDIUM';

  const summaryText = `Ngôn ngữ ${lang.toUpperCase()} • Time Worst: ${dominantTime} (Best: ${timeBestClass}) • Space Aux: ${spaceClass}${
    hotspots.length > 0 ? ` • ${hotspots.length} điểm trọng yếu` : ''
  }.`;

  return {
    ok: true,
    language: lang,
    timeBest,
    timeAverage,
    timeWorst,
    spaceAux,
    dominantClass: dominantTime,
    recurrenceLatex,
    hotspots: hotspots.slice(0, 6),
    optimizationHints: hints.slice(0, 3),
    confidence,
    summaryText,
  };
}

// ============================================================================
// 5. ALGORITHM & DSA CATALOG (14 CORE ALGORITHMS)
// ============================================================================

export const ALGORITHM_CATALOG: ReadonlyArray<AlgorithmCatalogEntry> = [
  {
    id: 'binary_search',
    name: 'Binary Search (Tìm kiếm Nhị phân)',
    category: 'search',
    aliases: ['binary search', 'tim kiem nhi phan', 'nhi phan', 'bsearch'],
    timeBest: 'O(1)',
    timeAverage: 'O(\\log n)',
    timeWorst: 'O(\\log n)',
    spaceAux: 'O(1)',
    dominantClass: 'O(log n)',
    summary: 'Chia đôi không gian tìm kiếm trên mảng đã sắp xếp; mỗi bước loại bỏ 50% phần tử.',
    sampleLanguage: 'python',
    tracePresetId: 'binary_search',
    sampleCode: `def binary_search(arr, target):
    l, r = 0, len(arr) - 1
    while l <= r:
        mid = (l + r) // 2
        if arr[mid] == target:
            return mid
        elif arr[mid] < target:
            l = mid + 1
        else:
            r = mid - 1
    return -1`,
  },
  {
    id: 'bubble_sort',
    name: 'Bubble Sort (Sắp xếp Nổi bọt)',
    category: 'sort',
    aliases: ['bubble sort', 'sap xep noi bot', 'noi bot', 'bubblesort'],
    timeBest: 'O(n)',
    timeAverage: 'O(n^2)',
    timeWorst: 'O(n^2)',
    spaceAux: 'O(1)',
    dominantClass: 'O(n^2)',
    stable: true,
    summary: 'Đẩy dần phần tử lớn nhất về cuối mảng sau mỗi lượt duyệt bằng các phép hoán đổi kề nhau.',
    sampleLanguage: 'python',
    tracePresetId: 'bubble_sort',
    sampleCode: `def bubble_sort(arr):
    n = len(arr)
    for i in range(n - 1):
        swapped = False
        for j in range(n - 1 - i):
            if arr[j] > arr[j + 1]:
                arr[j], arr[j + 1] = arr[j + 1], arr[j]
                swapped = True
        if not swapped:
            break
    return arr`,
  },
  {
    id: 'insertion_sort',
    name: 'Insertion Sort (Sắp xếp Chèn)',
    category: 'sort',
    aliases: ['insertion sort', 'sap xep chen', 'insertionsort'],
    timeBest: 'O(n)',
    timeAverage: 'O(n^2)',
    timeWorst: 'O(n^2)',
    spaceAux: 'O(1)',
    dominantClass: 'O(n^2)',
    stable: true,
    summary: 'Chèn lần lượt từng phần tử vào đúng vị trí trong đoạn mảng con đã sắp xếp bên trái.',
    sampleLanguage: 'python',
    tracePresetId: 'insertion_sort',
    sampleCode: `def insertion_sort(arr):
    for i in range(1, len(arr)):
        key = arr[i]
        j = i - 1
        while j >= 0 and arr[j] > key:
            arr[j + 1] = arr[j]
            j -= 1
        arr[j + 1] = key
    return arr`,
  },
  {
    id: 'merge_sort',
    name: 'Merge Sort (Sắp xếp Trộn)',
    category: 'sort',
    aliases: ['merge sort', 'sap xep tron', 'mergesort'],
    timeBest: 'O(n \\log n)',
    timeAverage: 'O(n \\log n)',
    timeWorst: 'O(n \\log n)',
    spaceAux: 'O(n)',
    dominantClass: 'O(n log n)',
    stable: true,
    summary: 'Chia để trị đảm bảo O(n log n) trong mọi trường hợp nhờ tách đôi và trộn hai nửa đã sắp.',
    sampleLanguage: 'python',
    sampleCode: `def merge_sort(arr):
    if len(arr) <= 1:
        return arr
    mid = len(arr) // 2
    left = merge_sort(arr[:mid])
    right = merge_sort(arr[mid:])
    return merge(left, right)`,
  },
  {
    id: 'quick_sort',
    name: 'Quick Sort (Sắp xếp Nhanh)',
    category: 'sort',
    aliases: ['quick sort', 'quicksort', 'sap xep nhanh', 'qsort'],
    timeBest: 'O(n \\log n)',
    timeAverage: 'O(n \\log n)',
    timeWorst: 'O(n^2)',
    spaceAux: 'O(\\log n)',
    dominantClass: 'O(n log n)',
    stable: false,
    summary: 'Phân hoạch in-place quanh phần tử chốt (pivot); rất nhanh trên thực tế với bộ nhớ phụ O(log n).',
    sampleLanguage: 'python',
    tracePresetId: 'quick_sort',
    sampleCode: `def quick_sort(arr, low, high):
    if low < high:
        p = partition(arr, low, high)
        quick_sort(arr, low, p - 1)
        quick_sort(arr, p + 1, high)`,
  },
  {
    id: 'heap_sort',
    name: 'Heap Sort (Sắp xếp Vun đống)',
    category: 'sort',
    aliases: ['heap sort', 'heapsort', 'sap xep vun dong'],
    timeBest: 'O(n \\log n)',
    timeAverage: 'O(n \\log n)',
    timeWorst: 'O(n \\log n)',
    spaceAux: 'O(1)',
    dominantClass: 'O(n log n)',
    stable: false,
    summary: 'Xây Max-Heap O(n) rồi trích dần phần tử lớn nhất về cuối mảng với bộ nhớ phụ O(1).',
    sampleLanguage: 'python',
    sampleCode: `import heapq
def heap_sort(arr):
    h = list(arr)
    heapq.heapify(h)
    return [heapq.heappop(h) for _ in range(len(h))]`,
  },
  {
    id: 'two_pointers',
    name: 'Two Pointers (Hai Con trỏ)',
    category: 'technique',
    aliases: ['two pointers', 'hai con tro', '2 pointers'],
    timeBest: 'O(1)',
    timeAverage: 'O(n)',
    timeWorst: 'O(n)',
    spaceAux: 'O(1)',
    dominantClass: 'O(n)',
    summary: 'Dùng hai chỉ số l và r hội tụ hoặc chạy cùng chiều để hạ bài toán cặp phần tử từ O(n²) xuống O(n).',
    sampleLanguage: 'python',
    sampleCode: `def two_sum_sorted(arr, target):
    l, r = 0, len(arr) - 1
    while l < r:
        s = arr[l] + arr[r]
        if s == target:
            return [l, r]
        elif s < target:
            l += 1
        else:
            r -= 1
    return []`,
  },
  {
    id: 'sliding_window',
    name: 'Sliding Window (Cửa sổ Trượt)',
    category: 'technique',
    aliases: ['sliding window', 'cua so truot'],
    timeBest: 'O(n)',
    timeAverage: 'O(n)',
    timeWorst: 'O(n)',
    spaceAux: 'O(1)',
    dominantClass: 'O(n)',
    summary: 'Duy trì đoạn con liên tiếp [l..r] cập nhật tăng dần O(1) mỗi bước thay vì tính lại toàn bộ.',
    sampleLanguage: 'python',
    sampleCode: `def max_subarray_k(arr, k):
    window = sum(arr[:k])
    best = window
    for i in range(k, len(arr)):
        window += arr[i] - arr[i - k]
        best = max(best, window)
    return best`,
  },
  {
    id: 'bfs_graph',
    name: 'BFS (Duyệt Đồ thị theo Chiều rộng)',
    category: 'graph',
    aliases: ['bfs', 'breadth first search', 'duyet chieu rong'],
    timeBest: 'O(V + E)',
    timeAverage: 'O(V + E)',
    timeWorst: 'O(V + E)',
    spaceAux: 'O(V)',
    dominantClass: 'O(n)',
    summary: 'Dùng hàng đợi Queue duyệt theo từng lớp khoảng cách; tìm đường đi ngắn nhất trên đồ thị không trọng số.',
    sampleLanguage: 'python',
    tracePresetId: 'bfs_graph',
    sampleCode: `from collections import deque
def bfs(graph, start):
    visited = {start}
    q = deque([start])
    order = []
    while q:
        u = q.popleft()
        order.append(u)
        for v in graph[u]:
            if v not in visited:
                visited.add(v)
                q.append(v)
    return order`,
  },
  {
    id: 'dfs_graph',
    name: 'DFS (Duyệt Đồ thị theo Chiều sâu)',
    category: 'graph',
    aliases: ['dfs', 'depth first search', 'duyet chieu sau'],
    timeBest: 'O(V + E)',
    timeAverage: 'O(V + E)',
    timeWorst: 'O(V + E)',
    spaceAux: 'O(V)',
    dominantClass: 'O(n)',
    summary: 'Đi sâu tối đa theo một nhánh bằng Đệ quy/Stack; dùng phát hiện chu trình, thành phần liên thông và Topo Sort.',
    sampleLanguage: 'python',
    sampleCode: `def dfs(graph, u, visited=None):
    if visited is None:
        visited = set()
    visited.add(u)
    for v in graph[u]:
        if v not in visited:
            dfs(graph, v, visited)
    return visited`,
  },
  {
    id: 'dijkstra',
    name: 'Dijkstra (Đường đi Ngắn nhất Trọng số Dương)',
    category: 'graph',
    aliases: ['dijkstra', 'duong di ngan nhat', 'shortest path'],
    timeBest: 'O((V + E) \\log V)',
    timeAverage: 'O((V + E) \\log V)',
    timeWorst: 'O((V + E) \\log V)',
    spaceAux: 'O(V)',
    dominantClass: 'O(n log n)',
    summary: 'Thuật toán tham lam dùng Min-Heap nới lỏng cạnh (relax) tìm đường ngắn nhất từ 1 đỉnh nguồn (trọng số >= 0).',
    sampleLanguage: 'python',
    tracePresetId: 'dijkstra',
    sampleCode: `import heapq
def dijkstra(graph, start):
    dist = {start: 0}
    pq = [(0, start)]
    while pq:
        d, u = heapq.heappop(pq)
        if d > dist.get(u, float('inf')):
            continue
        for v, w in graph[u]:
            if d + w < dist.get(v, float('inf')):
                dist[v] = d + w
                heapq.heappush(pq, (d + w, v))
    return dist`,
  },
  {
    id: 'dp_fibonacci_knapsack',
    name: 'Dynamic Programming (Fibonacci / 0-1 Knapsack)',
    category: 'dp',
    aliases: ['dynamic programming', 'quy hoach dong', 'fibonacci', 'knapsack', 'cai tui'],
    timeBest: 'O(n)',
    timeAverage: 'O(n)',
    timeWorst: 'O(n)',
    spaceAux: 'O(n)',
    dominantClass: 'O(n)',
    summary: 'Lưu kết quả bài toán con gối nhau (Memoization/Tabulation), biến độ phức tạp mũ O(2^n) về đa thức.',
    sampleLanguage: 'python',
    sampleCode: `def fib_naive(n):
    if n <= 1:
        return n
    return fib_naive(n - 1) + fib_naive(n - 2)`,
  },
  {
    id: 'hash_table',
    name: 'Hash Table (Bảng Băm)',
    category: 'ds',
    aliases: ['hash table', 'hashmap', 'bang bam', 'dictionary'],
    timeBest: 'O(1)',
    timeAverage: 'O(1)',
    timeWorst: 'O(n)',
    spaceAux: 'O(n)',
    dominantClass: 'O(1)',
    summary: 'Ánh xạ khóa qua hàm băm cho phép tra cứu/thêm/xóa trung bình O(1); xấu nhất O(n) khi đụng độ toàn bộ.',
    sampleLanguage: 'python',
    sampleCode: `seen = {}
for i, x in enumerate(arr):
    if target - x in seen:
        return [seen[target - x], i]
    seen[x] = i`,
  },
  {
    id: 'bst_min_heap',
    name: 'BST & Min-Heap (Cây Nhị phân Tìm kiếm / Đống)',
    category: 'ds',
    aliases: ['bst', 'binary search tree', 'min heap', 'max heap', 'cay nhi phan'],
    timeBest: 'O(1)',
    timeAverage: 'O(\\log n)',
    timeWorst: 'O(n)',
    spaceAux: 'O(n)',
    dominantClass: 'O(log n)',
    summary: 'BST lưu nhánh trái < gốc < phải (trung bình O(log n), lệch O(n)); Min-Heap luôn đảm bảo phần tử nhỏ nhất ở gốc O(1).',
    sampleLanguage: 'python',
    sampleCode: `def bst_insert(root, val):
    if root is None:
        return Node(val)
    if val < root.val:
        root.left = bst_insert(root.left, val)
    else:
        root.right = bst_insert(root.right, val)
    return root`,
  },
];

function foldViSimple(s: string): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

export function lookupAlgorithmInCatalog(query: string): AlgorithmCatalogEntry | null {
  const q = foldViSimple(query);
  if (!q) return null;
  for (const entry of ALGORITHM_CATALOG) {
    if (q === entry.id || q.includes(entry.id.replace(/_/g, ' '))) {
      return entry;
    }
    for (const alias of entry.aliases) {
      if (q.includes(alias)) return entry;
    }
  }
  return null;
}

// ============================================================================
// 6. MERMAID FLOWCHART GENERATOR + SVG LAYOUT
// ============================================================================

export function escapeMermaidLabel(raw: string, maxLen: number = 44): string {
  const clean = (raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/"/g, "'")
    .replace(/[\[\]\(\)\{\}<>|;`#]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return 'step';
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

export function generateFlowchartMermaid(
  code: string,
  language?: string
): FlowchartResult {
  const raw = (code || '').trim();
  if (!raw) {
    return {
      ok: false,
      title: 'Lưu đồ Thuật toán',
      language: language || 'python',
      mermaidCode: 'flowchart TD\n  N0(["Bắt đầu"]) --> N1(["Kết thúc"])',
      nodes: [],
      edges: [],
      width: 360,
      height: 180,
      truncated: false,
      error: 'EMPTY_CODE',
    };
  }

  const lang = detectCodeLanguage(raw, language);
  const rawLines = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');

  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  let truncated = false;

  const addNode = (
    label: string,
    shape: DiagramNode['shape'],
    sublabel?: string
  ): string | null => {
    if (nodes.length >= MAX_FLOWCHART_NODES) {
      truncated = true;
      return null;
    }
    const id = `N${nodes.length}`;
    nodes.push({
      id,
      label: escapeMermaidLabel(label, 42),
      sublabel,
      shape,
      x: 0,
      y: 0,
      width: shape === 'diamond' ? 196 : 210,
      height: shape === 'diamond' ? 48 : 38,
    });
    return id;
  };

  let fnTitle = 'Lưu đồ Thuật toán';
  const startId = addNode('Bắt đầu', 'round')!;
  let prevId = startId;
  const loopStack: Array<{ id: string; indent: number }> = [];
  const returnIds: string[] = [];

  for (let i = 0; i < rawLines.length; i++) {
    const lineRaw = rawLines[i];
    const trimmed = lineRaw.trim();
    if (
      !trimmed ||
      trimmed === '{' ||
      trimmed === '}' ||
      trimmed === '};' ||
      trimmed.startsWith('//') ||
      trimmed.startsWith('#') ||
      trimmed.startsWith('/*') ||
      trimmed.startsWith('*')
    ) {
      continue;
    }

    const indent = getIndent(lineRaw);

    // Close active loop back-edge when dedenting (Python-style)
    while (
      lang === 'python' &&
      loopStack.length > 0 &&
      indent <= loopStack[loopStack.length - 1].indent
    ) {
      const finishedLoop = loopStack.pop()!;
      if (prevId && prevId !== finishedLoop.id && !returnIds.includes(prevId)) {
        edges.push({ from: prevId, to: finishedLoop.id, label: 'Lặp tiếp', dashed: true });
      }
      prevId = finishedLoop.id;
    }

    // Function signature
    const pyDef = trimmed.match(/^(?:async\s+)?def\s+([a-zA-Z_]\w*)\s*\(([^)]*)\)/);
    const jsDef = trimmed.match(/^(?:export\s+)?(?:async\s+)?function\s+([a-zA-Z_]\w*)\s*\(([^)]*)\)/);
    if (pyDef || jsDef) {
      const m = (pyDef || jsDef)!;
      fnTitle = `Lưu đồ: ${m[1]}(${escapeMermaidLabel(m[2], 20)})`;
      if (nodes[0]) {
        nodes[0].label = escapeMermaidLabel(`Start ${m[1]}`, 34);
      }
      continue;
    }

    if (nodes.length >= MAX_FLOWCHART_NODES - 1) {
      truncated = true;
      break;
    }

    // Loop header
    if (/^(?:for|while)\b/.test(trimmed)) {
      const condText = trimmed.replace(/:$/, '').replace(/\{$/, '').trim();
      const id = addNode(condText, 'diamond', `L${i + 1}`);
      if (!id) break;
      if (prevId) edges.push({ from: prevId, to: id });
      loopStack.push({ id, indent });
      prevId = id;
      continue;
    }

    // Branch header
    if (/^(?:if|elif|else\s+if)\b/.test(trimmed)) {
      const condText = trimmed.replace(/:$/, '').replace(/\{$/, '').trim();
      const id = addNode(condText, 'diamond', `L${i + 1}`);
      if (!id) break;
      if (prevId) {
        const prevNode = nodes.find((n) => n.id === prevId);
        edges.push({
          from: prevId,
          to: id,
          label: prevNode?.shape === 'diamond' ? 'Đúng' : undefined,
        });
      }
      prevId = id;
      continue;
    }

    if (/^else\b/.test(trimmed)) {
      const id = addNode('Nhánh ngược lại (else)', 'rect', `L${i + 1}`);
      if (!id) break;
      if (prevId) edges.push({ from: prevId, to: id, label: 'Sai' });
      prevId = id;
      continue;
    }

    // Return statement
    if (/^return\b/.test(trimmed)) {
      const id = addNode(trimmed.replace(/;$/, ''), 'round', `L${i + 1}`);
      if (!id) break;
      if (prevId) {
        const prevNode = nodes.find((n) => n.id === prevId);
        edges.push({
          from: prevId,
          to: id,
          label: prevNode?.shape === 'diamond' ? 'Đúng' : undefined,
        });
      }
      returnIds.push(id);
      // If inside a loop, next statements may continue from loop or branch
      prevId = loopStack.length > 0 ? loopStack[loopStack.length - 1].id : id;
      continue;
    }

    // Regular key statement
    const cleanStmt = trimmed.replace(/;$/, '').replace(/\{$/, '').trim();
    const id = addNode(cleanStmt, 'rect', `L${i + 1}`);
    if (!id) break;
    if (prevId) {
      const prevNode = nodes.find((n) => n.id === prevId);
      edges.push({
        from: prevId,
        to: id,
        label: prevNode?.shape === 'diamond' ? 'Đúng' : undefined,
      });
    }
    prevId = id;
  }

  // Close remaining open loops
  while (loopStack.length > 0) {
    const finishedLoop = loopStack.pop()!;
    if (prevId && prevId !== finishedLoop.id && !returnIds.includes(prevId)) {
      edges.push({ from: prevId, to: finishedLoop.id, label: 'Lặp', dashed: true });
    }
    prevId = finishedLoop.id;
  }

  // Add End node if room permits
  if (nodes.length < MAX_FLOWCHART_NODES) {
    const endId = addNode('Kết thúc', 'round');
    if (endId) {
      if (returnIds.length > 0) {
        for (const rId of returnIds) {
          edges.push({ from: rId, to: endId });
        }
        if (prevId && !returnIds.includes(prevId) && prevId !== endId) {
          edges.push({ from: prevId, to: endId, label: 'Hết vòng' });
        }
      } else if (prevId && prevId !== endId) {
        edges.push({ from: prevId, to: endId });
      }
    }
  }

  // Compute crisp vertical layered SVG coordinates
  const svgWidth = 420;
  const centerX = svgWidth / 2;
  const rowGap = 62;
  const topPad = 24;
  nodes.forEach((node, idx) => {
    node.x = centerX;
    node.y = topPad + idx * rowGap + node.height / 2;
    node.level = idx;
  });
  const svgHeight = Math.max(160, topPad * 2 + nodes.length * rowGap);

  // Build valid Mermaid flowchart TD syntax
  const mLines: string[] = ['flowchart TD'];
  for (const n of nodes) {
    const safe = escapeMermaidLabel(n.label, 42);
    if (n.shape === 'round') {
      mLines.push(`  ${n.id}(["${safe}"])`);
    } else if (n.shape === 'diamond') {
      mLines.push(`  ${n.id}{"${safe}"}`);
    } else {
      mLines.push(`  ${n.id}["${safe}"]`);
    }
  }
  const edgeDedup = new Set<string>();
  for (const e of edges) {
    const key = `${e.from}->${e.to}:${e.label || ''}`;
    if (edgeDedup.has(key)) continue;
    edgeDedup.add(key);
    const arrow = e.dashed ? '-.->' : '-->';
    if (e.label) {
      mLines.push(`  ${e.from} ${arrow}|"${escapeMermaidLabel(e.label, 16)}"| ${e.to}`);
    } else {
      mLines.push(`  ${e.from} ${arrow} ${e.to}`);
    }
  }

  return {
    ok: true,
    title: fnTitle,
    language: lang,
    mermaidCode: mLines.join('\n'),
    nodes,
    edges,
    width: svgWidth,
    height: svgHeight,
    truncated,
  };
}

// ============================================================================
// 7. DATA STRUCTURE VISUALIZER (SVG + MERMAID, <= 15 ITEMS)
// ============================================================================

const DS_COMPLEXITY_TABLE: Record<DataStructureKind, DsComplexityNotes> = {
  array: { access: 'O(1)', search: 'O(n)', insert: 'O(n)', delete: 'O(n)', space: 'O(n)' },
  linked_list: { access: 'O(n)', search: 'O(n)', insert: 'O(1)', delete: 'O(1)', space: 'O(n)' },
  stack: { access: 'O(n)', search: 'O(n)', insert: 'O(1) push', delete: 'O(1) pop', space: 'O(n)' },
  queue: { access: 'O(n)', search: 'O(n)', insert: 'O(1) enq', delete: 'O(1) deq', space: 'O(n)' },
  bst: { access: 'O(log n)', search: 'O(log n)', insert: 'O(log n)', delete: 'O(log n)', space: 'O(n)' },
  heap: { access: 'O(1) min', search: 'O(n)', insert: 'O(log n)', delete: 'O(log n)', space: 'O(n)' },
  graph: { access: 'O(1) adj', search: 'O(V + E)', insert: 'O(1)', delete: 'O(V + E)', space: 'O(V + E)' },
};

function parseItemList(rawInput: string, fallback: string[]): { items: string[]; truncated: boolean } {
  const cleaned = (rawInput || '').replace(/[\[\]\(\)]/g, ' ').trim();
  if (!cleaned) return { items: fallback, truncated: false };
  const tokens = cleaned
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (tokens.length === 0) return { items: fallback, truncated: false };
  const truncated = tokens.length > MAX_DS_ITEMS;
  return { items: tokens.slice(0, MAX_DS_ITEMS), truncated };
}

function parseNumericList(rawInput: string, fallback: number[]): { nums: number[]; truncated: boolean } {
  const { items, truncated } = parseItemList(rawInput, fallback.map(String));
  const parsed = items
    .map((s) => Number(s))
    .filter((n) => Number.isFinite(n));
  if (parsed.length === 0) return { nums: fallback, truncated: false };
  return { nums: parsed.slice(0, MAX_DS_ITEMS), truncated };
}

interface BstNodeInternal {
  id: string;
  val: number;
  left: BstNodeInternal | null;
  right: BstNodeInternal | null;
  depth: number;
  orderX: number;
}

function insertBst(root: BstNodeInternal | null, val: number, idCounter: { n: number }, depth = 0): BstNodeInternal {
  if (!root) {
    const id = `T${idCounter.n++}`;
    return { id, val, left: null, right: null, depth, orderX: 0 };
  }
  if (val < root.val) {
    root.left = insertBst(root.left, val, idCounter, depth + 1);
  } else if (val > root.val) {
    root.right = insertBst(root.right, val, idCounter, depth + 1);
  }
  return root;
}

function buildMinHeapArray(nums: number[]): number[] {
  const h: number[] = [];
  for (const val of nums) {
    h.push(val);
    let idx = h.length - 1;
    while (idx > 0) {
      const parent = Math.floor((idx - 1) / 2);
      if (h[parent] <= h[idx]) break;
      const tmp = h[parent];
      h[parent] = h[idx];
      h[idx] = tmp;
      idx = parent;
    }
  }
  return h;
}

export function parseWeightedGraphEdges(rawInput: string): {
  nodeIds: string[];
  edges: Array<{ from: string; to: string; weight?: number }>;
  truncated: boolean;
} {
  const fallback = 'A-B:4, A-C:2, B-D:5, C-D:1, C-E:3, D-E:2';
  const src = (rawInput || '').trim() || fallback;
  const parts = src
    .split(/[,;\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const nodeSet: string[] = [];
  const edges: Array<{ from: string; to: string; weight?: number }> = [];
  let truncated = false;

  const ensureNode = (id: string): boolean => {
    if (nodeSet.includes(id)) return true;
    if (nodeSet.length >= MAX_DS_ITEMS) {
      truncated = true;
      return false;
    }
    nodeSet.push(id);
    return true;
  };

  for (const p of parts) {
    const m = p.match(/^([A-Za-z0-9_]+)\s*(?:->|--|-|→)\s*([A-Za-z0-9_]+)(?:\s*[:=]\s*(-?\d+(?:\.\d+)?))?$/);
    if (!m) continue;
    const u = m[1].toUpperCase();
    const v = m[2].toUpperCase();
    const w = m[3] !== undefined ? Number(m[3]) : undefined;
    if (ensureNode(u) && ensureNode(v)) {
      edges.push({ from: u, to: v, weight: w });
    }
  }

  if (nodeSet.length === 0) {
    return parseWeightedGraphEdges(fallback);
  }

  return { nodeIds: nodeSet, edges, truncated };
}

export function buildDataStructureVisual(
  kind: DataStructureKind,
  rawInput: string = ''
): DataStructureVisualResult {
  const complexityNotes = DS_COMPLEXITY_TABLE[kind];
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];

  if (kind === 'array') {
    const { items, truncated } = parseItemList(rawInput, ['4', '12', '7', '19', '3', '8']);
    const cellW = 54;
    const cellH = 42;
    const startX = 28;
    const y = 64;
    items.forEach((val, idx) => {
      nodes.push({
        id: `A${idx}`,
        label: escapeMermaidLabel(val, 10),
        sublabel: `[${idx}]`,
        shape: 'box',
        x: startX + idx * (cellW + 4) + cellW / 2,
        y,
        width: cellW,
        height: cellH,
      });
    });
    const width = Math.max(360, startX * 2 + items.length * (cellW + 4));
    const mermaidLines = ['flowchart LR'];
    nodes.forEach((n, idx) => {
      mermaidLines.push(`  ${n.id}["${n.label} [${idx}]"]`);
      if (idx > 0) mermaidLines.push(`  A${idx - 1} --- ${n.id}`);
    });
    return {
      ok: true,
      kind,
      title: `Array (${items.length} phần tử)`,
      inputSummary: `[${items.join(', ')}]`,
      nodes,
      edges,
      width,
      height: 132,
      mermaidCode: mermaidLines.join('\n'),
      complexityNotes,
      truncated,
    };
  }

  if (kind === 'linked_list') {
    const { items, truncated } = parseItemList(rawInput, ['10', '20', '30', '40']);
    const cellW = 58;
    const cellH = 38;
    const gap = 28;
    const startX = 24;
    const y = 64;
    items.forEach((val, idx) => {
      nodes.push({
        id: `L${idx}`,
        label: escapeMermaidLabel(val, 10),
        sublabel: idx === 0 ? 'HEAD' : idx === items.length - 1 ? 'TAIL' : undefined,
        shape: 'rect',
        x: startX + idx * (cellW + gap) + cellW / 2,
        y,
        width: cellW,
        height: cellH,
      });
      if (idx > 0) {
        edges.push({ from: `L${idx - 1}`, to: `L${idx}` });
      }
    });
    // NULL terminator node
    const nullId = 'LNULL';
    nodes.push({
      id: nullId,
      label: 'NULL',
      shape: 'round',
      x: startX + items.length * (cellW + gap) + 26,
      y,
      width: 52,
      height: 30,
    });
    if (items.length > 0) {
      edges.push({ from: `L${items.length - 1}`, to: nullId, dashed: true });
    }
    const width = Math.max(380, startX * 2 + items.length * (cellW + gap) + 64);
    const mermaidLines = ['flowchart LR'];
    nodes.forEach((n) => mermaidLines.push(`  ${n.id}["${n.label}"]`));
    edges.forEach((e) => mermaidLines.push(`  ${e.from} --> ${e.to}`));
    return {
      ok: true,
      kind,
      title: `Singly Linked List (${items.length} nút)`,
      inputSummary: items.join(' → '),
      nodes,
      edges,
      width,
      height: 132,
      mermaidCode: mermaidLines.join('\n'),
      complexityNotes,
      truncated,
    };
  }

  if (kind === 'stack') {
    const { items, truncated } = parseItemList(rawInput, ['12', '25', '38', '49']);
    const boxW = 128;
    const boxH = 34;
    const gap = 8;
    const centerX = 180;
    const topPad = 28;
    // Top of stack is last item
    const reversed = [...items].reverse();
    reversed.forEach((val, idx) => {
      nodes.push({
        id: `S${idx}`,
        label: escapeMermaidLabel(val, 14),
        sublabel: idx === 0 ? 'TOP' : idx === reversed.length - 1 ? 'BASE' : undefined,
        shape: 'box',
        x: centerX,
        y: topPad + idx * (boxH + gap) + boxH / 2,
        width: boxW,
        height: boxH,
      });
    });
    const height = Math.max(150, topPad * 2 + reversed.length * (boxH + gap));
    const mermaidLines = ['flowchart TD'];
    nodes.forEach((n, idx) => {
      mermaidLines.push(`  ${n.id}["${n.label}${idx === 0 ? ' (TOP)' : ''}"]`);
      if (idx > 0) mermaidLines.push(`  S${idx - 1} --- ${n.id}`);
    });
    return {
      ok: true,
      kind,
      title: `Stack LIFO (${items.length} phần tử)`,
      inputSummary: `Top=${items[items.length - 1]} • [${items.join(', ')}]`,
      nodes,
      edges,
      width: 360,
      height,
      mermaidCode: mermaidLines.join('\n'),
      complexityNotes,
      truncated,
    };
  }

  if (kind === 'queue') {
    const { items, truncated } = parseItemList(rawInput, ['A', 'B', 'C', 'D', 'E']);
    const boxW = 58;
    const boxH = 40;
    const gap = 16;
    const startX = 28;
    const y = 64;
    items.forEach((val, idx) => {
      nodes.push({
        id: `Q${idx}`,
        label: escapeMermaidLabel(val, 10),
        sublabel: idx === 0 ? 'FRONT' : idx === items.length - 1 ? 'REAR' : undefined,
        shape: 'rect',
        x: startX + idx * (boxW + gap) + boxW / 2,
        y,
        width: boxW,
        height: boxH,
      });
      if (idx > 0) edges.push({ from: `Q${idx - 1}`, to: `Q${idx}` });
    });
    const width = Math.max(360, startX * 2 + items.length * (boxW + gap));
    const mermaidLines = ['flowchart LR'];
    nodes.forEach((n, idx) => {
      const tag = idx === 0 ? ' (FRONT)' : idx === items.length - 1 ? ' (REAR)' : '';
      mermaidLines.push(`  ${n.id}["${n.label}${tag}"]`);
    });
    edges.forEach((e) => mermaidLines.push(`  ${e.from} --> ${e.to}`));
    return {
      ok: true,
      kind,
      title: `Queue FIFO (${items.length} phần tử)`,
      inputSummary: `Front=${items[0]} → Rear=${items[items.length - 1]}`,
      nodes,
      edges,
      width,
      height: 132,
      mermaidCode: mermaidLines.join('\n'),
      complexityNotes,
      truncated,
    };
  }

  if (kind === 'bst') {
    const { nums, truncated } = parseNumericList(rawInput, [8, 3, 10, 1, 6, 14]);
    let root: BstNodeInternal | null = null;
    const counter = { n: 0 };
    for (const v of nums) {
      root = insertBst(root, v, counter);
    }

    // In-order traversal assigns clean non-overlapping X coordinates
    let xIdx = 0;
    let maxDepth = 0;
    const flat: BstNodeInternal[] = [];
    const traverse = (node: BstNodeInternal | null) => {
      if (!node) return;
      traverse(node.left);
      node.orderX = xIdx++;
      maxDepth = Math.max(maxDepth, node.depth);
      flat.push(node);
      traverse(node.right);
    };
    traverse(root);

    const colStep = Math.max(42, Math.min(62, Math.floor(380 / Math.max(1, flat.length))));
    const rowStep = 58;
    const padX = 36;
    const padY = 34;
    const width = Math.max(380, padX * 2 + Math.max(1, flat.length - 1) * colStep);
    const height = Math.max(170, padY * 2 + maxDepth * rowStep + 24);
    const offsetX = (width - (flat.length - 1) * colStep) / 2;

    const mermaidLines = ['flowchart TD'];
    for (const n of flat) {
      nodes.push({
        id: n.id,
        label: String(n.val),
        sublabel: n.depth === 0 ? 'ROOT' : undefined,
        shape: 'circle',
        x: Math.round(offsetX + n.orderX * colStep),
        y: padY + n.depth * rowStep,
        width: 36,
        height: 36,
        level: n.depth,
      });
      mermaidLines.push(`  ${n.id}(("${n.val}"))`);
      if (n.left) {
        edges.push({ from: n.id, to: n.left.id, label: 'L' });
        mermaidLines.push(`  ${n.id} -->|"L"| ${n.left.id}`);
      }
      if (n.right) {
        edges.push({ from: n.id, to: n.right.id, label: 'R' });
        mermaidLines.push(`  ${n.id} -->|"R"| ${n.right.id}`);
      }
    }

    return {
      ok: true,
      kind,
      title: `Binary Search Tree (${flat.length} nút)`,
      inputSummary: nums.join(', '),
      nodes,
      edges,
      width,
      height,
      mermaidCode: mermaidLines.join('\n'),
      complexityNotes,
      truncated,
    };
  }

  if (kind === 'heap') {
    const { nums, truncated } = parseNumericList(rawInput, [15, 10, 8, 12, 20, 5, 3]);
    const heap = buildMinHeapArray(nums);
    const maxLevel = Math.floor(Math.log2(Math.max(1, heap.length)));
    const width = Math.max(400, Math.pow(2, maxLevel) * 58);
    const rowStep = 58;
    const padY = 34;
    const height = Math.max(170, padY * 2 + maxLevel * rowStep + 24);
    const mermaidLines = ['flowchart TD'];

    heap.forEach((val, idx) => {
      const level = Math.floor(Math.log2(idx + 1));
      const posInLevel = idx - (Math.pow(2, level) - 1);
      const countInLevel = Math.pow(2, level);
      const x = Math.round(((posInLevel + 0.5) / countInLevel) * (width - 48) + 24);
      const y = padY + level * rowStep;
      const id = `H${idx}`;
      nodes.push({
        id,
        label: String(val),
        sublabel: idx === 0 ? 'MIN' : `[${idx}]`,
        shape: 'circle',
        x,
        y,
        width: 36,
        height: 36,
        level,
      });
      mermaidLines.push(`  ${id}(("${val}"))`);
      if (idx > 0) {
        const parentIdx = Math.floor((idx - 1) / 2);
        edges.push({ from: `H${parentIdx}`, to: id });
        mermaidLines.push(`  H${parentIdx} --> ${id}`);
      }
    });

    return {
      ok: true,
      kind,
      title: `Min-Heap (${heap.length} nút • Root=${heap[0]})`,
      inputSummary: `[${heap.join(', ')}]`,
      nodes,
      edges,
      width,
      height,
      mermaidCode: mermaidLines.join('\n'),
      complexityNotes,
      truncated,
    };
  }

  // Graph (circular force-free deterministic layout)
  const parsed = parseWeightedGraphEdges(rawInput);
  const width = 420;
  const height = 240;
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(86, 48 + parsed.nodeIds.length * 7);
  const mermaidLines = ['flowchart LR'];

  parsed.nodeIds.forEach((id, idx) => {
    const angle = (2 * Math.PI * idx) / parsed.nodeIds.length - Math.PI / 2;
    const x = Math.round(cx + radius * Math.cos(angle));
    const y = Math.round(cy + radius * Math.sin(angle));
    nodes.push({
      id,
      label: id,
      shape: 'circle',
      x,
      y,
      width: 36,
      height: 36,
    });
    mermaidLines.push(`  ${id}(("${id}"))`);
  });

  for (const e of parsed.edges) {
    const label = e.weight !== undefined ? String(e.weight) : undefined;
    edges.push({ from: e.from, to: e.to, label });
    if (label) {
      mermaidLines.push(`  ${e.from} ---|"${label}"| ${e.to}`);
    } else {
      mermaidLines.push(`  ${e.from} --- ${e.to}`);
    }
  }

  return {
    ok: true,
    kind: 'graph',
    title: `Graph (${parsed.nodeIds.length} đỉnh • ${parsed.edges.length} cạnh)`,
    inputSummary: parsed.edges
      .slice(0, 6)
      .map((e) => (e.weight !== undefined ? `${e.from}-${e.to}:${e.weight}` : `${e.from}-${e.to}`))
      .join(', '),
    nodes,
    edges,
    width,
    height,
    mermaidCode: mermaidLines.join('\n'),
    complexityNotes,
    truncated: parsed.truncated,
  };
}

// ============================================================================
// 8. DETERMINISTIC LINE-BY-LINE DEBUG TRACER (6 PRESETS, <= 120 FRAMES)
// ============================================================================

export function traceAlgorithmSteps(
  presetId: TracePresetId,
  input: TraceInputSpec = {}
): TraceResult {
  const frames: TraceFrame[] = [];
  let truncated = false;

  const pushFrame = (frame: Omit<TraceFrame, 'stepIndex'>): boolean => {
    if (frames.length >= MAX_TRACE_FRAMES) {
      truncated = true;
      return false;
    }
    frames.push({
      stepIndex: frames.length + 1,
      ...frame,
    });
    return true;
  };

  if (presetId === 'binary_search') {
    const rawArr =
      Array.isArray(input.array) && input.array.length > 0
        ? input.array.slice(0, MAX_DS_ITEMS)
        : [1, 3, 5, 7, 9, 11, 13, 15];
    const arr = [...rawArr].sort((a, b) => a - b);
    const target =
      typeof input.target === 'number' && Number.isFinite(input.target)
        ? input.target
        : arr[Math.min(arr.length - 1, Math.floor((arr.length * 2) / 3))];

    const codeLines = [
      'def binary_search(arr, target):',
      '    l, r = 0, len(arr) - 1',
      '    while l <= r:',
      '        mid = (l + r) // 2',
      '        if arr[mid] == target:',
      '            return mid',
      '        elif arr[mid] < target:',
      '            l = mid + 1',
      '        else:',
      '            r = mid - 1',
      '    return -1',
    ];

    let l = 0;
    let r = arr.length - 1;
    let found = -1;

    pushFrame({
      activeLine: 2,
      variables: { l: String(l), r: String(r), target: String(target) },
      arrayState: [...arr],
      highlightIndices: [l, r],
      note: `Khởi tạo khoảng tìm kiếm [l=${l}, r=${r}] cho target=${target}.`,
    });

    while (l <= r && !truncated) {
      const mid = Math.floor((l + r) / 2);
      if (
        !pushFrame({
          activeLine: 4,
          variables: {
            l: String(l),
            mid: String(mid),
            r: String(r),
            'arr[mid]': String(arr[mid]),
            target: String(target),
          },
          arrayState: [...arr],
          highlightIndices: [mid],
          note: `Tính mid = (${l} + ${r}) // 2 = ${mid}, arr[${mid}] = ${arr[mid]}.`,
        })
      ) {
        break;
      }

      if (arr[mid] === target) {
        found = mid;
        pushFrame({
          activeLine: 6,
          variables: {
            l: String(l),
            mid: String(mid),
            r: String(r),
            result: String(mid),
          },
          arrayState: [...arr],
          foundIndex: mid,
          highlightIndices: [mid],
          note: `Khớp target=${target} tại chỉ số ${mid}! Trả về ${mid}.`,
        });
        break;
      } else if (arr[mid] < target) {
        l = mid + 1;
        pushFrame({
          activeLine: 8,
          variables: { l: String(l), mid: String(mid), r: String(r), target: String(target) },
          arrayState: [...arr],
          highlightIndices: l <= r ? [l, r] : [],
          note: `arr[${mid}]=${arr[mid]} < ${target} -> dịch biên trái l = ${l}.`,
        });
      } else {
        r = mid - 1;
        pushFrame({
          activeLine: 10,
          variables: { l: String(l), mid: String(mid), r: String(r), target: String(target) },
          arrayState: [...arr],
          highlightIndices: l <= r ? [l, r] : [],
          note: `arr[${mid}]=${arr[mid]} > ${target} -> dịch biên phải r = ${r}.`,
        });
      }
    }

    if (found === -1 && !truncated) {
      pushFrame({
        activeLine: 11,
        variables: { l: String(l), r: String(r), result: '-1' },
        arrayState: [...arr],
        note: `Hết khoảng tìm kiếm (l=${l} > r=${r}), không tìm thấy ${target}. Trả về -1.`,
      });
    }

    return {
      ok: true,
      presetId,
      algorithmName: 'Binary Search',
      language: 'python',
      inputSummary: `arr=[${arr.join(', ')}], target=${target}`,
      codeLines,
      frames,
      totalSteps: frames.length,
      truncated,
      finalSummary:
        found >= 0
          ? `Tìm thấy target=${target} tại chỉ số ${found} sau ${frames.length} bước.`
          : `Không tìm thấy target=${target} trong mảng (${frames.length} bước).`,
    };
  }

  if (presetId === 'bubble_sort') {
    const arr =
      Array.isArray(input.array) && input.array.length > 0
        ? [...input.array.slice(0, 12)]
        : [5, 1, 4, 2, 8];
    const codeLines = [
      'def bubble_sort(arr):',
      '    n = len(arr)',
      '    for i in range(n - 1):',
      '        swapped = False',
      '        for j in range(n - 1 - i):',
      '            if arr[j] > arr[j + 1]:',
      '                arr[j], arr[j + 1] = arr[j + 1], arr[j]',
      '                swapped = True',
      '        if not swapped: break',
      '    return arr',
    ];
    const sorted: number[] = [];
    const n = arr.length;

    pushFrame({
      activeLine: 2,
      variables: { n: String(n), arr: `[${arr.join(', ')}]` },
      arrayState: [...arr],
      note: `Khởi tạo Bubble Sort với n=${n}.`,
    });

    for (let i = 0; i < n - 1 && !truncated; i++) {
      let swapped = false;
      for (let j = 0; j < n - 1 - i && !truncated; j++) {
        if (
          !pushFrame({
            activeLine: 6,
            variables: {
              i: String(i),
              j: String(j),
              'arr[j]': String(arr[j]),
              'arr[j+1]': String(arr[j + 1]),
              swapped: String(swapped),
            },
            arrayState: [...arr],
            highlightIndices: [j, j + 1],
            sortedIndices: [...sorted],
            note: `So sánh arr[${j}]=${arr[j]} với arr[${j + 1}]=${arr[j + 1]}.`,
          })
        ) {
          break;
        }
        if (arr[j] > arr[j + 1]) {
          const tmp = arr[j];
          arr[j] = arr[j + 1];
          arr[j + 1] = tmp;
          swapped = true;
          if (
            !pushFrame({
              activeLine: 7,
              variables: { i: String(i), j: String(j), swapped: 'True' },
              arrayState: [...arr],
              swappedIndices: [j, j + 1],
              sortedIndices: [...sorted],
              note: `Hoán đổi vị trí ${j} và ${j + 1} -> [${arr.join(', ')}].`,
            })
          ) {
            break;
          }
        }
      }
      sorted.push(n - 1 - i);
      if (!swapped) {
        pushFrame({
          activeLine: 9,
          variables: { i: String(i), swapped: 'False' },
          arrayState: [...arr],
          sortedIndices: arr.map((_, idx) => idx),
          note: `Không có hoán đổi ở lượt i=${i} -> mảng đã sắp xếp, dừng sớm.`,
        });
        break;
      }
    }

    if (!truncated) {
      pushFrame({
        activeLine: 10,
        variables: { result: `[${arr.join(', ')}]` },
        arrayState: [...arr],
        sortedIndices: arr.map((_, idx) => idx),
        note: `Hoàn tất Bubble Sort: [${arr.join(', ')}].`,
      });
    }

    return {
      ok: true,
      presetId,
      algorithmName: 'Bubble Sort',
      language: 'python',
      inputSummary: `[${(input.array || [5, 1, 4, 2, 8]).slice(0, 12).join(', ')}]`,
      codeLines,
      frames,
      totalSteps: frames.length,
      truncated,
      finalSummary: `Mảng sau sắp xếp: [${arr.join(', ')}] (${frames.length} bước).`,
    };
  }

  if (presetId === 'insertion_sort') {
    const arr =
      Array.isArray(input.array) && input.array.length > 0
        ? [...input.array.slice(0, 12)]
        : [7, 3, 5, 2, 6];
    const codeLines = [
      'def insertion_sort(arr):',
      '    for i in range(1, len(arr)):',
      '        key = arr[i]',
      '        j = i - 1',
      '        while j >= 0 and arr[j] > key:',
      '            arr[j + 1] = arr[j]',
      '            j -= 1',
      '        arr[j + 1] = key',
      '    return arr',
    ];

    pushFrame({
      activeLine: 1,
      variables: { arr: `[${arr.join(', ')}]` },
      arrayState: [...arr],
      sortedIndices: [0],
      note: 'Bắt đầu Insertion Sort; phần tử đầu tiên [0] được coi là đã sắp xếp.',
    });

    for (let i = 1; i < arr.length && !truncated; i++) {
      const key = arr[i];
      let j = i - 1;
      const sortedPrefix = Array.from({ length: i }, (_, k) => k);
      if (
        !pushFrame({
          activeLine: 3,
          variables: { i: String(i), key: String(key), j: String(j) },
          arrayState: [...arr],
          highlightIndices: [i],
          sortedIndices: sortedPrefix,
          note: `Chọn key = arr[${i}] = ${key} để chèn vào đoạn đã sắp [0..${i - 1}].`,
        })
      ) {
        break;
      }

      while (j >= 0 && arr[j] > key && !truncated) {
        arr[j + 1] = arr[j];
        if (
          !pushFrame({
            activeLine: 6,
            variables: { i: String(i), key: String(key), j: String(j) },
            arrayState: [...arr],
            swappedIndices: [j, j + 1],
            sortedIndices: sortedPrefix,
            note: `arr[${j}]=${arr[j]} > key=${key} -> dịch sang phải vị trí ${j + 1}.`,
          })
        ) {
          break;
        }
        j--;
      }
      arr[j + 1] = key;
      pushFrame({
        activeLine: 8,
        variables: { i: String(i), key: String(key), insertAt: String(j + 1) },
        arrayState: [...arr],
        highlightIndices: [j + 1],
        sortedIndices: Array.from({ length: i + 1 }, (_, k) => k),
        note: `Chèn key=${key} vào arr[${j + 1}] -> [${arr.join(', ')}].`,
      });
    }

    if (!truncated) {
      pushFrame({
        activeLine: 9,
        variables: { result: `[${arr.join(', ')}]` },
        arrayState: [...arr],
        sortedIndices: arr.map((_, idx) => idx),
        note: `Hoàn tất Insertion Sort: [${arr.join(', ')}].`,
      });
    }

    return {
      ok: true,
      presetId,
      algorithmName: 'Insertion Sort',
      language: 'python',
      inputSummary: `[${(input.array || [7, 3, 5, 2, 6]).slice(0, 12).join(', ')}]`,
      codeLines,
      frames,
      totalSteps: frames.length,
      truncated,
      finalSummary: `Mảng sau sắp xếp: [${arr.join(', ')}] (${frames.length} bước).`,
    };
  }

  if (presetId === 'quick_sort') {
    const arr =
      Array.isArray(input.array) && input.array.length > 0
        ? [...input.array.slice(0, 12)]
        : [5, 2, 9, 1, 6, 3];
    const codeLines = [
      'def quick_sort(arr, low, high):',
      '    if low < high:',
      '        pivot = arr[high]; i = low - 1',
      '        for j in range(low, high):',
      '            if arr[j] <= pivot:',
      '                i += 1; swap(arr[i], arr[j])',
      '        swap(arr[i + 1], arr[high])',
      '        p = i + 1',
      '        quick_sort(arr, low, p - 1)',
      '        quick_sort(arr, p + 1, high)',
    ];
    const fixedPivots = new Set<number>();
    const callStack: string[] = [];

    const qs = (low: number, high: number) => {
      if (truncated || low >= high) {
        if (low === high && low >= 0 && low < arr.length) fixedPivots.add(low);
        return;
      }
      callStack.push(`qs(${low}, ${high})`);
      const pivot = arr[high];
      let i = low - 1;

      pushFrame({
        activeLine: 3,
        variables: { low: String(low), high: String(high), pivot: String(pivot), i: String(i) },
        arrayState: [...arr],
        highlightIndices: [high],
        sortedIndices: Array.from(fixedPivots),
        callStack: [...callStack],
        note: `Phân hoạch đoạn [${low}..${high}] với pivot = arr[${high}] = ${pivot}.`,
      });

      for (let j = low; j < high && !truncated; j++) {
        if (arr[j] <= pivot) {
          i++;
          if (i !== j) {
            const tmp = arr[i];
            arr[i] = arr[j];
            arr[j] = tmp;
          }
          pushFrame({
            activeLine: 6,
            variables: { low: String(low), high: String(high), pivot: String(pivot), i: String(i), j: String(j) },
            arrayState: [...arr],
            swappedIndices: [i, j],
            sortedIndices: Array.from(fixedPivots),
            callStack: [...callStack],
            note: `arr[${j}] <= ${pivot} -> tăng i=${i} và đưa về vùng nhỏ hơn pivot.`,
          });
        } else {
          pushFrame({
            activeLine: 5,
            variables: { low: String(low), high: String(high), pivot: String(pivot), i: String(i), j: String(j) },
            arrayState: [...arr],
            highlightIndices: [j, high],
            sortedIndices: Array.from(fixedPivots),
            callStack: [...callStack],
            note: `arr[${j}]=${arr[j]} > pivot=${pivot} -> giữ nguyên vị trí.`,
          });
        }
      }

      const p = i + 1;
      const tmp = arr[p];
      arr[p] = arr[high];
      arr[high] = tmp;
      fixedPivots.add(p);

      pushFrame({
        activeLine: 7,
        variables: { low: String(low), high: String(high), p: String(p), pivot: String(pivot) },
        arrayState: [...arr],
        swappedIndices: [p, high],
        sortedIndices: Array.from(fixedPivots),
        callStack: [...callStack],
        note: `Chốt pivot=${pivot} tại đúng vị trí p=${p} -> [${arr.join(', ')}].`,
      });

      qs(low, p - 1);
      qs(p + 1, high);
      callStack.pop();
    };

    qs(0, arr.length - 1);
    if (!truncated) {
      pushFrame({
        activeLine: 1,
        variables: { result: `[${arr.join(', ')}]` },
        arrayState: [...arr],
        sortedIndices: arr.map((_, idx) => idx),
        callStack: [],
        note: `Hoàn tất Quick Sort: [${arr.join(', ')}].`,
      });
    }

    return {
      ok: true,
      presetId,
      algorithmName: 'Quick Sort',
      language: 'python',
      inputSummary: `[${(input.array || [5, 2, 9, 1, 6, 3]).slice(0, 12).join(', ')}]`,
      codeLines,
      frames,
      totalSteps: frames.length,
      truncated,
      finalSummary: `Mảng sau Quick Sort: [${arr.join(', ')}] (${frames.length} bước).`,
    };
  }

  if (presetId === 'bfs_graph') {
    const parsed = parseWeightedGraphEdges(
      input.graphEdges || 'A-B, A-C, B-D, B-E, C-F, E-F'
    );
    const start =
      input.startNode && parsed.nodeIds.includes(input.startNode.toUpperCase())
        ? input.startNode.toUpperCase()
        : parsed.nodeIds[0];

    const adj: Record<string, string[]> = {};
    for (const id of parsed.nodeIds) adj[id] = [];
    for (const e of parsed.edges) {
      if (!adj[e.from].includes(e.to)) adj[e.from].push(e.to);
      if (!adj[e.to].includes(e.from)) adj[e.to].push(e.from);
    }

    const graphNodes: TraceGraphNode[] = parsed.nodeIds.map((id, idx) => {
      const angle = (2 * Math.PI * idx) / parsed.nodeIds.length - Math.PI / 2;
      return {
        id,
        x: Math.round(190 + 78 * Math.cos(angle)),
        y: Math.round(105 + 72 * Math.sin(angle)),
      };
    });

    const codeLines = [
      'def bfs(graph, start):',
      '    visited = {start}; queue = [start]',
      '    order = []',
      '    while queue:',
      '        u = queue.pop(0)',
      '        order.append(u)',
      '        for v in graph[u]:',
      '            if v not in visited:',
      '                visited.add(v); queue.append(v)',
      '    return order',
    ];

    const visited: string[] = [start];
    const queue: string[] = [start];
    const order: string[] = [];

    pushFrame({
      activeLine: 2,
      variables: { start, queue: `[${queue.join(', ')}]`, visited: `{${visited.join(', ')}}` },
      graphVisited: [...visited],
      graphActiveNode: start,
      note: `Khởi tạo BFS từ đỉnh ${start}.`,
    });

    while (queue.length > 0 && !truncated) {
      const u = queue.shift()!;
      order.push(u);
      pushFrame({
        activeLine: 6,
        variables: {
          u,
          queue: `[${queue.join(', ')}]`,
          order: order.join(' → '),
          visited: `{${visited.join(', ')}}`,
        },
        graphVisited: [...visited],
        graphActiveNode: u,
        note: `Lấy đỉnh ${u} ra khỏi Queue và ghi nhận vào thứ tự duyệt.`,
      });

      for (const v of adj[u] || []) {
        if (!visited.includes(v)) {
          visited.push(v);
          queue.push(v);
          pushFrame({
            activeLine: 9,
            variables: {
              u,
              v,
              queue: `[${queue.join(', ')}]`,
              order: order.join(' → '),
            },
            graphVisited: [...visited],
            graphActiveNode: v,
            note: `Đỉnh kề ${v} chưa thăm -> đánh dấu visited và đẩy vào Queue.`,
          });
        }
      }
    }

    if (!truncated) {
      pushFrame({
        activeLine: 10,
        variables: { order: order.join(' → ') },
        graphVisited: [...visited],
        note: `Hoàn tất BFS: ${order.join(' → ')}.`,
      });
    }

    return {
      ok: true,
      presetId,
      algorithmName: 'BFS Graph Traversal',
      language: 'python',
      inputSummary: `start=${start} (${parsed.nodeIds.length} đỉnh)`,
      codeLines,
      frames,
      totalSteps: frames.length,
      truncated,
      finalSummary: `Thứ tự duyệt BFS từ ${start}: ${order.join(' → ')}.`,
      graphNodes,
      graphEdges: parsed.edges,
    };
  }

  // Dijkstra
  const parsed = parseWeightedGraphEdges(
    input.graphEdges || 'A-B:4, A-C:2, B-D:5, C-B:1, C-D:8, C-E:10, D-E:2'
  );
  const start =
    input.startNode && parsed.nodeIds.includes(input.startNode.toUpperCase())
      ? input.startNode.toUpperCase()
      : parsed.nodeIds[0];

  const adj: Record<string, Array<{ to: string; w: number }>> = {};
  for (const id of parsed.nodeIds) adj[id] = [];
  for (const e of parsed.edges) {
    const w = e.weight !== undefined && e.weight >= 0 ? e.weight : 1;
    adj[e.from].push({ to: e.to, w });
    adj[e.to].push({ to: e.from, w });
  }

  const graphNodes: TraceGraphNode[] = parsed.nodeIds.map((id, idx) => {
    const angle = (2 * Math.PI * idx) / parsed.nodeIds.length - Math.PI / 2;
    return {
      id,
      x: Math.round(190 + 78 * Math.cos(angle)),
      y: Math.round(105 + 72 * Math.sin(angle)),
    };
  });

  const codeLines = [
    'def dijkstra(graph, start):',
    '    dist = {v: inf for v in graph}; dist[start] = 0',
    '    pq = [(0, start)]; settled = set()',
    '    while pq:',
    '        d, u = heappop(pq)',
    '        if u in settled: continue',
    '        settled.add(u)',
    '        for v, w in graph[u]:',
    '            if d + w < dist[v]:',
    '                dist[v] = d + w; heappush(pq, (dist[v], v))',
    '    return dist',
  ];

  const dist: Record<string, number> = {};
  for (const id of parsed.nodeIds) dist[id] = Infinity;
  dist[start] = 0;

  const formatDist = () =>
    parsed.nodeIds
      .map((id) => `${id}:${Number.isFinite(dist[id]) ? dist[id] : '∞'}`)
      .join(', ');

  const settled: string[] = [];
  const pq: Array<{ d: number; u: string }> = [{ d: 0, u: start }];

  pushFrame({
    activeLine: 2,
    variables: { start, dist: formatDist(), pq: `(0,${start})` },
    graphVisited: [],
    graphActiveNode: start,
    note: `Khởi tạo dist[${start}]=0, các đỉnh khác = ∞.`,
  });

  while (pq.length > 0 && !truncated) {
    pq.sort((a, b) => a.d - b.d || a.u.localeCompare(b.u));
    const top = pq.shift()!;
    if (settled.includes(top.u)) continue;
    settled.push(top.u);

    pushFrame({
      activeLine: 7,
      variables: {
        u: top.u,
        d: String(top.d),
        dist: formatDist(),
        pq: pq.slice(0, 4).map((x) => `(${x.d},${x.u})`).join(' ') || '[]',
      },
      graphVisited: [...settled],
      graphActiveNode: top.u,
      note: `Chốt khoảng cách ngắn nhất đỉnh ${top.u} = ${top.d}.`,
    });

    for (const edge of adj[top.u] || []) {
      const cand = top.d + edge.w;
      if (cand < dist[edge.to]) {
        dist[edge.to] = cand;
        pq.push({ d: cand, u: edge.to });
        pushFrame({
          activeLine: 10,
          variables: {
            u: top.u,
            v: edge.to,
            w: String(edge.w),
            'new_dist[v]': String(cand),
            dist: formatDist(),
          },
          graphVisited: [...settled],
          graphActiveNode: edge.to,
          note: `Nới lỏng cạnh ${top.u}→${edge.to} (w=${edge.w}): cập nhật dist[${edge.to}] = ${cand}.`,
        });
      }
    }
  }

  if (!truncated) {
    pushFrame({
      activeLine: 11,
      variables: { dist: formatDist() },
      graphVisited: [...settled],
      note: `Hoàn tất Dijkstra từ ${start}: ${formatDist()}.`,
    });
  }

  return {
    ok: true,
    presetId: 'dijkstra',
    algorithmName: 'Dijkstra Shortest Path',
    language: 'python',
    inputSummary: `start=${start} (${parsed.nodeIds.length} đỉnh)`,
    codeLines,
    frames,
    totalSteps: frames.length,
    truncated,
    finalSummary: `Khoảng cách ngắn nhất từ ${start}: ${formatDist()}.`,
    graphNodes,
    graphEdges: parsed.edges,
  };
}

// ============================================================================
// 9. PYODIDE LIVE TRACE WRAPPER (sys.settrace, Sandbox Guard Compatible)
// ============================================================================

export function buildPyodideTraceWrapper(
  userPythonCode: string,
  maxSteps: number = DEFAULT_PYODIDE_TRACE_MAX_STEPS
): PyodideTraceWrapperResult {
  const safeMax = Math.max(5, Math.min(MAX_TRACE_FRAMES, Math.floor(maxSteps || DEFAULT_PYODIDE_TRACE_MAX_STEPS)));
  const validation = validatePythonCode(userPythonCode);
  if (!validation.safe) {
    return {
      ok: false,
      maxSteps: safeMax,
      blockedReason: validation.reason || 'Mã Python bị Sandbox Guard chặn.',
    };
  }

  const normalized = (userPythonCode || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const codeLines = normalized.split('\n');
  const indentedUserLines = codeLines.map((line) => (line.length > 0 ? `    ${line}` : ''));

  // Header lines before user code starts: count exactly so frame.f_lineno maps 1-to-1 to user line 1..N
  const headerLines = [
    'import sys',
    'import json',
    '_tmr_frames = []',
    `_tmr_max_steps = ${safeMax}`,
    '_tmr_truncated = False',
    'class _TmrTraceStop(Exception):',
    '    pass',
    'def _tmr_entry():',
  ];
  const userStartLine = headerLines.length + 1; // 1-based line number in wrapper script
  const userEndLine = userStartLine + indentedUserLines.length - 1;

  const trailerLines = [
    'def _tmr_tracer(frame, event, arg):',
    '    global _tmr_truncated',
    "    if event == 'line':",
    '        ln = frame.f_lineno',
    `        if ${userStartLine} <= ln <= ${userEndLine}:`,
    '            if len(_tmr_frames) >= _tmr_max_steps:',
    '                _tmr_truncated = True',
    '                sys.settrace(None)',
    '                raise _TmrTraceStop()',
    '            snap = {}',
    '            for k, v in list(frame.f_locals.items())[:12]:',
    "                if str(k).startswith('_'):",
    '                    continue',
    '                try:',
    '                    r = repr(v)',
    '                    if len(r) > 48:',
    "                        r = r[:45] + '...'",
    '                    snap[str(k)] = r',
    '                except Exception:',
    "                    snap[str(k)] = '<obj>'",
    '            _tmr_frames.append({',
    '                "stepIndex": len(_tmr_frames) + 1,',
    `                "activeLine": ln - ${userStartLine - 1},`,
    '                "variables": snap,',
    '                "fn": frame.f_code.co_name',
    '            })',
    '    return _tmr_tracer',
    'sys.settrace(_tmr_tracer)',
    'try:',
    '    _tmr_entry()',
    'except _TmrTraceStop:',
    '    pass',
    'finally:',
    '    sys.settrace(None)',
    '__tomorrow_result__ = json.dumps({"frames": _tmr_frames, "truncated": _tmr_truncated})',
  ];

  const wrappedCode = [...headerLines, ...indentedUserLines, ...trailerLines].join('\n');

  // Double-check wrapper itself passes Pyodide static sandbox validator
  const wrapperCheck = validatePythonCode(wrappedCode);
  if (!wrapperCheck.safe) {
    return {
      ok: false,
      maxSteps: safeMax,
      blockedReason: wrapperCheck.reason || 'Wrapper trace không đạt chuẩn Sandbox Guard.',
    };
  }

  return {
    ok: true,
    wrappedCode,
    codeLines,
    maxSteps: safeMax,
  };
}

export function parsePyodideTraceOutput(
  resultText: string | undefined,
  codeLines: string[],
  stdout: string = ''
): PyodideParsedTrace {
  if (!resultText) {
    return {
      ok: false,
      codeLines,
      frames: [],
      stdout,
      truncated: false,
      error: 'Không nhận được dữ liệu JSON trace từ Pyodide.',
    };
  }
  try {
    const raw = resultText.trim().replace(/^['"]|['"]$/g, '');
    const parsed = JSON.parse(raw.startsWith('{') ? raw : resultText);
    const rawFrames = Array.isArray(parsed?.frames) ? parsed.frames : [];
    const frames: TraceFrame[] = rawFrames.slice(0, MAX_TRACE_FRAMES).map((f: any, idx: number) => {
      const lineNo = Math.max(1, Math.min(codeLines.length, Number(f.activeLine) || 1));
      const vars: Record<string, string> = {};
      if (f.variables && typeof f.variables === 'object') {
        for (const [k, v] of Object.entries(f.variables)) {
          vars[String(k)] = String(v).slice(0, 48);
        }
      }
      return {
        stepIndex: idx + 1,
        activeLine: lineNo,
        variables: vars,
        callStack: f.fn && f.fn !== '_tmr_entry' ? [String(f.fn)] : undefined,
        note: `Dòng ${lineNo}: ${(codeLines[lineNo - 1] || '').trim().slice(0, 72)}`,
      };
    });
    return {
      ok: true,
      codeLines,
      frames,
      stdout,
      truncated: Boolean(parsed?.truncated),
    };
  } catch {
    return {
      ok: false,
      codeLines,
      frames: [],
      stdout,
      truncated: false,
      error: 'Không thể giải mã khung trace từ Pyodide.',
    };
  }
}
