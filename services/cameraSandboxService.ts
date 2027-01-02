// services/cameraSandboxService.ts — Tomorrow v4.45 (Day 49 — Phase 4 Vision Lab)
// Zero-Trust Local Camera Sandbox Engine (100% RAM-Only, 0% Cloud Upload, 0% Disk Persistence)
// - Immutable CAMERA_ZERO_TRUST_POLICY (audio: false, maxConcurrentStreams: 1, explicit user gesture only)
// - Environment & MediaPipe Day 50 Readiness Probe (detectCameraCapability: WebRTC, WebGL2, WASM, WKWebView)
// - Zero-Cloud Egress Firewall (assertZeroCloudCameraPayload: blocks data:image/, data:video/, blob:, base64 >= 256c, TypedArrays/MediaStream/DOM media)
// - Ultra-lightweight RAM-only Local Frame Metrics (64x36 Uint8Array = ~2.25 KB, zero-filled on pause/kill)
// - Single-stream CameraSandboxController with 1-tap Hardware Kill Switch, Electronic Privacy Shutter,
//   Auto-Safety Watchdogs (15s hidden tab, 5-min idle, OS track.onended, page unload/app unmount),
//   and clean Local Frame Processor subscriber port for MediaPipe (Day 50) & Face ID (Day 51).
// - Zero external npm dependencies; fully testable offline in Node.js via injectable CameraSandboxAdapter.

export const CAMERA_ZERO_TRUST_POLICY = Object.freeze({
  allowRawVideoUpload: false,
  allowFrameDiskPersistence: false,
  allowSilentAutoStart: false,
  requireExplicitUserGesture: true,
  audioEnabled: false,
  maxConcurrentStreams: 1,
  defaultTargetFps: 15,
  allowedFpsCaps: [5, 10, 15, 30] as const,
  idealWidth: 640,
  idealHeight: 360,
  maxWidth: 960,
  maxHeight: 540,
  hiddenTabAutoKillMs: 15_000, // Tự ngắt phần cứng sau 15 giây khi rời tab / ẩn cửa sổ
  idleAutoKillMs: 300_000, // Tự ngắt phần cứng sau 5 phút không hoạt động
  maxAuditEntries: 60, // Giữ tối đa 60 sự kiện gần nhất trên RAM
});

export type AllowedFpsCap = (typeof CAMERA_ZERO_TRUST_POLICY.allowedFpsCaps)[number];

export type CameraSandboxState =
  | 'OFF'
  | 'REQUESTING_PERMISSION'
  | 'LIVE_LOCAL'
  | 'PAUSED_SHUTTER'
  | 'ERROR';

export type CameraKillReason =
  | 'hardware_kill_switch'
  | 'user_command'
  | 'modal_close_stop'
  | 'hidden_tab_safety'
  | 'idle_timeout'
  | 'track_ended_by_os'
  | 'page_unload'
  | 'app_unmount'
  | 'device_error';

export interface CameraDeviceSummary {
  deviceId: string;
  label: string; // Fallback "Webcam cục bộ #1" nếu trình duyệt chưa cấp nhãn
}

export type CameraCapabilityReasonCode =
  | 'READY'
  | 'NO_MEDIA_DEVICES'
  | 'INSECURE_CONTEXT'
  | 'EMBEDDED_WEBVIEW_RESTRICTED'
  | 'SSR_OR_NODE';

export interface CameraCapabilityReport {
  supported: boolean;
  isSecureContext: boolean;
  isEmbeddedWebView: boolean;
  webgl2Ready: boolean; // Sẵn sàng tăng tốc GPU cho MediaPipe Ngày 50
  wasmReady: boolean; // Sẵn sàng WASM cho MediaPipe Ngày 50
  reasonCode: CameraCapabilityReasonCode;
  guidanceVi: string;
}

export type LightingQuality = 'DARK' | 'OK' | 'BRIGHT' | 'OVEREXPOSED';

export interface LocalFrameMetrics {
  width: number;
  height: number;
  brightnessPct: number; // 0..100 (độ sáng trung bình vùng mẫu 64×36 trên RAM)
  contrastScore: number; // 0..100
  lightingQuality: LightingQuality;
  motionDeltaPct: number; // 0..100 (chênh lệch độ sáng cục bộ giữa 2 khung liên tiếp)
  measuredFps: number;
  ramBufferKb: number; // Dung lượng vùng đệm mẫu trên RAM (<= 16 KB)
  sampleTimestampMs: number;
}

export type CameraAuditEvent =
  | 'SESSION_STARTED'
  | 'SHUTTER_PAUSED'
  | 'SHUTTER_RESUMED'
  | 'HARDWARE_KILLED'
  | 'DEVICE_SWITCHED'
  | 'FPS_UPDATED'
  | 'CLOUD_UPLOAD_BLOCKED'
  | 'PERMISSION_DENIED'
  | 'SILENT_START_BLOCKED'
  | 'FACE_ID_ENROLLED'
  | 'FACE_ID_VERIFIED'
  | 'FACE_ID_SHIELD_TRIGGERED'
  | 'FACE_ID_MANUAL_OVERRIDE'
  | 'FACE_ID_WIPED';

export interface CameraAuditEntry {
  id: string;
  timestampMs: number;
  event: CameraAuditEvent;
  detail: string; // <= 120 ký tự, cấm chứa base64 hay PII
}

export interface CameraPrivacyTelemetry {
  state: CameraSandboxState;
  activeDeviceId: string | null;
  activeDeviceLabel: string | null;
  availableDevices: CameraDeviceSummary[];
  resolutionLabel: string; // VD: "640×360" hoặc "—" khi OFF
  targetFps: number;
  mirrored: boolean;
  shutterClosed: boolean;
  sessionStartedAt: number | null;
  lastActivityAt: number | null;
  totalFramesProcessedLocally: number;
  bytesSentToCloud: 0; // Khóa bất biến luôn bằng 0
  bytesPersistedToDisk: 0; // Khóa bất biến luôn bằng 0
  blockedUploadAttempts: number;
  activeSubscribers: string[]; // Cổng chờ cho MediaPipe (Ngày 50) & Face ID (Ngày 51)
  latestMetrics: LocalFrameMetrics | null;
  lastErrorCode?: string;
  lastErrorMessageVi?: string;
  lastKillReason?: CameraKillReason;
  auditLog: CameraAuditEntry[];
}

export interface CameraMediaTrackLike {
  kind?: string;
  label?: string;
  enabled: boolean;
  readyState?: string;
  onended?: ((ev?: unknown) => void) | null;
  stop: () => void;
  getSettings?: () => {
    width?: number;
    height?: number;
    frameRate?: number;
    deviceId?: string;
  };
}

export interface CameraMediaStreamLike {
  id?: string;
  getTracks: () => CameraMediaTrackLike[];
  getVideoTracks?: () => CameraMediaTrackLike[];
}

export interface CameraMediaConstraints {
  video: {
    deviceId?: { exact: string };
    facingMode?: string;
    width: { ideal: number; max: number };
    height: { ideal: number; max: number };
    frameRate: { ideal: number; max: number };
  };
  audio: false;
}

export interface CameraLocalFramePacket {
  lumaSample: Uint8Array; // 64x36 reusable RAM buffer (READ-ONLY for subscribers, never persisted)
  sampleWidth: number;
  sampleHeight: number;
  sourceWidth: number;
  sourceHeight: number;
  metrics: LocalFrameMetrics;
  timestampMs: number;
}

export type LocalFrameProcessorFn = (packet: CameraLocalFramePacket) => void;
export type CameraTelemetryListener = (telemetry: CameraPrivacyTelemetry) => void;

export interface CameraSandboxAdapter {
  getUserMedia: (constraints: CameraMediaConstraints) => Promise<CameraMediaStreamLike>;
  enumerateVideoDevices?: () => Promise<CameraDeviceSummary[]>;
  sampleFrameLuma?: (
    stream: CameraMediaStreamLike,
    targetBuffer: Uint8Array,
    sampleWidth: number,
    sampleHeight: number
  ) => { width: number; height: number } | null;
  getSamplerVideoElement?: () => HTMLVideoElement | null;
  disposeSampler?: () => void;
  subscribeVisibility?: (onChange: (hidden: boolean) => void) => () => void;
  subscribePageUnload?: (onUnload: () => void) => () => void;
  now?: () => number;
}

export interface CameraCapabilityEnvOverride {
  navigator?: {
    userAgent?: string;
    mediaDevices?: {
      getUserMedia?: unknown;
      enumerateDevices?: unknown;
    } | null;
  } | null;
  window?: {
    isSecureContext?: boolean;
    location?: { hostname?: string; protocol?: string };
    webkit?: { messageHandlers?: Record<string, unknown> };
  } | null;
  document?: {
    createElement?: (tag: string) => { getContext?: (ctx: string) => unknown } | null;
  } | null;
  isEmbeddedWebView?: boolean;
  webgl2Ready?: boolean;
  wasmReady?: boolean;
}

export interface CameraStartOptions {
  userInitiated: boolean;
  deviceId?: string;
  targetFps?: number;
  mirrored?: boolean;
}

export interface CameraStartResult {
  ok: boolean;
  state: CameraSandboxState;
  errorCode?: string;
  errorMessageVi?: string;
}

export interface ZeroCloudFirewallResult {
  allowed: boolean;
  reason?: 'RAW_CAMERA_MEDIA_BLOCKED';
  blockedFields: string[];
}

export interface ZeroCloudSelfTestResult {
  passed: boolean;
  blockedFields: string[];
  reason?: string;
  testedAt: number;
}

export interface CameraSandboxControllerConfig {
  adapter?: CameraSandboxAdapter;
  hiddenTabAutoKillMs?: number;
  idleAutoKillMs?: number;
  enableAutoFrameLoop?: boolean;
}

const SAMPLE_WIDTH = 64;
const SAMPLE_HEIGHT = 36;
const SAMPLE_PIXEL_COUNT = SAMPLE_WIDTH * SAMPLE_HEIGHT; // 2304 bytes (~2.25 KB)
const MAX_SCAN_DEPTH = 6;

const BASE64_BLOB_PATTERN = /(?:^|[^A-Za-z0-9+/=])[A-Za-z0-9+/]{256,}={0,2}(?:$|[^A-Za-z0-9+/=])/;

function clampNumber(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function roundTo(val: number, digits: number): number {
  const factor = Math.pow(10, digits);
  return Math.round(val * factor) / factor;
}

function sanitizeAuditDetail(detail: string): string {
  const cleaned = String(detail || '')
    .replace(/data:(?:image|video)\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=\s]+/gi, '[MEDIA_REDACTED]')
    .replace(/blob:[^\s]+/gi, '[BLOB_REDACTED]')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > 120 ? `${cleaned.slice(0, 117)}...` : cleaned;
}

function normalizeTargetFps(fps?: number): AllowedFpsCap {
  if (typeof fps !== 'number' || !Number.isFinite(fps)) {
    return CAMERA_ZERO_TRUST_POLICY.defaultTargetFps;
  }
  const caps = CAMERA_ZERO_TRUST_POLICY.allowedFpsCaps;
  let closest: AllowedFpsCap = CAMERA_ZERO_TRUST_POLICY.defaultTargetFps;
  let bestDiff = Infinity;
  for (const cap of caps) {
    const diff = Math.abs(cap - fps);
    if (diff < bestDiff) {
      bestDiff = diff;
      closest = cap;
    }
  }
  return closest;
}

function unrefTimerIfNode(handle: unknown): void {
  if (
    handle &&
    typeof handle === 'object' &&
    'unref' in handle &&
    typeof (handle as { unref?: () => void }).unref === 'function'
  ) {
    try {
      (handle as { unref: () => void }).unref();
    } catch {
      // ignore in non-Node runtimes
    }
  }
}

/**
 * Thăm dò năng lực môi trường WebRTC + hạ tầng MediaPipe Ngày 50 (WebGL2 & WASM).
 * Tuyệt đối không ném uncaught exception ở bất kỳ nền tảng nào (Node, WKWebView, Safari, Chrome).
 */
export function detectCameraCapability(
  env?: CameraCapabilityEnvOverride
): CameraCapabilityReport {
  try {
    const hasCustomEnv = Boolean(env);
    const navObj = hasCustomEnv
      ? env?.navigator
      : typeof navigator !== 'undefined'
      ? (navigator as unknown as CameraCapabilityEnvOverride['navigator'])
      : null;
    const winObj = hasCustomEnv
      ? env?.window
      : typeof window !== 'undefined'
      ? (window as unknown as CameraCapabilityEnvOverride['window'])
      : null;
    const docObj = hasCustomEnv
      ? env?.document
      : typeof document !== 'undefined'
      ? (document as unknown as CameraCapabilityEnvOverride['document'])
      : null;

    const wasmReady =
      typeof env?.wasmReady === 'boolean'
        ? env.wasmReady
        : typeof WebAssembly === 'object' &&
          typeof WebAssembly.instantiate === 'function';

    let webgl2Ready = false;
    if (typeof env?.webgl2Ready === 'boolean') {
      webgl2Ready = env.webgl2Ready;
    } else if (docObj && typeof docObj.createElement === 'function') {
      try {
        const canvas = docObj.createElement('canvas');
        const gl = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('webgl2') : null;
        webgl2Ready = Boolean(gl);
      } catch {
        webgl2Ready = false;
      }
    }

    if (!winObj && !navObj) {
      return {
        supported: false,
        isSecureContext: false,
        isEmbeddedWebView: false,
        webgl2Ready,
        wasmReady,
        reasonCode: 'SSR_OR_NODE',
        guidanceVi:
          'Môi trường hiện tại không có trình duyệt WebRTC (SSR/Node.js). Mở Tomorrow trên trình duyệt HTTPS hoặc localhost để dùng Camera Sandbox cục bộ.',
      };
    }

    const ua = String(navObj?.userAgent || '');
    const hasWkBridge = Boolean(winObj?.webkit?.messageHandlers);
    const looksLikeMacWkWebView =
      /Macintosh/i.test(ua) &&
      /AppleWebKit/i.test(ua) &&
      !/Safari\//i.test(ua) &&
      !/Chrome\//i.test(ua) &&
      !/Firefox\//i.test(ua) &&
      !/Edg\//i.test(ua);

    const isEmbeddedWebView =
      typeof env?.isEmbeddedWebView === 'boolean'
        ? env.isEmbeddedWebView
        : hasWkBridge || looksLikeMacWkWebView;

    const hostname = String(winObj?.location?.hostname || '');
    const protocol = String(winObj?.location?.protocol || '');
    const isLocalhost =
      hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
    const isSecureContext =
      typeof winObj?.isSecureContext === 'boolean'
        ? winObj.isSecureContext
        : protocol === 'https:' || isLocalhost;

    const hasGetUserMedia = Boolean(
      navObj?.mediaDevices && typeof navObj.mediaDevices.getUserMedia === 'function'
    );

    if (!isSecureContext) {
      return {
        supported: false,
        isSecureContext: false,
        isEmbeddedWebView,
        webgl2Ready,
        wasmReady,
        reasonCode: 'INSECURE_CONTEXT',
        guidanceVi:
          'Trình duyệt yêu cầu kết nối bảo mật HTTPS hoặc localhost để truy cập Camera cục bộ. Hãy mở Tomorrow qua địa chỉ https:// hoặc http://localhost.',
      };
    }

    if (!hasGetUserMedia) {
      if (isEmbeddedWebView) {
        return {
          supported: false,
          isSecureContext,
          isEmbeddedWebView: true,
          webgl2Ready,
          wasmReady,
          reasonCode: 'EMBEDDED_WEBVIEW_RESTRICTED',
          guidanceVi:
            'Cửa sổ WKWebView nhúng trên macOS hiện giới hạn WebRTC getUserMedia. Bạn hãy cấp quyền Camera trong System Settings → Privacy & Security → Camera hoặc mở bản Web của Tomorrow trên Safari / Chrome để chạy Camera Sandbox cục bộ.',
        };
      }
      return {
        supported: false,
        isSecureContext,
        isEmbeddedWebView,
        webgl2Ready,
        wasmReady,
        reasonCode: 'NO_MEDIA_DEVICES',
        guidanceVi:
          'Trình duyệt hiện tại chưa hỗ trợ navigator.mediaDevices.getUserMedia. Hãy cập nhật Safari/Chrome bản mới nhất và kiểm tra quyền Camera trong System Settings → Privacy & Security → Camera.',
      };
    }

    return {
      supported: true,
      isSecureContext,
      isEmbeddedWebView,
      webgl2Ready,
      wasmReady,
      reasonCode: 'READY',
      guidanceVi: isEmbeddedWebView
        ? 'Sẵn sàng trên WKWebView. Nếu macOS từ chối luồng webcam, hãy kiểm tra System Settings → Privacy & Security → Camera hoặc mở bản Web trên Safari/Chrome.'
        : 'Sẵn sàng chạy Camera Sandbox 100% trên RAM cục bộ (0% tải video lên mây, Audio đã khóa TẮT).',
    };
  } catch {
    return {
      supported: false,
      isSecureContext: false,
      isEmbeddedWebView: false,
      webgl2Ready: false,
      wasmReady: false,
      reasonCode: 'NO_MEDIA_DEVICES',
      guidanceVi:
        'Không thể kiểm tra năng lực camera trong môi trường hiện tại. Vui lòng thử lại trên Safari hoặc Chrome.',
    };
  }
}

function isBlockedMediaBinaryOrDomObject(value: unknown): string | null {
  if (!value || typeof value !== 'object') return null;

  if (typeof ArrayBuffer !== 'undefined') {
    if (value instanceof ArrayBuffer) return 'ArrayBuffer';
    if (ArrayBuffer.isView(value)) {
      if (typeof Uint8ClampedArray !== 'undefined' && value instanceof Uint8ClampedArray) {
        return 'Uint8ClampedArray';
      }
      return value.constructor?.name || 'TypedArray';
    }
  }
  if (typeof Blob !== 'undefined' && value instanceof Blob) return 'Blob';
  if (typeof ImageData !== 'undefined' && value instanceof ImageData) return 'ImageData';
  if (typeof MediaStream !== 'undefined' && value instanceof MediaStream) return 'MediaStream';
  if (typeof HTMLCanvasElement !== 'undefined' && value instanceof HTMLCanvasElement) {
    return 'HTMLCanvasElement';
  }
  if (typeof HTMLVideoElement !== 'undefined' && value instanceof HTMLVideoElement) {
    return 'HTMLVideoElement';
  }

  // Duck-typing guards (works reliably even in Node.js mock objects)
  const rec = value as Record<string, unknown>;
  const tagName = typeof rec.tagName === 'string' ? rec.tagName.toUpperCase() : '';
  if (tagName === 'VIDEO') return 'HTMLVideoElement';
  if (tagName === 'CANVAS') return 'HTMLCanvasElement';
  if (typeof rec.getVideoTracks === 'function' && typeof rec.getTracks === 'function') {
    return 'MediaStream';
  }
  if (
    typeof rec.width === 'number' &&
    typeof rec.height === 'number' &&
    rec.data &&
    ArrayBuffer.isView(rec.data)
  ) {
    return 'ImageData';
  }
  return null;
}

function isBlockedMediaString(str: string): string | null {
  if (!str) return null;
  if (/data:image\//i.test(str)) return 'data:image/';
  if (/data:video\//i.test(str)) return 'data:video/';
  if (/\bblob:/i.test(str)) return 'blob:';
  if (str.length >= 256) {
    const compact = str.replace(/\s+/g, '');
    if (
      compact.length >= 256 &&
      (/^[A-Za-z0-9+/]+={0,2}$/.test(compact) || BASE64_BLOB_PATTERN.test(str))
    ) {
      return 'base64>=256';
    }
  }
  return null;
}

const BLOCKED_BIOMETRIC_KEYS = new Set([
  'rawlandmarks',
  'facelandmarks',
  'invariantanchors',
  'localfaceidprofile',
  'facedescriptor',
  'rawblendshapes',
  'blendshapescores',
  'eartimeline',
  'microexpressionhistory',
  'blinktimestamps',
  'faceblendshapes',
]);

function isLandmarkPointLike(item: unknown): boolean {
  if (!item || typeof item !== 'object') return false;
  const rec = item as Record<string, unknown>;
  return (
    typeof rec.x === 'number' &&
    typeof rec.y === 'number' &&
    (rec.z === undefined || typeof rec.z === 'number')
  );
}

function isBlendshapeItemLike(item: unknown): boolean {
  if (!item || typeof item !== 'object') return false;
  const rec = item as Record<string, unknown>;
  return typeof rec.categoryName === 'string' && typeof rec.score === 'number';
}

function isBlockedBiometricLandmarkArray(arr: unknown[]): string | null {
  if (arr.length < 68) return null;
  const checkIndices = [
    0,
    1,
    2,
    Math.floor(arr.length / 2),
    arr.length - 2,
    arr.length - 1,
  ];
  let matched = 0;
  for (const idx of checkIndices) {
    if (isLandmarkPointLike(arr[idx])) {
      matched += 1;
    }
  }
  if (matched >= 5) {
    return `biometricLandmarks[${arr.length}]`;
  }
  return null;
}

function isBlockedBlendshapeArray(arr: unknown[]): string | null {
  if (arr.length < 10) return null;
  const sampleCount = Math.min(arr.length, 10);
  let matched = 0;
  for (let i = 0; i < sampleCount; i++) {
    const idx = Math.floor((i * arr.length) / sampleCount);
    if (isBlendshapeItemLike(arr[idx])) {
      matched += 1;
    }
  }
  if (matched >= 8) {
    return `biometricBlendshapes[${arr.length}]`;
  }
  return null;
}

/**
 * Tường lửa Chống Rò rỉ Lên Mây (Zero-Cloud Egress Firewall).
 * Quét đệ quy (độ sâu <= 6) phát hiện và chặn 100% chuỗi data:image/, data:video/, blob:,
 * base64 dài (>= 256 ký tự), MediaStream, ImageData, Uint8ClampedArray, ArrayBuffer, Blob,
 * HTMLCanvasElement, HTMLVideoElement, cùng mảng tọa độ sinh trắc thô (>= 68 điểm {x, y, z})
 * và các khóa rawLandmarks / faceLandmarks / invariantAnchors (Ngày 50).
 */
export function assertZeroCloudCameraPayload(
  payload: unknown,
  controllerRef?: CameraSandboxController | null
): ZeroCloudFirewallResult {
  const blockedFields: string[] = [];
  const visited = new WeakSet<object>();

  const scan = (val: unknown, fieldPath: string, depth: number): void => {
    if (val === null || val === undefined) return;

    if (typeof val === 'string') {
      const hit = isBlockedMediaString(val);
      if (hit) {
        blockedFields.push(`${fieldPath}(${hit})`);
      }
      return;
    }

    if (typeof val !== 'object') return;

    const objHit = isBlockedMediaBinaryOrDomObject(val);
    if (objHit) {
      blockedFields.push(`${fieldPath}(${objHit})`);
      return;
    }

    if (Array.isArray(val)) {
      const landmarkHit = isBlockedBiometricLandmarkArray(val);
      if (landmarkHit) {
        blockedFields.push(`${fieldPath}(${landmarkHit})`);
        return;
      }
      const blendshapeHit = isBlockedBlendshapeArray(val);
      if (blendshapeHit) {
        blockedFields.push(`${fieldPath}(${blendshapeHit})`);
        return;
      }
      if (depth >= MAX_SCAN_DEPTH) return;
      if (visited.has(val)) return;
      visited.add(val);
      for (let i = 0; i < val.length; i++) {
        scan(val[i], `${fieldPath}[${i}]`, depth + 1);
      }
      return;
    }

    if (depth >= MAX_SCAN_DEPTH) return;
    if (visited.has(val as object)) return;
    visited.add(val as object);

    const entries = Object.entries(val as Record<string, unknown>);
    for (const [k, v] of entries) {
      const childPath = fieldPath === 'payload' ? k : `${fieldPath}.${k}`;
      const lowerKey = k.toLowerCase();
      if (BLOCKED_BIOMETRIC_KEYS.has(lowerKey) && v !== null && v !== undefined) {
        const hasNonEmptyData =
          (Array.isArray(v) && v.length > 0) ||
          (typeof v === 'string' && v.trim().length > 0) ||
          (typeof v === 'object' && !Array.isArray(v) && Object.keys(v as object).length > 0);
        if (hasNonEmptyData) {
          blockedFields.push(`${childPath}(biometricKey:${k})`);
          continue;
        }
      }
      scan(v, childPath, depth + 1);
    }
  };

  scan(payload, 'payload', 0);

  if (blockedFields.length > 0) {
    const targetCtrl = controllerRef === undefined ? cameraSandboxController : controllerRef;
    if (targetCtrl) {
      targetCtrl.recordBlockedCloudUpload(blockedFields);
    }
    return {
      allowed: false,
      reason: 'RAW_CAMERA_MEDIA_BLOCKED',
      blockedFields,
    };
  }

  return {
    allowed: true,
    blockedFields: [],
  };
}

/**
 * Động cơ Phân tích Khung hình Siêu nhẹ 100% trên RAM (64x36 Uint8Array ~2.25 KB).
 * Tính độ sáng trung bình (brightnessPct), tương phản (contrastScore), phân loại ánh sáng
 * (DARK / OK / BRIGHT / OVEREXPOSED) và chênh lệch chuyển động (motionDeltaPct).
 */
export function analyzeLocalFrameMetrics(
  lumaSample: Uint8Array,
  prevLumaSample: Uint8Array | null,
  width: number,
  height: number,
  measuredFps: number,
  sampleTimestampMs: number = Date.now()
): LocalFrameMetrics {
  const n = lumaSample.length;
  const safeWidth = Math.max(0, Math.round(Number(width) || 0));
  const safeHeight = Math.max(0, Math.round(Number(height) || 0));
  const safeFps = roundTo(clampNumber(measuredFps, 0, 60), 1);
  const ramBytes = lumaSample.byteLength + (prevLumaSample ? prevLumaSample.byteLength : 0);
  const ramBufferKb = roundTo(ramBytes / 1024, 2);

  if (n === 0) {
    return {
      width: safeWidth,
      height: safeHeight,
      brightnessPct: 0,
      contrastScore: 0,
      lightingQuality: 'DARK',
      motionDeltaPct: 0,
      measuredFps: safeFps,
      ramBufferKb,
      sampleTimestampMs,
    };
  }

  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += lumaSample[i];
  }
  const mean = sum / n;

  let sqDiffSum = 0;
  let absMotionSum = 0;
  const hasComparablePrev = Boolean(prevLumaSample && prevLumaSample.length === n);

  for (let i = 0; i < n; i++) {
    const diff = lumaSample[i] - mean;
    sqDiffSum += diff * diff;
    if (hasComparablePrev && prevLumaSample) {
      absMotionSum += Math.abs(lumaSample[i] - prevLumaSample[i]);
    }
  }

  const stdDev = Math.sqrt(sqDiffSum / n);
  const brightnessPct = roundTo(clampNumber((mean / 255) * 100, 0, 100), 1);
  const contrastScore = roundTo(clampNumber((stdDev / 127.5) * 100, 0, 100), 1);
  const motionDeltaPct = hasComparablePrev
    ? roundTo(clampNumber((absMotionSum / (n * 255)) * 100, 0, 100), 2)
    : 0;

  let lightingQuality: LightingQuality = 'OK';
  if (brightnessPct < 18) {
    lightingQuality = 'DARK';
  } else if (brightnessPct <= 74) {
    lightingQuality = 'OK';
  } else if (brightnessPct <= 88) {
    lightingQuality = 'BRIGHT';
  } else {
    lightingQuality = 'OVEREXPOSED';
  }

  return {
    width: safeWidth,
    height: safeHeight,
    brightnessPct,
    contrastScore,
    lightingQuality,
    motionDeltaPct,
    measuredFps: safeFps,
    ramBufferKb,
    sampleTimestampMs,
  };
}

/**
 * Adapter WebRTC trình duyệt mặc định (100% RAM-only, 1 offscreen canvas 64x36 duy nhất).
 */
export function createBrowserCameraAdapter(): CameraSandboxAdapter {
  let samplerVideo: HTMLVideoElement | null = null;
  let offscreenCanvas: HTMLCanvasElement | null = null;
  let offscreenCtx: CanvasRenderingContext2D | null = null;
  let boundStream: CameraMediaStreamLike | null = null;

  const disposeSampler = (): void => {
    if (offscreenCtx && offscreenCanvas) {
      try {
        offscreenCtx.clearRect(0, 0, offscreenCanvas.width, offscreenCanvas.height);
      } catch {
        // ignore
      }
    }
    if (offscreenCanvas) {
      offscreenCanvas.width = 0;
      offscreenCanvas.height = 0;
      offscreenCanvas = null;
    }
    offscreenCtx = null;
    if (samplerVideo) {
      try {
        samplerVideo.pause();
        (samplerVideo as unknown as { srcObject: unknown }).srcObject = null;
      } catch {
        // ignore
      }
      samplerVideo = null;
    }
    boundStream = null;
  };

  return {
    getUserMedia: async (constraints: CameraMediaConstraints): Promise<CameraMediaStreamLike> => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        const err = new Error('Trình duyệt không hỗ trợ navigator.mediaDevices.getUserMedia');
        err.name = 'NotSupportedError';
        throw err;
      }
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      return stream as unknown as CameraMediaStreamLike;
    },

    enumerateVideoDevices: async (): Promise<CameraDeviceSummary[]> => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.enumerateDevices !== 'function'
      ) {
        return [];
      }
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        let idx = 0;
        return devices
          .filter((d) => d.kind === 'videoinput')
          .map((d) => {
            idx += 1;
            const cleanLabel = (d.label || '').trim();
            return {
              deviceId: d.deviceId || `cam-${idx}`,
              label: cleanLabel || `Webcam cục bộ #${idx}`,
            };
          });
      } catch {
        return [];
      }
    },

    sampleFrameLuma: (
      stream: CameraMediaStreamLike,
      targetBuffer: Uint8Array,
      sampleWidth: number,
      sampleHeight: number
    ): { width: number; height: number } | null => {
      if (typeof document === 'undefined') return null;

      if (!samplerVideo) {
        samplerVideo = document.createElement('video');
        samplerVideo.muted = true;
        samplerVideo.playsInline = true;
        samplerVideo.autoplay = true;
      }
      if (boundStream !== stream) {
        (samplerVideo as unknown as { srcObject: unknown }).srcObject = stream;
        boundStream = stream;
        samplerVideo.play().catch(() => {});
      }

      if (samplerVideo.readyState < 2 || samplerVideo.videoWidth === 0 || samplerVideo.videoHeight === 0) {
        return null;
      }

      if (!offscreenCanvas) {
        offscreenCanvas = document.createElement('canvas');
        offscreenCanvas.width = sampleWidth;
        offscreenCanvas.height = sampleHeight;
        offscreenCtx = offscreenCanvas.getContext('2d', { willReadFrequently: true });
      }
      if (!offscreenCtx) return null;

      try {
        offscreenCtx.drawImage(samplerVideo, 0, 0, sampleWidth, sampleHeight);
        const imgData = offscreenCtx.getImageData(0, 0, sampleWidth, sampleHeight);
        const rgba = imgData.data;
        const count = Math.min(targetBuffer.length, sampleWidth * sampleHeight);
        for (let i = 0; i < count; i++) {
          const p = i * 4;
          // Rec. 709 luma approximation (integer fast path)
          targetBuffer[i] = (rgba[p] * 54 + rgba[p + 1] * 183 + rgba[p + 2] * 19) >> 8;
        }
        return {
          width: samplerVideo.videoWidth,
          height: samplerVideo.videoHeight,
        };
      } catch {
        return null;
      }
    },

    getSamplerVideoElement: (): HTMLVideoElement | null => samplerVideo,

    disposeSampler,

    subscribeVisibility: (onChange: (hidden: boolean) => void) => {
      if (typeof document === 'undefined') return () => {};
      const handler = () => {
        onChange(Boolean(document.hidden));
      };
      document.addEventListener('visibilitychange', handler);
      return () => {
        document.removeEventListener('visibilitychange', handler);
      };
    },

    subscribePageUnload: (onUnload: () => void) => {
      if (typeof window === 'undefined') return () => {};
      window.addEventListener('pagehide', onUnload);
      window.addEventListener('beforeunload', onUnload);
      return () => {
        window.removeEventListener('pagehide', onUnload);
        window.removeEventListener('beforeunload', onUnload);
      };
    },

    now: () => Date.now(),
  };
}

/**
 * Bộ điều khiển Đơn luồng CameraSandboxController (Singleton toàn ứng dụng).
 * Bảo đảm tối đa 1 luồng camera, 100% RAM-only, 0% Cloud, 0% Disk, và công tắc ngắt vật lý tức thì.
 */
export class CameraSandboxController {
  private adapter: CameraSandboxAdapter;
  private hiddenTabAutoKillMs: number;
  private idleAutoKillMs: number;
  private enableAutoFrameLoop: boolean;

  private activeStream: CameraMediaStreamLike | null = null;
  private telemetry: CameraPrivacyTelemetry;
  private telemetryListeners = new Set<CameraTelemetryListener>();
  private frameSubscribers = new Map<string, LocalFrameProcessorFn>();

  // Reusable RAM buffers (overwritten in-place, zero-filled on shutter pause / hardware kill)
  private currentLumaBuffer: Uint8Array | null = null;
  private prevLumaBuffer: Uint8Array | null = null;
  private hasPrevLuma = false;

  // Timers & cleanup hooks
  private frameLoopTimer: ReturnType<typeof setInterval> | null = null;
  private hiddenTabTimer: ReturnType<typeof setTimeout> | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private unsubVisibility: (() => void) | null = null;
  private unsubUnload: (() => void) | null = null;

  private lastFrameTimestampMs = 0;
  private auditSeq = 0;

  constructor(config?: CameraSandboxControllerConfig) {
    this.adapter = config?.adapter || createBrowserCameraAdapter();
    this.hiddenTabAutoKillMs =
      typeof config?.hiddenTabAutoKillMs === 'number' && config.hiddenTabAutoKillMs > 0
        ? config.hiddenTabAutoKillMs
        : CAMERA_ZERO_TRUST_POLICY.hiddenTabAutoKillMs;
    this.idleAutoKillMs =
      typeof config?.idleAutoKillMs === 'number' && config.idleAutoKillMs > 0
        ? config.idleAutoKillMs
        : CAMERA_ZERO_TRUST_POLICY.idleAutoKillMs;
    this.enableAutoFrameLoop = config?.enableAutoFrameLoop !== false;

    this.telemetry = this.createInitialTelemetry();
  }

  private now(): number {
    return this.adapter.now ? this.adapter.now() : Date.now();
  }

  private createInitialTelemetry(): CameraPrivacyTelemetry {
    return {
      state: 'OFF',
      activeDeviceId: null,
      activeDeviceLabel: null,
      availableDevices: [],
      resolutionLabel: '—',
      targetFps: CAMERA_ZERO_TRUST_POLICY.defaultTargetFps,
      mirrored: true,
      shutterClosed: false,
      sessionStartedAt: null,
      lastActivityAt: null,
      totalFramesProcessedLocally: 0,
      bytesSentToCloud: 0,
      bytesPersistedToDisk: 0,
      blockedUploadAttempts: 0,
      activeSubscribers: [],
      latestMetrics: null,
      auditLog: [],
    };
  }

  private appendAudit(event: CameraAuditEvent, detail: string): void {
    this.auditSeq += 1;
    const entry: CameraAuditEntry = {
      id: `cam-audit-${this.now()}-${this.auditSeq}`,
      timestampMs: this.now(),
      event,
      detail: sanitizeAuditDetail(detail),
    };
    const nextLog = [...this.telemetry.auditLog, entry];
    if (nextLog.length > CAMERA_ZERO_TRUST_POLICY.maxAuditEntries) {
      nextLog.splice(0, nextLog.length - CAMERA_ZERO_TRUST_POLICY.maxAuditEntries);
    }
    this.telemetry.auditLog = nextLog;
  }

  private emitTelemetry(): void {
    const snapshot = this.getTelemetry();
    for (const listener of this.telemetryListeners) {
      try {
        listener(snapshot);
      } catch {
        // isolate subscriber UI errors
      }
    }
  }

  public getTelemetry(): CameraPrivacyTelemetry {
    return {
      ...this.telemetry,
      bytesSentToCloud: 0,
      bytesPersistedToDisk: 0,
      availableDevices: this.telemetry.availableDevices.map((d) => ({ ...d })),
      activeSubscribers: Array.from(this.frameSubscribers.keys()),
      latestMetrics: this.telemetry.latestMetrics ? { ...this.telemetry.latestMetrics } : null,
      auditLog: this.telemetry.auditLog.map((e) => ({ ...e })),
    };
  }

  /**
   * Trả về MediaStream cục bộ chỉ để gắn vào <video ref.srcObject> trong CameraSandboxModal.
   * Không bao giờ truyền ra ngoài mạng hay serialize vào Storage.
   */
  public getActiveMediaStream(): CameraMediaStreamLike | null {
    return this.activeStream;
  }

  /**
   * Trả về phần tử <video> cục bộ đang gắn với MediaStream duy nhất (dùng chung cho MediaPipe Ngày 50,
   * tuyệt đối không mở luồng getUserMedia thứ 2).
   */
  public getLocalVideoElement(): HTMLVideoElement | null {
    if (this.telemetry.state !== 'LIVE_LOCAL' || !this.activeStream) {
      return null;
    }
    return this.adapter.getSamplerVideoElement ? this.adapter.getSamplerVideoElement() : null;
  }

  public subscribeTelemetry(listener: CameraTelemetryListener): () => void {
    this.telemetryListeners.add(listener);
    try {
      listener(this.getTelemetry());
    } catch {
      // ignore
    }
    return () => {
      this.telemetryListeners.delete(listener);
    };
  }

  /**
   * Cổng đăng ký bộ xử lý khung hình cục bộ trên RAM cho MediaPipe (Ngày 50) & Face ID (Ngày 51).
   */
  public subscribeLocalFrameProcessor(id: string, fn: LocalFrameProcessorFn): () => void {
    const cleanId = String(id || '').trim().slice(0, 48) || `sub-${this.frameSubscribers.size + 1}`;
    this.frameSubscribers.set(cleanId, fn);
    this.telemetry.activeSubscribers = Array.from(this.frameSubscribers.keys());
    this.emitTelemetry();
    return () => {
      this.frameSubscribers.delete(cleanId);
      this.telemetry.activeSubscribers = Array.from(this.frameSubscribers.keys());
      this.emitTelemetry();
    };
  }

  public async refreshDevices(): Promise<CameraDeviceSummary[]> {
    if (!this.adapter.enumerateVideoDevices) {
      return this.telemetry.availableDevices.map((d) => ({ ...d }));
    }
    try {
      const devices = await this.adapter.enumerateVideoDevices();
      this.telemetry.availableDevices = devices.map((d, idx) => ({
        deviceId: d.deviceId || `cam-${idx + 1}`,
        label: (d.label || '').trim() || `Webcam cục bộ #${idx + 1}`,
      }));
      this.emitTelemetry();
      return this.telemetry.availableDevices.map((d) => ({ ...d }));
    } catch {
      return this.telemetry.availableDevices.map((d) => ({ ...d }));
    }
  }

  public recordBlockedCloudUpload(blockedFields: string[]): void {
    this.telemetry.blockedUploadAttempts += 1;
    this.telemetry.bytesSentToCloud = 0;
    const summary = blockedFields.slice(0, 4).join(', ');
    this.appendAudit(
      'CLOUD_UPLOAD_BLOCKED',
      `Chặn tải khung hình/media thô lên mây: ${summary || 'raw_media'}`
    );
    this.emitTelemetry();
  }

  public recordFaceIdAuditEvent(
    event:
      | 'FACE_ID_ENROLLED'
      | 'FACE_ID_VERIFIED'
      | 'FACE_ID_SHIELD_TRIGGERED'
      | 'FACE_ID_MANUAL_OVERRIDE'
      | 'FACE_ID_WIPED',
    detail: string
  ): void {
    this.appendAudit(event, detail);
    this.emitTelemetry();
  }

  public runZeroCloudSelfTest(): ZeroCloudSelfTestResult {
    const fake478Landmarks = Array.from({ length: 478 }, (_, idx) => ({
      x: 0.5 + (idx % 17) * 0.001,
      y: 0.5 + Math.floor(idx / 17) * 0.001,
      z: -0.02,
    }));
    const fakeBlendshapes = Array.from({ length: 12 }, (_, idx) => ({
      categoryName: `blendshape_${idx}`,
      score: 0.12 + idx * 0.03,
    }));
    const fakeLeakyPayload = {
      source: 'camera_sandbox_self_test',
      snapshot: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0a',
      frameBuffer: new Uint8ClampedArray([120, 140, 160, 255]),
      landmarks: fake478Landmarks,
      invariantAnchors: [1.21, 0.48, 0.31, 0.32],
      blendshapes: fakeBlendshapes,
      earTimeline: [0.28, 0.27, 0.14],
    };
    const res = assertZeroCloudCameraPayload(fakeLeakyPayload, this);
    return {
      passed: res.allowed === false && res.blockedFields.length >= 6,
      blockedFields: res.blockedFields,
      reason: res.reason,
      testedAt: this.now(),
    };
  }

  public clearAuditLog(): void {
    this.telemetry.auditLog = [];
    this.emitTelemetry();
  }

  public touchActivity(): void {
    if (this.telemetry.state === 'LIVE_LOCAL' || this.telemetry.state === 'PAUSED_SHUTTER') {
      this.telemetry.lastActivityAt = this.now();
      this.scheduleIdleWatchdog();
    }
  }

  private clearAllTimersAndEnvListeners(): void {
    if (this.frameLoopTimer !== null) {
      clearInterval(this.frameLoopTimer);
      this.frameLoopTimer = null;
    }
    if (this.hiddenTabTimer !== null) {
      clearTimeout(this.hiddenTabTimer);
      this.hiddenTabTimer = null;
    }
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (this.unsubVisibility) {
      try {
        this.unsubVisibility();
      } catch {
        // ignore
      }
      this.unsubVisibility = null;
    }
    if (this.unsubUnload) {
      try {
        this.unsubUnload();
      } catch {
        // ignore
      }
      this.unsubUnload = null;
    }
  }

  private scrubRamBuffers(): void {
    if (this.currentLumaBuffer) {
      this.currentLumaBuffer.fill(0);
      this.currentLumaBuffer = null;
    }
    if (this.prevLumaBuffer) {
      this.prevLumaBuffer.fill(0);
      this.prevLumaBuffer = null;
    }
    this.hasPrevLuma = false;
    this.lastFrameTimestampMs = 0;
    if (this.adapter.disposeSampler) {
      try {
        this.adapter.disposeSampler();
      } catch {
        // ignore
      }
    }
  }

  private scheduleIdleWatchdog(): void {
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (this.telemetry.state !== 'LIVE_LOCAL' && this.telemetry.state !== 'PAUSED_SHUTTER') {
      return;
    }
    const timer = setTimeout(() => {
      if (this.telemetry.state === 'LIVE_LOCAL' || this.telemetry.state === 'PAUSED_SHUTTER') {
        this.killCamera('idle_timeout');
      }
    }, this.idleAutoKillMs);
    unrefTimerIfNode(timer);
    this.idleTimer = timer;
  }

  /**
   * Xử lý sự kiện ẩn/hiện tab trình duyệt (15s tự ngắt phần cứng khi ẩn tab).
   */
  public handleVisibilityChange(isHidden: boolean): void {
    if (this.telemetry.state !== 'LIVE_LOCAL' && this.telemetry.state !== 'PAUSED_SHUTTER') {
      if (this.hiddenTabTimer !== null) {
        clearTimeout(this.hiddenTabTimer);
        this.hiddenTabTimer = null;
      }
      return;
    }

    if (isHidden) {
      if (this.hiddenTabTimer === null) {
        const timer = setTimeout(() => {
          this.hiddenTabTimer = null;
          if (this.telemetry.state === 'LIVE_LOCAL' || this.telemetry.state === 'PAUSED_SHUTTER') {
            this.killCamera('hidden_tab_safety');
          }
        }, this.hiddenTabAutoKillMs);
        unrefTimerIfNode(timer);
        this.hiddenTabTimer = timer;
      }
    } else {
      if (this.hiddenTabTimer !== null) {
        clearTimeout(this.hiddenTabTimer);
        this.hiddenTabTimer = null;
      }
      this.touchActivity();
    }
  }

  /**
   * Kiểm tra thủ công đồng hồ nhàn rỗi (hữu ích cho kiểm thử xác định hoặc đồng hồ ngoài).
   */
  public checkIdleWatchdog(currentTimeMs: number = this.now()): boolean {
    if (
      (this.telemetry.state === 'LIVE_LOCAL' || this.telemetry.state === 'PAUSED_SHUTTER') &&
      this.telemetry.lastActivityAt !== null &&
      currentTimeMs - this.telemetry.lastActivityAt >= this.idleAutoKillMs
    ) {
      this.killCamera('idle_timeout');
      return true;
    }
    return false;
  }

  private startFrameSamplingLoop(): void {
    if (this.frameLoopTimer !== null) {
      clearInterval(this.frameLoopTimer);
      this.frameLoopTimer = null;
    }
    if (!this.enableAutoFrameLoop) return;
    if (!this.adapter.sampleFrameLuma) return;

    const intervalMs = Math.max(33, Math.round(1000 / this.telemetry.targetFps));
    const timer = setInterval(() => {
      this.processSingleLocalFrame();
    }, intervalMs);
    unrefTimerIfNode(timer);
    this.frameLoopTimer = timer;
  }

  public processSingleLocalFrame(): LocalFrameMetrics | null {
    if (this.telemetry.state !== 'LIVE_LOCAL' || !this.activeStream || this.telemetry.shutterClosed) {
      return null;
    }
    if (!this.adapter.sampleFrameLuma) return null;

    if (!this.currentLumaBuffer) {
      this.currentLumaBuffer = new Uint8Array(SAMPLE_PIXEL_COUNT);
    }
    if (!this.prevLumaBuffer) {
      this.prevLumaBuffer = new Uint8Array(SAMPLE_PIXEL_COUNT);
    }

    const sampled = this.adapter.sampleFrameLuma(
      this.activeStream,
      this.currentLumaBuffer,
      SAMPLE_WIDTH,
      SAMPLE_HEIGHT
    );
    if (!sampled) return null;

    const nowMs = this.now();
    const dtMs = this.lastFrameTimestampMs > 0 ? Math.max(1, nowMs - this.lastFrameTimestampMs) : Math.round(1000 / this.telemetry.targetFps);
    const measuredFps = clampNumber(1000 / dtMs, 0.5, this.telemetry.targetFps);
    this.lastFrameTimestampMs = nowMs;

    const metrics = analyzeLocalFrameMetrics(
      this.currentLumaBuffer,
      this.hasPrevLuma ? this.prevLumaBuffer : null,
      sampled.width,
      sampled.height,
      measuredFps,
      nowMs
    );

    // Copy current -> prev in-place (zero allocation / zero GC pressure)
    this.prevLumaBuffer.set(this.currentLumaBuffer);
    this.hasPrevLuma = true;

    this.telemetry.latestMetrics = metrics;
    this.telemetry.totalFramesProcessedLocally += 1;
    if (sampled.width > 0 && sampled.height > 0) {
      this.telemetry.resolutionLabel = `${sampled.width}×${sampled.height}`;
    }

    // Dispatch to registered local RAM-only subscribers (MediaPipe Day 50 / Face ID Day 51)
    if (this.frameSubscribers.size > 0) {
      const packet: CameraLocalFramePacket = {
        lumaSample: this.currentLumaBuffer,
        sampleWidth: SAMPLE_WIDTH,
        sampleHeight: SAMPLE_HEIGHT,
        sourceWidth: sampled.width,
        sourceHeight: sampled.height,
        metrics,
        timestampMs: nowMs,
      };
      for (const fn of this.frameSubscribers.values()) {
        try {
          fn(packet);
        } catch {
          // isolate processor failure
        }
      }
    }

    this.emitTelemetry();
    return metrics;
  }

  /**
   * Khởi động Camera cục bộ trên RAM. BẮT BUỘC userInitiated === true.
   */
  public async startCamera(options: CameraStartOptions): Promise<CameraStartResult> {
    if (!options || options.userInitiated !== true) {
      this.appendAudit(
        'SILENT_START_BLOCKED',
        'Chặn yêu cầu bật camera tự động không có thao tác xác nhận của người dùng'
      );
      this.emitTelemetry();
      return {
        ok: false,
        state: this.telemetry.state,
        errorCode: 'SILENT_START_BLOCKED',
        errorMessageVi:
          'Chính sách Zero-Trust cấm tự động bật camera. Hãy bấm nút Bật Camera Cục bộ thủ công.',
      };
    }

    const isDeviceSwitch = Boolean(
      this.activeStream && options.deviceId && options.deviceId !== this.telemetry.activeDeviceId
    );

    // Bảo đảm duy nhất 1 stream hoạt động trên toàn bộ 4 tab Split Screen
    if (this.activeStream || this.telemetry.state === 'LIVE_LOCAL' || this.telemetry.state === 'PAUSED_SHUTTER') {
      this.killCamera('device_error');
    }

    const safeFps = normalizeTargetFps(options.targetFps ?? this.telemetry.targetFps);
    const nextMirrored =
      typeof options.mirrored === 'boolean' ? options.mirrored : this.telemetry.mirrored;

    this.telemetry.state = 'REQUESTING_PERMISSION';
    this.telemetry.targetFps = safeFps;
    this.telemetry.mirrored = nextMirrored;
    this.telemetry.lastErrorCode = undefined;
    this.telemetry.lastErrorMessageVi = undefined;
    this.emitTelemetry();

    const constraints: CameraMediaConstraints = {
      video: {
        ...(options.deviceId
          ? { deviceId: { exact: options.deviceId } }
          : { facingMode: 'user' }),
        width: {
          ideal: CAMERA_ZERO_TRUST_POLICY.idealWidth,
          max: CAMERA_ZERO_TRUST_POLICY.maxWidth,
        },
        height: {
          ideal: CAMERA_ZERO_TRUST_POLICY.idealHeight,
          max: CAMERA_ZERO_TRUST_POLICY.maxHeight,
        },
        frameRate: {
          ideal: safeFps,
          max: 30,
        },
      },
      audio: false,
    };

    try {
      const stream = await this.adapter.getUserMedia(constraints);
      const tracks = stream.getVideoTracks ? stream.getVideoTracks() : stream.getTracks();
      const primaryTrack = tracks[0] || null;

      if (!primaryTrack) {
        for (const t of stream.getTracks()) {
          try {
            t.stop();
          } catch {
            // ignore
          }
        }
        throw Object.assign(new Error('Không tìm thấy luồng video từ webcam'), {
          name: 'NotFoundError',
        });
      }

      // If user clicked killCamera while getUserMedia was awaiting permission, abort & stop tracks immediately
      if (this.telemetry.state !== 'REQUESTING_PERMISSION') {
        for (const t of stream.getTracks()) {
          try {
            t.stop();
          } catch {
            // ignore
          }
        }
        return {
          ok: false,
          state: this.telemetry.state,
          errorCode: 'CANCELLED_BEFORE_READY',
          errorMessageVi: 'Phiên camera đã được ngắt trước khi luồng sẵn sàng.',
        };
      }

      this.activeStream = stream;

      // Gắn lắng nghe hệ điều hành thu hồi quyền / rút thiết bị
      for (const track of stream.getTracks()) {
        track.onended = () => {
          if (this.activeStream === stream) {
            this.killCamera('track_ended_by_os');
          }
        };
      }

      const settings = primaryTrack.getSettings ? primaryTrack.getSettings() : {};
      const w = settings.width || CAMERA_ZERO_TRUST_POLICY.idealWidth;
      const h = settings.height || CAMERA_ZERO_TRUST_POLICY.idealHeight;
      const nowMs = this.now();

      const devices = await this.refreshDevices();
      const resolvedDeviceId =
        settings.deviceId || options.deviceId || devices[0]?.deviceId || 'default-camera';
      const resolvedLabel =
        (primaryTrack.label || '').trim() ||
        devices.find((d) => d.deviceId === resolvedDeviceId)?.label ||
        'Webcam cục bộ #1';

      this.telemetry.state = 'LIVE_LOCAL';
      this.telemetry.activeDeviceId = resolvedDeviceId;
      this.telemetry.activeDeviceLabel = resolvedLabel;
      this.telemetry.resolutionLabel = `${w}×${h}`;
      this.telemetry.shutterClosed = false;
      this.telemetry.sessionStartedAt = nowMs;
      this.telemetry.lastActivityAt = nowMs;
      this.telemetry.bytesSentToCloud = 0;
      this.telemetry.bytesPersistedToDisk = 0;
      this.telemetry.lastErrorCode = undefined;
      this.telemetry.lastErrorMessageVi = undefined;

      this.appendAudit(
        isDeviceSwitch ? 'DEVICE_SWITCHED' : 'SESSION_STARTED',
        `${isDeviceSwitch ? 'Chuyển webcam' : 'Bật webcam cục bộ'}: ${resolvedLabel} (${w}×${h} @ ${safeFps}fps, audio=OFF)`
      );

      // Bật đồng hồ bảo vệ ẩn tab, page unload & nhàn rỗi
      if (this.adapter.subscribeVisibility) {
        this.unsubVisibility = this.adapter.subscribeVisibility((hidden) => {
          this.handleVisibilityChange(hidden);
        });
      }
      if (this.adapter.subscribePageUnload) {
        this.unsubUnload = this.adapter.subscribePageUnload(() => {
          this.killCamera('page_unload');
        });
      }
      this.scheduleIdleWatchdog();
      this.startFrameSamplingLoop();
      this.emitTelemetry();

      return { ok: true, state: 'LIVE_LOCAL' };
    } catch (err: unknown) {
      const errName = err instanceof Error ? err.name : 'CameraError';
      const rawMsg = err instanceof Error ? err.message : String(err);

      let guidance = `Không thể khởi động camera cục bộ (${errName}).`;
      if (errName === 'NotAllowedError' || errName === 'SecurityError' || errName === 'PermissionDeniedError') {
        guidance =
          'Quyền Camera đã bị từ chối. Trên macOS, hãy mở System Settings → Privacy & Security → Camera để cấp quyền cho trình duyệt / Tomorrow, rồi thử lại.';
        this.appendAudit('PERMISSION_DENIED', `Từ chối quyền Camera (${errName})`);
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        guidance = 'Không phát hiện thiết bị webcam nào đang kết nối với máy.';
        this.appendAudit('HARDWARE_KILLED', `Không tìm thấy thiết bị webcam (${errName})`);
      } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
        guidance =
          'Webcam đang được sử dụng bởi ứng dụng khác (Zoom, Meet, FaceTime...). Hãy đóng ứng dụng đó rồi thử lại.';
        this.appendAudit('HARDWARE_KILLED', `Webcam đang bận bởi tiến trình khác (${errName})`);
      } else {
        guidance = `Lỗi thiết bị camera (${errName}): ${rawMsg.slice(0, 90)}`;
        this.appendAudit('HARDWARE_KILLED', `Lỗi khởi động camera (${errName})`);
      }

      this.telemetry.state = 'ERROR';
      this.telemetry.lastErrorCode = errName;
      this.telemetry.lastErrorMessageVi = guidance;
      this.activeStream = null;
      this.emitTelemetry();

      return {
        ok: false,
        state: 'ERROR',
        errorCode: errName,
        errorMessageVi: guidance,
      };
    }
  }

  public async switchDevice(deviceId: string): Promise<CameraStartResult> {
    return this.startCamera({
      userInitiated: true,
      deviceId,
      targetFps: this.telemetry.targetFps,
      mirrored: this.telemetry.mirrored,
    });
  }

  public setTargetFps(fps: number): void {
    const nextFps = normalizeTargetFps(fps);
    if (nextFps === this.telemetry.targetFps) return;
    this.telemetry.targetFps = nextFps;
    this.appendAudit('FPS_UPDATED', `Giới hạn khung hình RAM cục bộ: ${nextFps} FPS`);
    if (this.telemetry.state === 'LIVE_LOCAL') {
      this.touchActivity();
      this.startFrameSamplingLoop();
    }
    this.emitTelemetry();
  }

  public setMirrored(mirrored: boolean): void {
    this.telemetry.mirrored = Boolean(mirrored);
    this.touchActivity();
    this.emitTelemetry();
  }

  /**
   * Đóng màn trập riêng tư điện tử: đặt track.enabled = false, dừng vòng lặp đọc frame,
   * xóa trắng vùng đệm luma trên RAM về 0.
   */
  public pauseShutter(): boolean {
    if (this.telemetry.state !== 'LIVE_LOCAL' || !this.activeStream) {
      return false;
    }

    if (this.frameLoopTimer !== null) {
      clearInterval(this.frameLoopTimer);
      this.frameLoopTimer = null;
    }

    for (const track of this.activeStream.getTracks()) {
      track.enabled = false;
    }

    if (this.currentLumaBuffer) this.currentLumaBuffer.fill(0);
    if (this.prevLumaBuffer) this.prevLumaBuffer.fill(0);
    this.hasPrevLuma = false;
    this.lastFrameTimestampMs = 0;

    this.telemetry.shutterClosed = true;
    this.telemetry.state = 'PAUSED_SHUTTER';
    this.telemetry.lastActivityAt = this.now();
    this.appendAudit('SHUTTER_PAUSED', 'Đóng màn trập điện tử (track.enabled=false, xóa vùng đệm RAM)');
    this.scheduleIdleWatchdog();
    this.emitTelemetry();
    return true;
  }

  /**
   * Mở lại màn trập riêng tư điện tử.
   */
  public resumeShutter(): boolean {
    if (this.telemetry.state !== 'PAUSED_SHUTTER' || !this.activeStream) {
      return false;
    }

    for (const track of this.activeStream.getTracks()) {
      track.enabled = true;
    }

    this.telemetry.shutterClosed = false;
    this.telemetry.state = 'LIVE_LOCAL';
    this.telemetry.lastActivityAt = this.now();
    this.appendAudit('SHUTTER_RESUMED', 'Mở màn trập điện tử, tiếp tục phân tích khung hình RAM cục bộ');
    this.scheduleIdleWatchdog();
    this.startFrameSamplingLoop();
    this.emitTelemetry();
    return true;
  }

  /**
   * Công tắc Ngắt Vật lý 1 Chạm (Đồng bộ & Bất tử).
   * Gọi track.stop() trên mọi track -> tắt đèn xanh webcam MacBook tức thì,
   * xóa trắng toàn bộ timer, offscreen canvas, vùng đệm RAM, đưa state về 'OFF'.
   */
  public killCamera(reason: CameraKillReason): boolean {
    const hadActiveOrPending =
      this.activeStream !== null ||
      this.telemetry.state === 'LIVE_LOCAL' ||
      this.telemetry.state === 'PAUSED_SHUTTER' ||
      this.telemetry.state === 'REQUESTING_PERMISSION';

    const streamToKill = this.activeStream;
    this.activeStream = null;

    if (streamToKill) {
      const tracks = streamToKill.getTracks();
      for (const track of tracks) {
        try {
          track.onended = null;
          track.stop();
        } catch {
          // ensure remaining tracks still stop
        }
      }
    }

    this.clearAllTimersAndEnvListeners();
    this.scrubRamBuffers();

    this.telemetry.state = 'OFF';
    this.telemetry.activeDeviceId = null;
    this.telemetry.activeDeviceLabel = null;
    this.telemetry.resolutionLabel = '—';
    this.telemetry.shutterClosed = false;
    this.telemetry.sessionStartedAt = null;
    this.telemetry.lastActivityAt = null;
    this.telemetry.latestMetrics = null;
    this.telemetry.lastKillReason = reason;
    this.telemetry.bytesSentToCloud = 0;
    this.telemetry.bytesPersistedToDisk = 0;

    if (hadActiveOrPending || reason === 'hardware_kill_switch' || reason === 'user_command') {
      this.appendAudit('HARDWARE_KILLED', `Ngắt phần cứng Camera Sandbox (${reason}) • RAM đã xóa trắng`);
    }

    this.emitTelemetry();
    return hadActiveOrPending;
  }
}

export const cameraSandboxController = new CameraSandboxController();
