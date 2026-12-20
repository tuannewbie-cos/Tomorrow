// components/LiveCodeSandboxModal.tsx — Tomorrow v4.36 (Day 40 — Phase 3 STEM Lab)
// Ember Monochrome 0-Token Live Code Sandbox Studio Modal (Cmd + K / /sandbox / CodeBlock "Mở trong Lab").
// Supports 3 Tabs:
// 1. Python (Pyodide WASM — SymPy & NumPy, lazy-loaded, manual RAM reclamation)
// 2. JavaScript (Isolated Sandbox Iframe — strict CSP, console telemetry, timeout watchdog)
// 3. Web Preview (HTML / CSS / JS independent sub-editors -> strict CSP <iframe sandbox="allow-scripts"> + Console drawer)

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  ScrollView,
  TextInput,
  StyleSheet,
  Platform,
} from 'react-native';
import {
  X,
  Play,
  Square,
  Trash2,
  ArrowUpRight,
  Terminal,
  Code2,
  Globe,
  Copy,
  Check,
  ShieldAlert,
} from 'lucide-react-native';
import { ThemeColors, ThemeMode } from '../constants/theme';
import { MathFormulaView } from './MathFormulaView';
import {
  buildSandboxDebugPrompt,
  buildSandboxIframeSrcDoc,
  cancelActiveSandboxRun,
  generateSandboxRunId,
  runSandboxCode,
  validateSandboxCode,
  type SandboxExecutionResult,
  type SandboxLanguage,
  type SandboxLogEntry,
} from '../services/liveCodeSandboxService';
import {
  getPyodideStatus,
  subscribePyodideStatus,
  terminateRuntime,
  type PyodideRuntimeState,
  type PyodideRuntimeStatus,
} from '../services/pyodideRuntimeService';

export type SandboxLabTab = 'python' | 'javascript' | 'web';

export interface LiveCodeSandboxSeed {
  tab?: SandboxLabTab;
  language?: SandboxLanguage;
  code?: string;
}

export interface LiveCodeSandboxModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ThemeColors;
  themeMode: ThemeMode;
  initialSeed?: LiveCodeSandboxSeed | null;
  onSendToChat?: (promptText: string) => void;
}

const MONO_FONT = Platform.select({
  web: "'SFMono-Regular', ui-monospace, Menlo, Monaco, Consolas, monospace",
  ios: 'Menlo',
  default: 'monospace',
});

interface SinglePreset {
  id: string;
  label: string;
  code: string;
}

interface WebPreset {
  id: string;
  label: string;
  html: string;
  css: string;
  js: string;
}

const PYTHON_PRESETS: SinglePreset[] = [
  {
    id: 'py-sort-bench',
    label: 'Thuật toán Sắp xếp & Benchmark',
    code: [
      'import time, random',
      '',
      'def quicksort(arr):',
      '    if len(arr) <= 1:',
      '        return arr',
      '    pivot = arr[len(arr) // 2]',
      '    left = [x for x in arr if x < pivot]',
      '    mid = [x for x in arr if x == pivot]',
      '    right = [x for x in arr if x > pivot]',
      '    return quicksort(left) + mid + quicksort(right)',
      '',
      'data = [random.randint(1, 10000) for _ in range(1500)]',
      't0 = time.perf_counter()',
      'sorted_qs = quicksort(data)',
      'dt_qs = (time.perf_counter() - t0) * 1000',
      'print(f"QuickSort (1500 phần tử): {dt_qs:.2f} ms")',
      'print("Top 5 nhỏ nhất:", sorted_qs[:5])',
      'print("Top 5 lớn nhất:", sorted_qs[-5:])',
    ].join('\n'),
  },
  {
    id: 'py-sympy-calc',
    label: 'SymPy Đạo hàm & Tích phân',
    code: [
      'import sympy as sp',
      "x = sp.Symbol('x')",
      'f = x**3 * sp.exp(-x)',
      'df = sp.simplify(sp.diff(f, x))',
      'integral_val = sp.integrate(sp.sin(x)**2, (x, 0, sp.pi))',
      'print(f"f(x) = {f}")',
      'print(f"f\'(x) = {df}")',
      'print(f"∫_0^π sin²(x) dx = {integral_val}")',
      'df',
    ].join('\n'),
  },
  {
    id: 'py-numpy-stats',
    label: 'NumPy Ma trận & Thống kê',
    code: [
      'import numpy as np',
      'A = np.array([[4.0, 2.0], [1.0, 3.0]])',
      'det_a = float(np.linalg.det(A))',
      'eigvals = np.round(np.linalg.eigvals(A), 4).tolist()',
      'samples = np.array([7.5, 8.2, 8.8, 9.1, 7.9, 8.5, 9.4])',
      'print(f"det(A) = {det_a:.4f} | Trị riêng = {eigvals}")',
      'print(f"Mean = {samples.mean():.3f} | Std = {samples.std(ddof=1):.3f}")',
    ].join('\n'),
  },
];

const JS_PRESETS: SinglePreset[] = [
  {
    id: 'js-quicksort',
    label: 'QuickSort & Đo thời gian',
    code: [
      'function quickSort(arr) {',
      '  if (arr.length <= 1) return arr;',
      '  const pivot = arr[Math.floor(arr.length / 2)];',
      '  const left = [], mid = [], right = [];',
      '  for (const x of arr) {',
      '    if (x < pivot) left.push(x);',
      '    else if (x > pivot) right.push(x);',
      '    else mid.push(x);',
      '  }',
      '  return [...quickSort(left), ...mid, ...quickSort(right)];',
      '}',
      '',
      'const sample = Array.from({ length: 2000 }, () => Math.floor(Math.random() * 10000));',
      'const t0 = performance.now();',
      'const sorted = quickSort(sample);',
      'const dt = (performance.now() - t0).toFixed(2);',
      'console.log(`QuickSort 2000 phần tử hoàn tất trong ${dt} ms`);',
      'console.info("5 phần tử đầu:", sorted.slice(0, 5));',
      'console.info("5 phần tử cuối:", sorted.slice(-5));',
    ].join('\n'),
  },
  {
    id: 'js-ds-stats',
    label: 'Cấu trúc dữ liệu & Thống kê',
    code: [
      'const scores = [8.2, 7.5, 9.1, 8.8, 6.9, 9.4, 8.5, 7.8];',
      'const mean = scores.reduce((s, v) => s + v, 0) / scores.length;',
      'const variance = scores.reduce((s, v) => s + (v - mean) ** 2, 0) / scores.length;',
      'const std = Math.sqrt(variance);',
      'const freq = new Map([["Xuất sắc (>=9)", 0], ["Giỏi (8-9)", 0], ["Khá (<8)", 0]]);',
      'for (const v of scores) {',
      '  const k = v >= 9 ? "Xuất sắc (>=9)" : v >= 8 ? "Giỏi (8-9)" : "Khá (<8)";',
      '  freq.set(k, freq.get(k) + 1);',
      '}',
      'console.log("Trung bình:", mean.toFixed(3), "| Độ lệch chuẩn:", std.toFixed(3));',
      'console.log("Phân bố:", freq);',
    ].join('\n'),
  },
  {
    id: 'js-async-sim',
    label: 'Async/Promise Simulation',
    code: [
      'const delay = (ms, label) => new Promise((res) => setTimeout(() => res(`${label} (${ms}ms)`), ms));',
      '',
      'console.info("Bắt đầu chạy 3 tác vụ song song...");',
      'const t0 = performance.now();',
      'const results = await Promise.all([',
      '  delay(60, "Task A: Parse AST"),',
      '  delay(110, "Task B: Compute Matrix"),',
      '  delay(40, "Task C: Format Output"),',
      ']);',
      'results.forEach((r, i) => console.log(`[${i + 1}]`, r));',
      'console.log(`Tổng thời gian song song: ${(performance.now() - t0).toFixed(1)} ms`);',
    ].join('\n'),
  },
];

const WEB_PRESETS: WebPreset[] = [
  {
    id: 'web-ember-hud',
    label: 'Thẻ HUD Ember Monochrome',
    html: [
      '<div class="hud-card">',
      '  <div class="hud-top">',
      '    <span class="dot"></span>',
      '    <span class="tag">TOMORROW • STEM HUD</span>',
      '  </div>',
      '  <h2 class="hud-title">Trạng thái Nhịp Học Tập</h2>',
      '  <p class="hud-desc">Bấm nút bên dưới để cập nhật tiến độ trực tiếp trong Sandbox cách ly.</p>',
      '  <div class="metrics">',
      '    <div class="metric"><span class="k">PHIÊN</span><strong id="countVal">1</strong></div>',
      '    <div class="metric"><span class="k">ĐỘ TẬP TRUNG</span><strong id="focusVal">94%</strong></div>',
      '  </div>',
      '  <button id="boostBtn" type="button">+ Hoàn thành 1 chặng</button>',
      '</div>',
    ].join('\n'),
    css: [
      '.hud-card { max-width: 360px; margin: 8px auto; padding: 16px; border-radius: 14px; border: 1px solid var(--tmr-border); background: var(--tmr-surface); }',
      '.hud-top { display: flex; align-items: center; gap: 7px; margin-bottom: 8px; }',
      '.dot { width: 8px; height: 8px; border-radius: 50%; background: #10B981; }',
      '.tag { font-size: 10px; font-weight: 700; letter-spacing: 0.08em; color: var(--tmr-muted); }',
      '.hud-title { margin: 0 0 4px; font-size: 16px; }',
      '.hud-desc { margin: 0 0 12px; font-size: 12.5px; color: var(--tmr-muted); }',
      '.metrics { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px; }',
      '.metric { padding: 10px; border-radius: 9px; border: 1px solid var(--tmr-border); background: var(--tmr-bg); }',
      '.metric .k { display: block; font-size: 10px; color: var(--tmr-muted); font-weight: 700; }',
      '.metric strong { font-size: 18px; }',
      'button { width: 100%; padding: 9px 12px; border-radius: 9px; border: none; background: var(--tmr-fg); color: var(--tmr-bg); font-weight: 700; cursor: pointer; }',
      'button:active { opacity: 0.85; }',
    ].join('\n'),
    js: [
      'let sessions = 1;',
      'const btn = document.getElementById("boostBtn");',
      'const countEl = document.getElementById("countVal");',
      'const focusEl = document.getElementById("focusVal");',
      'btn.addEventListener("click", () => {',
      '  sessions += 1;',
      '  const focus = Math.min(100, 93 + sessions);',
      '  countEl.textContent = String(sessions);',
      '  focusEl.textContent = focus + "%";',
      '  console.log("Đã cập nhật chặng #" + sessions + " • Tập trung:", focus + "%");',
      '});',
      'console.info("Ember HUD sẵn sàng.");',
    ].join('\n'),
  },
  {
    id: 'web-svg-wave',
    label: 'Đồ họa SVG Tương tác',
    html: [
      '<div class="wrap">',
      '  <div class="ctrl">',
      '    <label>Tần số sóng: <strong id="freqLabel">2</strong> Hz</label>',
      '    <input id="freqRange" type="range" min="1" max="6" step="0.5" value="2" />',
      '  </div>',
      '  <svg id="stage" viewBox="0 0 360 130" width="100%" height="130">',
      '    <line x1="0" y1="65" x2="360" y2="65" stroke="currentColor" stroke-opacity="0.2" stroke-dasharray="4 4"/>',
      '    <path id="wavePath" fill="none" stroke="currentColor" stroke-width="2.2"/>',
      '  </svg>',
      '</div>',
    ].join('\n'),
    css: [
      '.wrap { max-width: 420px; margin: 0 auto; display: flex; flex-direction: column; gap: 10px; }',
      '.ctrl { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 13px; }',
      'input[type="range"] { flex: 1; accent-color: var(--tmr-fg); }',
      'svg { border: 1px solid var(--tmr-border); border-radius: 10px; background: var(--tmr-surface); }',
    ].join('\n'),
    js: [
      'const path = document.getElementById("wavePath");',
      'const slider = document.getElementById("freqRange");',
      'const label = document.getElementById("freqLabel");',
      'function draw(freq) {',
      '  let d = "";',
      '  for (let x = 0; x <= 360; x += 3) {',
      '    const y = 65 - Math.sin((x / 360) * Math.PI * 2 * freq) * 44;',
      '    d += (x === 0 ? "M" : "L") + x + "," + y.toFixed(1) + " ";',
      '  }',
      '  path.setAttribute("d", d);',
      '  label.textContent = String(freq);',
      '}',
      'slider.addEventListener("input", () => {',
      '  const f = Number(slider.value);',
      '  draw(f);',
      '  console.log("Cập nhật tần số:", f, "Hz");',
      '});',
      'draw(2);',
    ].join('\n'),
  },
  {
    id: 'web-mini-calc',
    label: 'Máy tính Mini JS',
    html: [
      '<div class="calc">',
      '  <div class="display" id="disp">0</div>',
      '  <div class="grid" id="keys"></div>',
      '</div>',
    ].join('\n'),
    css: [
      '.calc { max-width: 240px; margin: 0 auto; padding: 12px; border-radius: 12px; border: 1px solid var(--tmr-border); background: var(--tmr-surface); }',
      '.display { padding: 10px 12px; margin-bottom: 10px; border-radius: 8px; background: var(--tmr-bg); border: 1px solid var(--tmr-border); text-align: right; font-family: monospace; font-size: 20px; font-weight: 700; overflow: hidden; }',
      '.grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }',
      '.kbtn { padding: 9px 0; border-radius: 7px; border: 1px solid var(--tmr-border); background: var(--tmr-bg); color: var(--tmr-fg); font-weight: 700; cursor: pointer; }',
      '.kbtn.eq { background: var(--tmr-fg); color: var(--tmr-bg); }',
    ].join('\n'),
    js: [
      'const keys = ["7","8","9","/","4","5","6","*","1","2","3","-","C","0","=","+"];',
      'const disp = document.getElementById("disp");',
      'const grid = document.getElementById("keys");',
      'let acc = null, op = null, cur = "0", resetNext = false;',
      'function compute(a, b, o) {',
      '  if (o === "+") return a + b;',
      '  if (o === "-") return a - b;',
      '  if (o === "*") return a * b;',
      '  if (o === "/") return b === 0 ? NaN : a / b;',
      '  return b;',
      '}',
      'keys.forEach((k) => {',
      '  const b = document.createElement("button");',
      '  b.textContent = k;',
      '  b.className = "kbtn" + (k === "=" ? " eq" : "");',
      '  b.onclick = () => {',
      '    if (k === "C") { acc = null; op = null; cur = "0"; disp.textContent = cur; return; }',
      '    if ("+-*/".includes(k)) { acc = Number(cur); op = k; resetNext = true; return; }',
      '    if (k === "=") {',
      '      if (op && acc !== null) {',
      '        const res = compute(acc, Number(cur), op);',
      '        console.log(`${acc} ${op} ${cur} = ${res}`);',
      '        cur = Number.isFinite(res) ? String(Number(res.toFixed(6))) : "Err";',
      '        acc = null; op = null; resetNext = true; disp.textContent = cur;',
      '      }',
      '      return;',
      '    }',
      '    cur = resetNext || cur === "0" ? k : cur + k;',
      '    resetNext = false;',
      '    disp.textContent = cur;',
      '  };',
      '  grid.appendChild(b);',
      '});',
    ].join('\n'),
  },
];

function formatPyState(state: PyodideRuntimeState): string {
  switch (state) {
    case 'IDLE':
      return 'Chưa nạp • 0 MB RAM';
    case 'LOADING_RUNTIME':
      return 'Đang nạp Pyodide WASM...';
    case 'LOADING_PACKAGES':
      return 'Đang nạp SymPy & NumPy...';
    case 'READY':
      return 'Sẵn sàng';
    case 'BUSY':
      return 'Đang chạy...';
    case 'ERROR':
      return 'Lỗi nạp / Offline';
    default:
      return state;
  }
}

export const LiveCodeSandboxModal: React.FC<LiveCodeSandboxModalProps> = ({
  visible,
  onClose,
  theme,
  themeMode,
  initialSeed,
  onSendToChat,
}) => {
  const [activeTab, setActiveTab] = useState<SandboxLabTab>('javascript');
  const [webSubTab, setWebSubTab] = useState<'html' | 'css' | 'js'>('html');

  // Python state
  const [pyCode, setPyCode] = useState<string>(PYTHON_PRESETS[0].code);
  const [pyStatus, setPyStatus] = useState<PyodideRuntimeStatus>(() => getPyodideStatus());
  const [pyResult, setPyResult] = useState<SandboxExecutionResult | null>(null);
  const [pyRunning, setPyRunning] = useState<boolean>(false);

  // JavaScript state
  const [jsCode, setJsCode] = useState<string>(JS_PRESETS[0].code);
  const [jsResult, setJsResult] = useState<SandboxExecutionResult | null>(null);
  const [jsRunning, setJsRunning] = useState<boolean>(false);

  // Web Preview state (HTML + CSS + JS)
  const [htmlCode, setHtmlCode] = useState<string>(WEB_PRESETS[0].html);
  const [cssCode, setCssCode] = useState<string>(WEB_PRESETS[0].css);
  const [webJsCode, setWebJsCode] = useState<string>(WEB_PRESETS[0].js);
  const [webRunId, setWebRunId] = useState<string>('');
  const [webSrcDoc, setWebSrcDoc] = useState<string>('');
  const [webError, setWebError] = useState<string | null>(null);
  const [webLogs, setWebLogs] = useState<SandboxLogEntry[]>([]);
  const [webConsoleOpen, setWebConsoleOpen] = useState<boolean>(false);
  const [copiedOut, setCopiedOut] = useState<boolean>(false);

  const previewIframeRef = useRef<HTMLIFrameElement | null>(null);

  // Apply seed whenever modal opens with an initialSeed (from CodeBlock "Mở trong Lab" or /sandbox)
  useEffect(() => {
    if (!visible) return;
    setPyStatus(getPyodideStatus());
    const unsub = subscribePyodideStatus((next) => setPyStatus(next));

    if (initialSeed) {
      if (initialSeed.language === 'python' || initialSeed.tab === 'python') {
        setActiveTab('python');
        if (initialSeed.code !== undefined) {
          setPyCode(initialSeed.code);
          setPyResult(null);
        }
      } else if (initialSeed.language === 'javascript' || initialSeed.tab === 'javascript') {
        setActiveTab('javascript');
        if (initialSeed.code !== undefined) {
          setJsCode(initialSeed.code);
          setJsResult(null);
        }
      } else if (
        initialSeed.tab === 'web' ||
        initialSeed.language === 'html' ||
        initialSeed.language === 'css' ||
        initialSeed.language === 'svg'
      ) {
        setActiveTab('web');
        if (initialSeed.code !== undefined) {
          if (initialSeed.language === 'css') {
            setWebSubTab('css');
            setHtmlCode(
              '<main class="card"><h2>CSS Preview</h2><p>Khung xem trực tiếp quy tắc CSS.</p><button class="btn primary">Nút mẫu</button></main>'
            );
            setCssCode(initialSeed.code);
            setWebJsCode('');
          } else {
            setWebSubTab('html');
            setHtmlCode(initialSeed.code);
            setCssCode('');
            setWebJsCode('');
          }
        }
      }
    }

    return unsub;
  }, [visible, initialSeed]);

  // Run Web Preview cleanly via buildSandboxIframeSrcDoc
  const handleRunWebPreview = useCallback(() => {
    const check = validateSandboxCode('html', htmlCode, { css: cssCode, js: webJsCode });
    if (!check.safe) {
      setWebSrcDoc('');
      setWebError(check.reason || 'Mã HTML/CSS/JS bị chặn bởi lá chắn bảo mật.');
      setWebLogs([{ level: 'error', text: check.reason || 'Bị chặn bởi Sandbox Guard.', timestampMs: 0 }]);
      setWebConsoleOpen(true);
      return;
    }
    const nextRunId = generateSandboxRunId();
    const doc = buildSandboxIframeSrcDoc('html', htmlCode, nextRunId, {
      css: cssCode,
      js: webJsCode,
      themeMode,
    });
    setWebRunId(nextRunId);
    setWebSrcDoc(doc);
    setWebError(null);
    setWebLogs([]);
  }, [htmlCode, cssCode, webJsCode, themeMode]);

  // Auto-render Web Preview the first time user switches to Web tab
  useEffect(() => {
    if (visible && activeTab === 'web' && !webSrcDoc && !webError) {
      handleRunWebPreview();
    }
  }, [visible, activeTab, webSrcDoc, webError, handleRunWebPreview]);

  // Listen for postMessage telemetry from Web Preview iframe
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined' || !webRunId) {
      return;
    }
    const onMessage = (event: MessageEvent) => {
      const iframeWin = previewIframeRef.current?.contentWindow;
      if (iframeWin && event.source !== iframeWin) return;
      const data = event.data;
      if (!data || data.__tomorrowSandbox !== true || data.runId !== webRunId) return;

      if (data.type === 'LOG') {
        const level: SandboxLogEntry['level'] =
          data.level === 'warn' || data.level === 'error' || data.level === 'info' || data.level === 'result'
            ? data.level
            : 'log';
        const text = typeof data.text === 'string' ? data.text : String(data.text ?? '');
        setWebLogs((prev) =>
          prev.length >= 80
            ? prev
            : [...prev, { level, text, timestampMs: typeof data.timestampMs === 'number' ? data.timestampMs : 0 }]
        );
      } else if (data.type === 'ERROR') {
        const errText = typeof data.text === 'string' ? data.text : 'Runtime Error';
        setWebError(errText);
        setWebConsoleOpen(true);
        setWebLogs((prev) =>
          prev.length >= 80
            ? prev
            : [...prev, { level: 'error', text: errText, timestampMs: typeof data.timestampMs === 'number' ? data.timestampMs : 0 }]
        );
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [visible, webRunId]);

  const handleRunPython = useCallback(async () => {
    if (pyRunning || !pyCode.trim()) return;
    setPyRunning(true);
    try {
      const res = await runSandboxCode('python', pyCode, {
        captureLatex: true,
        themeMode,
        skipCache: true,
      });
      setPyResult(res);
    } finally {
      setPyRunning(false);
    }
  }, [pyRunning, pyCode, themeMode]);

  const handleStopPython = useCallback(() => {
    terminateRuntime();
    setPyRunning(false);
  }, []);

  const handleRunJs = useCallback(async () => {
    if (jsRunning || !jsCode.trim()) return;
    setJsRunning(true);
    try {
      const res = await runSandboxCode('javascript', jsCode, {
        themeMode,
        skipCache: true,
      });
      setJsResult(res);
    } finally {
      setJsRunning(false);
    }
  }, [jsRunning, jsCode, themeMode]);

  const handleStopJs = useCallback(() => {
    cancelActiveSandboxRun();
    setJsRunning(false);
  }, []);

  // Global Esc & Cmd/Ctrl+Enter shortcut inside modal
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        if (activeTab === 'python') {
          handleRunPython();
        } else if (activeTab === 'javascript') {
          handleRunJs();
        } else {
          handleRunWebPreview();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, onClose, activeTab, handleRunPython, handleRunJs, handleRunWebPreview]);

  // Support Tab inserting 2 spaces in Web TextInput/textarea
  const makeWebEditorKeyDown =
    (currentVal: string, setter: (v: string) => void) =>
    (e: any) => {
      if (Platform.OS !== 'web') return;
      if (e?.key === 'Tab') {
        e.preventDefault?.();
        const target = e.target as HTMLTextAreaElement | null;
        if (target && typeof target.selectionStart === 'number' && typeof target.selectionEnd === 'number') {
          const start = target.selectionStart;
          const end = target.selectionEnd;
          const next = currentVal.slice(0, start) + '  ' + currentVal.slice(end);
          setter(next);
          setTimeout(() => {
            try {
              target.selectionStart = target.selectionEnd = start + 2;
            } catch {
              // Ignore cursor restore errors
            }
          }, 0);
        } else {
          setter(`${currentVal}  `);
        }
      }
    };

  const activeErrorResult = useMemo<SandboxExecutionResult | null>(() => {
    if (activeTab === 'python' && pyResult && !pyResult.ok) return pyResult;
    if (activeTab === 'javascript' && jsResult && !jsResult.ok) return jsResult;
    if (activeTab === 'web' && webError) {
      return {
        ok: false,
        runId: webRunId || 'web-err',
        language: 'html',
        engine: 'SANDBOX_IFRAME',
        logs: webLogs,
        stdout: '',
        stderr: webError,
        executionMs: 0,
        error: webError,
      };
    }
    return null;
  }, [activeTab, pyResult, jsResult, webError, webRunId, webLogs]);

  const handleHandoffToJarvis = () => {
    if (!onSendToChat) return;
    if (activeErrorResult) {
      const codeForErr =
        activeTab === 'python'
          ? pyCode
          : activeTab === 'javascript'
            ? jsCode
            : `<!-- HTML -->\n${htmlCode}\n\n/* CSS */\n${cssCode}\n\n// JS\n${webJsCode}`;
      const lang: SandboxLanguage =
        activeTab === 'python' ? 'python' : activeTab === 'javascript' ? 'javascript' : 'html';
      const prompt = buildSandboxDebugPrompt(lang, codeForErr, activeErrorResult);
      onClose();
      onSendToChat(prompt);
      return;
    }

    if (activeTab === 'python') {
      const prompt = `Review, phân tích độ phức tạp và gợi ý tối ưu đoạn mã Python sau:\n\n\`\`\`python\n${pyCode.trim().slice(0, 1400)}\n\`\`\``;
      onClose();
      onSendToChat(prompt);
    } else if (activeTab === 'javascript') {
      const prompt = `Review, phân tích hiệu năng và gợi ý tối ưu đoạn mã JavaScript sau:\n\n\`\`\`javascript\n${jsCode.trim().slice(0, 1400)}\n\`\`\``;
      onClose();
      onSendToChat(prompt);
    } else {
      const combined = `<!-- HTML -->\n${htmlCode.trim()}\n\n<style>\n${cssCode.trim()}\n</style>\n\n<script>\n${webJsCode.trim()}\n</script>`;
      const prompt = `Review cấu trúc UI, khả năng truy cập và tối ưu đoạn HTML/CSS/JS sau:\n\n\`\`\`html\n${combined.slice(0, 1400)}\n\`\`\``;
      onClose();
      onSendToChat(prompt);
    }
  };

  const handleCopyActiveOutput = async () => {
    const activeLogs =
      activeTab === 'python'
        ? pyResult?.logs || []
        : activeTab === 'javascript'
          ? jsResult?.logs || []
          : webLogs;
    const text = activeLogs.map((l) => l.text).join('\n');
    if (!text) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopiedOut(true);
        setTimeout(() => setCopiedOut(false), 1600);
      }
    } catch {
      // Ignore
    }
  };

  // Ember Monochrome Tokens
  const isDark = themeMode === 'dark';
  const modalBg = isDark ? '#141416' : '#FFFFFF';
  const cardBg = isDark ? '#1B1B1F' : '#F7F7F8';
  const inputBg = isDark ? '#0E0F12' : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.09)' : '#E4E4E7';
  const subtleBorder = isDark ? 'rgba(255, 255, 255, 0.06)' : '#ECECEF';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = isDark ? '#71717A' : '#71717A';
  const btnPrimaryBg = isDark ? '#F4F4F5' : '#111113';
  const btnPrimaryText = isDark ? '#111113' : '#FFFFFF';
  const btnGhostBg = isDark ? '#242429' : '#EBEBED';
  const errColor = isDark ? '#F87171' : '#DC2626';
  const warnColor = isDark ? '#FBBF24' : '#B45309';
  const okColor = isDark ? '#34D399' : '#059669';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.dialog, { backgroundColor: modalBg, borderColor: borderCol }]}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: subtleBorder }]}>
            <View style={styles.headerLeft}>
              <Code2 size={18} color={textPrimary} />
              <View>
                <Text style={[styles.title, { color: textPrimary }]}>
                  Live Code Sandbox
                </Text>
                <Text style={[styles.subtitle, { color: textSecondary }]}>
                  Python WASM • JavaScript • HTML/CSS/JS Preview • 100% Cục bộ (0-token • Cmd+↵ chạy)
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={8}
              style={({ pressed }) => [
                styles.closeBtn,
                { backgroundColor: btnGhostBg, opacity: pressed ? 0.72 : 1 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <X size={16} color={textPrimary} />
            </Pressable>
          </View>

          {/* 3 Main Tabs */}
          <View style={[styles.tabBar, { borderBottomColor: subtleBorder, backgroundColor: cardBg }]}>
            {(
              [
                { id: 'python', label: 'Python (Pyodide WASM)', icon: Terminal },
                { id: 'javascript', label: 'JavaScript (Sandbox)', icon: Code2 },
                { id: 'web', label: 'Web Preview (HTML / CSS / JS)', icon: Globe },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isAct = activeTab === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => setActiveTab(tab.id)}
                  style={[
                    styles.tabBtn,
                    isAct && { backgroundColor: btnPrimaryBg },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Icon size={13} color={isAct ? btnPrimaryText : textSecondary} />
                  <Text
                    style={[
                      styles.tabBtnText,
                      { color: isAct ? btnPrimaryText : textSecondary },
                    ]}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* ==================== TAB 1: PYTHON (PYODIDE WASM) ==================== */}
            {activeTab === 'python' ? (
              <View style={styles.sectionStack}>
                {/* Status + RAM reclaim bar */}
                <View style={[styles.metaStrip, { backgroundColor: cardBg, borderColor: borderCol }]}>
                  <Text style={[styles.metaStripText, { color: textSecondary }]} numberOfLines={1}>
                    {`Pyodide v${pyStatus.pyodideVersion} • ${formatPyState(pyStatus.state)}${
                      pyStatus.loadedPackages.length > 0 ? ` (${pyStatus.loadedPackages.join(', ')})` : ''
                    }`}
                  </Text>
                  <Pressable
                    onPress={() => {
                      terminateRuntime();
                      setPyResult(null);
                    }}
                    disabled={pyStatus.state === 'IDLE'}
                    style={({ pressed }) => [
                      styles.smallBtn,
                      {
                        backgroundColor: 'transparent',
                        borderColor: borderCol,
                        opacity: pyStatus.state === 'IDLE' ? 0.45 : pressed ? 0.72 : 1,
                      },
                      Platform.OS === 'web' && ({ cursor: pyStatus.state === 'IDLE' ? 'default' : 'pointer' } as any),
                    ]}
                  >
                    <Trash2 size={12} color={textSecondary} />
                    <Text style={[styles.smallBtnText, { color: textSecondary }]}>
                      Giải phóng RAM WASM
                    </Text>
                  </Pressable>
                </View>

                {/* 3 Presets */}
                <View style={styles.presetRow}>
                  {PYTHON_PRESETS.map((p) => (
                    <Pressable
                      key={p.id}
                      onPress={() => {
                        setPyCode(p.code);
                        setPyResult(null);
                      }}
                      style={({ pressed }) => [
                        styles.presetChip,
                        { backgroundColor: cardBg, borderColor: borderCol, opacity: pressed ? 0.75 : 1 },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Text style={[styles.presetChipText, { color: textPrimary }]}>{p.label}</Text>
                    </Pressable>
                  ))}
                </View>

                {/* Editor */}
                <TextInput
                  value={pyCode}
                  onChangeText={setPyCode}
                  multiline
                  autoCapitalize="none"
                  autoCorrect={false}
                  spellCheck={false}
                  placeholder="Nhập mã Python (SymPy, NumPy, math)..."
                  placeholderTextColor={textMuted}
                  {...(Platform.OS === 'web' ? { onKeyDown: makeWebEditorKeyDown(pyCode, setPyCode) } : {})}
                  style={[
                    styles.editor,
                    { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT },
                  ]}
                />

                {/* Actions */}
                <View style={styles.actionRow}>
                  <Pressable
                    onPress={handleRunPython}
                    disabled={pyRunning || !pyCode.trim()}
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      {
                        backgroundColor: btnPrimaryBg,
                        opacity: pyRunning || !pyCode.trim() ? 0.55 : pressed ? 0.8 : 1,
                      },
                      Platform.OS === 'web' && ({ cursor: pyRunning ? 'default' : 'pointer' } as any),
                    ]}
                  >
                    <Play size={13} color={btnPrimaryText} />
                    <Text style={[styles.primaryBtnText, { color: btnPrimaryText }]}>
                      {pyRunning ? 'Đang chạy...' : '▶ Chạy'}
                    </Text>
                  </Pressable>

                  {pyRunning ? (
                    <Pressable
                      onPress={handleStopPython}
                      style={[
                        styles.ghostBtn,
                        { backgroundColor: btnGhostBg, borderColor: borderCol },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Square size={12} color={errColor} />
                      <Text style={[styles.ghostBtnText, { color: errColor }]}>■ Dừng</Text>
                    </Pressable>
                  ) : null}

                  {onSendToChat ? (
                    <Pressable
                      onPress={handleHandoffToJarvis}
                      style={({ pressed }) => [
                        styles.ghostBtn,
                        { backgroundColor: btnGhostBg, borderColor: borderCol, opacity: pressed ? 0.8 : 1 },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Text style={[styles.ghostBtnText, { color: textPrimary }]}>
                        {activeErrorResult ? '✦ Sửa lỗi ↗' : '✦ Gửi J.A.R.V.I.S. review / tối ưu ↗'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>

                {/* Output */}
                {pyResult ? (
                  <View style={[styles.outputCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
                    <View style={styles.outputHeader}>
                      <Text style={[styles.statLabel, { color: pyResult.ok ? textSecondary : errColor }]}>
                        {pyResult.ok ? 'OUTPUT • PYODIDE WASM' : 'LỖI / CẢNH BÁO'}
                      </Text>
                      <View style={styles.outputHeaderRight}>
                        <Text style={[styles.statLabel, { color: textMuted, fontFamily: MONO_FONT }]}>
                          {`${pyResult.executionMs} ms`}
                        </Text>
                        <Pressable onPress={handleCopyActiveOutput} hitSlop={6}>
                          {copiedOut ? <Check size={13} color={okColor} /> : <Copy size={13} color={textMuted} />}
                        </Pressable>
                      </View>
                    </View>
                    {!pyResult.ok ? (
                      <View style={styles.errRow}>
                        <ShieldAlert size={14} color={errColor} />
                        <Text selectable style={[styles.monoOut, { color: errColor, fontFamily: MONO_FONT, flex: 1 }]}>
                          {pyResult.blockedReason || pyResult.stderr || pyResult.error || 'Lỗi không xác định.'}
                        </Text>
                      </View>
                    ) : (
                      <View style={{ gap: 6 }}>
                        {pyResult.logs.length > 0 ? (
                          <View style={[styles.consoleInner, { backgroundColor: inputBg, borderColor: subtleBorder }]}>
                            {pyResult.logs.map((entry, idx) => (
                              <Text
                                key={`pyl-${idx}`}
                                selectable
                                style={[
                                  styles.monoOut,
                                  {
                                    fontFamily: MONO_FONT,
                                    color: entry.level === 'result' ? okColor : textPrimary,
                                  },
                                ]}
                              >
                                {entry.level === 'result' ? `=> ${entry.text}` : entry.text}
                              </Text>
                            ))}
                          </View>
                        ) : (
                          <Text style={[styles.monoOut, { color: textMuted, fontFamily: MONO_FONT }]}>
                            (Thực thi hoàn tất, không có dòng in ra)
                          </Text>
                        )}
                        {pyResult.latex ? (
                          <MathFormulaView latex={pyResult.latex} displayMode label="SymPy" theme={theme} />
                        ) : null}
                      </View>
                    )}
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* ==================== TAB 2: JAVASCRIPT (SANDBOX) ==================== */}
            {activeTab === 'javascript' ? (
              <View style={styles.sectionStack}>
                {/* 3 Presets */}
                <View style={styles.presetRow}>
                  {JS_PRESETS.map((p) => (
                    <Pressable
                      key={p.id}
                      onPress={() => {
                        setJsCode(p.code);
                        setJsResult(null);
                      }}
                      style={({ pressed }) => [
                        styles.presetChip,
                        { backgroundColor: cardBg, borderColor: borderCol, opacity: pressed ? 0.75 : 1 },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Text style={[styles.presetChipText, { color: textPrimary }]}>{p.label}</Text>
                    </Pressable>
                  ))}
                </View>

                <TextInput
                  value={jsCode}
                  onChangeText={setJsCode}
                  multiline
                  autoCapitalize="none"
                  autoCorrect={false}
                  spellCheck={false}
                  placeholder="Nhập mã JavaScript (hỗ trợ console.log, async/await)..."
                  placeholderTextColor={textMuted}
                  {...(Platform.OS === 'web' ? { onKeyDown: makeWebEditorKeyDown(jsCode, setJsCode) } : {})}
                  style={[
                    styles.editor,
                    { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT },
                  ]}
                />

                <View style={styles.actionRow}>
                  <Pressable
                    onPress={handleRunJs}
                    disabled={jsRunning || !jsCode.trim()}
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      {
                        backgroundColor: btnPrimaryBg,
                        opacity: jsRunning || !jsCode.trim() ? 0.55 : pressed ? 0.8 : 1,
                      },
                      Platform.OS === 'web' && ({ cursor: jsRunning ? 'default' : 'pointer' } as any),
                    ]}
                  >
                    <Play size={13} color={btnPrimaryText} />
                    <Text style={[styles.primaryBtnText, { color: btnPrimaryText }]}>
                      {jsRunning ? 'Đang chạy...' : '▶ Chạy'}
                    </Text>
                  </Pressable>

                  {jsRunning ? (
                    <Pressable
                      onPress={handleStopJs}
                      style={[
                        styles.ghostBtn,
                        { backgroundColor: btnGhostBg, borderColor: borderCol },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Square size={12} color={errColor} />
                      <Text style={[styles.ghostBtnText, { color: errColor }]}>■ Dừng</Text>
                    </Pressable>
                  ) : null}

                  {onSendToChat ? (
                    <Pressable
                      onPress={handleHandoffToJarvis}
                      style={({ pressed }) => [
                        styles.ghostBtn,
                        { backgroundColor: btnGhostBg, borderColor: borderCol, opacity: pressed ? 0.8 : 1 },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Text style={[styles.ghostBtnText, { color: textPrimary }]}>
                        {activeErrorResult ? '✦ Sửa lỗi ↗' : '✦ Gửi J.A.R.V.I.S. review / tối ưu ↗'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>

                {jsResult ? (
                  <View style={[styles.outputCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
                    <View style={styles.outputHeader}>
                      <Text style={[styles.statLabel, { color: jsResult.ok ? textSecondary : errColor }]}>
                        {jsResult.ok ? 'CONSOLE OUTPUT • JS SANDBOX' : 'LỖI / SANDBOX GUARD'}
                      </Text>
                      <View style={styles.outputHeaderRight}>
                        <Text style={[styles.statLabel, { color: textMuted, fontFamily: MONO_FONT }]}>
                          {`${jsResult.executionMs} ms`}
                        </Text>
                        <Pressable onPress={handleCopyActiveOutput} hitSlop={6}>
                          {copiedOut ? <Check size={13} color={okColor} /> : <Copy size={13} color={textMuted} />}
                        </Pressable>
                      </View>
                    </View>

                    <View style={[styles.consoleInner, { backgroundColor: inputBg, borderColor: subtleBorder }]}>
                      {jsResult.logs.length > 0 ? (
                        jsResult.logs.map((entry, idx) => (
                          <View key={`jsl-${idx}`} style={styles.logEntryRow}>
                            <Text
                              style={[
                                styles.logBadge,
                                {
                                  fontFamily: MONO_FONT,
                                  color:
                                    entry.level === 'error'
                                      ? errColor
                                      : entry.level === 'warn'
                                        ? warnColor
                                        : entry.level === 'result'
                                          ? okColor
                                          : textMuted,
                                },
                              ]}
                            >
                              {entry.level.toUpperCase()}
                            </Text>
                            <Text
                              selectable
                              style={[
                                styles.monoOut,
                                {
                                  flex: 1,
                                  fontFamily: MONO_FONT,
                                  color:
                                    entry.level === 'error'
                                      ? errColor
                                      : entry.level === 'warn'
                                        ? warnColor
                                        : entry.level === 'result'
                                          ? okColor
                                          : textPrimary,
                                },
                              ]}
                            >
                              {entry.text}
                            </Text>
                          </View>
                        ))
                      ) : (
                        <Text style={[styles.monoOut, { color: textMuted, fontFamily: MONO_FONT }]}>
                          (Thực thi hoàn tất, không có dòng log nào)
                        </Text>
                      )}
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* ==================== TAB 3: WEB PREVIEW (HTML / CSS / JS) ==================== */}
            {activeTab === 'web' ? (
              <View style={styles.sectionStack}>
                {/* 3 Presets */}
                <View style={styles.presetRow}>
                  {WEB_PRESETS.map((p) => (
                    <Pressable
                      key={p.id}
                      onPress={() => {
                        setHtmlCode(p.html);
                        setCssCode(p.css);
                        setWebJsCode(p.js);
                        const nextId = generateSandboxRunId();
                        setWebRunId(nextId);
                        setWebError(null);
                        setWebLogs([]);
                        setWebSrcDoc(
                          buildSandboxIframeSrcDoc('html', p.html, nextId, {
                            css: p.css,
                            js: p.js,
                            themeMode,
                          })
                        );
                      }}
                      style={({ pressed }) => [
                        styles.presetChip,
                        { backgroundColor: cardBg, borderColor: borderCol, opacity: pressed ? 0.75 : 1 },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Text style={[styles.presetChipText, { color: textPrimary }]}>{p.label}</Text>
                    </Pressable>
                  ))}
                </View>

                {/* Sub-tabs HTML | CSS | JS */}
                <View style={styles.subTabBar}>
                  {(
                    [
                      { id: 'html', label: 'HTML' },
                      { id: 'css', label: 'CSS' },
                      { id: 'js', label: 'JS' },
                    ] as const
                  ).map((st) => {
                    const isSubAct = webSubTab === st.id;
                    return (
                      <Pressable
                        key={st.id}
                        onPress={() => setWebSubTab(st.id)}
                        style={[
                          styles.subTabBtn,
                          {
                            backgroundColor: isSubAct ? btnPrimaryBg : cardBg,
                            borderColor: borderCol,
                          },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Text
                          style={[
                            styles.subTabText,
                            { color: isSubAct ? btnPrimaryText : textSecondary },
                          ]}
                        >
                          {st.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {/* Active Sub-Editor */}
                {webSubTab === 'html' ? (
                  <TextInput
                    value={htmlCode}
                    onChangeText={setHtmlCode}
                    multiline
                    autoCapitalize="none"
                    autoCorrect={false}
                    spellCheck={false}
                    placeholder="Nhập mã HTML..."
                    placeholderTextColor={textMuted}
                    {...(Platform.OS === 'web' ? { onKeyDown: makeWebEditorKeyDown(htmlCode, setHtmlCode) } : {})}
                    style={[
                      styles.editorCompact,
                      { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT },
                    ]}
                  />
                ) : webSubTab === 'css' ? (
                  <TextInput
                    value={cssCode}
                    onChangeText={setCssCode}
                    multiline
                    autoCapitalize="none"
                    autoCorrect={false}
                    spellCheck={false}
                    placeholder="Nhập quy tắc CSS..."
                    placeholderTextColor={textMuted}
                    {...(Platform.OS === 'web' ? { onKeyDown: makeWebEditorKeyDown(cssCode, setCssCode) } : {})}
                    style={[
                      styles.editorCompact,
                      { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT },
                    ]}
                  />
                ) : (
                  <TextInput
                    value={webJsCode}
                    onChangeText={setWebJsCode}
                    multiline
                    autoCapitalize="none"
                    autoCorrect={false}
                    spellCheck={false}
                    placeholder="Nhập mã JavaScript cho trang Preview..."
                    placeholderTextColor={textMuted}
                    {...(Platform.OS === 'web' ? { onKeyDown: makeWebEditorKeyDown(webJsCode, setWebJsCode) } : {})}
                    style={[
                      styles.editorCompact,
                      { backgroundColor: inputBg, borderColor: borderCol, color: textPrimary, fontFamily: MONO_FONT },
                    ]}
                  />
                )}

                {/* Run / Console Toggle / Handoff */}
                <View style={styles.actionRow}>
                  <Pressable
                    onPress={handleRunWebPreview}
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      { backgroundColor: btnPrimaryBg, opacity: pressed ? 0.8 : 1 },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Play size={13} color={btnPrimaryText} />
                    <Text style={[styles.primaryBtnText, { color: btnPrimaryText }]}>
                      ▶ Cập nhật Preview
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setWebConsoleOpen((prev) => !prev)}
                    style={[
                      styles.ghostBtn,
                      { backgroundColor: btnGhostBg, borderColor: borderCol },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Terminal size={12} color={webError ? errColor : textPrimary} />
                    <Text style={[styles.ghostBtnText, { color: webError ? errColor : textPrimary }]}>
                      {`Console (${webLogs.length})`}
                    </Text>
                  </Pressable>

                  {onSendToChat ? (
                    <Pressable
                      onPress={handleHandoffToJarvis}
                      style={({ pressed }) => [
                        styles.ghostBtn,
                        { backgroundColor: btnGhostBg, borderColor: borderCol, opacity: pressed ? 0.8 : 1 },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Text style={[styles.ghostBtnText, { color: textPrimary }]}>
                        {activeErrorResult ? '✦ Sửa lỗi ↗' : '✦ Gửi J.A.R.V.I.S. review / tối ưu ↗'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>

                {/* Live Visual Preview Iframe */}
                {webError ? (
                  <View style={[styles.outputCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
                    <View style={styles.errRow}>
                      <ShieldAlert size={14} color={errColor} />
                      <Text selectable style={[styles.monoOut, { color: errColor, fontFamily: MONO_FONT, flex: 1 }]}>
                        {webError}
                      </Text>
                    </View>
                  </View>
                ) : null}

                {Platform.OS === 'web' && webSrcDoc ? (
                  <View
                    style={[
                      styles.previewBox,
                      { borderColor: borderCol, backgroundColor: isDark ? '#141416' : '#FFFFFF' },
                    ]}
                  >
                    {React.createElement('iframe', {
                      ref: previewIframeRef,
                      title: 'Tomorrow Web Live Preview',
                      sandbox: 'allow-scripts',
                      srcDoc: webSrcDoc,
                      style: {
                        width: '100%',
                        height: '260px',
                        border: 'none',
                        display: 'block',
                        backgroundColor: isDark ? '#141416' : '#FFFFFF',
                      },
                    })}
                  </View>
                ) : Platform.OS !== 'web' ? (
                  <View style={[styles.outputCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
                    <Text style={[styles.monoOut, { color: textSecondary }]}>
                      Khung Web Preview trực tiếp khả dụng trên phiên bản Web & ứng dụng Tomorrow macOS.
                    </Text>
                  </View>
                ) : null}

                {/* Console Drawer */}
                {webConsoleOpen ? (
                  <View style={[styles.outputCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
                    <View style={styles.outputHeader}>
                      <Text style={[styles.statLabel, { color: textSecondary }]}>
                        CONSOLE PREVIEW
                      </Text>
                      <Pressable onPress={() => setWebLogs([])} hitSlop={6}>
                        <Text style={[styles.statLabel, { color: textMuted }]}>Xóa log</Text>
                      </Pressable>
                    </View>
                    <View style={[styles.consoleInner, { backgroundColor: inputBg, borderColor: subtleBorder }]}>
                      {webLogs.length === 0 ? (
                        <Text style={[styles.monoOut, { color: textMuted, fontFamily: MONO_FONT }]}>
                          (Chưa có log từ trang Preview)
                        </Text>
                      ) : (
                        webLogs.map((entry, idx) => (
                          <Text
                            key={`wl-${idx}`}
                            selectable
                            style={[
                              styles.monoOut,
                              {
                                fontFamily: MONO_FONT,
                                color:
                                  entry.level === 'error'
                                    ? errColor
                                    : entry.level === 'warn'
                                      ? warnColor
                                      : textPrimary,
                              },
                            ]}
                          >
                            {`[${entry.level.toUpperCase()}] ${entry.text}`}
                          </Text>
                        ))
                      )}
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  dialog: {
    width: '100%',
    maxWidth: 760,
    maxHeight: '90%',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  title: {
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 11.5,
    marginTop: 1,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderBottomWidth: 1,
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 8,
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  bodyScroll: {
    width: '100%',
  },
  bodyContent: {
    padding: 16,
  },
  sectionStack: {
    gap: 11,
  },
  metaStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
  },
  metaStripText: {
    fontSize: 11.5,
    fontWeight: '500',
    flex: 1,
  },
  smallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
  },
  smallBtnText: {
    fontSize: 11,
    fontWeight: '600',
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
  },
  presetChipText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  subTabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  subTabBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
  },
  subTabText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  editor: {
    minHeight: 175,
    maxHeight: 260,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    fontSize: 13,
    lineHeight: 19,
    textAlignVertical: 'top',
  },
  editorCompact: {
    minHeight: 135,
    maxHeight: 210,
    borderRadius: 10,
    borderWidth: 1,
    padding: 11,
    fontSize: 12.5,
    lineHeight: 18.5,
    textAlignVertical: 'top',
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 9,
  },
  primaryBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  ghostBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 9,
    borderWidth: 1,
  },
  ghostBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  outputCard: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 11,
    gap: 8,
  },
  outputHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  outputHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.45,
  },
  consoleInner: {
    borderRadius: 8,
    borderWidth: 1,
    padding: 9,
    gap: 4,
    maxHeight: 210,
  },
  logEntryRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  logBadge: {
    fontSize: 10,
    fontWeight: '700',
    minWidth: 44,
    paddingTop: 2,
  },
  monoOut: {
    fontSize: 12,
    lineHeight: 17.5,
  },
  errRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
  },
  previewBox: {
    width: '100%',
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
  },
});
