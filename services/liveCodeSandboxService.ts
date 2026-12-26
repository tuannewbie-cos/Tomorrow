// services/liveCodeSandboxService.ts — Tomorrow v4.36 (Day 40 — Phase 3 STEM Lab)
// Dual-Engine Live Code Sandbox:
// 1) Python -> Pyodide WASM Web Worker (reuses Day 31 pyodideRuntimeService, 0 MB RAM while IDLE)
// 2) JS / HTML / CSS / SVG -> Strict CSP + <iframe sandbox="allow-scripts"> (zero allow-same-origin)
// 100% local in Browser/WKWebView & Node-compatible (injectable adapter for offline tests).
// Output is strictly RAM-only (LRU <= 20 entries, NEVER written to AsyncStorage).

import {
  executePythonInPyodide,
  validatePythonCode,
  type PyodideExecResult,
} from './pyodideRuntimeService';
import { maskOutboundQuery } from './piiMaskerService';

export type SandboxLanguage = 'python' | 'javascript' | 'html' | 'css' | 'svg';

export interface SandboxLogEntry {
  level: 'log' | 'info' | 'warn' | 'error' | 'result';
  text: string;
  timestampMs: number;
}

export interface SandboxRunOptions {
  timeoutMs?: number;          // Default 5000ms for JS/Web (max 10000ms), 8000ms for Python (max 15000ms)
  css?: string;                // Optional CSS when running combined HTML + CSS + JS in Lab Modal
  js?: string;                 // Optional JS when running combined HTML + CSS + JS in Lab Modal
  captureLatex?: boolean;      // Forwarded to Pyodide when running Python
  themeMode?: 'light' | 'dark';
  skipCache?: boolean;         // Force fresh execution (used by Re-run button)
}

export interface SandboxExecutionResult {
  ok: boolean;
  runId: string;
  language: SandboxLanguage;
  engine: 'PYODIDE_WASM' | 'SANDBOX_IFRAME';
  logs: SandboxLogEntry[];
  stdout: string;
  stderr: string;
  returnValue?: string;
  latex?: string;
  hasVisualPreview?: boolean;
  srcDoc?: string;             // RAM-only HTML document for Visual Preview, NEVER persist to AsyncStorage
  executionMs: number;
  timedOut?: boolean;
  blockedReason?: string;
  error?: string;
}

export interface SandboxValidationResult {
  safe: boolean;
  reason?: string;
}

export interface SandboxAdapterPythonParams {
  runId: string;
  timeoutMs: number;
  captureLatex: boolean;
}

export interface SandboxAdapterIframeParams {
  runId: string;
  timeoutMs: number;
  css?: string;
  js?: string;
  themeMode: 'light' | 'dark';
}

export interface LiveCodeSandboxAdapter {
  runPython(code: string, params: SandboxAdapterPythonParams): Promise<SandboxExecutionResult>;
  runIframe(
    language: Exclude<SandboxLanguage, 'python'>,
    code: string,
    params: SandboxAdapterIframeParams
  ): Promise<SandboxExecutionResult>;
  cancelActiveRun?: (runId?: string) => void;
}

export const MAX_SANDBOX_CODE_CHARS = 24000;
export const DEFAULT_JS_TIMEOUT_MS = 5000;
export const MAX_JS_TIMEOUT_MS = 10000;
export const DEFAULT_PY_TIMEOUT_MS = 8000;
export const MAX_PY_TIMEOUT_MS = 15000;
export const MAX_SANDBOX_LOG_ENTRIES = 80;
export const MAX_SANDBOX_LOG_CHARS = 6000;
export const MAX_SANDBOX_SINGLE_LOG_CHARS = 1500;
export const MAX_SANDBOX_LRU_ENTRIES = 20;
export const MAX_DEBUG_PROMPT_CHARS = 1200;

export const SANDBOX_STRICT_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;";

// ============================================================================
// 1. LANGUAGE CLASSIFIER
// ============================================================================

const RUNNABLE_LANG_MAP: Record<string, SandboxLanguage> = {
  py: 'python',
  python: 'python',
  python3: 'python',
  js: 'javascript',
  javascript: 'javascript',
  mjs: 'javascript',
  html: 'html',
  htm: 'html',
  css: 'css',
  svg: 'svg',
};

const NON_RUNNABLE_LANGS = new Set<string>([
  'cpp',
  'c++',
  'cc',
  'cxx',
  'c',
  'h',
  'hpp',
  'arduino',
  'ino',
  'rust',
  'rs',
  'java',
  'go',
  'golang',
  'sql',
  'sqlite',
  'postgres',
  'mysql',
  'bash',
  'sh',
  'shell',
  'zsh',
  'powershell',
  'ps1',
  'bat',
  'cmd',
  'json',
  'jsonc',
  'yaml',
  'yml',
  'toml',
  'ini',
  'env',
  'mermaid',
  'markdown',
  'md',
  'text',
  'txt',
  'plaintext',
  'plain',
  'code',
  'ts',
  'tsx',
  'jsx',
  'typescript',
  'xml',
  'php',
  'rb',
  'ruby',
  'swift',
  'kt',
  'kotlin',
  'dart',
  'cs',
  'csharp',
  'dockerfile',
  'docker',
  'diff',
  'patch',
  'latex',
  'tex',
  'csv',
]);

/**
 * Maps a Markdown code fence language tag to a runnable SandboxLanguage, or null if not locally runnable.
 */
export function classifyRunnableLanguage(
  rawLang?: string,
  code?: string
): SandboxLanguage | null {
  const cleaned = (rawLang || '')
    .trim()
    .toLowerCase()
    .replace(/^language-/, '')
    .replace(/^\./, '')
    .split(/[\s,{]/)[0];

  if (cleaned) {
    if (RUNNABLE_LANG_MAP[cleaned]) {
      return RUNNABLE_LANG_MAP[cleaned];
    }
    if (NON_RUNNABLE_LANGS.has(cleaned)) {
      return null;
    }
    return null;
  }

  // Only infer when no language label was provided AND content is unmistakably HTML or SVG
  const trimmedCode = (code || '').trim();
  if (!trimmedCode) return null;
  if (/^<!doctype\s+html\b/i.test(trimmedCode) || /^<html[\s>]/i.test(trimmedCode)) {
    return 'html';
  }
  if (/^<svg[\s>]/i.test(trimmedCode) && /<\/svg>\s*$/i.test(trimmedCode)) {
    return 'svg';
  }
  return null;
}

// ============================================================================
// 2. TWO-LAYER STATIC SECURITY GUARD
// ============================================================================

const WEB_SANDBOX_BLOCK_RULES: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /\bwindow\s*\.\s*parent\b|\bwindow\s*\.\s*top\b|\bself\s*\.\s*top\b|\bglobalThis\s*\.\s*top\b|\bframeElement\b|\bopener\b/i,
    reason: 'Lá chắn Sandbox chặn truy cập khung cha / cửa sổ ngoài (window.parent / top / frameElement / opener).',
  },
  {
    pattern: /\bdocument\s*\.\s*cookie\b|\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b|\bcaches\b/i,
    reason: 'Lá chắn Sandbox chặn truy cập cookie và kho lưu trữ trình duyệt (cookie / localStorage / sessionStorage / indexedDB / caches).',
  },
  {
    pattern: /\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|\bEventSource\b|\bnavigator\s*\.\s*sendBeacon\b|\bimportScripts\b/i,
    reason: 'Lá chắn Sandbox chặn kết nối mạng ra ngoài (fetch / XMLHttpRequest / WebSocket / EventSource / sendBeacon / importScripts).',
  },
  {
    pattern: /\bwindow\s*\.\s*open\b|\blocation\s*\.\s*(?:href|replace|assign)\b|\bdocument\s*\.\s*domain\b/i,
    reason: 'Lá chắn Sandbox chặn điều hướng trang hoặc mở cửa sổ ngoài (window.open / location / document.domain).',
  },
  {
    pattern: /<\s*(?:iframe|object|embed|base)\b/i,
    reason: 'Lá chắn Sandbox chặn thẻ nhúng khung ngoài (<iframe / object / embed / base>).',
  },
  {
    pattern: /\bsrc\s*=\s*["']\s*https?:\/\//i,
    reason: 'Lá chắn Sandbox chặn nạp tài nguyên bên ngoài qua thuộc tính src="http(s)://...".',
  },
  {
    pattern: /\burl\s*\(\s*["']?\s*https?:\/\//i,
    reason: 'Lá chắn Sandbox chặn nạp tài nguyên bên ngoài qua CSS url(http(s)://...).',
  },
];

/**
 * Static security validator executed before any code enters Pyodide WASM or Sandbox Iframe.
 */
export function validateSandboxCode(
  language: SandboxLanguage,
  code: string,
  extras?: { css?: string; js?: string }
): SandboxValidationResult {
  if (typeof code !== 'string') {
    return { safe: false, reason: 'Mã nguồn không hợp lệ.' };
  }

  const extraCss = typeof extras?.css === 'string' ? extras.css : '';
  const extraJs = typeof extras?.js === 'string' ? extras.js : '';

  const hasContent =
    language === 'html'
      ? Boolean(code.trim() || extraCss.trim() || extraJs.trim())
      : Boolean(code.trim());

  if (!hasContent) {
    return { safe: false, reason: 'Mã nguồn trống — không có nội dung để chạy thử.' };
  }

  const totalLength = code.length + extraCss.length + extraJs.length;
  if (totalLength > MAX_SANDBOX_CODE_CHARS) {
    return {
      safe: false,
      reason: `Tổng độ dài mã nguồn vượt giới hạn an toàn (${totalLength}/${MAX_SANDBOX_CODE_CHARS} ký tự).`,
    };
  }

  // Layer 1 (Python): Single source of truth via Day 31 pyodideRuntimeService
  if (language === 'python') {
    return validatePythonCode(code);
  }

  // Layer 1 (JS / HTML / CSS / SVG): Strict static blocklist
  const combinedToInspect = [code, extraCss, extraJs].filter(Boolean).join('\n');
  for (const rule of WEB_SANDBOX_BLOCK_RULES) {
    if (rule.pattern.test(combinedToInspect)) {
      return { safe: false, reason: rule.reason };
    }
  }

  return { safe: true };
}

// ============================================================================
// 3. PURE ISOLATED SRCDOC BUILDER (STRICT CSP + TELEMETRY BRIDGE)
// ============================================================================

export function escapeInlineScriptTag(jsSource: string): string {
  return (jsSource || '').replace(/<\/(script)/gi, '<\\/$1');
}

export function escapeInlineStyleTag(cssSource: string): string {
  return (cssSource || '').replace(/<\/(style)/gi, '<\\/$1');
}

function buildTelemetryBridgeScript(runId: string): string {
  const safeRunId = JSON.stringify(runId);
  return `<script>
(function(){
  var RUN_ID = ${safeRunId};
  var MAX_LOGS = ${MAX_SANDBOX_LOG_ENTRIES};
  var MAX_CHARS = ${MAX_SANDBOX_LOG_CHARS};
  var MAX_SINGLE = ${MAX_SANDBOX_SINGLE_LOG_CHARS};
  var startTs = Date.now();
  var logCount = 0;
  var totalChars = 0;
  var truncatedNotified = false;
  var doneSent = false;

  function clip(str, limit) {
    if (typeof str !== 'string') str = String(str);
    if (str.length <= limit) return str;
    return str.slice(0, Math.max(0, limit - 3)) + '...';
  }

  function formatVal(val, seen, depth) {
    if (depth > 4) return '[Object]';
    if (val === null) return 'null';
    if (val === undefined) return 'undefined';
    var t = typeof val;
    if (t === 'string') return clip(val, MAX_SINGLE);
    if (t === 'number' || t === 'boolean' || t === 'bigint') return String(val);
    if (t === 'symbol') return val.toString();
    if (t === 'function') return '[Function ' + (val.name || 'anonymous') + ']';
    if (val instanceof Error) {
      var head = (val.name || 'Error') + ': ' + (val.message || '');
      if (val.stack) {
        var lines = String(val.stack).split('\\n').slice(0, 4).join('\\n');
        return clip(lines.indexOf(head) >= 0 ? lines : head + '\\n' + lines, MAX_SINGLE);
      }
      return clip(head, MAX_SINGLE);
    }
    if (val instanceof Date) return isNaN(val.getTime()) ? 'Invalid Date' : val.toISOString();
    if (val instanceof RegExp) return val.toString();

    var visited = seen || new WeakSet();
    if (visited.has(val)) return '[Circular]';
    visited.add(val);

    try {
      if (val instanceof Map) {
        var mItems = [];
        var mIdx = 0;
        val.forEach(function(v, k){
          if (mIdx < 20) mItems.push(formatVal(k, visited, depth + 1) + ' => ' + formatVal(v, visited, depth + 1));
          mIdx++;
        });
        if (mIdx > 20) mItems.push('...+' + (mIdx - 20));
        return clip('Map(' + val.size + ') { ' + mItems.join(', ') + ' }', MAX_SINGLE);
      }
      if (val instanceof Set) {
        var sItems = [];
        var sIdx = 0;
        val.forEach(function(v){
          if (sIdx < 20) sItems.push(formatVal(v, visited, depth + 1));
          sIdx++;
        });
        if (sIdx > 20) sItems.push('...+' + (sIdx - 20));
        return clip('Set(' + val.size + ') { ' + sItems.join(', ') + ' }', MAX_SINGLE);
      }
      if (Array.isArray(val)) {
        var aItems = [];
        var lim = Math.min(val.length, 30);
        for (var i = 0; i < lim; i++) {
          aItems.push(formatVal(val[i], visited, depth + 1));
        }
        if (val.length > 30) aItems.push('...+' + (val.length - 30) + ' items');
        return clip('[' + aItems.join(', ') + ']', MAX_SINGLE);
      }
      var keys = Object.keys(val);
      var oItems = [];
      var kLim = Math.min(keys.length, 25);
      for (var j = 0; j < kLim; j++) {
        var k = keys[j];
        oItems.push(k + ': ' + formatVal(val[k], visited, depth + 1));
      }
      if (keys.length > 25) oItems.push('...+' + (keys.length - 25) + ' keys');
      return clip('{ ' + oItems.join(', ') + ' }', MAX_SINGLE);
    } catch (e) {
      return '[Unserializable]';
    }
  }

  function post(payload) {
    try {
      payload.__tomorrowSandbox = true;
      payload.runId = RUN_ID;
      window.parent.postMessage(payload, '*');
    } catch (_) {}
  }

  function emitLog(level, args) {
    if (truncatedNotified) return;
    var parts = [];
    for (var i = 0; i < args.length; i++) {
      parts.push(formatVal(args[i], null, 0));
    }
    var text = clip(parts.join(' '), MAX_SINGLE);
    if (logCount >= MAX_LOGS || totalChars + text.length > MAX_CHARS) {
      truncatedNotified = true;
      post({
        type: 'LOG',
        level: 'warn',
        text: '... (đã cắt bớt log vượt trần 80 dòng)',
        timestampMs: Date.now() - startTs
      });
      return;
    }
    logCount++;
    totalChars += text.length;
    post({
      type: 'LOG',
      level: level,
      text: text,
      timestampMs: Date.now() - startTs
    });
  }

  var origConsole = window.console || {};
  window.console = {
    log: function(){ emitLog('log', arguments); },
    info: function(){ emitLog('info', arguments); },
    warn: function(){ emitLog('warn', arguments); },
    error: function(){ emitLog('error', arguments); },
    table: function(data){
      if (Array.isArray(data)) {
        emitLog('log', ['[Table ' + data.length + ' rows] ' + formatVal(data, null, 0)]);
      } else {
        emitLog('log', [formatVal(data, null, 0)]);
      }
    },
    clear: function(){},
    time: origConsole.time || function(){},
    timeEnd: origConsole.timeEnd || function(){}
  };

  function emitError(errOrMsg) {
    var msg = errOrMsg instanceof Error ? formatVal(errOrMsg, null, 0) : clip(String(errOrMsg || 'Runtime Error'), MAX_SINGLE);
    post({
      type: 'ERROR',
      level: 'error',
      text: msg,
      executionMs: Date.now() - startTs,
      timestampMs: Date.now() - startTs
    });
  }

  function emitDone(returnVal) {
    if (doneSent) return;
    doneSent = true;
    var retText = returnVal !== undefined ? formatVal(returnVal, null, 0) : undefined;
    post({
      type: 'DONE',
      returnValue: retText,
      executionMs: Date.now() - startTs
    });
  }

  window.onerror = function(message, _src, lineno, colno, error) {
    var detail = error ? formatVal(error, null, 0) : (String(message || 'Script Error') + (lineno ? ' (dòng ' + lineno + (colno ? ':' + colno : '') + ')' : ''));
    emitError(detail);
    emitDone(undefined);
    return true;
  };

  window.onunhandledrejection = function(ev) {
    var reason = ev && ev.reason !== undefined ? ev.reason : 'Unhandled Promise Rejection';
    emitError(reason instanceof Error ? reason : 'UnhandledRejection: ' + formatVal(reason, null, 0));
    emitDone(undefined);
  };

  window.__TOMORROW_SB__ = {
    log: emitLog,
    error: emitError,
    done: emitDone,
    format: function(v){ return formatVal(v, null, 0); }
  };
})();
</script>`;
}

function isLikelySingleJsExpression(code: string): boolean {
  const trimmed = code.trim();
  if (!trimmed || trimmed.includes('\n') || trimmed.includes(';')) return false;
  if (
    /^(?:const|let|var|function|async\s+function|class|if|for|while|do|switch|try|throw|return|import|export|debugger|console\s*\.)\b/.test(
      trimmed
    )
  ) {
    return false;
  }
  if (/^\s*\{/.test(trimmed)) return false;
  return true;
}

function buildBaseThemeStyle(themeMode: 'light' | 'dark'): string {
  const bg = themeMode === 'dark' ? '#141416' : '#FFFFFF';
  const fg = themeMode === 'dark' ? '#F4F4F5' : '#111113';
  const muted = themeMode === 'dark' ? '#A1A1AA' : '#52525B';
  const surface = themeMode === 'dark' ? '#1E1E22' : '#F4F4F5';
  const border = themeMode === 'dark' ? 'rgba(255,255,255,0.12)' : '#E4E4E7';
  return `<style data-tomorrow-base="true">
:root { color-scheme: ${themeMode}; --tmr-bg: ${bg}; --tmr-fg: ${fg}; --tmr-muted: ${muted}; --tmr-surface: ${surface}; --tmr-border: ${border}; }
html, body { margin: 0; padding: 12px; background: ${bg}; color: ${fg}; font-family: 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; line-height: 1.5; box-sizing: border-box; }
*, *::before, *::after { box-sizing: border-box; }
</style>`;
}

/**
 * Pure function generating a completely isolated HTML srcDoc with strict CSP and telemetry bridge.
 * Tested directly in Node.js (train_simulator.js).
 */
export function buildSandboxIframeSrcDoc(
  language: Exclude<SandboxLanguage, 'python'>,
  code: string,
  runId: string,
  options: SandboxRunOptions = {}
): string {
  const themeMode: 'light' | 'dark' = options.themeMode === 'light' ? 'light' : 'dark';
  const cspMeta = `<meta http-equiv="Content-Security-Policy" content="${SANDBOX_STRICT_CSP}">`;
  const bridgeScript = buildTelemetryBridgeScript(runId);
  const baseStyle = buildBaseThemeStyle(themeMode);

  if (language === 'javascript') {
    const safeJs = escapeInlineScriptTag(code);
    const usesAwait = /\bawait\b/.test(code);
    const singleExpr = !usesAwait && isLikelySingleJsExpression(code);

    let runnerBody: string;
    if (singleExpr) {
      runnerBody = `try {\n  var __tmr_val = (${safeJs});\n  window.__TOMORROW_SB__.done(__tmr_val);\n} catch (__tmr_err) {\n  window.__TOMORROW_SB__.error(__tmr_err);\n  window.__TOMORROW_SB__.done(undefined);\n}`;
    } else if (usesAwait) {
      runnerBody = `(async function(){\n  try {\n${safeJs}\n    window.__TOMORROW_SB__.done(undefined);\n  } catch (__tmr_err) {\n    window.__TOMORROW_SB__.error(__tmr_err);\n    window.__TOMORROW_SB__.done(undefined);\n  }\n})();`;
    } else {
      runnerBody = `(function(){\n  try {\n${safeJs}\n    window.__TOMORROW_SB__.done(undefined);\n  } catch (__tmr_err) {\n    window.__TOMORROW_SB__.error(__tmr_err);\n    window.__TOMORROW_SB__.done(undefined);\n  }\n})();`;
    }

    return [
      '<!DOCTYPE html>',
      '<html lang="vi">',
      '<head>',
      '<meta charset="utf-8">',
      cspMeta,
      bridgeScript,
      '</head>',
      '<body>',
      `<script>\n${runnerBody}\n</script>`,
      '</body>',
      '</html>',
    ].join('\n');
  }

  if (language === 'css') {
    const safeCss = escapeInlineStyleTag(code);
    const previewTemplate = `
<main class="tmr-demo-root">
  <div class="tmr-demo-header">
    <span class="badge">Ember Monochrome</span>
    <h1>CSS Live Preview</h1>
    <p class="subtitle">Khung mẫu xem trực tiếp các quy tắc CSS cục bộ (0-token).</p>
  </div>
  <section class="card">
    <h2>Thẻ thành phần mẫu</h2>
    <p>Chỉnh sửa CSS để quan sát bố cục, màu chữ, khoảng cách và chuyển động ngay tức thì.</p>
    <div class="actions">
      <button class="btn primary" type="button">Hành động chính</button>
      <button class="btn secondary" type="button">Phụ</button>
    </div>
  </section>
  <ul class="list">
    <li>Mục danh sách 1 — Typography sắc nét</li>
    <li>Mục danh sách 2 — Độ tương phản đơn sắc</li>
    <li>Mục danh sách 3 — Không gọi tài nguyên ngoài</li>
  </ul>
</main>`;

    return [
      '<!DOCTYPE html>',
      '<html lang="vi">',
      '<head>',
      '<meta charset="utf-8">',
      cspMeta,
      baseStyle,
      `<style data-tomorrow-css-demo="true">
.tmr-demo-root { max-width: 560px; margin: 0 auto; display: flex; flex-direction: column; gap: 12px; }
.badge { display: inline-block; font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--tmr-border); background: var(--tmr-surface); color: var(--tmr-muted); }
.card { padding: 14px; border-radius: 12px; border: 1px solid var(--tmr-border); background: var(--tmr-surface); }
.actions { display: flex; gap: 8px; margin-top: 10px; }
.btn { padding: 6px 12px; border-radius: 8px; border: 1px solid var(--tmr-border); background: transparent; color: var(--tmr-fg); cursor: pointer; font-weight: 600; }
.btn.primary { background: var(--tmr-fg); color: var(--tmr-bg); }
.list { margin: 0; padding-left: 18px; color: var(--tmr-muted); font-size: 13.5px; }
</style>`,
      `<style data-tomorrow-user-css="true">\n${safeCss}\n</style>`,
      bridgeScript,
      '</head>',
      '<body>',
      previewTemplate,
      `<script>window.addEventListener('load', function(){ window.__TOMORROW_SB__ && window.__TOMORROW_SB__.done(undefined); });</script>`,
      '</body>',
      '</html>',
    ].join('\n');
  }

  if (language === 'svg') {
    const svgBg = themeMode === 'dark' ? '#18181B' : '#F7F7F8';
    const svgGrid =
      themeMode === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
    return [
      '<!DOCTYPE html>',
      '<html lang="vi">',
      '<head>',
      '<meta charset="utf-8">',
      cspMeta,
      `<style>
html, body { margin: 0; padding: 12px; min-height: 100vh; width: 100%; display: flex; align-items: center; justify-content: center; background-color: ${svgBg}; background-image: radial-gradient(${svgGrid} 1px, transparent 1px); background-size: 14px 14px; box-sizing: border-box; }
.tmr-svg-stage { display: flex; align-items: center; justify-content: center; max-width: 100%; max-height: 100%; }
.tmr-svg-stage svg { max-width: 100%; height: auto; display: block; }
</style>`,
      bridgeScript,
      '</head>',
      '<body>',
      `<div class="tmr-svg-stage">${code}</div>`,
      `<script>window.addEventListener('load', function(){ window.__TOMORROW_SB__ && window.__TOMORROW_SB__.done(undefined); });</script>`,
      '</body>',
      '</html>',
    ].join('\n');
  }

  // language === 'html'
  const extraCssBlock = options.css?.trim()
    ? `<style data-tomorrow-user-css="true">\n${escapeInlineStyleTag(options.css)}\n</style>`
    : '';
  const extraJsBlock = options.js?.trim()
    ? `<script>\ntry {\n${escapeInlineScriptTag(options.js)}\n} catch (__tmr_err) {\n  window.__TOMORROW_SB__ && window.__TOMORROW_SB__.error(__tmr_err);\n}\n</script>`
    : '';
  const loadDoneScript = `<script>window.addEventListener('load', function(){ window.__TOMORROW_SB__ && window.__TOMORROW_SB__.done(undefined); });</script>`;

  const isFullDoc = /<\s*html[\s>]/i.test(code) || /<!doctype\s+html/i.test(code);
  if (isFullDoc) {
    let doc = code;
    const headInject = `${cspMeta}\n${baseStyle}\n${bridgeScript}\n${extraCssBlock}`;
    if (/<\s*head[^>]*>/i.test(doc)) {
      doc = doc.replace(/<\s*head([^>]*)>/i, `<head$1>\n${headInject}\n`);
    } else if (/<\s*html[^>]*>/i.test(doc)) {
      doc = doc.replace(/<\s*html([^>]*)>/i, `<html$1>\n<head>\n${headInject}\n</head>\n`);
    } else {
      doc = `<!DOCTYPE html>\n<html>\n<head>\n${headInject}\n</head>\n<body>\n${doc}\n</body>\n</html>`;
    }

    const tailInject = `${extraJsBlock}\n${loadDoneScript}`;
    if (/<\/\s*body\s*>/i.test(doc)) {
      doc = doc.replace(/<\/\s*body\s*>/i, `${tailInject}\n</body>`);
    } else {
      doc += `\n${tailInject}`;
    }
    return doc;
  }

  return [
    '<!DOCTYPE html>',
    '<html lang="vi">',
    '<head>',
    '<meta charset="utf-8">',
    cspMeta,
    baseStyle,
    extraCssBlock,
    bridgeScript,
    '</head>',
    '<body>',
    code,
    extraJsBlock,
    loadDoneScript,
    '</body>',
    '</html>',
  ]
    .filter(Boolean)
    .join('\n');
}

// ============================================================================
// 4. IN-MEMORY LRU CACHE (<= 20 ENTRIES, RAM ONLY — ZERO ASYNCSTORAGE)
// ============================================================================

const sandboxLruCache = new Map<string, SandboxExecutionResult>();
let runIdSequence = 0;

export function generateSandboxRunId(): string {
  runIdSequence += 1;
  return `sb-${Date.now().toString(36)}-${runIdSequence.toString(36)}`;
}

function fastStringHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function buildCacheKey(
  language: SandboxLanguage,
  code: string,
  options: SandboxRunOptions
): string {
  const theme = options.themeMode || 'dark';
  const css = options.css || '';
  const js = options.js || '';
  return `${language}|${theme}|${code.length}|${fastStringHash(code)}|${fastStringHash(css)}|${fastStringHash(js)}`;
}

function getFromLru(key: string): SandboxExecutionResult | undefined {
  const hit = sandboxLruCache.get(key);
  if (!hit) return undefined;
  // Refresh recency
  sandboxLruCache.delete(key);
  sandboxLruCache.set(key, hit);
  return hit;
}

function setToLru(key: string, value: SandboxExecutionResult): void {
  if (sandboxLruCache.has(key)) {
    sandboxLruCache.delete(key);
  } else if (sandboxLruCache.size >= MAX_SANDBOX_LRU_ENTRIES) {
    const oldestKey = sandboxLruCache.keys().next().value;
    if (oldestKey !== undefined) {
      sandboxLruCache.delete(oldestKey);
    }
  }
  sandboxLruCache.set(key, value);
}

export function clearSandboxCache(): void {
  sandboxLruCache.clear();
}

export function getSandboxCacheSize(): number {
  return sandboxLruCache.size;
}

// ============================================================================
// 5. DEFAULT BROWSER ADAPTER & MOCKABLE RUNNER
// ============================================================================

function mapPyodideResultToSandbox(
  pyRes: PyodideExecResult,
  runId: string
): SandboxExecutionResult {
  const logs: SandboxLogEntry[] = [];
  const now = pyRes.executionMs || 0;

  if (pyRes.stdout && pyRes.stdout.trim()) {
    const lines = pyRes.stdout.replace(/\r\n/g, '\n').split('\n');
    for (const line of lines) {
      if (logs.length >= MAX_SANDBOX_LOG_ENTRIES) break;
      if (line.length > 0) {
        logs.push({ level: 'log', text: line.slice(0, MAX_SANDBOX_SINGLE_LOG_CHARS), timestampMs: now });
      }
    }
  }

  if (pyRes.ok && pyRes.resultText && pyRes.resultText.trim()) {
    const lastLog = logs.length > 0 ? logs[logs.length - 1].text : '';
    if (lastLog !== pyRes.resultText.trim()) {
      logs.push({
        level: 'result',
        text: pyRes.resultText.slice(0, MAX_SANDBOX_SINGLE_LOG_CHARS),
        timestampMs: now,
      });
    }
  }

  if (pyRes.stderr && pyRes.stderr.trim()) {
    logs.push({
      level: 'error',
      text: pyRes.stderr.slice(0, MAX_SANDBOX_SINGLE_LOG_CHARS),
      timestampMs: now,
    });
  } else if (!pyRes.ok && (pyRes.blockedReason || pyRes.error)) {
    logs.push({
      level: 'error',
      text: String(pyRes.blockedReason || pyRes.error).slice(0, MAX_SANDBOX_SINGLE_LOG_CHARS),
      timestampMs: now,
    });
  }

  return {
    ok: pyRes.ok,
    runId,
    language: 'python',
    engine: 'PYODIDE_WASM',
    logs,
    stdout: pyRes.stdout || '',
    stderr: pyRes.stderr || '',
    returnValue: pyRes.resultText,
    latex: pyRes.latex,
    hasVisualPreview: false,
    executionMs: pyRes.executionMs,
    timedOut: pyRes.timedOut,
    blockedReason: pyRes.blockedReason,
    error: pyRes.error,
  };
}

class BrowserLiveCodeSandboxAdapter implements LiveCodeSandboxAdapter {
  private activeCancelHandlers = new Map<string, () => void>();

  async runPython(
    code: string,
    params: SandboxAdapterPythonParams
  ): Promise<SandboxExecutionResult> {
    const pyRes = await executePythonInPyodide(code, {
      packages: ['sympy', 'numpy'],
      timeoutMs: params.timeoutMs,
      captureLatex: params.captureLatex,
    });
    return mapPyodideResultToSandbox(pyRes, params.runId);
  }

  async runIframe(
    language: Exclude<SandboxLanguage, 'python'>,
    code: string,
    params: SandboxAdapterIframeParams
  ): Promise<SandboxExecutionResult> {
    const startMs = Date.now();
    const srcDoc = buildSandboxIframeSrcDoc(language, code, params.runId, {
      css: params.css,
      js: params.js,
      themeMode: params.themeMode,
    });

    // Visual preview languages (HTML / CSS / SVG): return isolated srcDoc for UI <iframe sandbox="allow-scripts">
    if (language === 'html' || language === 'css' || language === 'svg') {
      return {
        ok: true,
        runId: params.runId,
        language,
        engine: 'SANDBOX_IFRAME',
        logs: [],
        stdout: '',
        stderr: '',
        hasVisualPreview: true,
        srcDoc,
        executionMs: Math.max(1, Date.now() - startMs),
      };
    }

    // JavaScript headless isolated iframe execution
    if (typeof window === 'undefined' || typeof document === 'undefined' || !document.body) {
      return {
        ok: false,
        runId: params.runId,
        language: 'javascript',
        engine: 'SANDBOX_IFRAME',
        logs: [],
        stdout: '',
        stderr: '',
        executionMs: Date.now() - startMs,
        error: 'Live Code Sandbox chỉ hỗ trợ thực thi JavaScript trên trình duyệt Web hoặc ứng dụng Tomorrow macOS.',
      };
    }

    return new Promise<SandboxExecutionResult>((resolve) => {
      const logs: SandboxLogEntry[] = [];
      const stdoutLines: string[] = [];
      const stderrLines: string[] = [];
      let settled = false;
      let firstError: string | undefined;

      const iframe = document.createElement('iframe');
      // STRICT SANDBOX: ONLY allow-scripts — NEVER allow-same-origin, allow-top-navigation, allow-popups, allow-modals, allow-forms
      iframe.setAttribute('sandbox', 'allow-scripts');
      iframe.style.display = 'none';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';

      let timerId: ReturnType<typeof setTimeout> | null = null;

      const cleanup = () => {
        if (timerId !== null) {
          clearTimeout(timerId);
          timerId = null;
        }
        window.removeEventListener('message', onMessage);
        this.activeCancelHandlers.delete(params.runId);
        try {
          iframe.srcdoc = '';
          iframe.remove();
        } catch {
          // Ignore DOM cleanup errors
        }
      };

      const finish = (result: SandboxExecutionResult) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(result);
      };

      const onMessage = (event: MessageEvent) => {
        if (settled) return;
        if (!iframe.contentWindow || event.source !== iframe.contentWindow) return;
        const data = event.data;
        if (!data || data.__tomorrowSandbox !== true || data.runId !== params.runId) return;

        if (data.type === 'LOG') {
          const level: SandboxLogEntry['level'] =
            data.level === 'warn' || data.level === 'error' || data.level === 'info' || data.level === 'result'
              ? data.level
              : 'log';
          const text = typeof data.text === 'string' ? data.text : String(data.text ?? '');
          logs.push({
            level,
            text,
            timestampMs: typeof data.timestampMs === 'number' ? data.timestampMs : Date.now() - startMs,
          });
          if (level === 'error') {
            stderrLines.push(text);
          } else {
            stdoutLines.push(text);
          }
          return;
        }

        if (data.type === 'ERROR') {
          const errText = typeof data.text === 'string' ? data.text : 'Runtime Error';
          if (!firstError) firstError = errText;
          logs.push({
            level: 'error',
            text: errText,
            timestampMs: typeof data.timestampMs === 'number' ? data.timestampMs : Date.now() - startMs,
          });
          stderrLines.push(errText);
          return;
        }

        if (data.type === 'DONE') {
          const execMs =
            typeof data.executionMs === 'number' && Number.isFinite(data.executionMs)
              ? Math.max(1, Math.round(data.executionMs))
              : Math.max(1, Date.now() - startMs);
          const returnValue = typeof data.returnValue === 'string' ? data.returnValue : undefined;
          if (returnValue !== undefined && !firstError) {
            logs.push({
              level: 'result',
              text: returnValue,
              timestampMs: execMs,
            });
          }
          finish({
            ok: !firstError,
            runId: params.runId,
            language: 'javascript',
            engine: 'SANDBOX_IFRAME',
            logs,
            stdout: stdoutLines.join('\n'),
            stderr: stderrLines.join('\n'),
            returnValue,
            hasVisualPreview: false,
            executionMs: execMs,
            error: firstError,
          });
        }
      };

      this.activeCancelHandlers.set(params.runId, () => {
        finish({
          ok: false,
          runId: params.runId,
          language: 'javascript',
          engine: 'SANDBOX_IFRAME',
          logs,
          stdout: stdoutLines.join('\n'),
          stderr: stderrLines.join('\n'),
          hasVisualPreview: false,
          executionMs: Date.now() - startMs,
          error: 'Đã dừng thực thi theo yêu cầu người dùng.',
        });
      });

      window.addEventListener('message', onMessage);

      timerId = setTimeout(() => {
        const secs = Math.max(1, Math.round(params.timeoutMs / 1000));
        const msg = `Quá thời gian thực thi (${secs}s) — Sandbox iframe đã được ngắt cứng an toàn (có thể do vòng lặp vô hạn).`;
        logs.push({ level: 'error', text: msg, timestampMs: Date.now() - startMs });
        stderrLines.push(msg);
        finish({
          ok: false,
          runId: params.runId,
          language: 'javascript',
          engine: 'SANDBOX_IFRAME',
          logs,
          stdout: stdoutLines.join('\n'),
          stderr: stderrLines.join('\n'),
          hasVisualPreview: false,
          executionMs: Date.now() - startMs,
          timedOut: true,
          error: msg,
        });
      }, params.timeoutMs);

      document.body.appendChild(iframe);
      iframe.srcdoc = srcDoc;
    });
  }

  cancelActiveRun(runId?: string): void {
    if (runId) {
      const cancel = this.activeCancelHandlers.get(runId);
      cancel?.();
      return;
    }
    for (const cancel of Array.from(this.activeCancelHandlers.values())) {
      cancel();
    }
  }
}

let activeSandboxAdapter: LiveCodeSandboxAdapter = new BrowserLiveCodeSandboxAdapter();

/**
 * Injects a custom adapter (for 100% offline deterministic Node testing in train_simulator.js).
 * Pass null to restore the default BrowserLiveCodeSandboxAdapter.
 */
export function setLiveCodeSandboxAdapter(adapter: LiveCodeSandboxAdapter | null): void {
  activeSandboxAdapter = adapter || new BrowserLiveCodeSandboxAdapter();
}

export function cancelActiveSandboxRun(runId?: string): void {
  activeSandboxAdapter.cancelActiveRun?.(runId);
}

function clampSandboxTimeout(language: SandboxLanguage, timeoutMs?: number): number {
  const defaultMs = language === 'python' ? DEFAULT_PY_TIMEOUT_MS : DEFAULT_JS_TIMEOUT_MS;
  const maxMs = language === 'python' ? MAX_PY_TIMEOUT_MS : MAX_JS_TIMEOUT_MS;
  if (typeof timeoutMs !== 'number' || !Number.isFinite(timeoutMs)) {
    return defaultMs;
  }
  return Math.min(maxMs, Math.max(50, Math.floor(timeoutMs)));
}

/**
 * Main entry point to validate and execute Python, JavaScript, HTML, CSS, or SVG in Tomorrow's dual sandbox.
 */
export async function runSandboxCode(
  language: SandboxLanguage,
  code: string,
  options: SandboxRunOptions = {}
): Promise<SandboxExecutionResult> {
  const runId = generateSandboxRunId();
  const timeoutMs = clampSandboxTimeout(language, options.timeoutMs);
  const themeMode: 'light' | 'dark' = options.themeMode === 'light' ? 'light' : 'dark';

  // 1. Static Security Guard (Layer 1 — runs before touching Pyodide WASM or creating any iframe)
  const validation = validateSandboxCode(language, code, {
    css: options.css,
    js: options.js,
  });
  if (!validation.safe) {
    return {
      ok: false,
      runId,
      language,
      engine: language === 'python' ? 'PYODIDE_WASM' : 'SANDBOX_IFRAME',
      logs: [
        {
          level: 'error',
          text: validation.reason || 'Mã nguồn bị chặn bởi lá chắn Sandbox.',
          timestampMs: 0,
        },
      ],
      stdout: '',
      stderr: validation.reason || '',
      executionMs: 0,
      blockedReason: validation.reason,
      error: validation.reason,
    };
  }

  // 2. Check RAM-only LRU cache (<= 20 runs)
  const cacheKey = buildCacheKey(language, code, options);
  if (!options.skipCache) {
    const cached = getFromLru(cacheKey);
    if (cached) {
      return {
        ...cached,
        logs: [...cached.logs],
      };
    }
  }

  // 3. Dispatch to dual engine
  let result: SandboxExecutionResult;
  if (language === 'python') {
    result = await activeSandboxAdapter.runPython(code, {
      runId,
      timeoutMs,
      captureLatex: options.captureLatex !== false,
    });
  } else {
    result = await activeSandboxAdapter.runIframe(language, code, {
      runId,
      timeoutMs,
      css: options.css,
      js: options.js,
      themeMode,
    });
  }

  // Only cache completed results (avoid caching user-cancelled or transient init errors)
  if (result.ok || result.timedOut) {
    setToLru(cacheKey, result);
  }

  return result;
}

// ============================================================================
// 6. 1-CLICK JARVIS DEBUG PROMPT BUILDER (<= 1200 CHARS)
// ============================================================================

const LANG_DISPLAY: Record<SandboxLanguage, string> = {
  python: 'Python',
  javascript: 'JavaScript',
  html: 'HTML',
  css: 'CSS',
  svg: 'SVG',
};

/**
 * Generates a compact, structured debug prompt (<= 1200 chars) to hand off a failed sandbox run to J.A.R.V.I.S.
 */
export function buildSandboxDebugPrompt(
  language: SandboxLanguage,
  code: string,
  result: SandboxExecutionResult
): string {
  const langName = LANG_DISPLAY[language] || language;
  const errDetailRaw = result.timedOut
    ? `Timeout sau ${result.executionMs}ms (nghi vòng lặp vô hạn hoặc đệ quy sâu): ${result.error || ''}`
    : result.blockedReason
      ? `Bị chặn bảo mật: ${result.blockedReason}`
      : (result.stderr || result.error || 'Lỗi thực thi không xác định').trim();

  const errDetail = maskOutboundQuery(errDetailRaw).replace(/\s+/g, ' ').slice(0, 260);
  const header = `Chẩn đoán và sửa lỗi đoạn mã ${langName} sau (chạy trong Live Code Sandbox bị lỗi):\n\nLỗi: ${errDetail}\n\n\`\`\`${language}\n`;
  const footer = `\n\`\`\`\nHãy chỉ rõ nguyên nhân gốc ngắn gọn và trả lại bản code đã sửa chạy được ngay.`;

  const maxCodeChars = Math.max(80, MAX_DEBUG_PROMPT_CHARS - header.length - footer.length);
  const trimmedCode = maskOutboundQuery((code || '').trim());
  const safeCode =
    trimmedCode.length <= maxCodeChars
      ? trimmedCode
      : `${trimmedCode.slice(0, Math.max(40, maxCodeChars - 18))}\n// ... (rút gọn)`;

  const full = `${header}${safeCode}${footer}`;
  return full.length <= MAX_DEBUG_PROMPT_CHARS ? full : full.slice(0, MAX_DEBUG_PROMPT_CHARS);
}
