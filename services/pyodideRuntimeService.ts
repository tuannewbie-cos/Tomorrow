// services/pyodideRuntimeService.ts — Tomorrow v4.27 (Day 31 — Phase 3 STEM Lab)
// Lazy-loaded Browser Blob Web Worker Pyodide WASM Runtime (SymPy + NumPy)
// Zero RAM & zero startup cost while IDLE; static sandbox guard, hard timeout watchdog & auto-idle RAM reclamation.

export type PyodideRuntimeState =
  | 'IDLE'              // Chưa nạp (0 MB RAM)
  | 'LOADING_RUNTIME'   // Đang nạp Pyodide WASM core từ CDN
  | 'LOADING_PACKAGES'  // Đang cài sẵn numpy + sympy
  | 'READY'             // Sẵn sàng thực thi
  | 'BUSY'              // Đang chạy script
  | 'ERROR';            // Lỗi mạng/offline hoặc crash đã cô lập

export type PyodideSupportedPackage = 'sympy' | 'numpy';

export interface PyodideExecOptions {
  packages?: Array<PyodideSupportedPackage>; // Mặc định ['sympy', 'numpy']
  timeoutMs?: number;                        // Mặc định 8000ms, tối đa 15000ms
  captureLatex?: boolean;                    // Cố gắng trích xuất sympy.latex(result)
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
  blockedReason?: string;    // Nếu bị Sandbox Guard chặn trước khi chạy
  error?: string;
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
}

/**
 * Adapter abstraction so Browser/WKWebView uses a Blob Web Worker while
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
  terminate(): void;
}

export const PYODIDE_VERSION = '0.26.4';
export const DEFAULT_PYODIDE_INDEX_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
export const DEFAULT_PYODIDE_PACKAGES: Array<PyodideSupportedPackage> = ['sympy', 'numpy'];
export const DEFAULT_EXEC_TIMEOUT_MS = 8000;
export const MAX_EXEC_TIMEOUT_MS = 15000;
export const MAX_PYTHON_CODE_CHARS = 8000;
export const MAX_OUTPUT_CHARS = 6000;
export const DEFAULT_IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 phút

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
  return Math.min(MAX_EXEC_TIMEOUT_MS, Math.max(100, Math.floor(timeoutMs)));
}

/**
 * Builds the self-contained Blob Web Worker script for Expo Web + macOS WKWebView.
 * Avoids `new Worker(new URL(...))` which breaks Metro bundler.
 */
function buildWorkerScriptSource(primaryIndexUrl: string, fallbackIndexUrl: string): string {
  const safePrimary = JSON.stringify(primaryIndexUrl);
  const safeFallback = JSON.stringify(fallbackIndexUrl);

  return `
let pyodide = null;
let loadedPackages = [];

const PRIMARY_INDEX_URL = ${safePrimary};
const FALLBACK_INDEX_URL = ${safeFallback};
const MAX_OUTPUT = ${MAX_OUTPUT_CHARS};

const PYTHON_BOOTSTRAP = \`
import ast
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

def _tomorrow_truncate(text, limit=${MAX_OUTPUT_CHARS}):
    if not text:
        return ''
    if len(text) <= limit:
        return text
    return text[:limit - 18] + '\\n...[output rút gọn]'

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

def __tomorrow_run_user_code__(code_str, capture_latex=True):
    stdout_buf = io.StringIO()
    stderr_buf = io.StringIO()
    old_out, old_err = sys.stdout, sys.stderr
    sys.stdout = stdout_buf
    sys.stderr = stderr_buf
    ns = {'__name__': '__main__', 'math': math}
    if np is not None:
        ns['np'] = np
        ns['numpy'] = np
    if sp is not None:
        ns['sp'] = sp
        ns['sympy'] = sp
    result_val = None
    try:
        tree = ast.parse(code_str, mode='exec')
        last_expr = None
        if tree.body and isinstance(tree.body[-1], ast.Expr):
            last_expr = ast.Expression(body=tree.body.pop().value)
        if tree.body:
            exec(compile(tree, '<tomorrow_stem>', 'exec'), ns, ns)
        if last_expr is not None:
            result_val = eval(compile(last_expr, '<tomorrow_stem>', 'eval'), ns, ns)
        elif '__tomorrow_result__' in ns:
            result_val = ns['__tomorrow_result__']
        elif '_res' in ns:
            result_val = ns['_res']
        elif 'result' in ns:
            result_val = ns['result']

        out_str = _tomorrow_truncate(stdout_buf.getvalue(), MAX_OUTPUT)
        err_str = _tomorrow_truncate(stderr_buf.getvalue(), MAX_OUTPUT)
        result_text = None
        if result_val is not None:
            result_text = _tomorrow_truncate(str(result_val), MAX_OUTPUT)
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
        out_str = _tomorrow_truncate(stdout_buf.getvalue(), MAX_OUTPUT)
        tb = _tomorrow_truncate(traceback.format_exc(), MAX_OUTPUT)
        err_str = _tomorrow_truncate((stderr_buf.getvalue() + '\\n' + tb).strip(), MAX_OUTPUT)
        return json.dumps({
            'ok': False,
            'stdout': out_str,
            'stderr': err_str,
            'error': str(exc),
        }, ensure_ascii=False)
    finally:
        sys.stdout = old_out
        sys.stderr = old_err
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

  self.postMessage({ type: 'state', state: 'READY', loadedPackages: loadedPackages.slice() });
  return loadedPackages.slice();
}

self.onmessage = async (event) => {
  const msg = event.data || {};
  const id = msg.id;

  if (msg.type === 'init') {
    try {
      const pkgs = await initRuntime(msg.packages);
      self.postMessage({ type: 'init_done', id, ok: true, loadedPackages: pkgs });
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

  if (msg.type === 'exec') {
    const start = Date.now();
    try {
      const pkgs = await initRuntime(msg.packages);
      pyodide.globals.set('__tmr_code__', String(msg.code || ''));
      pyodide.globals.set('__tmr_capture_latex__', Boolean(msg.captureLatex !== false));
      const rawJson = await pyodide.runPythonAsync('__tomorrow_run_user_code__(__tmr_code__, __tmr_capture_latex__)');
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
        },
      });
    }
  }
};
`;
}

/**
 * Default Web/WKWebView adapter using a Blob Web Worker so Pyodide never freezes UI.
 */
class BrowserWorkerPyodideAdapter implements PyodideExecutorAdapter {
  private worker: Worker | null = null;
  private workerBlobUrl: string | null = null;
  private reqCounter = 0;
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
      } else if (data.type === 'exec_done') {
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
      });
    });
  }

  terminate(): void {
    for (const [, p] of this.pending.entries()) {
      p.reject(new Error('Pyodide Worker đã được giải phóng.'));
    }
    this.pending.clear();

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
const statusListeners = new Set<StatusListener>();

const runtimeStatus: PyodideRuntimeStatus = {
  state: 'IDLE',
  pyodideVersion: PYODIDE_VERSION,
  loadedPackages: [],
  totalExecutions: 0,
  lastExecutionMs: null,
  lastUsedAt: null,
  idleTimeoutMs: DEFAULT_IDLE_TIMEOUT_MS,
  lastError: undefined,
};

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
  emitStatus();
}

function clearIdleTimer(): void {
  if (idleTimer !== null) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
}

function scheduleIdleReclamation(): void {
  clearIdleTimer();
  if (runtimeStatus.state === 'IDLE') return;
  const delay = Math.max(1000, runtimeStatus.idleTimeoutMs);
  idleTimer = setTimeout(() => {
    if (runtimeStatus.state === 'READY' || runtimeStatus.state === 'ERROR') {
      terminateRuntime();
    }
  }, delay);
  // Avoid keeping Node.js test processes alive because of the 15-minute idle timer
  if (idleTimer && typeof (idleTimer as { unref?: () => void }).unref === 'function') {
    (idleTimer as { unref: () => void }).unref();
  }
}

/**
 * Returns an immutable snapshot of the current Pyodide runtime status.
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
  terminateRuntime();
  activeAdapter = adapter || new BrowserWorkerPyodideAdapter();
}

/**
 * Resets runtime counters and terminates worker (useful for test isolation).
 */
export function resetPyodideRuntimeState(idleTimeoutMs: number = DEFAULT_IDLE_TIMEOUT_MS): void {
  terminateRuntime();
  runtimeStatus.totalExecutions = 0;
  runtimeStatus.lastExecutionMs = null;
  runtimeStatus.lastUsedAt = null;
  runtimeStatus.lastError = undefined;
  runtimeStatus.idleTimeoutMs = idleTimeoutMs;
  emitStatus();
}

/**
 * Terminates the active Web Worker and reclaims 100% of WASM memory back to IDLE (0 MB RAM).
 */
export function terminateRuntime(): void {
  clearIdleTimer();
  singleFlightInitPromise = null;
  try {
    activeAdapter.terminate();
  } catch {
    // Ignore adapter termination issues
  }
  setState('IDLE', {
    loadedPackages: [],
    lastError: undefined,
  });
}

/**
 * Single-flight lazy initializer. Concurrent calls (e.g., from Split Screen tabs) share the same Promise.
 */
export async function ensurePyodideReady(
  requestedPackages?: Array<PyodideSupportedPackage>
): Promise<string[]> {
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
 * Executes Python code sequentially inside the sandboxed Pyodide WASM worker with a hard timeout watchdog.
 */
export async function executePythonInPyodide(
  code: string,
  options: PyodideExecOptions = {}
): Promise<PyodideExecResult> {
  const packages = normalizePackages(options.packages);
  const timeoutMs = clampTimeoutMs(options.timeoutMs);
  const captureLatex = options.captureLatex !== false;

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

  // 2. Sequential Execution Queue
  const runTask = async (): Promise<PyodideExecResult> => {
    const startMs = Date.now();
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

    setState('BUSY');
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    let didTimeout = false;

    const timeoutPromise = new Promise<PyodideExecResult>((resolve) => {
      timeoutHandle = setTimeout(() => {
        didTimeout = true;
        terminateRuntime();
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

    const execPromise = activeAdapter
      .execute(code, { packages, timeoutMs, captureLatex })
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
          stdout: (res.stdout || '').slice(0, MAX_OUTPUT_CHARS),
          stderr: (res.stderr || '').slice(0, MAX_OUTPUT_CHARS),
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

    const finalResult = await Promise.race([execPromise, timeoutPromise]);
    if (timeoutHandle !== null) {
      clearTimeout(timeoutHandle);
      timeoutHandle = null;
    }

    if (!didTimeout) {
      setState('READY', {
        totalExecutions: runtimeStatus.totalExecutions + 1,
        lastExecutionMs: finalResult.executionMs,
        lastUsedAt: Date.now(),
        lastError: finalResult.ok ? undefined : finalResult.error,
      });
      scheduleIdleReclamation();
    }

    return finalResult;
  };

  const queued = executionQueue.then(runTask, runTask);
  executionQueue = queued.then(
    () => undefined,
    () => undefined
  );
  return queued;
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
