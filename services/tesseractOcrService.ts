// services/tesseractOcrService.ts — Tomorrow v4.42 (Day 46 — Phase 4 Vision Lab)
// Lazy-loaded Single-Worker Tesseract.js v5 Local OCR Engine with MacBook RAM Hygiene:
// - 0 npm packages added (dynamic CDN loader with jsDelivr -> unpkg fallback)
// - Strictly 1 shared Worker across all 4 Split-Screen panes (FIFO serial queue)
// - Auto-idle RAM reclaim (180s visible / 90s hidden tab), max 20 runs recycle, 15s hard timeout
// - Canvas pre-processing: grayscale luminance, dark-mode inversion, contrast stretch, 1200..2200px smart scale
// - Deterministic offline adapter hook (setOcrRuntimeAdapterForTest) for train_simulator.js

export type OcrRuntimeState = 'IDLE' | 'LOADING_ENGINE' | 'SCANNING' | 'READY' | 'ERROR';

export type OcrReclaimReason =
  | 'manual'
  | 'idle_ttl'
  | 'hidden_tab'
  | 'run_limit'
  | 'timeout'
  | 'language_switch'
  | 'error_recovery';

export interface OcrRamPolicy {
  idleTtlMs: number;            // Mặc định 180_000 (3 phút nhàn rỗi khi tab hiển thị -> terminate về 0 MB)
  hiddenTabTtlMs: number;       // Mặc định 90_000 (90 giây khi document.hidden === true -> terminate về 0 MB)
  maxRunsBeforeRecycle: number; // Mặc định 20 lượt quét trước khi tái chế Worker sạch
  timeoutMs: number;            // Mặc định 15_000 (chống treo tuyệt đối)
}

export interface OcrMemoryTelemetry {
  state: OcrRuntimeState;
  activeLanguages: string[];
  inFlightCount: number;
  queuedCount: number;
  totalRuns: number;
  runsSinceRecycle: number;
  recycleCount: number;
  idleReclaimCount: number;
  estimatedHeapMb: number; // 0 khi IDLE
  lastDurationMs: number;
  lastRunAt: number | null;
  nextIdleReclaimAt: number | null;
  lastReclaimReason?: OcrReclaimReason;
}

export interface LocalOcrOptions {
  languages?: string; // Mặc định 'vie+eng'
  shouldInvert?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
  onProgress?: (percent: number, stageLabel: string) => void;
}

export interface PreprocessedOcrImage {
  dataUrl: string;
  width: number;
  height: number;
  inverted: boolean;
  scaled: boolean;
}

export interface LocalOcrResult {
  ok: boolean;
  text: string;
  rawText: string;
  confidence: number; // 0..100
  durationMs: number;
  inverted: boolean;
  languagesUsed: string;
  aborted?: boolean;
  timedOut?: boolean;
  fallbackReason?: string;
}

export interface TesseractAdapterRecognizeParams {
  imageDataUrl: string;
  languages: string;
  inverted: boolean;
  timeoutMs: number;
  signal?: AbortSignal;
  onProgress?: (percent: number, stageLabel: string) => void;
}

export interface TesseractAdapterRecognizeResult {
  text: string;
  confidence: number; // 0..100
  languagesUsed?: string;
  estimatedHeapMb?: number;
}

/**
 * Adapter abstraction so Browser/WKWebView uses lazy CDN Tesseract.js v5 Worker
 * while Node.js unit tests (train_simulator.js) inject a 100% offline mock adapter.
 */
export interface TesseractRuntimeAdapter {
  init(
    languages: string,
    onProgress?: (percent: number, stageLabel: string) => void
  ): Promise<{ languagesLoaded: string; estimatedHeapMb?: number }>;
  recognize(params: TesseractAdapterRecognizeParams): Promise<TesseractAdapterRecognizeResult>;
  terminate(): Promise<void> | void;
  getEstimatedHeapMb?: () => number;
}

export const TESSERACT_CDN_URLS: string[] = [
  'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js',
  'https://unpkg.com/tesseract.js@5/dist/tesseract.min.js',
];

export const DEFAULT_OCR_LANGUAGES = 'vie+eng';
export const MAX_CLEAN_OCR_CHARS = 4000;

export const DEFAULT_OCR_RAM_POLICY: OcrRamPolicy = {
  idleTtlMs: 180_000,
  hiddenTabTtlMs: 90_000,
  maxRunsBeforeRecycle: 20,
  timeoutMs: 15_000,
};

/**
 * Cleans raw OCR output: removes control garbage, collapses excess blank lines,
 * preserves relative code indentation & table columns, caps at <= 4000 chars.
 */
export function cleanOcrText(rawText: string, maxChars: number = MAX_CLEAN_OCR_CHARS): string {
  if (!rawText || typeof rawText !== 'string') return '';

  // Remove control characters except \n and \t
  const noControl = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\u200B|\u200C|\u200D|\uFEFF/g, '');

  const cleanedLines = noControl.split('\n').map((line) => {
    // Preserve leading indentation (tabs/spaces for code), trim trailing whitespace only
    const trimmedRight = line.replace(/[ \t]+$/g, '');
    // Filter out isolated single-char noise lines like "|" or "~" unless digit/letter
    if (trimmedRight.trim().length === 1 && !/[A-Za-z0-9{}\[\]();]/.test(trimmedRight.trim())) {
      return '';
    }
    return trimmedRight;
  });

  // Collapse 3+ consecutive blank lines into at most 1 blank line
  const compacted: string[] = [];
  let blankStreak = 0;
  for (const line of cleanedLines) {
    if (line.trim() === '') {
      blankStreak++;
      if (blankStreak <= 1 && compacted.length > 0) {
        compacted.push('');
      }
    } else {
      blankStreak = 0;
      compacted.push(line);
    }
  }

  while (compacted.length > 0 && compacted[compacted.length - 1] === '') {
    compacted.pop();
  }

  const joined = compacted.join('\n').trim();
  const limit = Math.max(100, Math.min(MAX_CLEAN_OCR_CHARS, maxChars));
  return joined.length <= limit ? joined : joined.slice(0, limit).trim();
}

/**
 * Local Canvas pre-processor for OCR:
 * - Converts to luminance grayscale
 * - Automatically inverts dark-mode backgrounds (IDE/Terminal) when shouldInvert === true
 * - Applies gentle contrast stretching
 * - Upscales small images (< 800px wide) to minWidth=1200px while capping maxWidth <= 2200px
 */
export async function preprocessImageForOcr(
  imageDataUrl: string,
  options: { shouldInvert?: boolean; minWidth?: number; maxWidth?: number } = {}
): Promise<PreprocessedOcrImage> {
  const shouldInvert = Boolean(options.shouldInvert);
  const minWidth = options.minWidth ?? 1200;
  const maxWidth = options.maxWidth ?? 2200;

  const hasDomCanvas =
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    typeof document.createElement === 'function' &&
    typeof Image !== 'undefined';

  if (!hasDomCanvas || !imageDataUrl || !imageDataUrl.startsWith('data:image/')) {
    return {
      dataUrl: imageDataUrl,
      width: 1024,
      height: 768,
      inverted: shouldInvert,
      scaled: false,
    };
  }

  return new Promise<PreprocessedOcrImage>((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const origW = Math.max(1, img.naturalWidth || img.width || 1024);
          const origH = Math.max(1, img.naturalHeight || img.height || 768);

          let targetW = origW;
          let targetH = origH;
          let scaled = false;

          if (origW < 800) {
            const scaleUp = Math.min(minWidth / origW, maxWidth / Math.max(origW, origH));
            if (scaleUp > 1.05) {
              targetW = Math.round(origW * scaleUp);
              targetH = Math.round(origH * scaleUp);
              scaled = true;
            }
          } else if (Math.max(origW, origH) > maxWidth) {
            const scaleDown = maxWidth / Math.max(origW, origH);
            targetW = Math.round(origW * scaleDown);
            targetH = Math.round(origH * scaleDown);
            scaled = true;
          }

          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d', { willReadFrequently: true } as any) as CanvasRenderingContext2D | null;
          if (!ctx) {
            return resolve({
              dataUrl: imageDataUrl,
              width: origW,
              height: origH,
              inverted: shouldInvert,
              scaled: false,
            });
          }

          ctx.fillStyle = shouldInvert ? '#000000' : '#FFFFFF';
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);

          const imgData = ctx.getImageData(0, 0, targetW, targetH);
          const data = imgData.data;

          let minY = 255;
          let maxY = 0;
          const totalPixels = targetW * targetH;
          const gray = new Uint8Array(totalPixels);

          for (let i = 0; i < totalPixels; i++) {
            const idx = i * 4;
            let y = Math.round(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
            if (shouldInvert) {
              y = 255 - y;
            }
            gray[i] = y;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }

          // Gentle contrast normalization
          const range = Math.max(1, maxY - minY);
          const doStretch = range > 20 && range < 235;
          for (let i = 0; i < totalPixels; i++) {
            let v = gray[i];
            if (doStretch) {
              v = Math.round(((v - minY) * 255) / range);
            }
            // Subtle S-curve contrast boost for crisp text edges
            const centered = (v - 128) * 1.12 + 128;
            const out = centered < 0 ? 0 : centered > 255 ? 255 : Math.round(centered);
            const idx = i * 4;
            data[idx] = out;
            data[idx + 1] = out;
            data[idx + 2] = out;
            data[idx + 3] = 255;
          }

          ctx.putImageData(imgData, 0, 0);
          const processedDataUrl = canvas.toDataURL('image/png');

          // Immediately release temp canvas memory
          canvas.width = 0;
          canvas.height = 0;

          resolve({
            dataUrl:
              processedDataUrl && processedDataUrl.startsWith('data:image/')
                ? processedDataUrl
                : imageDataUrl,
            width: targetW,
            height: targetH,
            inverted: shouldInvert,
            scaled,
          });
        } catch {
          resolve({
            dataUrl: imageDataUrl,
            width: 1024,
            height: 768,
            inverted: shouldInvert,
            scaled: false,
          });
        }
      };
      img.onerror = () =>
        resolve({
          dataUrl: imageDataUrl,
          width: 1024,
          height: 768,
          inverted: shouldInvert,
          scaled: false,
        });
      img.src = imageDataUrl;
    } catch {
      resolve({
        dataUrl: imageDataUrl,
        width: 1024,
        height: 768,
        inverted: shouldInvert,
        scaled: false,
      });
    }
  });
}

// =========================================================================
// LAZY CDN LOADER FOR TESSERACT.JS V5 (0 NPM PACKAGES)
// =========================================================================

let tesseractScriptPromise: Promise<any> | null = null;

function loadScriptWithTimeout(url: string, timeoutMs: number = 10_000): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new Error('NO_DOM_ENVIRONMENT'));
      return;
    }
    const script = document.createElement('script');
    script.src = url;
    script.async = true;
    script.crossOrigin = 'anonymous';

    const timer = setTimeout(() => {
      script.onload = null;
      script.onerror = null;
      reject(new Error(`CDN_TIMEOUT:${url}`));
    }, timeoutMs);

    script.onload = () => {
      clearTimeout(timer);
      resolve();
    };
    script.onerror = () => {
      clearTimeout(timer);
      reject(new Error(`CDN_LOAD_ERROR:${url}`));
    };
    document.head.appendChild(script);
  });
}

async function ensureTesseractGlobal(): Promise<any> {
  if (typeof window === 'undefined') {
    throw new Error('NO_BROWSER_ENVIRONMENT');
  }
  const win = window as any;
  if (win.Tesseract && typeof win.Tesseract.createWorker === 'function') {
    return win.Tesseract;
  }

  if (!tesseractScriptPromise) {
    tesseractScriptPromise = (async () => {
      let lastErr: any = null;
      for (const cdnUrl of TESSERACT_CDN_URLS) {
        try {
          await loadScriptWithTimeout(cdnUrl, 10_000);
          if (win.Tesseract && typeof win.Tesseract.createWorker === 'function') {
            return win.Tesseract;
          }
        } catch (err) {
          lastErr = err;
        }
      }
      tesseractScriptPromise = null;
      throw lastErr || new Error('TESSERACT_CDN_UNAVAILABLE');
    })();
  }

  return tesseractScriptPromise;
}

/**
 * Default Browser/WKWebView single-worker adapter using lazy CDN Tesseract.js v5.
 */
function createBrowserTesseractAdapter(): TesseractRuntimeAdapter {
  let worker: any = null;
  let loadedLangs = '';
  let activeProgressCb: ((percent: number, stageLabel: string) => void) | undefined;

  return {
    async init(languages, onProgress) {
      activeProgressCb = onProgress;
      onProgress?.(8, 'Đang nạp bộ đọc OCR cục bộ...');
      const Tesseract = await ensureTesseractGlobal();

      const logger = (m: any) => {
        if (!activeProgressCb || !m) return;
        const progress = typeof m.progress === 'number' ? m.progress : 0;
        const status = String(m.status || '');
        if (status.includes('loading tesseract core')) {
          activeProgressCb(Math.min(30, Math.round(10 + progress * 20)), 'Đang khởi tạo lõi WASM...');
        } else if (status.includes('loading language traineddata')) {
          activeProgressCb(Math.min(58, Math.round(30 + progress * 28)), 'Đang nạp từ điển ngôn ngữ...');
        } else if (status.includes('recognizing text')) {
          activeProgressCb(Math.min(96, Math.round(60 + progress * 36)), 'Đang nhận dạng văn bản...');
        }
      };

      const tryCreate = async (langCode: string) => {
        const w = await Tesseract.createWorker(langCode, 1, { logger });
        return w;
      };

      try {
        worker = await tryCreate(languages);
        loadedLangs = languages;
      } catch (langErr) {
        // Fallback smoothly from vie+eng to eng if vie traineddata download fails
        if (languages !== 'eng') {
          onProgress?.(35, 'Chuyển dự phòng sang từ điển tiếng Anh...');
          worker = await tryCreate('eng');
          loadedLangs = 'eng';
        } else {
          throw langErr;
        }
      }

      return { languagesLoaded: loadedLangs, estimatedHeapMb: 48 };
    },

    async recognize(params) {
      if (!worker) {
        throw new Error('OCR_WORKER_NOT_INITIALIZED');
      }
      activeProgressCb = params.onProgress;
      params.onProgress?.(60, 'Đang quét văn bản trong ảnh...');
      const result = await worker.recognize(params.imageDataUrl);
      const rawText = String(result?.data?.text || '');
      const confidence =
        typeof result?.data?.confidence === 'number' && Number.isFinite(result.data.confidence)
          ? Math.max(0, Math.min(100, Math.round(result.data.confidence)))
          : 0;
      params.onProgress?.(100, 'Hoàn tất quét OCR');
      return {
        text: rawText,
        confidence,
        languagesUsed: loadedLangs || params.languages,
        estimatedHeapMb: 52,
      };
    },

    async terminate() {
      activeProgressCb = undefined;
      if (worker) {
        const ref = worker;
        worker = null;
        loadedLangs = '';
        try {
          await ref.terminate();
        } catch {
          // ignore
        }
      }
    },

    getEstimatedHeapMb() {
      return worker ? 52 : 0;
    },
  };
}

// =========================================================================
// SINGLETON 1-WORKER FIFO MANAGER + AUTO-IDLE RAM RECLAIM
// =========================================================================

let activePolicy: OcrRamPolicy = { ...DEFAULT_OCR_RAM_POLICY };
let customAdapter: TesseractRuntimeAdapter | null = null;
let browserAdapter: TesseractRuntimeAdapter | null = null;

let workerInitialized = false;
let workerLanguages = '';
let runtimeState: OcrRuntimeState = 'IDLE';
let inFlightCount = 0;
let queuedCount = 0;
let totalRuns = 0;
let runsSinceRecycle = 0;
let recycleCount = 0;
let idleReclaimCount = 0;
let estimatedHeapMb = 0;
let lastDurationMs = 0;
let lastRunAt: number | null = null;
let nextIdleReclaimAt: number | null = null;
let lastReclaimReason: OcrReclaimReason | undefined;

let idleTimer: ReturnType<typeof setTimeout> | null = null;
let isTabHidden = false;
let visibilityBound = false;
let serialQueue: Promise<void> = Promise.resolve();

function getAdapter(): TesseractRuntimeAdapter {
  if (customAdapter) return customAdapter;
  if (!browserAdapter) {
    browserAdapter = createBrowserTesseractAdapter();
  }
  return browserAdapter;
}

function clearIdleTimer(): void {
  if (idleTimer !== null) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  nextIdleReclaimAt = null;
}

function scheduleIdleReclaim(): void {
  clearIdleTimer();
  if (!workerInitialized || inFlightCount > 0) return;

  const ttlMs = isTabHidden ? activePolicy.hiddenTabTtlMs : activePolicy.idleTtlMs;
  if (!Number.isFinite(ttlMs) || ttlMs <= 0) return;

  nextIdleReclaimAt = Date.now() + ttlMs;
  const reason: OcrReclaimReason = isTabHidden ? 'hidden_tab' : 'idle_ttl';

  idleTimer = setTimeout(() => {
    idleTimer = null;
    nextIdleReclaimAt = null;
    if (inFlightCount === 0 && workerInitialized) {
      void terminateOcrWorker(reason);
    }
  }, ttlMs);

  // Avoid keeping Node process alive during tests
  if (typeof (idleTimer as any)?.unref === 'function') {
    (idleTimer as any).unref();
  }
}

function ensureVisibilityListener(): void {
  if (visibilityBound || typeof document === 'undefined' || typeof document.addEventListener !== 'function') {
    return;
  }
  visibilityBound = true;
  document.addEventListener('visibilitychange', () => {
    notifyOcrVisibilityChange(Boolean(document.hidden));
  });
}

export function notifyOcrVisibilityChange(hidden: boolean): void {
  isTabHidden = Boolean(hidden);
  if (workerInitialized && inFlightCount === 0) {
    scheduleIdleReclaim();
  }
}

/**
 * Terminates the active OCR Worker immediately, reclaiming RAM to 0 MB.
 */
export async function terminateOcrWorker(
  reason: OcrReclaimReason = 'manual'
): Promise<void> {
  clearIdleTimer();
  const wasInitialized = workerInitialized;
  const adapter = customAdapter || browserAdapter;

  workerInitialized = false;
  workerLanguages = '';
  runsSinceRecycle = 0;
  estimatedHeapMb = 0;
  runtimeState = 'IDLE';
  lastReclaimReason = reason;

  if (wasInitialized) {
    if (reason === 'idle_ttl' || reason === 'hidden_tab') {
      idleReclaimCount += 1;
    } else if (reason === 'run_limit') {
      recycleCount += 1;
    }
  }

  if (adapter) {
    try {
      await adapter.terminate();
    } catch {
      // ignore termination errors
    }
  }
}

export function getOcrMemoryTelemetry(): OcrMemoryTelemetry {
  return {
    state: runtimeState,
    activeLanguages: workerLanguages ? workerLanguages.split('+').filter(Boolean) : [],
    inFlightCount,
    queuedCount,
    totalRuns,
    runsSinceRecycle,
    recycleCount,
    idleReclaimCount,
    estimatedHeapMb: workerInitialized ? estimatedHeapMb : 0,
    lastDurationMs,
    lastRunAt,
    nextIdleReclaimAt,
    lastReclaimReason,
  };
}

/**
 * Injects a mock adapter for 100% offline deterministic testing in Node (train_simulator.js).
 * Passing null restores default Browser/WKWebView adapter and resets telemetry.
 */
export function setOcrRuntimeAdapterForTest(adapter: TesseractRuntimeAdapter | null): void {
  clearIdleTimer();
  if (customAdapter) {
    try {
      void customAdapter.terminate();
    } catch {
      // ignore
    }
  }
  customAdapter = adapter;
  workerInitialized = false;
  workerLanguages = '';
  runtimeState = 'IDLE';
  inFlightCount = 0;
  queuedCount = 0;
  totalRuns = 0;
  runsSinceRecycle = 0;
  recycleCount = 0;
  idleReclaimCount = 0;
  estimatedHeapMb = 0;
  lastDurationMs = 0;
  lastRunAt = null;
  nextIdleReclaimAt = null;
  lastReclaimReason = undefined;
  isTabHidden = false;
  serialQueue = Promise.resolve();
}

export function configureOcrRamPolicyForTest(policy?: Partial<OcrRamPolicy> | null): void {
  if (!policy) {
    activePolicy = { ...DEFAULT_OCR_RAM_POLICY };
    return;
  }
  activePolicy = {
    ...DEFAULT_OCR_RAM_POLICY,
    ...policy,
  };
}

function createAbortError(): Error {
  const err = new Error('OCR_ABORTED');
  err.name = 'AbortError';
  return err;
}

function raceWithTimeoutAndAbort<T>(
  promise: Promise<T>,
  timeoutMs: number,
  signal?: AbortSignal
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }

    let settled = false;
    const cleanup = () => {
      clearTimeout(timer);
      if (signal && onAbort) {
        signal.removeEventListener('abort', onAbort);
      }
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(createAbortError());
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      const err = new Error('OCR_TIMEOUT');
      err.name = 'TimeoutError';
      reject(err);
    }, Math.max(50, timeoutMs));

    if (typeof (timer as any)?.unref === 'function') {
      (timer as any).unref();
    }

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    promise.then(
      (val) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(val);
      },
      (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      }
    );
  });
}

/**
 * Runs local OCR on a single shared Worker via FIFO serial queue.
 * Never throws blocking UI errors; returns graceful { ok: false, fallbackReason } on timeout/offline/abort.
 */
export async function runLocalOcr(
  imageDataUrl: string,
  options: LocalOcrOptions = {}
): Promise<LocalOcrResult> {
  ensureVisibilityListener();
  const startedAt = Date.now();
  const requestedLangs = (options.languages || DEFAULT_OCR_LANGUAGES).trim() || DEFAULT_OCR_LANGUAGES;
  const shouldInvert = Boolean(options.shouldInvert);
  const timeoutMs = Math.max(
    100,
    Math.min(activePolicy.timeoutMs, options.timeoutMs ?? activePolicy.timeoutMs)
  );
  const { signal, onProgress } = options;

  if (!imageDataUrl || typeof imageDataUrl !== 'string') {
    return {
      ok: false,
      text: '',
      rawText: '',
      confidence: 0,
      durationMs: 0,
      inverted: shouldInvert,
      languagesUsed: requestedLangs,
      fallbackReason: 'EMPTY_IMAGE_INPUT',
    };
  }

  if (signal?.aborted) {
    return {
      ok: false,
      text: '',
      rawText: '',
      confidence: 0,
      durationMs: 0,
      inverted: shouldInvert,
      languagesUsed: requestedLangs,
      aborted: true,
      fallbackReason: 'ABORTED_BEFORE_QUEUE',
    };
  }

  queuedCount += 1;

  const taskPromise = serialQueue.then(async (): Promise<LocalOcrResult> => {
    queuedCount = Math.max(0, queuedCount - 1);

    if (signal?.aborted) {
      return {
        ok: false,
        text: '',
        rawText: '',
        confidence: 0,
        durationMs: Date.now() - startedAt,
        inverted: shouldInvert,
        languagesUsed: requestedLangs,
        aborted: true,
        fallbackReason: 'ABORTED_IN_QUEUE',
      };
    }

    clearIdleTimer();
    inFlightCount += 1;

    try {
      const adapter = getAdapter();

      // Recycle if language switched cleanly
      if (workerInitialized && workerLanguages && workerLanguages !== requestedLangs) {
        await terminateOcrWorker('language_switch');
      }

      // Preprocess on Canvas (grayscale, dark-mode invert, contrast, smart scaling)
      onProgress?.(4, shouldInvert ? 'Đang đảo màu nền tối & chuẩn hóa ảnh...' : 'Đang chuẩn hóa ảnh OCR...');
      const preprocessed = await raceWithTimeoutAndAbort(
        preprocessImageForOcr(imageDataUrl, { shouldInvert }),
        timeoutMs,
        signal
      );

      // Lazy initialize single worker if IDLE
      if (!workerInitialized) {
        runtimeState = 'LOADING_ENGINE';
        const initInfo = await raceWithTimeoutAndAbort(
          adapter.init(requestedLangs, onProgress),
          timeoutMs,
          signal
        );
        workerInitialized = true;
        workerLanguages = initInfo?.languagesLoaded || requestedLangs;
        estimatedHeapMb =
          initInfo?.estimatedHeapMb ?? adapter.getEstimatedHeapMb?.() ?? 48;
      }

      runtimeState = 'SCANNING';
      const recRes = await raceWithTimeoutAndAbort(
        adapter.recognize({
          imageDataUrl: preprocessed.dataUrl,
          languages: workerLanguages || requestedLangs,
          inverted: preprocessed.inverted,
          timeoutMs,
          signal,
          onProgress,
        }),
        timeoutMs,
        signal
      );

      const rawText = String(recRes?.text || '');
      const cleaned = cleanOcrText(rawText, MAX_CLEAN_OCR_CHARS);
      const confidence =
        typeof recRes?.confidence === 'number' && Number.isFinite(recRes.confidence)
          ? Math.max(0, Math.min(100, Math.round(recRes.confidence)))
          : 0;
      const durationMs = Math.max(1, Date.now() - startedAt);

      totalRuns += 1;
      runsSinceRecycle += 1;
      lastDurationMs = durationMs;
      lastRunAt = Date.now();
      estimatedHeapMb =
        recRes?.estimatedHeapMb ?? adapter.getEstimatedHeapMb?.() ?? Math.max(48, estimatedHeapMb);
      runtimeState = 'READY';

      // Auto-recycle worker cleanly after maxRunsBeforeRecycle runs
      if (runsSinceRecycle >= activePolicy.maxRunsBeforeRecycle) {
        await terminateOcrWorker('run_limit');
      }

      return {
        ok: true,
        text: cleaned,
        rawText,
        confidence,
        durationMs,
        inverted: preprocessed.inverted,
        languagesUsed: recRes?.languagesUsed || workerLanguages || requestedLangs,
      };
    } catch (err: any) {
      const durationMs = Math.max(1, Date.now() - startedAt);
      const isAbort = err?.name === 'AbortError' || signal?.aborted;
      const isTimeout = err?.name === 'TimeoutError' || String(err?.message || '').includes('OCR_TIMEOUT');

      if (isTimeout) {
        await terminateOcrWorker('timeout');
      } else if (!isAbort) {
        runtimeState = 'ERROR';
        await terminateOcrWorker('error_recovery');
      } else {
        runtimeState = workerInitialized ? 'READY' : 'IDLE';
      }

      return {
        ok: false,
        text: '',
        rawText: '',
        confidence: 0,
        durationMs,
        inverted: shouldInvert,
        languagesUsed: requestedLangs,
        aborted: isAbort,
        timedOut: isTimeout,
        fallbackReason: isAbort
          ? 'USER_ABORTED'
          : isTimeout
          ? 'OCR_TIMEOUT'
          : String(err?.message || 'OCR_ENGINE_UNAVAILABLE').slice(0, 120),
      };
    } finally {
      inFlightCount = Math.max(0, inFlightCount - 1);
      if (workerInitialized && inFlightCount === 0) {
        scheduleIdleReclaim();
      }
    }
  });

  // Chain next queue item without letting rejection break future runs
  serialQueue = taskPromise.then(
    () => undefined,
    () => undefined
  );

  return taskPromise;
}
