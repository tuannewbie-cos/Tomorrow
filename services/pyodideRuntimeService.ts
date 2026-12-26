// services/pyodideRuntimeService.ts — Tomorrow v4.41 (Day 45 — Phase 3 STEM Lab RAM & Lifecycle Optimization)
// Lazy-loaded Single-Worker Blob Web Worker Pyodide WASM Runtime (SymPy + NumPy)
// Zero RAM & zero startup cost while IDLE; static sandbox guard, isolated exec namespace,
// SymPy cache & GC hygiene, single-worker serial queue with AbortSignal, auto-idle + hidden-tab reclaim,
// and between-run heap/run-limit recycling for MacBook WKWebView.

export type PyodideRuntimeState =
  | 'IDLE'              // Chưa nạp (0 MB RAM)
  | 'LOADING_RUNTIME'   // Đang nạp Pyodide WASM core từ CDN
  | 'LOADING_PACKAGES'  // Đang cài sẵn numpy + sympy
  | 'READY'             // Sẵn sàng thực thi
  | 'BUSY'              // Đang chạy script
  | 'ERROR';            // Lỗi mạng/offline hoặc crash đã cô lập

export type PyodideTelemetryState =
  | 'IDLE'
  | 'LOADING_RUNTIME'
  | 'LOADING_PACKAGES'
  | 'READY'
  | 'ERROR';

export type PyodideSupportedPackage = 'sympy' | 'numpy';

export type PyodideReclaimReason =
  | 'manual'
  | 'idle_ttl'
  | 'hidden_tab'
  | 'heap_limit'
  | 'run_limit'
  | 'timeout';

export interface PyodideRamPolicy {
  idleTtlMs: number;              // Mặc định 300_000 (5 phút nhàn rỗi khi tab hiển thị)
  hiddenTabTtlMs: number;         // Mặc định 120_000 (2 phút khi rời tab / ẩn cửa sổ)
  maxRunsBeforeRecycle: number;   // Mặc định 25 lượt chạy trước khi tái chế Worker sạch
  softHeapLimitMb: number;        // Mặc định 280 MB (trần mềm cho MacBook WKWebView)
  gcEveryNRuns: number;           // Mặc định 3 lượt chạy gọi gc.collect() + sympy clear_cache()
  maxRawStdoutChars: number;      // Mặc định 16_000 ký tự trên RAM Worker (chống tràn bộ nhớ do vòng lặp print)
}

export interface PyodideMemoryTelemetry {
  state: PyodideTelemetryState;
  activePackages: string[];
  inFlightCount: number;
  queuedCount: number;
  totalRuns: number;
  runsSinceRecycle: number;
  gcCount: number;
  recycleCount: number;
  idleReclaimCount: number;
  estimatedHeapMb: number;        // 0 khi IDLE; đọc từ WASM HEAP8.byteLength trong Worker hoặc heuristic an toàn
  peakHeapMb: number;
  lastExecutionMs: number;
  lastRunAt: number | null;
  lastGcAt: number | null;
  nextIdleReclaimAt: number | null;
  lastReclaimReason?: PyodideReclaimReason;
}

export interface PyodideExecOptions {
  packages?: Array<PyodideSupportedPackage>; // Mặc định ['sympy', 'numpy']
  timeoutMs?: number;                        // Mặc định 8000ms, tối đa 15000ms
  captureLatex?: boolean;                    // Cố gắng trích xuất sympy.latex(result)
  signal?: AbortSignal;                      // Hỗ trợ hủy sớm khi còn trong hàng đợi hoặc hủy phiên
}

export interface PyodideExecResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  resultText?: string;       // Chuỗi kết quả sạch (giá trị biểu thức cuối hoặc biến __tomorrow_result__)
  latex?: string;            // Công thức LaTeX xuất từ sympy.latex(...) nếu có
  numericValue?: number;     // Giá trị số thực nếu ép kiểu được float hữu hạn
  packagesUsed: string[];
  executionMs: number;
  timedOut?: boolean;
  aborted?: boolean;
  blockedReason?: string;    // Nếu bị Sandbox Guard chặn trước khi chạy
  error?: string;
  wasmHeapBytes?: number;    // Byte length từ pyodide._module?.HEAP8?.byteLength nếu khả dụng
  estimatedHeapMb?: number;  // Ước lượng MB trực tiếp (hỗ trợ mock adapter kiểm thử RAM)
}

export interface PyodideRuntimeStatus {
  state: PyodideRuntimeState;
  pyodideVersion: string;
  loadedPackages: string[];
  totalExecutions: number;
  lastExecutionMs: number | null;
  lastUsedAt: number | null;
  idleTimeoutMs: number;
  lastError?: string;
}

export interface PyodideValidationResult {
  safe: boolean;
  reason?: string;
}

export interface PyodideAdapterInitHooks {
  onStateChange: (state: PyodideRuntimeState, loadedPackages?: string[]) => void;
}

export interface PyodideAdapterExecParams {
  packages: Array<PyodideSupportedPackage>;
  timeoutMs: number;
  captureLatex: boolean;
  maxRawStdoutChars?: number;
  runGc?: boolean;
}

export interface PyodideSoftGcResult {
  wasmHeapBytes?: number;
  estimatedHeapMb?: number;
}

/**
 * Adapter abstraction so Browser/WKWebView uses a single Blob Web Worker while
 * Node.js unit tests (train_simulator.js) can inject a deterministic offline mock adapter.
 */
export interface PyodideExecutorAdapter {
  init(
    packages: Array<PyodideSupportedPackage>,
    hooks: PyodideAdapterInitHooks
  ): Promise<string[]>;
  execute(
    code: string,
    params: PyodideAdapterExecParams
  ): Promise<PyodideExecResult>;
  softGc?: () => Promise<PyodideSoftGcResult | void>;
  getEstimatedHeapMb?: () => number;
  terminate(): void;
}

export const PYODIDE_VERSION = '0.26.4';
export const DEFAULT_PYODIDE_INDEX_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
export const DEFAULT_PYODIDE_PACKAGES: Array<PyodideSupportedPackage> = ['sympy', 'numpy'];
export const DEFAULT_EXEC_TIMEOUT_MS = 8000;
export const MAX_EXEC_TIMEOUT_MS = 15000;
export const MAX_PYTHON_CODE_CHARS = 8000;
export const MAX_OUTPUT_CHARS = 6000;
export const DEFAULT_IDLE_TIMEOUT_MS = 300_000; // 5 phút (tối ưu RAM MacBook WKWebView)
export const RAM_SAFETY_TRUNCATE_NOTICE = '\n[output truncated for RAM safety]';

export const DEFAULT_PYODIDE_RAM_POLICY: PyodideRamPolicy = {
  idleTtlMs: 300_000,
  hiddenTabTtlMs: 120_000,
  maxRunsBeforeRecycle: 25,
  softHeapLimitMb: 280,
  gcEveryNRuns: 3,
  maxRawStdoutChars: 16_000,
};

const BLOCKED_CODE_RULES: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /\bimport\s+[^#\n;]*\b(?:js|pyodide_js)\b/i,
    reason: 'Sandbox Guard chặn truy cập bridge trình duyệt (import js / pyodide_js).',
  },
  {
    pattern: /\bfrom\s+(?:js|pyodide_js)(?:\.[\w.]+)?\s+import\b/i,
    reason: 'Sandbox Guard chặn truy cập bridge trình duyệt (from js / pyodide_js import).',
  },
  {
    pattern: /\b(?:pyodide\.http|pyfetch)\b/i,
    reason: 'Sandbox Guard chặn gọi mạng trực tiếp từ Python (pyodide.http / pyfetch).',
  },
  {
    pattern:
      /\bimport\s+[^#\n;]*\b(?:os|subprocess|shutil|socket|urllib|http|ctypes)\b/i,
    reason: 'Sandbox Guard chặn mô-đun hệ thống/mạng không thuộc Phòng Lab STEM (os/subprocess/shutil/socket/urllib/http/ctypes).',
  },
  {
    pattern:
      /\bfrom\s+(?:os|subprocess|shutil|socket|urllib|http|ctypes)(?:\.[\w.]+)?\s+import\b/i,
    reason: 'Sandbox Guard chặn mô-đun hệ thống/mạng không thuộc Phòng Lab STEM.',
  },
  {
    pattern: /\bos\s*\.\s*(?:system|popen|remove|unlink|rmdir|environ)\b/i,
    reason: 'Sandbox Guard chặn lời gọi hệ điều hành (os.system).',
  },
  {
    pattern: /\b__import__\s*\(/i,
    reason: 'Sandbox Guard chặn nạp mô-đun động (__import__).',
  },
  {
    pattern: /\b(?:eval|exec|compile)\s*\(/i,
    reason: 'Sandbox Guard chặn thực thi chuỗi động không kiểm soát (eval/exec/compile).',
  },
  {
    pattern: /\bopen\s*\(/i,
    reason: 'Sandbox Guard chặn truy cập tệp trực tiếp (open).',
  },
  {
    pattern: /\b(?:__subclasses__|__globals__|__builtins__|__loader__)\b/i,
    reason: 'Sandbox Guard chặn truy cập thuộc tính nội bộ nguy hiểm.',
  },
];

/**
 * Static security validator executed before any script enters the WASM worker.
 */
export function validatePythonCode(code: string): PyodideValidationResult {
  if (typeof code !== 'string') {
    return { safe: false, reason: 'Mã Python không hợp lệ.' };
  }
  const trimmed = code.trim();
  if (!trimmed) {
    return { safe: false, reason: 'Mã Python trống — không có lệnh để thực thi.' };
  }
  if (code.length > MAX_PYTHON_CODE_CHARS) {
    return {
      safe: false,
      reason: `Mã Python vượt quá giới hạn an toàn (${code.length}/${MAX_PYTHON_CODE_CHARS} ký tự).`,
    };
  }

  for (const rule of BLOCKED_CODE_RULES) {
    if (rule.pattern.test(code)) {
      return { safe: false, reason: rule.reason };
    }
  }

  return { safe: true };
}

function resolvePyodideIndexUrl(): string {
  try {
    const customUrl =
      typeof process !== 'undefined' && process.env
        ? (process.env.EXPO_PUBLIC_PYODIDE_INDEX_URL || '').trim()
        : '';
    if (customUrl && /^https?:\/\//i.test(customUrl)) {
      return customUrl.endsWith('/') ? customUrl : `${customUrl}/`;
    }
  } catch {
    // Ignore env read errors in restricted runtimes
  }
  return DEFAULT_PYODIDE_INDEX_URL;
}

function normalizePackages(
  requested?: Array<PyodideSupportedPackage>
): Array<PyodideSupportedPackage> {
  if (!Array.isArray(requested) || requested.length === 0) {
    return [...DEFAULT_PYODIDE_PACKAGES];
  }
  const allowed: Array<PyodideSupportedPackage> = [];
  for (const pkg of requested) {
    if ((pkg === 'sympy' || pkg === 'numpy') && !allowed.includes(pkg)) {
      allowed.push(pkg);
    }
  }
  return allowed.length > 0 ? allowed : [...DEFAULT_PYODIDE_PACKAGES];
}

function clampTimeoutMs(timeoutMs?: number): number {
  if (typeof timeoutMs !== 'number' || !Number.isFinite(timeoutMs)) {
    return DEFAULT_EXEC_TIMEOUT_MS;
  }
  return Math.min(MAX_EXEC_TIMEOUT_MS, Math.max(50, Math.floor(timeoutMs)));
}

function truncateForRamSafety(text: string, limit: number): string {
  const safeText = typeof text === 'string' ? text : '';
  const maxChars = Math.max(64, Math.floor(limit));
  if (safeText.length <= maxChars) return safeText;
  const notice = RAM_SAFETY_TRUNCATE_NOTICE;
  const keep = Math.max(16, maxChars - notice.length);
  return `${safeText.slice(0, keep)}${notice}`;
}

function roundMb(mb: number): number {
  if (!Number.isFinite(mb) || mb <= 0) return 0;
  return Math.round(mb * 10) / 10;
}

/**
 * Builds the self-contained Blob Web Worker script for Expo Web + macOS WKWebView.
 * Avoids `new Worker(new URL(...))` which breaks Metro bundler.
 * Includes isolated `exec_ns` cleanup, SymPy cache clearing, gc.collect(),
 * raw stdout/stderr RAM truncation, and WASM HEAP8.byteLength telemetry.
 */
function buildWorkerScriptSource(primaryIndexUrl: string, fallbackIndexUrl: string): string {
  const safePrimary = JSON.stringify(primaryIndexUrl);
  const safeFallback = JSON.stringify(fallbackIndexUrl);

  return `
let pyodide = null;
let loadedPackages = [];

const PRIMARY_INDEX_URL = ${safePrimary};
const FALLBACK_INDEX_URL = ${safeFallback};
const DEFAULT_MAX_RAW_STDOUT = ${DEFAULT_PYODIDE_RAM_POLICY.maxRawStdoutChars};

function readWasmHeapBytes() {
  try {
    if (
      pyodide &&
      pyodide._module &&
      pyodide._module.HEAP8 &&
      typeof pyodide._module.HEAP8.byteLength === 'number'
    ) {
      return pyodide._module.HEAP8.byteLength;
    }
  } catch (e) {}
  return 0;
}

const PYTHON_BOOTSTRAP = \`
import ast
import gc
import io
import json
import math
import sys
import traceback

try:
    import numpy as np
except Exception:
    np = None

try:
    import sympy as sp
except Exception:
    sp = None

RAM_TRUNCATE_NOTICE = '\\n[output truncated for RAM safety]'

def _tomorrow_truncate(text, limit=${DEFAULT_PYODIDE_RAM_POLICY.maxRawStdoutChars}):
    if not text:
        return ''
    lim = max(64, int(limit or ${DEFAULT_PYODIDE_RAM_POLICY.maxRawStdoutChars}))
    if len(text) <= lim:
        return text
    keep = max(16, lim - len(RAM_TRUNCATE_NOTICE))
    return text[:keep] + RAM_TRUNCATE_NOTICE

def _tomorrow_to_float(val):
    if val is None or isinstance(val, bool):
        return None
    try:
        if isinstance(val, (int, float)):
            f = float(val)
            return f if math.isfinite(f) else None
        if np is not None and isinstance(val, np.generic):
            f = float(val)
            return f if math.isfinite(f) else None
        if sp is not None and isinstance(val, sp.Basic):
            if getattr(val, 'free_symbols', None):
                return None
            ev = val.evalf()
            if getattr(ev, 'is_real', None) is False:
                return None
            f = float(ev)
            return f if math.isfinite(f) else None
    except Exception:
        return None
    return None

def _tomorrow_to_latex(val):
    if sp is None or val is None:
        return None
    try:
        if isinstance(val, (sp.Basic, sp.MatrixBase)):
            return sp.latex(val)
        if isinstance(val, (list, tuple, set)) and len(val) > 0 and len(val) <= 20:
            if any(isinstance(item, (sp.Basic, sp.MatrixBase)) for item in val):
                return sp.latex(val)
        if isinstance(val, dict) and len(val) > 0 and len(val) <= 12:
            if any(isinstance(k, sp.Basic) or isinstance(v, sp.Basic) for k, v in val.items()):
                return sp.latex(val)
    except Exception:
        return None
    return None

def __tomorrow_soft_gc__():
    if sp is not None:
        try:
            sp.core.cache.clear_cache()
        except Exception:
            pass
    try:
        gc.collect()
    except Exception:
        pass
    return True

def __tomorrow_run_user_code__(code_str, capture_latex=True, max_raw_stdout=${DEFAULT_PYODIDE_RAM_POLICY.maxRawStdoutChars}, run_gc=False):
    stdout_buf = io.StringIO()
    stderr_buf = io.StringIO()
    old_out, old_err = sys.stdout, sys.stderr
    sys.stdout = stdout_buf
    sys.stderr = stderr_buf
    exec_ns = {'__name__': '__main__', 'math': math}
    if np is not None:
        exec_ns['np'] = np
        exec_ns['numpy'] = np
    if sp is not None:
        exec_ns['sp'] = sp
        exec_ns['sympy'] = sp
    result_val = None
    try:
        tree = ast.parse(code_str, mode='exec')
        last_expr = None
        if tree.body and isinstance(tree.body[-1], ast.Expr):
            last_expr = ast.Expression(body=tree.body.pop().value)
        if tree.body:
            exec(compile(tree, '<tomorrow_stem>', 'exec'), exec_ns, exec_ns)
        if last_expr is not None:
            result_val = eval(compile(last_expr, '<tomorrow_stem>', 'eval'), exec_ns, exec_ns)
        elif '__tomorrow_result__' in exec_ns:
            result_val = exec_ns['__tomorrow_result__']
        elif '_res' in exec_ns:
            result_val = exec_ns['_res']
        elif 'result' in exec_ns:
            result_val = exec_ns['result']

        out_str = _tomorrow_truncate(stdout_buf.getvalue(), max_raw_stdout)
        err_str = _tomorrow_truncate(stderr_buf.getvalue(), max_raw_stdout)
        result_text = None
        if result_val is not None:
            result_text = _tomorrow_truncate(str(result_val), max_raw_stdout)
        elif out_str.strip():
            lines = [ln for ln in out_str.strip().splitlines() if ln.strip()]
            result_text = lines[-1] if lines else None

        latex_str = _tomorrow_to_latex(result_val) if capture_latex else None
        numeric_val = _tomorrow_to_float(result_val)

        return json.dumps({
            'ok': True,
            'stdout': out_str,
            'stderr': err_str,
            'resultText': result_text,
            'latex': latex_str,
            'numericValue': numeric_val,
        }, ensure_ascii=False)
    except Exception as exc:
        out_str = _tomorrow_truncate(stdout_buf.getvalue(), max_raw_stdout)
        tb = _tomorrow_truncate(traceback.format_exc(), max_raw_stdout)
        err_str = _tomorrow_truncate((stderr_buf.getvalue() + '\\n' + tb).strip(), max_raw_stdout)
        return json.dumps({
            'ok': False,
            'stdout': out_str,
            'stderr': err_str,
            'error': str(exc),
        }, ensure_ascii=False)
    finally:
        sys.stdout = old_out
        sys.stderr = old_err
        try:
            stdout_buf.close()
            stderr_buf.close()
        except Exception:
            pass
        result_val = None
        try:
            exec_ns.clear()
        except Exception:
            pass
        if run_gc:
            __tomorrow_soft_gc__()
\`;

async function initRuntime(packages) {
  const reqPkgs = Array.isArray(packages) && packages.length > 0 ? packages : ['sympy', 'numpy'];
  if (!pyodide) {
    self.postMessage({ type: 'state', state: 'LOADING_RUNTIME' });
    let activeIndexUrl = PRIMARY_INDEX_URL;
    try {
      importScripts(PRIMARY_INDEX_URL + 'pyodide.js');
    } catch (primaryErr) {
      if (FALLBACK_INDEX_URL && FALLBACK_INDEX_URL !== PRIMARY_INDEX_URL) {
        activeIndexUrl = FALLBACK_INDEX_URL;
        importScripts(FALLBACK_INDEX_URL + 'pyodide.js');
      } else {
        throw primaryErr;
      }
    }
    pyodide = await loadPyodide({ indexURL: activeIndexUrl });
  }

  const missing = reqPkgs.filter((p) => !loadedPackages.includes(p));
  if (missing.length > 0) {
    self.postMessage({ type: 'state', state: 'LOADING_PACKAGES', loadedPackages: loadedPackages.slice() });
    await pyodide.loadPackage(missing);
    for (const p of missing) {
      if (!loadedPackages.includes(p)) loadedPackages.push(p);
    }
    await pyodide.runPythonAsync(PYTHON_BOOTSTRAP);
  } else if (loadedPackages.length === 0) {
    await pyodide.runPythonAsync(PYTHON_BOOTSTRAP);
  }

  self.postMessage({
    type: 'state',
    state: 'READY',
    loadedPackages: loadedPackages.slice(),
    wasmHeapBytes: readWasmHeapBytes(),
  });
  return loadedPackages.slice();
}

self.onmessage = async (event) => {
  const msg = event.data || {};
  const id = msg.id;

  if (msg.type === 'init') {
    try {
      const pkgs = await initRuntime(msg.packages);
      self.postMessage({
        type: 'init_done',
        id,
        ok: true,
        loadedPackages: pkgs,
        wasmHeapBytes: readWasmHeapBytes(),
      });
    } catch (err) {
      self.postMessage({
        type: 'init_done',
        id,
        ok: false,
        error: err && err.message ? err.message : String(err),
      });
    }
    return;
  }

  if (msg.type === 'soft_gc') {
    try {
      if (pyodide) {
        await pyodide.runPythonAsync('__tomorrow_soft_gc__()');
      }
      self.postMessage({
        type: 'gc_done',
        id,
        ok: true,
        wasmHeapBytes: readWasmHeapBytes(),
      });
    } catch (err) {
      self.postMessage({
        type: 'gc_done',
        id,
        ok: false,
        wasmHeapBytes: readWasmHeapBytes(),
        error: err && err.message ? err.message : String(err),
      });
    }
    return;
  }

  if (msg.type === 'exec') {
    const start = Date.now();
    try {
      const pkgs = await initRuntime(msg.packages);
      const maxStdout = typeof msg.maxRawStdoutChars === 'number' && msg.maxRawStdoutChars > 0
        ? Math.floor(msg.maxRawStdoutChars)
        : DEFAULT_MAX_RAW_STDOUT;
      pyodide.globals.set('__tmr_code__', String(msg.code || ''));
      pyodide.globals.set('__tmr_capture_latex__', Boolean(msg.captureLatex !== false));
      pyodide.globals.set('__tmr_max_stdout__', maxStdout);
      pyodide.globals.set('__tmr_run_gc__', Boolean(msg.runGc));
      let rawJson = '{}';
      try {
        rawJson = await pyodide.runPythonAsync(
          '__tomorrow_run_user_code__(__tmr_code__, __tmr_capture_latex__, __tmr_max_stdout__, __tmr_run_gc__)'
        );
      } finally {
        try {
          pyodide.globals.delete('__tmr_code__');
          pyodide.globals.delete('__tmr_capture_latex__');
          pyodide.globals.delete('__tmr_max_stdout__');
          pyodide.globals.delete('__tmr_run_gc__');
        } catch (cleanupErr) {}
      }
      const parsed = JSON.parse(String(rawJson || '{}'));
      self.postMessage({
        type: 'exec_done',
        id,
        result: {
          ok: Boolean(parsed.ok),
          stdout: parsed.stdout || '',
          stderr: parsed.stderr || '',
          resultText: parsed.resultText || undefined,
          latex: parsed.latex || undefined,
          numericValue: typeof parsed.numericValue === 'number' && Number.isFinite(parsed.numericValue) ? parsed.numericValue : undefined,
          packagesUsed: pkgs,
          executionMs: Date.now() - start,
          error: parsed.error || undefined,
          wasmHeapBytes: readWasmHeapBytes(),
        },
      });
    } catch (err) {
      self.postMessage({
        type: 'exec_done',
        id,
        result: {
          ok: false,
          stdout: '',
          stderr: '',
          packagesUsed: loadedPackages.slice(),
          executionMs: Date.now() - start,
          error: err && err.message ? err.message : String(err),
          wasmHeapBytes: readWasmHeapBytes(),
        },
      });
    }
  }
};
`;
}

/**
 * Default Web/WKWebView adapter using strictly 1 singleton Blob Web Worker so Pyodide
 * never freezes UI and never duplicates WASM heaps across 4 Split Screen panes.
 */
class BrowserWorkerPyodideAdapter implements PyodideExecutorAdapter {
  private worker: Worker | null = null;
  private workerBlobUrl: string | null = null;
  private reqCounter = 0;
  private lastHeapBytes = 0;
  private stateCallback: ((state: PyodideRuntimeState, loadedPackages?: string[]) => void) | null = null;
  private pending = new Map<
    number,
    { resolve: (val: unknown) => void; reject: (err: Error) => void }
  >();

  private ensureWorker(hooks?: PyodideAdapterInitHooks): Worker {
    if (hooks?.onStateChange) {
      this.stateCallback = hooks.onStateChange;
    }
    if (this.worker) return this.worker;

    if (
      typeof Worker === 'undefined' ||
      typeof Blob === 'undefined' ||
      typeof URL === 'undefined' ||
      typeof URL.createObjectURL !== 'function'
    ) {
      throw new Error('Môi trường hiện tại không hỗ trợ Web Worker cho Pyodide WASM.');
    }

    const primaryUrl = resolvePyodideIndexUrl();
    const source = buildWorkerScriptSource(primaryUrl, DEFAULT_PYODIDE_INDEX_URL);
    const blob = new Blob([source], { type: 'application/javascript' });
    const blobUrl = URL.createObjectURL(blob);
    const worker = new Worker(blobUrl);

    worker.onmessage = (event: MessageEvent) => {
      const data = event.data || {};
      if (typeof data.wasmHeapBytes === 'number' && data.wasmHeapBytes > 0) {
        this.lastHeapBytes = data.wasmHeapBytes;
      }
      if (data.type === 'state') {
        this.stateCallback?.(data.state as PyodideRuntimeState, data.loadedPackages);
        return;
      }
      const entry = this.pending.get(data.id);
      if (!entry) return;
      this.pending.delete(data.id);
      if (data.type === 'init_done') {
        if (data.ok) {
          entry.resolve(Array.isArray(data.loadedPackages) ? data.loadedPackages : []);
        } else {
          entry.reject(new Error(data.error || 'Không thể khởi tạo Pyodide WASM.'));
        }
      } else if (data.type === 'gc_done') {
        entry.resolve({
          wasmHeapBytes: typeof data.wasmHeapBytes === 'number' ? data.wasmHeapBytes : this.lastHeapBytes,
        });
      } else if (data.type === 'exec_done') {
        if (data.result && typeof data.result.wasmHeapBytes === 'number' && data.result.wasmHeapBytes > 0) {
          this.lastHeapBytes = data.result.wasmHeapBytes;
        }
        entry.resolve(data.result);
      }
    };

    worker.onerror = (event: ErrorEvent) => {
      const err = new Error(event?.message || 'Lỗi Web Worker Pyodide WASM.');
      for (const [, p] of this.pending.entries()) {
        p.reject(err);
      }
      this.pending.clear();
    };

    this.worker = worker;
    this.workerBlobUrl = blobUrl;
    return worker;
  }

  async init(
    packages: Array<PyodideSupportedPackage>,
    hooks: PyodideAdapterInitHooks
  ): Promise<string[]> {
    const worker = this.ensureWorker(hooks);
    const id = ++this.reqCounter;
    return new Promise<string[]>((resolve, reject) => {
      this.pending.set(id, {
        resolve: (val) => resolve(Array.isArray(val) ? (val as string[]) : []),
        reject,
      });
      worker.postMessage({ type: 'init', id, packages });
    });
  }

  async execute(
    code: string,
    params: PyodideAdapterExecParams
  ): Promise<PyodideExecResult> {
    const worker = this.ensureWorker();
    const id = ++this.reqCounter;
    return new Promise<PyodideExecResult>((resolve, reject) => {
      this.pending.set(id, {
        resolve: (val) => resolve(val as PyodideExecResult),
        reject,
      });
      worker.postMessage({
        type: 'exec',
        id,
        code,
        packages: params.packages,
        captureLatex: params.captureLatex,
        maxRawStdoutChars: params.maxRawStdoutChars ?? DEFAULT_PYODIDE_RAM_POLICY.maxRawStdoutChars,
        runGc: Boolean(params.runGc),
      });
    });
  }

  async softGc(): Promise<PyodideSoftGcResult> {
    if (!this.worker) return { wasmHeapBytes: 0 };
    const worker = this.worker;
    const id = ++this.reqCounter;
    return new Promise<PyodideSoftGcResult>((resolve) => {
      this.pending.set(id, {
        resolve: (val) => resolve((val as PyodideSoftGcResult) || { wasmHeapBytes: this.lastHeapBytes }),
        reject: () => resolve({ wasmHeapBytes: this.lastHeapBytes }),
      });
      worker.postMessage({ type: 'soft_gc', id });
    });
  }

  getEstimatedHeapMb(): number {
    if (!this.worker) return 0;
    return this.lastHeapBytes > 0 ? roundMb(this.lastHeapBytes / (1024 * 1024)) : 0;
  }

  terminate(): void {
    for (const [, p] of this.pending.entries()) {
      p.reject(new Error('Pyodide Worker đã được giải phóng.'));
    }
    this.pending.clear();
    this.lastHeapBytes = 0;

    if (this.worker) {
      try {
        this.worker.terminate();
      } catch {
        // Ignore termination errors
      }
      this.worker = null;
    }

    if (this.workerBlobUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      try {
        URL.revokeObjectURL(this.workerBlobUrl);
      } catch {
        // Ignore revoke errors
      }
      this.workerBlobUrl = null;
    }
  }
}

type StatusListener = (status: PyodideRuntimeStatus) => void;

let activeAdapter: PyodideExecutorAdapter = new BrowserWorkerPyodideAdapter();
let singleFlightInitPromise: Promise<string[]> | null = null;
let executionQueue: Promise<unknown> = Promise.resolve();
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let isTabHidden = false;
let visibilityHookAttached = false;
const statusListeners = new Set<StatusListener>();

const ramPolicy: PyodideRamPolicy = { ...DEFAULT_PYODIDE_RAM_POLICY };

const runtimeStatus: PyodideRuntimeStatus = {
  state: 'IDLE',
  pyodideVersion: PYODIDE_VERSION,
  loadedPackages: [],
  totalExecutions: 0,
  lastExecutionMs: null,
  lastUsedAt: null,
  idleTimeoutMs: DEFAULT_PYODIDE_RAM_POLICY.idleTtlMs,
  lastError: undefined,
};

const memoryTelemetry: {
  inFlightCount: number;
  queuedCount: number;
  totalRuns: number;
  runsSinceRecycle: number;
  gcCount: number;
  recycleCount: number;
  idleReclaimCount: number;
  estimatedHeapMb: number;
  peakHeapMb: number;
  lastExecutionMs: number;
  lastRunAt: number | null;
  lastGcAt: number | null;
  nextIdleReclaimAt: number | null;
  lastReclaimReason?: PyodideReclaimReason;
} = {
  inFlightCount: 0,
  queuedCount: 0,
  totalRuns: 0,
  runsSinceRecycle: 0,
  gcCount: 0,
  recycleCount: 0,
  idleReclaimCount: 0,
  estimatedHeapMb: 0,
  peakHeapMb: 0,
  lastExecutionMs: 0,
  lastRunAt: null,
  lastGcAt: null,
  nextIdleReclaimAt: null,
  lastReclaimReason: undefined,
};

function mapTelemetryState(state: PyodideRuntimeState): PyodideTelemetryState {
  if (state === 'BUSY') return 'READY';
  return state;
}

function estimateHeuristicHeapMb(packages: string[], runsSinceRecycle: number): number {
  if (runtimeStatus.state === 'IDLE') return 0;
  const baseMb = 36;
  const pkgMb = packages.reduce((acc, p) => acc + (p === 'sympy' ? 28 : p === 'numpy' ? 22 : 12), 0);
  const runDelta = runsSinceRecycle * 1.4;
  return roundMb(baseMb + pkgMb + runDelta);
}

function updateEstimatedHeapMb(raw?: { wasmHeapBytes?: number; estimatedHeapMb?: number }): void {
  if (runtimeStatus.state === 'IDLE') {
    memoryTelemetry.estimatedHeapMb = 0;
    return;
  }
  let nextMb = 0;
  if (raw && typeof raw.estimatedHeapMb === 'number' && Number.isFinite(raw.estimatedHeapMb) && raw.estimatedHeapMb >= 0) {
    nextMb = roundMb(raw.estimatedHeapMb);
  } else if (raw && typeof raw.wasmHeapBytes === 'number' && raw.wasmHeapBytes > 0) {
    nextMb = roundMb(raw.wasmHeapBytes / (1024 * 1024));
  } else if (typeof activeAdapter.getEstimatedHeapMb === 'function') {
    const adapterMb = activeAdapter.getEstimatedHeapMb();
    nextMb =
      typeof adapterMb === 'number' && Number.isFinite(adapterMb) && adapterMb > 0
        ? roundMb(adapterMb)
        : estimateHeuristicHeapMb(runtimeStatus.loadedPackages, memoryTelemetry.runsSinceRecycle);
  } else {
    nextMb = estimateHeuristicHeapMb(runtimeStatus.loadedPackages, memoryTelemetry.runsSinceRecycle);
  }

  memoryTelemetry.estimatedHeapMb = nextMb;
  if (nextMb > memoryTelemetry.peakHeapMb) {
    memoryTelemetry.peakHeapMb = nextMb;
  }
}

function emitStatus(): void {
  const snapshot = getPyodideStatus();
  statusListeners.forEach((cb) => {
    try {
      cb(snapshot);
    } catch {
      // Isolate listener errors
    }
  });
}

function setState(nextState: PyodideRuntimeState, patch?: Partial<PyodideRuntimeStatus>): void {
  runtimeStatus.state = nextState;
  if (patch) {
    if (patch.loadedPackages !== undefined) {
      runtimeStatus.loadedPackages = [...patch.loadedPackages];
    }
    if (patch.lastError !== undefined) {
      runtimeStatus.lastError = patch.lastError;
    }
    if (patch.totalExecutions !== undefined) {
      runtimeStatus.totalExecutions = patch.totalExecutions;
    }
    if (patch.lastExecutionMs !== undefined) {
      runtimeStatus.lastExecutionMs = patch.lastExecutionMs;
    }
    if (patch.lastUsedAt !== undefined) {
      runtimeStatus.lastUsedAt = patch.lastUsedAt;
    }
  }
  if (nextState === 'IDLE') {
    memoryTelemetry.estimatedHeapMb = 0;
  }
  emitStatus();
}

function clearIdleTimer(): void {
  if (idleTimer !== null) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  memoryTelemetry.nextIdleReclaimAt = null;
}

function scheduleIdleReclamation(overrideHidden?: boolean): void {
  clearIdleTimer();
  if (runtimeStatus.state === 'IDLE') return;
  if (memoryTelemetry.inFlightCount > 0 || memoryTelemetry.queuedCount > 0) return;

  const hidden = overrideHidden !== undefined ? overrideHidden : isTabHidden;
  const rawDelay = hidden ? ramPolicy.hiddenTabTtlMs : ramPolicy.idleTtlMs;
  const delay = Math.max(10, Math.floor(rawDelay));
  const reason: PyodideReclaimReason = hidden ? 'hidden_tab' : 'idle_ttl';

  memoryTelemetry.nextIdleReclaimAt = Date.now() + delay;
  idleTimer = setTimeout(() => {
    idleTimer = null;
    memoryTelemetry.nextIdleReclaimAt = null;
    if (
      memoryTelemetry.inFlightCount === 0 &&
      memoryTelemetry.queuedCount === 0 &&
      (runtimeStatus.state === 'READY' || runtimeStatus.state === 'ERROR')
    ) {
      memoryTelemetry.idleReclaimCount += 1;
      terminateRuntimeInternal(reason);
    }
  }, delay);

  // Avoid keeping Node.js test processes alive because of the idle timer
  if (idleTimer && typeof (idleTimer as { unref?: () => void }).unref === 'function') {
    (idleTimer as { unref: () => void }).unref();
  }
}

function attachBrowserVisibilityHookOnce(): void {
  if (visibilityHookAttached) return;
  if (
    typeof document === 'undefined' ||
    typeof document.addEventListener !== 'function'
  ) {
    return;
  }
  visibilityHookAttached = true;
  try {
    isTabHidden = document.visibilityState === 'hidden';
    document.addEventListener('visibilitychange', () => {
      handlePyodideVisibilityChange(document.visibilityState === 'hidden');
    });
  } catch {
    // Ignore restricted DOM environments
  }
}

/**
 * Browser visibility handler (also callable directly in Node tests for deterministic hidden_tab verification).
 * When hidden and Worker is READY without active work, shortens idle timer to hiddenTabTtlMs (default 2 min).
 */
export function handlePyodideVisibilityChange(hidden: boolean): void {
  isTabHidden = Boolean(hidden);
  if (
    runtimeStatus.state === 'READY' &&
    memoryTelemetry.inFlightCount === 0 &&
    memoryTelemetry.queuedCount === 0
  ) {
    scheduleIdleReclamation(isTabHidden);
    emitStatus();
  }
}

function terminateRuntimeInternal(reason: PyodideReclaimReason): void {
  clearIdleTimer();
  singleFlightInitPromise = null;
  try {
    activeAdapter.terminate();
  } catch {
    // Ignore adapter termination issues
  }
  memoryTelemetry.runsSinceRecycle = 0;
  memoryTelemetry.estimatedHeapMb = 0;
  memoryTelemetry.lastReclaimReason = reason;
  setState('IDLE', {
    loadedPackages: [],
    lastError: undefined,
  });
}

/**
 * Returns an immutable copy of the active Pyodide RAM management policy.
 */
export function getPyodideRamPolicy(): PyodideRamPolicy {
  return { ...ramPolicy };
}

/**
 * Updates Pyodide RAM policy fields with safe bounds and refreshes active idle timer if READY.
 */
export function setPyodideRamPolicy(partial: Partial<PyodideRamPolicy>): PyodideRamPolicy {
  if (partial && typeof partial === 'object') {
    if (typeof partial.idleTtlMs === 'number' && Number.isFinite(partial.idleTtlMs) && partial.idleTtlMs >= 10) {
      ramPolicy.idleTtlMs = Math.floor(partial.idleTtlMs);
      runtimeStatus.idleTimeoutMs = ramPolicy.idleTtlMs;
    }
    if (
      typeof partial.hiddenTabTtlMs === 'number' &&
      Number.isFinite(partial.hiddenTabTtlMs) &&
      partial.hiddenTabTtlMs >= 10
    ) {
      ramPolicy.hiddenTabTtlMs = Math.floor(partial.hiddenTabTtlMs);
    }
    if (
      typeof partial.maxRunsBeforeRecycle === 'number' &&
      Number.isFinite(partial.maxRunsBeforeRecycle) &&
      partial.maxRunsBeforeRecycle >= 1
    ) {
      ramPolicy.maxRunsBeforeRecycle = Math.floor(partial.maxRunsBeforeRecycle);
    }
    if (
      typeof partial.softHeapLimitMb === 'number' &&
      Number.isFinite(partial.softHeapLimitMb) &&
      partial.softHeapLimitMb >= 32
    ) {
      ramPolicy.softHeapLimitMb = Math.floor(partial.softHeapLimitMb);
    }
    if (
      typeof partial.gcEveryNRuns === 'number' &&
      Number.isFinite(partial.gcEveryNRuns) &&
      partial.gcEveryNRuns >= 1
    ) {
      ramPolicy.gcEveryNRuns = Math.floor(partial.gcEveryNRuns);
    }
    if (
      typeof partial.maxRawStdoutChars === 'number' &&
      Number.isFinite(partial.maxRawStdoutChars) &&
      partial.maxRawStdoutChars >= 64
    ) {
      ramPolicy.maxRawStdoutChars = Math.floor(partial.maxRawStdoutChars);
    }
  }

  if (runtimeStatus.state === 'READY' && memoryTelemetry.inFlightCount === 0) {
    scheduleIdleReclamation();
  }
  emitStatus();
  return getPyodideRamPolicy();
}

/**
 * Returns an immutable telemetry snapshot of Pyodide WASM memory & queue lifecycle.
 */
export function getPyodideMemoryTelemetry(): PyodideMemoryTelemetry {
  return {
    state: mapTelemetryState(runtimeStatus.state),
    activePackages: [...runtimeStatus.loadedPackages],
    inFlightCount: memoryTelemetry.inFlightCount,
    queuedCount: memoryTelemetry.queuedCount,
    totalRuns: memoryTelemetry.totalRuns,
    runsSinceRecycle: memoryTelemetry.runsSinceRecycle,
    gcCount: memoryTelemetry.gcCount,
    recycleCount: memoryTelemetry.recycleCount,
    idleReclaimCount: memoryTelemetry.idleReclaimCount,
    estimatedHeapMb: runtimeStatus.state === 'IDLE' ? 0 : memoryTelemetry.estimatedHeapMb,
    peakHeapMb: memoryTelemetry.peakHeapMb,
    lastExecutionMs: memoryTelemetry.lastExecutionMs,
    lastRunAt: memoryTelemetry.lastRunAt,
    lastGcAt: memoryTelemetry.lastGcAt,
    nextIdleReclaimAt: memoryTelemetry.nextIdleReclaimAt,
    lastReclaimReason: memoryTelemetry.lastReclaimReason,
  };
}

/**
 * Reclaims Pyodide memory either via soft GC (SymPy cache clear + gc.collect())
 * or hard terminate (destroys Blob Worker -> 0 MB RAM IDLE).
 */
export async function reclaimPyodideMemory(
  mode: 'soft_gc' | 'hard_terminate',
  reason: PyodideReclaimReason = 'manual'
): Promise<PyodideMemoryTelemetry> {
  if (mode === 'hard_terminate') {
    if (reason === 'idle_ttl' || reason === 'hidden_tab') {
      memoryTelemetry.idleReclaimCount += 1;
    } else if (reason === 'heap_limit' || reason === 'run_limit') {
      memoryTelemetry.recycleCount += 1;
    }
    terminateRuntimeInternal(reason);
    return getPyodideMemoryTelemetry();
  }

  // soft_gc
  if (runtimeStatus.state === 'IDLE') {
    return getPyodideMemoryTelemetry();
  }

  try {
    const gcRes = await activeAdapter.softGc?.();
    memoryTelemetry.gcCount += 1;
    memoryTelemetry.lastGcAt = Date.now();
    if (gcRes && (typeof gcRes.wasmHeapBytes === 'number' || typeof gcRes.estimatedHeapMb === 'number')) {
      updateEstimatedHeapMb(gcRes);
    } else if (memoryTelemetry.estimatedHeapMb > 0) {
      // Gentle reduction heuristic when adapter has no raw WASM heap probe
      memoryTelemetry.estimatedHeapMb = roundMb(Math.max(32, memoryTelemetry.estimatedHeapMb * 0.92));
    }
  } catch {
    // Soft GC must never crash callers
  }
  emitStatus();
  return getPyodideMemoryTelemetry();
}

/**
 * Returns an immutable snapshot of the current Pyodide runtime status (backward-compatible API).
 */
export function getPyodideStatus(): PyodideRuntimeStatus {
  return {
    ...runtimeStatus,
    loadedPackages: [...runtimeStatus.loadedPackages],
  };
}

/**
 * Subscribe to real-time runtime status changes (IDLE -> LOADING_RUNTIME -> LOADING_PACKAGES -> READY -> BUSY).
 */
export function subscribePyodideStatus(listener: StatusListener): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

/**
 * Inject a custom adapter (used by offline unit tests in train_simulator.js).
 * Pass null to restore the default BrowserWorkerPyodideAdapter.
 */
export function setPyodideExecutorAdapter(adapter: PyodideExecutorAdapter | null): void {
  terminateRuntimeInternal('manual');
  activeAdapter = adapter || new BrowserWorkerPyodideAdapter();
}

/**
 * Resets runtime counters, RAM policy defaults, and terminates worker (useful for test isolation).
 */
export function resetPyodideRuntimeState(idleTimeoutMs: number = DEFAULT_PYODIDE_RAM_POLICY.idleTtlMs): void {
  clearIdleTimer();
  singleFlightInitPromise = null;
  try {
    activeAdapter.terminate();
  } catch {
    // Ignore adapter termination issues
  }

  Object.assign(ramPolicy, DEFAULT_PYODIDE_RAM_POLICY, {
    idleTtlMs: Math.max(10, Math.floor(idleTimeoutMs)),
  });
  isTabHidden = false;

  runtimeStatus.state = 'IDLE';
  runtimeStatus.loadedPackages = [];
  runtimeStatus.totalExecutions = 0;
  runtimeStatus.lastExecutionMs = null;
  runtimeStatus.lastUsedAt = null;
  runtimeStatus.lastError = undefined;
  runtimeStatus.idleTimeoutMs = ramPolicy.idleTtlMs;

  memoryTelemetry.inFlightCount = 0;
  memoryTelemetry.queuedCount = 0;
  memoryTelemetry.totalRuns = 0;
  memoryTelemetry.runsSinceRecycle = 0;
  memoryTelemetry.gcCount = 0;
  memoryTelemetry.recycleCount = 0;
  memoryTelemetry.idleReclaimCount = 0;
  memoryTelemetry.estimatedHeapMb = 0;
  memoryTelemetry.peakHeapMb = 0;
  memoryTelemetry.lastExecutionMs = 0;
  memoryTelemetry.lastRunAt = null;
  memoryTelemetry.lastGcAt = null;
  memoryTelemetry.nextIdleReclaimAt = null;
  memoryTelemetry.lastReclaimReason = undefined;

  emitStatus();
}

/**
 * Terminates the active Web Worker and reclaims 100% of WASM memory back to IDLE (0 MB RAM).
 */
export function terminateRuntime(): void {
  terminateRuntimeInternal('manual');
}

/**
 * Single-Worker Serial Queue: guarantees overlapping requests (e.g., from 4 Split Screen panes)
 * execute strictly sequentially on the single WASM Worker, with early cancellation via AbortSignal.
 */
export function enqueueExecution<T>(
  task: () => Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  if (signal?.aborted) {
    return Promise.reject(new Error('Yêu cầu thực thi Pyodide đã bị hủy (AbortSignal).'));
  }

  memoryTelemetry.queuedCount += 1;
  clearIdleTimer();

  const runWrapped = async (): Promise<T> => {
    memoryTelemetry.queuedCount = Math.max(0, memoryTelemetry.queuedCount - 1);
    if (signal?.aborted) {
      throw new Error('Yêu cầu thực thi Pyodide đã bị hủy khi đang chờ hàng đợi.');
    }
    memoryTelemetry.inFlightCount += 1;
    try {
      return await task();
    } finally {
      memoryTelemetry.inFlightCount = Math.max(0, memoryTelemetry.inFlightCount - 1);
    }
  };

  const queued = executionQueue.then(runWrapped, runWrapped);
  executionQueue = queued.then(
    () => undefined,
    () => undefined
  );
  return queued;
}

/**
 * Single-flight lazy initializer. Concurrent calls (e.g., from 4 Split Screen tabs) share the same Promise
 * and strictly instantiate only 1 Blob Web Worker.
 */
export async function ensurePyodideReady(
  requestedPackages?: Array<PyodideSupportedPackage>
): Promise<string[]> {
  attachBrowserVisibilityHookOnce();
  const packages = normalizePackages(requestedPackages);

  const alreadyLoaded =
    (runtimeStatus.state === 'READY' || runtimeStatus.state === 'BUSY') &&
    packages.every((p) => runtimeStatus.loadedPackages.includes(p));
  if (alreadyLoaded) {
    return [...runtimeStatus.loadedPackages];
  }

  if (singleFlightInitPromise) {
    return singleFlightInitPromise;
  }

  const initTask = (async () => {
    clearIdleTimer();
    setState('LOADING_RUNTIME', { lastError: undefined });
    try {
      const loaded = await activeAdapter.init(packages, {
        onStateChange: (nextState, pkgs) => {
          setState(nextState, pkgs ? { loadedPackages: pkgs } : undefined);
        },
      });
      const finalPkgs = loaded.length > 0 ? loaded : packages;
      setState('READY', {
        loadedPackages: finalPkgs,
        lastUsedAt: Date.now(),
        lastError: undefined,
      });
      updateEstimatedHeapMb();
      scheduleIdleReclamation();
      return finalPkgs;
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Không thể nạp Pyodide WASM (kiểm tra kết nối mạng).';
      setState('ERROR', { lastError: message });
      scheduleIdleReclamation();
      throw err;
    } finally {
      singleFlightInitPromise = null;
    }
  })();

  singleFlightInitPromise = initTask;
  return initTask;
}

/**
 * Executes Python code sequentially inside the single sandboxed Pyodide WASM worker with
 * isolated namespace cleanup, SymPy/GC hygiene, hard timeout watchdog, and between-run RAM recycling.
 */
export async function executePythonInPyodide(
  code: string,
  options: PyodideExecOptions = {}
): Promise<PyodideExecResult> {
  attachBrowserVisibilityHookOnce();
  const packages = normalizePackages(options.packages);
  const timeoutMs = clampTimeoutMs(options.timeoutMs);
  const captureLatex = options.captureLatex !== false;
  const signal = options.signal;

  if (signal?.aborted) {
    return {
      ok: false,
      stdout: '',
      stderr: '',
      packagesUsed: [],
      executionMs: 0,
      aborted: true,
      error: 'Yêu cầu thực thi Pyodide đã bị hủy.',
    };
  }

  // 1. Static Sandbox Guard (runs before initializing WASM -> 0 MB RAM wasted on unsafe input)
  const validation = validatePythonCode(code);
  if (!validation.safe) {
    return {
      ok: false,
      stdout: '',
      stderr: '',
      packagesUsed: [],
      executionMs: 0,
      blockedReason: validation.reason,
      error: validation.reason,
    };
  }

  // 2. Single-Worker Serial Execution Queue
  const runTask = async (): Promise<PyodideExecResult> => {
    const startMs = Date.now();
    if (signal?.aborted) {
      return {
        ok: false,
        stdout: '',
        stderr: '',
        packagesUsed: [],
        executionMs: 0,
        aborted: true,
        error: 'Yêu cầu thực thi Pyodide đã bị hủy.',
      };
    }

    try {
      await ensurePyodideReady(packages);
    } catch (initErr: unknown) {
      const message =
        initErr instanceof Error ? initErr.message : 'Không thể khởi tạo Pyodide WASM.';
      return {
        ok: false,
        stdout: '',
        stderr: '',
        packagesUsed: [],
        executionMs: Date.now() - startMs,
        error: message,
      };
    }

    clearIdleTimer();
    setState('BUSY');

    const willTriggerScheduledGc =
      (memoryTelemetry.runsSinceRecycle + 1) % ramPolicy.gcEveryNRuns === 0;

    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    let didTimeout = false;
    let didAbort = false;

    const timeoutPromise = new Promise<PyodideExecResult>((resolve) => {
      timeoutHandle = setTimeout(() => {
        didTimeout = true;
        terminateRuntimeInternal('timeout');
        const secs = Math.max(1, Math.round(timeoutMs / 1000));
        resolve({
          ok: false,
          stdout: '',
          stderr: '',
          packagesUsed: packages,
          executionMs: Date.now() - startMs,
          timedOut: true,
          error: `Quá thời gian thực thi (${secs}s) — Worker đã được ngắt an toàn để bảo vệ RAM/CPU.`,
        });
      }, timeoutMs);
      if (timeoutHandle && typeof (timeoutHandle as { unref?: () => void }).unref === 'function') {
        (timeoutHandle as { unref: () => void }).unref();
      }
    });

    const abortPromise = signal
      ? new Promise<PyodideExecResult>((resolve) => {
          const onAbort = () => {
            didAbort = true;
            resolve({
              ok: false,
              stdout: '',
              stderr: '',
              packagesUsed: packages,
              executionMs: Date.now() - startMs,
              aborted: true,
              error: 'Yêu cầu thực thi Pyodide đã bị hủy.',
            });
          };
          if (signal.aborted) {
            onAbort();
          } else {
            signal.addEventListener('abort', onAbort, { once: true });
          }
        })
      : null;

    const execPromise = activeAdapter
      .execute(code, {
        packages,
        timeoutMs,
        captureLatex,
        maxRawStdoutChars: ramPolicy.maxRawStdoutChars,
        runGc: willTriggerScheduledGc,
      })
      .then((res) => {
        if (didTimeout) {
          return {
            ok: false,
            stdout: '',
            stderr: '',
            packagesUsed: packages,
            executionMs: Date.now() - startMs,
            timedOut: true,
            error: `Quá thời gian thực thi (${Math.max(1, Math.round(timeoutMs / 1000))}s) — Worker đã được ngắt an toàn để bảo vệ RAM/CPU.`,
          };
        }
        return {
          ...res,
          stdout: truncateForRamSafety(res.stdout || '', ramPolicy.maxRawStdoutChars),
          stderr: truncateForRamSafety(res.stderr || '', ramPolicy.maxRawStdoutChars),
          packagesUsed:
            Array.isArray(res.packagesUsed) && res.packagesUsed.length > 0
              ? res.packagesUsed
              : packages,
          executionMs:
            typeof res.executionMs === 'number' && res.executionMs >= 0
              ? res.executionMs
              : Date.now() - startMs,
        };
      })
      .catch((execErr: unknown) => {
        if (didTimeout) {
          return {
            ok: false,
            stdout: '',
            stderr: '',
            packagesUsed: packages,
            executionMs: Date.now() - startMs,
            timedOut: true,
            error: `Quá thời gian thực thi (${Math.max(1, Math.round(timeoutMs / 1000))}s) — Worker đã được ngắt an toàn để bảo vệ RAM/CPU.`,
          };
        }
        return {
          ok: false,
          stdout: '',
          stderr: '',
          packagesUsed: packages,
          executionMs: Date.now() - startMs,
          error: execErr instanceof Error ? execErr.message : String(execErr),
        };
      });

    const racers: Array<Promise<PyodideExecResult>> = [execPromise, timeoutPromise];
    if (abortPromise) racers.push(abortPromise);

    const finalResult = await Promise.race(racers);
    if (timeoutHandle !== null) {
      clearTimeout(timeoutHandle);
      timeoutHandle = null;
    }

    if (!didTimeout && !didAbort) {
      const now = Date.now();
      memoryTelemetry.totalRuns += 1;
      memoryTelemetry.runsSinceRecycle += 1;
      memoryTelemetry.lastExecutionMs = finalResult.executionMs;
      memoryTelemetry.lastRunAt = now;

      setState('READY', {
        totalExecutions: runtimeStatus.totalExecutions + 1,
        lastExecutionMs: finalResult.executionMs,
        lastUsedAt: now,
        lastError: finalResult.ok ? undefined : finalResult.error,
      });

      updateEstimatedHeapMb({
        wasmHeapBytes: finalResult.wasmHeapBytes,
        estimatedHeapMb: finalResult.estimatedHeapMb,
      });

      // Scheduled Soft GC hygiene every gcEveryNRuns
      if (willTriggerScheduledGc) {
        if (
          !(activeAdapter instanceof BrowserWorkerPyodideAdapter) &&
          typeof activeAdapter.softGc === 'function'
        ) {
          try {
            const gcRes = await activeAdapter.softGc();
            if (gcRes && (typeof gcRes.wasmHeapBytes === 'number' || typeof gcRes.estimatedHeapMb === 'number')) {
              updateEstimatedHeapMb(gcRes);
            }
          } catch {
            // Isolate GC errors
          }
        }
        memoryTelemetry.gcCount += 1;
        memoryTelemetry.lastGcAt = Date.now();
      }

      // Between-Run Clean Worker Recycle (AFTER result is ready — never breaks current run)
      if (memoryTelemetry.estimatedHeapMb >= ramPolicy.softHeapLimitMb) {
        memoryTelemetry.recycleCount += 1;
        terminateRuntimeInternal('heap_limit');
      } else if (memoryTelemetry.runsSinceRecycle >= ramPolicy.maxRunsBeforeRecycle) {
        memoryTelemetry.recycleCount += 1;
        terminateRuntimeInternal('run_limit');
      } else {
        // Schedule auto-idle reclamation once inFlight reaches 0 (in enqueueExecution finally)
        emitStatus();
      }
    } else if (didAbort && runtimeStatus.state === 'BUSY') {
      setState('READY');
    }

    return finalResult;
  };

  try {
    const result = await enqueueExecution(runTask, signal);
    if (
      runtimeStatus.state === 'READY' &&
      memoryTelemetry.inFlightCount === 0 &&
      memoryTelemetry.queuedCount === 0
    ) {
      scheduleIdleReclamation();
    }
    return result;
  } catch (err: unknown) {
    return {
      ok: false,
      stdout: '',
      stderr: '',
      packagesUsed: [],
      executionMs: 0,
      aborted: Boolean(signal?.aborted),
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Quick self-test verifying SymPy symbolic solving + NumPy numerical computation inside WASM.
 */
export async function runPyodideSelfTest(): Promise<PyodideExecResult> {
  const selfTestCode = [
    'import sympy as sp',
    'import numpy as np',
    'x = sp.Symbol("x")',
    'roots = sp.solve(x**2 - 5*x + 6, x)',
    'det = round(float(np.linalg.det(np.array([[3, 1], [2, 4]]))), 4)',
    'print(f"SymPy roots={roots} | NumPy det={det}")',
    '__tomorrow_result__ = f"roots={roots}, det={det}"',
  ].join('\n');
  return executePythonInPyodide(selfTestCode, {
    packages: ['sympy', 'numpy'],
    timeoutMs: 12000,
    captureLatex: false,
  });
}
