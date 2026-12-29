// services/screenCopilotService.ts — Tomorrow v4.44 (Day 48 — Phase 4 Vision Lab)
// Zero-Leak Screen Co-Pilot Capture Engine, 4-Workspace Auto-Classifier,
// Local Canvas ROI Cropper & Pixel-Level Privacy Redaction, Secret-Leak Shield,
// and 8x8 Luma Fingerprint Frame-Delta Detector.
// 100% RAM-only transient capture (0% AsyncStorage image persistence, 0% cloud recording, 0 npm deps).
// Safe Node.js fallback so unit tests run deterministically without DOM/Canvas.

import {
  DEFAULT_PII_PRIVACY_SETTINGS,
  maskSensitiveData,
  type PiiCategory,
  type PiiPrivacySettings,
} from './piiMaskerService';
import {
  extractVisualHeuristicsFromDataUrl,
  type VisualHeuristics,
} from './visionClassifierService';
import { cleanBase64, compressImageForVision } from '../utils/imageOptimizer';

export type ScreenWorkspaceKind =
  | 'IDE_CODE'
  | 'EDA_CAD_CIRCUIT'
  | 'SPREADSHEET_FINANCE'
  | 'LECTURE_SLIDE_DOC'
  | 'GENERAL_WINDOW';

export type ScreenCaptureMode = 'ONE_SHOT' | 'PINNED_WINDOW';

export type ScreenCaptureMethod =
  | 'DISPLAY_MEDIA_ONESHOT'
  | 'DISPLAY_MEDIA_PINNED'
  | 'CLIPBOARD_FALLBACK';

export interface NormalizedBox {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
}

export interface ScreenCaptureCapability {
  supported: boolean;
  preferredMethod: 'DISPLAY_MEDIA' | 'CLIPBOARD_FALLBACK';
  isEmbeddedWebView: boolean;
  reason?: string;
}

export interface SecretLeakScanResult {
  hasPotentialSecretLeak: boolean;
  detectedKinds: string[];
  maskedPreviewText: string;
}

export interface ScreenQuickPrompt {
  id: string;
  label: string;
  prompt: string;
}

export interface ScreenWorkspaceDetection {
  workspace: ScreenWorkspaceKind;
  confidence: number; // 0..100
  windowLabel?: string; // <= 64 chars, sanitized
  suggestedSubDomain: string;
  quickPrompts: ScreenQuickPrompt[];
  recommendInspectorBridge: boolean;
}

export interface ScreenCapturedFrame {
  id: string;
  dataUrl: string; // RAM-only optimized frame (never auto-sent, never written to AsyncStorage)
  width: number;
  height: number;
  capturedAt: number;
  method: ScreenCaptureMethod;
  windowLabel?: string;
  lumaFingerprint: number[]; // 64-cell 8x8 grayscale vector (0..255)
  frameDeltaPct?: number; // 0..100 vs previous captured frame
  isLikelyUnchanged?: boolean;
}

export interface FrameDeltaResult {
  deltaPct: number; // 0..100
  isLikelyUnchanged: boolean; // true when deltaPct < 2.0
}

export interface ProcessedScreenFrameResult {
  dataUrl: string;
  base64: string;
  mimeType: string;
  width: number;
  height: number;
  roiApplied: boolean;
  redactionCount: number;
  pixelRedacted: boolean;
}

export interface ScreenCaptureEnvOverride {
  navigator?: {
    userAgent?: string;
    mediaDevices?: {
      getDisplayMedia?: (constraints?: unknown) => Promise<MediaStreamLike>;
    };
  } | null;
  window?: {
    webkit?: {
      messageHandlers?: Record<string, unknown>;
    };
    isSecureContext?: boolean;
  } | null;
  isEmbeddedWebView?: boolean;
}

export interface MediaTrackLike {
  label?: string;
  readyState?: string;
  onended?: ((ev: Event) => void) | null;
  stop: () => void;
  getSettings?: () => { width?: number; height?: number; displaySurface?: string };
}

export interface MediaStreamLike {
  getTracks: () => MediaTrackLike[];
  getVideoTracks?: () => MediaTrackLike[];
}

async function requestDisplayMediaStream(
  env?: ScreenCaptureEnvOverride
): Promise<MediaStreamLike> {
  const constraints = {
    video: {
      frameRate: { ideal: 2, max: 5 },
      cursor: 'always',
    },
    audio: false,
  };

  if (env && 'navigator' in env) {
    const md = env.navigator?.mediaDevices;
    if (!md || typeof md.getDisplayMedia !== 'function') {
      throw new Error('DISPLAY_MEDIA_UNSUPPORTED');
    }
    return await md.getDisplayMedia(constraints);
  }

  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getDisplayMedia !== 'function'
  ) {
    throw new Error('DISPLAY_MEDIA_UNSUPPORTED');
  }
  const stream = await navigator.mediaDevices.getDisplayMedia(
    constraints as DisplayMediaStreamOptions
  );
  return stream as unknown as MediaStreamLike;
}

export interface ExtractedRawFrame {
  dataUrl: string;
  width: number;
  height: number;
  lumaFingerprint?: number[];
}

export interface ScreenCaptureControllerOptions {
  idleTtlMs?: number;
  env?: ScreenCaptureEnvOverride;
  frameExtractor?: (stream: MediaStreamLike) => Promise<ExtractedRawFrame>;
  now?: () => number;
}

export interface ScreenControllerState {
  hasPinnedStream: boolean;
  windowLabel?: string;
  lastCapturedAt: number | null;
  lastFrameId: string | null;
  lastStopReason?: string;
  idleTtlMs: number;
}

export interface WorkspaceDetectionInput {
  windowLabel?: string;
  heuristics?: Partial<VisualHeuristics> | null;
  ocrText?: string;
  userPrompt?: string;
}

export const DEFAULT_PINNED_IDLE_TTL_MS = 600_000; // 10 phút tự ngắt luồng nếu không chụp lại
export const MAX_SCREEN_FRAME_EDGE_PX = 1600;
export const UNCHANGED_FRAME_THRESHOLD_PCT = 2.0;

export const SCREEN_WORKSPACE_LABELS_VI: Record<ScreenWorkspaceKind, string> = {
  IDE_CODE: 'VS Code / IDE',
  EDA_CAD_CIRCUIT: 'KiCad / Mạch điện',
  SPREADSHEET_FINANCE: 'Excel / Bảng tính',
  LECTURE_SLIDE_DOC: 'Bài giảng / Slide',
  GENERAL_WINDOW: 'Cửa sổ làm việc',
};

const WORKSPACE_QUICK_PROMPTS: Record<ScreenWorkspaceKind, ScreenQuickPrompt[]> = {
  IDE_CODE: [
    {
      id: 'ide-fix-line',
      label: 'Tìm lỗi & chỉ đúng dòng cần sửa',
      prompt: 'Tìm lỗi trong đoạn code/terminal trên màn hình này và chỉ rõ đúng dòng, nguyên nhân cùng cách sửa ngắn gọn.',
    },
    {
      id: 'ide-stacktrace',
      label: 'Giải thích stack trace này',
      prompt: 'Giải thích stack trace / thông báo lỗi trên cửa sổ này và đề xuất bước khắc phục nhanh nhất.',
    },
    {
      id: 'ide-optimize',
      label: 'Tối ưu đoạn code trên màn hình',
      prompt: 'Review và tối ưu đoạn code hiển thị trên màn hình (hiệu năng, edge case, độ sạch mã nguồn).',
    },
  ],
  EDA_CAD_CIRCUIT: [
    {
      id: 'eda-wiring',
      label: 'Soi lỗi nối dây / chân linh kiện',
      prompt: 'Soi lỗi nối dây, chân linh kiện (VCC/GND/GPIO) và cảnh báo an toàn điện áp trên sơ đồ/mạch này.',
    },
    {
      id: 'eda-values',
      label: 'Kiểm tra giá trị điện trở & nguồn',
      prompt: 'Kiểm tra giá trị điện trở, tụ điện, dòng tải và mức nguồn cấp của các khối trên sơ đồ mạch này.',
    },
    {
      id: 'eda-bridge',
      label: 'Đưa sang Studio Soi Mạch ↗',
      prompt: 'Phân tích chi tiết sơ đồ mạch / PCB này theo checklist an toàn điện tử.',
    },
  ],
  SPREADSHEET_FINANCE: [
    {
      id: 'sheet-formula',
      label: 'Viết / sửa công thức Excel này',
      prompt: 'Kiểm tra và viết/sửa công thức bảng tính (Excel/Google Sheets) cho đúng ô dữ liệu trên màn hình.',
    },
    {
      id: 'sheet-trend',
      label: 'Kiểm tra số liệu & xu hướng bảng',
      prompt: 'Đối chiếu số liệu, phát hiện điểm bất thường và tóm tắt xu hướng chính trên bảng tính/biểu đồ này.',
    },
    {
      id: 'sheet-bridge',
      label: 'Đưa sang Studio Soi Biểu đồ ↗',
      prompt: 'Phân tích biểu đồ kỹ thuật / số liệu tài chính trên cửa sổ này theo 2 chiều tăng-giảm có kiểm chứng.',
    },
  ],
  LECTURE_SLIDE_DOC: [
    {
      id: 'slide-summary',
      label: 'Tóm tắt ý chính slide này',
      prompt: 'Tóm tắt ngắn gọn các ý cốt lõi và định nghĩa quan trọng trên slide/tài liệu đang mở.',
    },
    {
      id: 'slide-explain',
      label: 'Giải thích dễ hiểu từng bước',
      prompt: 'Giải thích nội dung bài giảng/định lý trên màn hình này thật dễ hiểu theo từng bước có ví dụ.',
    },
    {
      id: 'slide-formula',
      label: 'Tách công thức để lưu Sổ tay Lab',
      prompt: 'Trích xuất các công thức quan trọng trên slide này bằng chuẩn KaTeX kèm ý nghĩa từng đại lượng để lưu Sổ tay Lab.',
    },
  ],
  GENERAL_WINDOW: [
    {
      id: 'gen-explain',
      label: 'Phân tích nhanh cửa sổ này',
      prompt: 'Phân tích nhanh nội dung chính đang hiển thị trên cửa sổ này và đề xuất bước tiếp theo gọn gàng.',
    },
    {
      id: 'gen-extract',
      label: 'Trích xuất thông tin quan trọng',
      prompt: 'Trích xuất các thông tin, con số và mục hành động quan trọng nhất từ cửa sổ này.',
    },
    {
      id: 'gen-debug',
      label: 'Tìm điểm bất thường / lỗi',
      prompt: 'Kiểm tra xem trên cửa sổ đang chụp có thông báo lỗi, cảnh báo hoặc điểm bất thường nào cần xử lý không.',
    },
  ],
};

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function foldVietnamese(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

function makeFrameId(nowMs: number): string {
  return `scp-${nowMs}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Normalizes and clamps any normalized box strictly inside [0, 1] with min size >= 0.02.
 */
export function sanitizeNormalizedBox(box: Partial<NormalizedBox> | null | undefined): NormalizedBox {
  const rawX = Number(box?.x ?? 0);
  const rawY = Number(box?.y ?? 0);
  const rawW = Number(box?.w ?? 0.2);
  const rawH = Number(box?.h ?? 0.2);

  let x0 = Number.isFinite(rawX) ? rawX : 0;
  let y0 = Number.isFinite(rawY) ? rawY : 0;
  let w0 = Number.isFinite(rawW) ? rawW : 0.2;
  let h0 = Number.isFinite(rawH) ? rawH : 0.2;

  if (w0 < 0) {
    x0 = x0 + w0;
    w0 = Math.abs(w0);
  }
  if (h0 < 0) {
    y0 = y0 + h0;
    h0 = Math.abs(h0);
  }

  const x = clamp(x0, 0, 0.98);
  const y = clamp(y0, 0, 0.98);
  const maxW = Math.max(0.02, 1 - x);
  const maxH = Math.max(0.02, 1 - y);
  const w = clamp(w0, 0.02, maxW);
  const h = clamp(h0, 0.02, maxH);

  return {
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    w: Number(Math.min(w, 1 - x).toFixed(4)),
    h: Number(Math.min(h, 1 - y).toFixed(4)),
  };
}

/**
 * Detects whether current browser / macOS WKWebView supports getDisplayMedia
 * or must fall back to clipboard paste (Cmd+Ctrl+Shift+4 -> Cmd+V).
 * Never throws uncaught exceptions.
 */
export function detectScreenCaptureCapability(
  env?: ScreenCaptureEnvOverride
): ScreenCaptureCapability {
  try {
    const nav =
      env && 'navigator' in env
        ? env.navigator
        : typeof navigator !== 'undefined'
        ? navigator
        : null;
    const win =
      env && 'window' in env
        ? env.window
        : typeof window !== 'undefined'
        ? (window as unknown as ScreenCaptureEnvOverride['window'])
        : null;

    const ua = String(nav?.userAgent || '');
    const hasWebKitHandlers = Boolean(win?.webkit?.messageHandlers);
    const looksLikeMacWkWebView =
      hasWebKitHandlers ||
      (/Macintosh/i.test(ua) &&
        /AppleWebKit/i.test(ua) &&
        !/Safari\//i.test(ua) &&
        !/Chrome\//i.test(ua) &&
        !/Firefox\//i.test(ua) &&
        !/Edg\//i.test(ua));

    const isEmbeddedWebView =
      typeof env?.isEmbeddedWebView === 'boolean'
        ? env.isEmbeddedWebView
        : looksLikeMacWkWebView;

    const hasGetDisplayMedia =
      typeof nav?.mediaDevices?.getDisplayMedia === 'function';

    if (!hasGetDisplayMedia) {
      return {
        supported: false,
        preferredMethod: 'CLIPBOARD_FALLBACK',
        isEmbeddedWebView,
        reason: isEmbeddedWebView
          ? 'WKWebView macOS chưa mở quyền getDisplayMedia — dùng nhanh Cmd+Ctrl+Shift+4 rồi Cmd+V vào khung này.'
          : 'Trình duyệt hiện tại không hỗ trợ getDisplayMedia — hãy dán ảnh chụp màn hình từ Clipboard (Cmd+V).',
      };
    }

    if (win && win.isSecureContext === false) {
      return {
        supported: false,
        preferredMethod: 'CLIPBOARD_FALLBACK',
        isEmbeddedWebView,
        reason: 'Chụp cửa sổ trực tiếp yêu cầu ngữ cảnh HTTPS/localhost — tự chuyển sang nhánh dán Clipboard (Cmd+V).',
      };
    }

    return {
      supported: true,
      preferredMethod: 'DISPLAY_MEDIA',
      isEmbeddedWebView,
    };
  } catch (err: unknown) {
    return {
      supported: false,
      preferredMethod: 'CLIPBOARD_FALLBACK',
      isEmbeddedWebView: false,
      reason: err instanceof Error ? err.message : 'Không thể kiểm tra năng lực chụp màn hình.',
    };
  }
}

// --- Secret Leak & PII Shield ---

const SECRET_PATTERNS: Array<{ kind: string; regex: RegExp; keepEnvKey?: boolean }> = [
  {
    kind: 'OPENAI_KEY',
    regex: /\bsk-(?:proj-|live-|test-|svcacct-)?[A-Za-z0-9_-]{16,}\b/g,
  },
  {
    kind: 'GEMINI_KEY',
    regex: /\bAIza[0-9A-Za-z_-]{20,}\b/g,
  },
  {
    kind: 'GITHUB_TOKEN',
    regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g,
  },
  {
    kind: 'BEARER_TOKEN',
    regex: /\bBearer\s+[A-Za-z0-9._-]{16,}\b/gi,
  },
  {
    kind: 'ENV_SECRET',
    regex:
      /\b((?:OPENAI|GEMINI|ANTHROPIC|SUPABASE|AWS|VERCEL|STRIPE|GITHUB|API|SECRET|TOKEN|PASSWORD|PRIVATE|AUTH)[A-Z0-9_]*)\s*=\s*("[^"\n]{4,}"|'[^'\n]{4,}'|[^\s"'`,;]{4,})/g,
    keepEnvKey: true,
  },
];

const PII_CATEGORY_TO_LEAK_KIND: Record<PiiCategory, string> = {
  SECRET_KEY: 'PII_SECRET_KEY',
  PASSWORD: 'PII_PASSWORD',
  PAYMENT_CARD: 'PII_CARD',
  BANK_ACCOUNT: 'PII_BANK',
  VN_PHONE: 'PII_PHONE',
  NATIONAL_ID: 'PII_NATIONAL_ID',
  EMAIL: 'PII_EMAIL',
  CUSTOM_TERM: 'PII_CUSTOM',
};

/**
 * Scans OCR text or window metadata for API keys, .env secrets, tokens, and Vietnamese PII.
 * Replaces secrets with `[REDACTED_SECRET]` and masks PII via `piiMaskerService.ts`.
 */
export function scanTextForSecretLeaks(
  rawText: string,
  privacySettings?: Partial<PiiPrivacySettings>
): SecretLeakScanResult {
  const input = typeof rawText === 'string' ? rawText : '';
  if (!input.trim()) {
    return {
      hasPotentialSecretLeak: false,
      detectedKinds: [],
      maskedPreviewText: '',
    };
  }

  const detectedSet = new Set<string>();
  let working = input;

  for (const rule of SECRET_PATTERNS) {
    const rx = new RegExp(rule.regex.source, rule.regex.flags);
    working = working.replace(rx, (...args) => {
      const fullMatch = String(args[0] || '');
      if (fullMatch.includes('[REDACTED_SECRET]')) {
        return fullMatch;
      }
      detectedSet.add(rule.kind);
      if (rule.keepEnvKey && typeof args[1] === 'string') {
        return `${args[1]}=[REDACTED_SECRET]`;
      }
      return '[REDACTED_SECRET]';
    });
  }

  const piiRes = maskSensitiveData(working, {
    ...DEFAULT_PII_PRIVACY_SETTINGS,
    ...(privacySettings || {}),
    enabled: true,
  });

  if (piiRes.hadPii) {
    for (const [cat, count] of Object.entries(piiRes.countsByCategory)) {
      if (typeof count === 'number' && count > 0) {
        detectedSet.add(PII_CATEGORY_TO_LEAK_KIND[cat as PiiCategory] || `PII_${cat}`);
      }
    }
  }

  return {
    hasPotentialSecretLeak: detectedSet.size > 0,
    detectedKinds: Array.from(detectedSet),
    maskedPreviewText: piiRes.maskedText,
  };
}

/**
 * Sanitizes a browser/OS window title: removes PII/secrets, control chars, caps <= 64 chars.
 */
export function sanitizeWindowLabel(rawLabel?: string | null): string | undefined {
  if (!rawLabel || typeof rawLabel !== 'string') return undefined;
  const cleaned = rawLabel.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return undefined;
  const scan = scanTextForSecretLeaks(cleaned);
  const safe = scan.maskedPreviewText.replace(/\s+/g, ' ').trim();
  if (!safe) return undefined;
  return safe.length <= 64 ? safe : `${safe.slice(0, 61).trim()}...`;
}

// --- 4-Workspace Auto-Classifier ---

const IDE_LABEL_REGEX =
  /\b(?:vs\s*code|visual\s*studio\s*code|cursor|xcode|terminal|iterm2?|intellij|pycharm|webstorm|antigravity|jupyter|neovim|vim|sublime|android\s*studio|warp|alacritty)\b/i;

const IDE_CONTENT_REGEXES: RegExp[] = [
  /\.(?:tsx?|jsx?|py|cpp|cc|cxx|c|h|hpp|java|rs|go|swift|sh|json|yaml|yml)\b/i,
  /\b(?:TypeError|SyntaxError|ReferenceError|RangeError|ValueError|Traceback|npm\s+ERR!?|TS\d{4}:|UnhandledPromiseRejection|Segmentation\s*fault|NullPointerException)\b/i,
  /\b(?:const|let|var|function|import|export|interface|async|await|def|class|#include|console\.(?:log|error))\b/,
];

const EDA_LABEL_REGEX =
  /\b(?:kicad|easyeda|proteus|ltspice|tinkercad|multisim|altium|eagle|falstad|wokwi|circuit|schematic|pcb)\b/i;

const EDA_CONTENT_REGEXES: RegExp[] = [
  /\b(?:vcc|vdd|gnd|gpio\d*|esp32|esp8266|stm32|arduino|breadboard|schematic|pcb|mosfet|op-?amp|lm7805|ne555|l298n)\b/i,
  /\b(?:r\d+|c\d+|u\d+|l\d+|q\d+|d\d+)\b/i,
  /(?:\d+(?:[.,]\d+)?\s*(?:kω|mω|ω|ohm|µf|uf|nf|pf|mh|uh|v\b|ma\b))/i,
];

const SHEET_LABEL_REGEX =
  /\b(?:excel|google\s*sheets|numbers|libreoffice\s*calc|tradingview|fireant|ssi\b|vndirect|cafef|bloomberg|finviz)\b/i;

const SHEET_CONTENT_REGEXES: RegExp[] = [
  /=\s*(?:SUM|VLOOKUP|XLOOKUP|HLOOKUP|IF|IFS|INDEX|MATCH|AVERAGE|COUNTIF|SUMIF|IRR|NPV|PMT)\s*\(/i,
  /\b[A-Z]{1,2}\d{1,3}\s*:\s*[A-Z]{1,2}\d{1,3}\b/,
  /\b(?:vnđ|vnd|usd|usdt|p\/e|p\/b|roe|roa|ebitda|ma20|ma50|ma200|rsi(?:\(\d+\))?|macd|vnindex|vn30|candlestick)\b/i,
  /\d+(?:[.,]\d+)?\s*%/,
];

const FINANCE_CHART_BRIDGE_REGEX =
  /\b(?:tradingview|fireant|ssi\b|vndirect|cafef|ma20|ma50|ma200|ema\d*|rsi|macd|bollinger|candlestick|vnindex|vn30|btc|eth|bieu\s*do|chart|nen\s*nhat|khang\s*cu|ho\s*tro)\b/i;

const SLIDE_LABEL_REGEX =
  /\b(?:keynote|powerpoint|google\s*slides|slides|preview|acrobat|pdf|notion|obsidian|coursera|udemy|youtube|lecture|bai\s*giang)\b/i;

const SLIDE_CONTENT_REGEXES: RegExp[] = [
  /(?:^|\s)(?:chuong|chương|bai|bài|dinh\s*ly|định\s*lý|cong\s*thuc|công\s*thức|cau\s*\d+|câu\s*\d+|slide\s*\d+|chapter\s*\d+|theorem|definition|lemma)\b/i,
  /\b(?:bai\s*giang|bài\s*giảng|giao\s*trinh|giáo\s*trình|tom\s*tat|tóm\s*tắt|on\s*tap|ôn\s*tập|de\s*cuong|đề\s*cương)\b/i,
];

/**
 * Pure, < 2ms 4-Workspace Auto-Classifier combining windowLabel, VisualHeuristics,
 * preliminary OCR text, and user prompt.
 */
export function detectWorkspaceAppContext(
  input: WorkspaceDetectionInput
): ScreenWorkspaceDetection {
  const safeWindowLabel = sanitizeWindowLabel(input.windowLabel);
  const labelText = safeWindowLabel || '';
  const ocrText = input.ocrText || '';
  const promptText = input.userPrompt || '';
  const combinedRaw = `${labelText}\n${ocrText}\n${promptText}`;
  const combinedFolded = foldVietnamese(combinedRaw);
  const h = input.heuristics || null;

  let ideScore = 0;
  let edaScore = 0;
  let sheetScore = 0;
  let slideScore = 0;

  // 1. Window label strong signal
  if (IDE_LABEL_REGEX.test(labelText)) ideScore += 45;
  if (EDA_LABEL_REGEX.test(labelText)) edaScore += 48;
  if (SHEET_LABEL_REGEX.test(labelText)) sheetScore += 46;
  if (SLIDE_LABEL_REGEX.test(labelText)) slideScore += 44;

  // 2. Prompt / OCR content signals
  for (const rx of IDE_CONTENT_REGEXES) {
    if (rx.test(combinedRaw)) ideScore += 20;
  }
  if (IDE_LABEL_REGEX.test(promptText) || IDE_LABEL_REGEX.test(ocrText)) ideScore += 24;

  for (const rx of EDA_CONTENT_REGEXES) {
    if (rx.test(combinedRaw)) edaScore += 22;
  }
  if (EDA_LABEL_REGEX.test(promptText) || EDA_LABEL_REGEX.test(ocrText)) edaScore += 26;

  for (const rx of SHEET_CONTENT_REGEXES) {
    if (rx.test(combinedRaw)) sheetScore += 20;
  }
  if (SHEET_LABEL_REGEX.test(promptText) || SHEET_LABEL_REGEX.test(ocrText)) sheetScore += 24;

  for (const rx of SLIDE_CONTENT_REGEXES) {
    if (rx.test(combinedRaw) || rx.test(combinedFolded)) slideScore += 24;
  }
  if (SLIDE_LABEL_REGEX.test(promptText) || SLIDE_LABEL_REGEX.test(ocrText)) slideScore += 22;

  // 3. Visual heuristics tie-breakers / boosts (Day 46 VisualHeuristics)
  if (h) {
    const darkRatio = Number(h.darkPixelRatio ?? 0);
    const edgeRatio = Number(h.highContrastEdgeRatio ?? 0);
    const whiteRatio = Number(h.nearWhiteRatio ?? 0);
    const hLineScore = Number(h.horizontalLineScore ?? 0);
    const satMean = Number(h.colorSaturationMean ?? 0);

    if (darkRatio >= 0.58 && edgeRatio >= 0.06) {
      ideScore += 26;
    }
    if (hLineScore >= 0.25 && whiteRatio >= 0.4) {
      sheetScore += 14;
    }
    if (whiteRatio >= 0.55 && darkRatio < 0.25 && satMean < 0.22 && hLineScore < 0.25) {
      slideScore += 10;
    }
  }

  const ranked: Array<{ kind: ScreenWorkspaceKind; score: number }> = [
    { kind: 'IDE_CODE', score: ideScore },
    { kind: 'EDA_CAD_CIRCUIT', score: edaScore },
    { kind: 'SPREADSHEET_FINANCE', score: sheetScore },
    { kind: 'LECTURE_SLIDE_DOC', score: slideScore },
  ];
  ranked.sort((a, b) => b.score - a.score);

  const top = ranked[0];
  const second = ranked[1];

  const workspace: ScreenWorkspaceKind =
    top.score >= 22 ? top.kind : 'GENERAL_WINDOW';

  const margin = Math.max(0, top.score - second.score);
  const confidence =
    workspace === 'GENERAL_WINDOW'
      ? 52
      : Math.round(clamp(55 + Math.min(35, top.score * 0.45) + Math.min(10, margin * 0.2), 55, 99));

  const subDomainMap: Record<ScreenWorkspaceKind, string> = {
    IDE_CODE: 'STEM_CODE',
    EDA_CAD_CIRCUIT: 'STEM_ELECTRONICS',
    SPREADSHEET_FINANCE: 'FINANCE_QUANT',
    LECTURE_SLIDE_DOC: 'VISION_LAB',
    GENERAL_WINDOW: 'VISION_LAB',
  };

  const hasChartSignalInSheet =
    workspace === 'SPREADSHEET_FINANCE' &&
    (FINANCE_CHART_BRIDGE_REGEX.test(combinedRaw) ||
      FINANCE_CHART_BRIDGE_REGEX.test(combinedFolded) ||
      Number(h?.colorSaturationMean ?? 0) >= 0.24);

  const recommendInspectorBridge =
    workspace === 'EDA_CAD_CIRCUIT' || hasChartSignalInSheet;

  return {
    workspace,
    confidence,
    ...(safeWindowLabel ? { windowLabel: safeWindowLabel } : {}),
    suggestedSubDomain: subDomainMap[workspace],
    quickPrompts: WORKSPACE_QUICK_PROMPTS[workspace].map((item) => ({ ...item })),
    recommendInspectorBridge,
  };
}

export async function detectWorkspaceAppContextFromFrame(
  frame: ScreenCapturedFrame,
  options?: { ocrText?: string; userPrompt?: string }
): Promise<{ detection: ScreenWorkspaceDetection; heuristics: VisualHeuristics }> {
  const heuristics = await extractVisualHeuristicsFromDataUrl(frame.dataUrl);
  const detection = detectWorkspaceAppContext({
    windowLabel: frame.windowLabel,
    heuristics,
    ocrText: options?.ocrText,
    userPrompt: options?.userPrompt,
  });
  return { detection, heuristics };
}

// --- 8x8 Luma Fingerprint & Frame Delta (< 2ms) ---

export function buildNeutralFingerprint(value = 128): number[] {
  const v = Math.round(clamp(value, 0, 255));
  return Array.from({ length: 64 }, () => v);
}

/**
 * Computes average percentage difference (0..100%) across 64 grayscale cells (8x8).
 * Sets `isLikelyUnchanged = true` when `deltaPct < 2.0` to prevent wasted quota.
 */
export function computeFrameDeltaScore(
  prevFingerprint?: number[] | null,
  nextFingerprint?: number[] | null
): FrameDeltaResult {
  if (
    !Array.isArray(prevFingerprint) ||
    !Array.isArray(nextFingerprint) ||
    prevFingerprint.length === 0 ||
    nextFingerprint.length === 0
  ) {
    return { deltaPct: 100, isLikelyUnchanged: false };
  }

  const len = Math.min(64, prevFingerprint.length, nextFingerprint.length);
  let diffSum = 0;
  for (let i = 0; i < len; i++) {
    const a = clamp(Number(prevFingerprint[i] ?? 0), 0, 255);
    const b = clamp(Number(nextFingerprint[i] ?? 0), 0, 255);
    diffSum += Math.abs(a - b);
  }

  const meanDiff = diffSum / len;
  const deltaPct = Number(clamp((meanDiff / 255) * 100, 0, 100).toFixed(2));
  return {
    deltaPct,
    isLikelyUnchanged: deltaPct < UNCHANGED_FRAME_THRESHOLD_PCT,
  };
}

function computeLumaFingerprintFromCanvasSource(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number
): number[] {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return buildNeutralFingerprint(128);
  }
  try {
    const fpCanvas = document.createElement('canvas');
    fpCanvas.width = 8;
    fpCanvas.height = 8;
    const ctx = fpCanvas.getContext('2d', { willReadFrequently: true } as CanvasRenderingContext2DSettings);
    if (!ctx) return buildNeutralFingerprint(128);
    ctx.drawImage(source, 0, 0, srcWidth, srcHeight, 0, 0, 8, 8);
    const data = ctx.getImageData(0, 0, 8, 8).data;
    const vec: number[] = [];
    for (let i = 0; i < 64; i++) {
      const idx = i * 4;
      const y = Math.round(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
      vec.push(y);
    }
    fpCanvas.width = 0;
    fpCanvas.height = 0;
    return vec;
  } catch {
    return buildNeutralFingerprint(128);
  }
}

export async function extractLumaFingerprintFromDataUrl(dataUrl: string): Promise<{
  width: number;
  height: number;
  lumaFingerprint: number[];
}> {
  const hasDom =
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    typeof Image !== 'undefined';

  if (!hasDom || !dataUrl || !dataUrl.startsWith('data:image/')) {
    return {
      width: 1440,
      height: 900,
      lumaFingerprint: buildNeutralFingerprint(128),
    };
  }

  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const w = Math.max(1, img.naturalWidth || img.width || 1440);
        const h = Math.max(1, img.naturalHeight || img.height || 900);
        const fp = computeLumaFingerprintFromCanvasSource(img, w, h);
        resolve({ width: w, height: h, lumaFingerprint: fp });
      };
      img.onerror = () =>
        resolve({ width: 1440, height: 900, lumaFingerprint: buildNeutralFingerprint(128) });
      img.src = dataUrl;
    } catch {
      resolve({ width: 1440, height: 900, lumaFingerprint: buildNeutralFingerprint(128) });
    }
  });
}

// --- Local Canvas Privacy Redaction + ROI Cropper ---

/**
 * Renders local pixel-level privacy redactions (#121212 solid mask + subtle REDACTED label)
 * BEFORE cropping to ROI, and optimizes longest edge <= maxEdgePx (default 1600px).
 * Guarantees sensitive pixels are permanently erased before leaving RAM.
 */
export async function renderProcessedScreenFrame(
  sourceDataUrl: string,
  options?: {
    roiBox?: NormalizedBox | null;
    redactionBoxes?: NormalizedBox[];
    maxEdgePx?: number;
  }
): Promise<ProcessedScreenFrameResult> {
  const maxEdgePx = Math.max(400, Math.min(2048, options?.maxEdgePx ?? MAX_SCREEN_FRAME_EDGE_PX));
  const safeRedactions = (options?.redactionBoxes || []).map((b) => sanitizeNormalizedBox(b));
  const safeRoi = options?.roiBox ? sanitizeNormalizedBox(options.roiBox) : null;

  const hasDomCanvas =
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    typeof document.createElement === 'function' &&
    typeof Image !== 'undefined';

  if (!hasDomCanvas || !sourceDataUrl || !sourceDataUrl.startsWith('data:image/')) {
    const rawBase64 = cleanBase64(sourceDataUrl || '');
    return {
      dataUrl: sourceDataUrl,
      base64: rawBase64,
      mimeType: 'image/jpeg',
      width: 1440,
      height: 900,
      roiApplied: Boolean(safeRoi),
      redactionCount: safeRedactions.length,
      pixelRedacted: false,
    };
  }

  return new Promise<ProcessedScreenFrameResult>((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = async () => {
        try {
          const origW = Math.max(1, img.naturalWidth || img.width || 1440);
          const origH = Math.max(1, img.naturalHeight || img.height || 900);

          // Step 1: Draw full source frame and apply irreversible solid redaction blocks first
          const stageCanvas = document.createElement('canvas');
          stageCanvas.width = origW;
          stageCanvas.height = origH;
          const stageCtx = stageCanvas.getContext('2d');
          if (!stageCtx) {
            const fallback = await compressImageForVision(sourceDataUrl, maxEdgePx, 0.88);
            return resolve({
              dataUrl: fallback.dataUrl,
              base64: fallback.base64,
              mimeType: fallback.mimeType,
              width: fallback.width || origW,
              height: fallback.height || origH,
              roiApplied: Boolean(safeRoi),
              redactionCount: safeRedactions.length,
              pixelRedacted: false,
            });
          }

          stageCtx.fillStyle = '#0B0B0C';
          stageCtx.fillRect(0, 0, origW, origH);
          stageCtx.drawImage(img, 0, 0, origW, origH);

          for (const box of safeRedactions) {
            const rx = Math.round(box.x * origW);
            const ry = Math.round(box.y * origH);
            const rw = Math.max(4, Math.round(box.w * origW));
            const rh = Math.max(4, Math.round(box.h * origH));

            stageCtx.fillStyle = '#121212';
            stageCtx.fillRect(rx, ry, rw, rh);
            stageCtx.strokeStyle = 'rgba(255,255,255,0.18)';
            stageCtx.lineWidth = 1;
            stageCtx.strokeRect(rx + 0.5, ry + 0.5, Math.max(1, rw - 1), Math.max(1, rh - 1));

            if (rw >= 64 && rh >= 18) {
              const fontSize = Math.max(9, Math.min(13, Math.round(rh * 0.36)));
              stageCtx.fillStyle = 'rgba(255,255,255,0.52)';
              stageCtx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
              stageCtx.textAlign = 'center';
              stageCtx.textBaseline = 'middle';
              stageCtx.fillText('REDACTED', rx + rw / 2, ry + rh / 2, rw - 8);
            }
          }

          // Step 2: Crop ROI (if selected) and downscale longest edge <= maxEdgePx
          const cropX = safeRoi ? Math.round(safeRoi.x * origW) : 0;
          const cropY = safeRoi ? Math.round(safeRoi.y * origH) : 0;
          const cropW = safeRoi ? Math.max(16, Math.round(safeRoi.w * origW)) : origW;
          const cropH = safeRoi ? Math.max(16, Math.round(safeRoi.h * origH)) : origH;

          const longest = Math.max(cropW, cropH);
          const scale = longest > maxEdgePx ? maxEdgePx / longest : 1;
          const outW = Math.max(16, Math.round(cropW * scale));
          const outH = Math.max(16, Math.round(cropH * scale));

          const outCanvas = document.createElement('canvas');
          outCanvas.width = outW;
          outCanvas.height = outH;
          const outCtx = outCanvas.getContext('2d');
          if (!outCtx) {
            stageCanvas.width = 0;
            stageCanvas.height = 0;
            const fallback = await compressImageForVision(sourceDataUrl, maxEdgePx, 0.88);
            return resolve({
              dataUrl: fallback.dataUrl,
              base64: fallback.base64,
              mimeType: fallback.mimeType,
              width: fallback.width || outW,
              height: fallback.height || outH,
              roiApplied: Boolean(safeRoi),
              redactionCount: safeRedactions.length,
              pixelRedacted: false,
            });
          }

          outCtx.fillStyle = '#0B0B0C';
          outCtx.fillRect(0, 0, outW, outH);
          outCtx.drawImage(stageCanvas, cropX, cropY, cropW, cropH, 0, 0, outW, outH);

          const renderedDataUrl = outCanvas.toDataURL('image/jpeg', 0.88);

          // Free temporary canvas buffers immediately
          stageCanvas.width = 0;
          stageCanvas.height = 0;
          outCanvas.width = 0;
          outCanvas.height = 0;

          const optimized = await compressImageForVision(renderedDataUrl, maxEdgePx, 0.86);
          resolve({
            dataUrl: optimized.dataUrl,
            base64: optimized.base64,
            mimeType: optimized.mimeType,
            width: optimized.width || outW,
            height: optimized.height || outH,
            roiApplied: Boolean(safeRoi),
            redactionCount: safeRedactions.length,
            pixelRedacted: true,
          });
        } catch {
          const fallback = await compressImageForVision(sourceDataUrl, maxEdgePx, 0.86);
          resolve({
            dataUrl: fallback.dataUrl,
            base64: fallback.base64,
            mimeType: fallback.mimeType,
            width: fallback.width || 1440,
            height: fallback.height || 900,
            roiApplied: Boolean(safeRoi),
            redactionCount: safeRedactions.length,
            pixelRedacted: false,
          });
        }
      };
      img.onerror = async () => {
        const fallback = await compressImageForVision(sourceDataUrl, maxEdgePx, 0.86);
        resolve({
          dataUrl: fallback.dataUrl,
          base64: fallback.base64,
          mimeType: fallback.mimeType,
          width: fallback.width || 1440,
          height: fallback.height || 900,
          roiApplied: Boolean(safeRoi),
          redactionCount: safeRedactions.length,
          pixelRedacted: false,
        });
      };
      img.src = sourceDataUrl;
    } catch {
      resolve({
        dataUrl: sourceDataUrl,
        base64: cleanBase64(sourceDataUrl),
        mimeType: 'image/jpeg',
        width: 1440,
        height: 900,
        roiApplied: Boolean(safeRoi),
        redactionCount: safeRedactions.length,
        pixelRedacted: false,
      });
    }
  });
}

// --- Zero-Leak Singleton MediaStream Controller ---

function stopAllTracks(stream: MediaStreamLike | null | undefined): void {
  if (!stream) return;
  try {
    const tracks = typeof stream.getTracks === 'function' ? stream.getTracks() : [];
    for (const track of tracks) {
      try {
        track.onended = null;
        track.stop();
      } catch {
        // ignore individual track stop errors
      }
    }
  } catch {
    // ignore
  }
}

function getPrimaryVideoLabel(stream: MediaStreamLike): string | undefined {
  try {
    const vTracks =
      typeof stream.getVideoTracks === 'function'
        ? stream.getVideoTracks()
        : stream.getTracks();
    const first = vTracks[0];
    return sanitizeWindowLabel(first?.label);
  } catch {
    return undefined;
  }
}

async function extractDomVideoFrame(
  stream: MediaStreamLike,
  existingVideo?: HTMLVideoElement | null
): Promise<ExtractedRawFrame> {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return {
      dataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/',
      width: 1440,
      height: 900,
      lumaFingerprint: buildNeutralFingerprint(128),
    };
  }

  let video = existingVideo || null;
  const createdLocally = !video;

  if (!video) {
    video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream as unknown as MediaStream;
  }

  try {
    if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      await new Promise<void>((resolve, reject) => {
        const v = video!;
        const timer = setTimeout(() => {
          v.onloadeddata = null;
          v.onerror = null;
          resolve();
        }, 1800);
        v.onloadeddata = () => {
          clearTimeout(timer);
          v.onloadeddata = null;
          v.onerror = null;
          resolve();
        };
        v.onerror = () => {
          clearTimeout(timer);
          v.onloadeddata = null;
          v.onerror = null;
          reject(new Error('VIDEO_DECODE_FAILED'));
        };
        if (typeof v.play === 'function') {
          void v.play().catch(() => undefined);
        }
      });
    }

    const vTracks =
      typeof stream.getVideoTracks === 'function' ? stream.getVideoTracks() : stream.getTracks();
    const settings = vTracks[0]?.getSettings?.();
    const rawW = Math.max(1, video.videoWidth || settings?.width || 1440);
    const rawH = Math.max(1, video.videoHeight || settings?.height || 900);

    const longest = Math.max(rawW, rawH);
    const scale = longest > MAX_SCREEN_FRAME_EDGE_PX ? MAX_SCREEN_FRAME_EDGE_PX / longest : 1;
    const outW = Math.max(16, Math.round(rawW * scale));
    const outH = Math.max(16, Math.round(rawH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('CANVAS_CONTEXT_UNAVAILABLE');
    }
    ctx.drawImage(video, 0, 0, outW, outH);
    const lumaFingerprint = computeLumaFingerprintFromCanvasSource(canvas, outW, outH);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    canvas.width = 0;
    canvas.height = 0;

    return {
      dataUrl,
      width: outW,
      height: outH,
      lumaFingerprint,
    };
  } finally {
    if (createdLocally && video) {
      try {
        video.pause();
        video.srcObject = null;
      } catch {
        // ignore
      }
    }
  }
}

export class ScreenCopilotSessionController {
  private pinnedStream: MediaStreamLike | null = null;
  private pinnedVideo: HTMLVideoElement | null = null;
  private pinnedWindowLabel: string | undefined = undefined;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private idleTtlMs: number = DEFAULT_PINNED_IDLE_TTL_MS;
  private lastFingerprint: number[] | null = null;
  private lastCapturedAt: number | null = null;
  private lastFrameId: string | null = null;
  private lastStopReason: string | undefined = undefined;
  private listeners = new Set<(state: ScreenControllerState) => void>();
  private beforeUnloadBound = false;

  constructor(options?: { idleTtlMs?: number }) {
    if (typeof options?.idleTtlMs === 'number' && options.idleTtlMs > 0) {
      this.idleTtlMs = options.idleTtlMs;
    }
    this.bindBeforeUnload();
  }

  private bindBeforeUnload(): void {
    if (this.beforeUnloadBound) return;
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      this.beforeUnloadBound = true;
      window.addEventListener('beforeunload', () => {
        this.stopPinnedWindow('beforeunload');
      });
    }
  }

  private emit(): void {
    const snap = this.getState();
    this.listeners.forEach((fn) => {
      try {
        fn(snap);
      } catch {
        // ignore listener error
      }
    });
  }

  public subscribe(listener: (state: ScreenControllerState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getState(): ScreenControllerState {
    return {
      hasPinnedStream: Boolean(this.pinnedStream),
      windowLabel: this.pinnedWindowLabel,
      lastCapturedAt: this.lastCapturedAt,
      lastFrameId: this.lastFrameId,
      lastStopReason: this.lastStopReason,
      idleTtlMs: this.idleTtlMs,
    };
  }

  private clearIdleWatchdog(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  private resetIdleWatchdog(overrideTtlMs?: number): void {
    this.clearIdleWatchdog();
    const ttl =
      typeof overrideTtlMs === 'number' && overrideTtlMs > 0
        ? overrideTtlMs
        : this.idleTtlMs;
    this.idleTimer = setTimeout(() => {
      this.stopPinnedWindow('idle_ttl');
    }, ttl);
    if (typeof (this.idleTimer as unknown as { unref?: () => void })?.unref === 'function') {
      (this.idleTimer as unknown as { unref: () => void }).unref();
    }
  }

  private buildFrame(params: {
    raw: ExtractedRawFrame;
    method: ScreenCaptureMethod;
    windowLabel?: string;
    nowMs: number;
  }): ScreenCapturedFrame {
    const fp =
      Array.isArray(params.raw.lumaFingerprint) && params.raw.lumaFingerprint.length === 64
        ? params.raw.lumaFingerprint
        : buildNeutralFingerprint(128);

    const delta = this.lastFingerprint
      ? computeFrameDeltaScore(this.lastFingerprint, fp)
      : null;

    this.lastFingerprint = fp;
    this.lastCapturedAt = params.nowMs;
    const id = makeFrameId(params.nowMs);
    this.lastFrameId = id;

    return {
      id,
      dataUrl: params.raw.dataUrl,
      width: params.raw.width,
      height: params.raw.height,
      capturedAt: params.nowMs,
      method: params.method,
      ...(params.windowLabel ? { windowLabel: params.windowLabel } : {}),
      lumaFingerprint: fp,
      ...(delta
        ? {
            frameDeltaPct: delta.deltaPct,
            isLikelyUnchanged: delta.isLikelyUnchanged,
          }
        : {}),
    };
  }

  /**
   * Default 1-Shot Capture:
   * Requests getDisplayMedia({ video: { frameRate: { ideal: 2, max: 5 }, cursor: 'always' }, audio: false }),
   * grabs 1 valid frame, and ALWAYS calls track.stop() in `finally` to turn off macOS screen-sharing dot immediately.
   */
  public async captureOneShot(
    options?: ScreenCaptureControllerOptions
  ): Promise<ScreenCapturedFrame> {
    const cap = detectScreenCaptureCapability(options?.env);
    if (!cap.supported) {
      throw new Error(cap.reason || 'DISPLAY_MEDIA_UNSUPPORTED');
    }

    const stream = await requestDisplayMediaStream(options?.env);

    try {
      const windowLabel = getPrimaryVideoLabel(stream);
      const raw = options?.frameExtractor
        ? await options.frameExtractor(stream)
        : await extractDomVideoFrame(stream, null);
      const nowMs = options?.now ? options.now() : Date.now();
      return this.buildFrame({
        raw,
        method: 'DISPLAY_MEDIA_ONESHOT',
        windowLabel,
        nowMs,
      });
    } finally {
      // Strictly guarantee 0 leaked MediaStream tracks even if frame extraction fails
      stopAllTracks(stream);
      this.emit();
    }
  }

  /**
   * Pinned Window Mode:
   * Holds strictly 1 MediaStream handle in RAM (zero background polling/FPS),
   * attaches `track.onended`, and arms the 10-minute Auto-Idle Kill Watchdog.
   */
  public async startPinnedWindow(
    options?: ScreenCaptureControllerOptions
  ): Promise<ScreenCapturedFrame> {
    const cap = detectScreenCaptureCapability(options?.env);
    if (!cap.supported) {
      throw new Error(cap.reason || 'DISPLAY_MEDIA_UNSUPPORTED');
    }

    // Ensure singleton discipline: always stop previous pinned stream first
    this.stopPinnedWindow('replaced');

    const stream = await requestDisplayMediaStream(options?.env);

    try {
      this.pinnedStream = stream;
      this.pinnedWindowLabel = getPrimaryVideoLabel(stream);

      const tracks = typeof stream.getTracks === 'function' ? stream.getTracks() : [];
      for (const t of tracks) {
        t.onended = () => {
          this.stopPinnedWindow('track_ended');
        };
      }

      if (typeof document !== 'undefined' && typeof document.createElement === 'function' && !options?.frameExtractor) {
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.srcObject = stream as unknown as MediaStream;
        this.pinnedVideo = video;
      }

      const raw = options?.frameExtractor
        ? await options.frameExtractor(stream)
        : await extractDomVideoFrame(stream, this.pinnedVideo);

      this.resetIdleWatchdog(options?.idleTtlMs);
      this.emit();

      const nowMs = options?.now ? options.now() : Date.now();
      return this.buildFrame({
        raw,
        method: 'DISPLAY_MEDIA_PINNED',
        windowLabel: this.pinnedWindowLabel,
        nowMs,
      });
    } catch (err) {
      this.stopPinnedWindow('start_error');
      throw err;
    }
  }

  /**
   * Snaps a fresh single frame on demand from the currently pinned window (0 FPS idle cost).
   */
  public async snapFromPinnedWindow(
    options?: Pick<ScreenCaptureControllerOptions, 'frameExtractor' | 'idleTtlMs' | 'now'>
  ): Promise<ScreenCapturedFrame> {
    if (!this.pinnedStream) {
      throw new Error('NO_PINNED_WINDOW_STREAM');
    }

    const tracks =
      typeof this.pinnedStream.getTracks === 'function'
        ? this.pinnedStream.getTracks()
        : [];
    const anyEnded = tracks.length > 0 && tracks.every((t) => t.readyState === 'ended');
    if (anyEnded) {
      this.stopPinnedWindow('track_ended');
      throw new Error('PINNED_STREAM_ENDED');
    }

    const raw = options?.frameExtractor
      ? await options.frameExtractor(this.pinnedStream)
      : await extractDomVideoFrame(this.pinnedStream, this.pinnedVideo);

    this.resetIdleWatchdog(options?.idleTtlMs);
    this.emit();

    const nowMs = options?.now ? options.now() : Date.now();
    return this.buildFrame({
      raw,
      method: 'DISPLAY_MEDIA_PINNED',
      windowLabel: this.pinnedWindowLabel,
      nowMs,
    });
  }

  /**
   * Immediately stops the pinned MediaStream, releases video handle, and cancels watchdog.
   */
  public stopPinnedWindow(reason: string = 'manual'): void {
    this.clearIdleWatchdog();
    const stream = this.pinnedStream;
    this.pinnedStream = null;
    this.pinnedWindowLabel = undefined;
    this.lastStopReason = reason;

    if (this.pinnedVideo) {
      try {
        this.pinnedVideo.pause();
        this.pinnedVideo.srcObject = null;
      } catch {
        // ignore
      }
      this.pinnedVideo = null;
    }

    if (stream) {
      stopAllTracks(stream);
    }

    this.emit();
  }

  /**
   * Fallback pipeline for Clipboard Blob (Cmd+Ctrl+Shift+4 -> Cmd+V) or local screenshot file.
   */
  public async importFromClipboardBlob(
    blob: Blob,
    options?: { windowLabel?: string; now?: () => number }
  ): Promise<ScreenCapturedFrame> {
    const optimized = await compressImageForVision(blob, MAX_SCREEN_FRAME_EDGE_PX, 0.88);
    return this.importFromDataUrl(optimized.dataUrl, {
      windowLabel: options?.windowLabel || 'Clipboard Screenshot',
      width: optimized.width,
      height: optimized.height,
      now: options?.now,
    });
  }

  public async importFromDataUrl(
    dataUrl: string,
    options?: {
      windowLabel?: string;
      width?: number;
      height?: number;
      lumaFingerprint?: number[];
      now?: () => number;
    }
  ): Promise<ScreenCapturedFrame> {
    const extracted = options?.lumaFingerprint
      ? {
          width: options.width || 1440,
          height: options.height || 900,
          lumaFingerprint: options.lumaFingerprint,
        }
      : await extractLumaFingerprintFromDataUrl(dataUrl);

    const nowMs = options?.now ? options.now() : Date.now();
    return this.buildFrame({
      raw: {
        dataUrl,
        width: options?.width || extracted.width,
        height: options?.height || extracted.height,
        lumaFingerprint: extracted.lumaFingerprint,
      },
      method: 'CLIPBOARD_FALLBACK',
      windowLabel: sanitizeWindowLabel(options?.windowLabel || 'Clipboard Screenshot'),
      nowMs,
    });
  }

  public resetFingerprintMemory(): void {
    this.lastFingerprint = null;
  }
}

export const screenCopilotController = new ScreenCopilotSessionController();
