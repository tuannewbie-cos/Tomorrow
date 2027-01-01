// services/faceMeshService.ts — Tomorrow v4.46 (Day 50 — Phase 4 Vision Lab)
// On-Device 478-Landmark MediaPipe Face Mesh Engine (100% Local RAM, 0% Cloud, 0% Disk)
// Architecture:
// (A) Pure TypeScript 478-point Geometry Core (< 1ms, 100% offline-testable in Node.js):
//     - computeHeadPoseFromMatrix (4x4 transform matrix Euler extraction + 3D landmark fallback)
//     - computeEyeAspectRatio (EAR left/right/avg + eyesClosed < 0.20, Day 53 foundation)
//     - computeMouthMetrics (MAR + lipApertureNorm, Day 54 foundation)
//     - extractInvariantFaceAnchors (16 scale/translation-invariant geometric ratios, Day 51 foundation)
//     - analyzeFaceMeshFrame (FaceGeometrySummary + top 5 blendshapes, Day 52 foundation)
// (B) Lazy Browser MediaPipe FaceLandmarker Adapter:
//     - Dynamically imports '@mediapipe/tasks-vision' ONLY in browser on explicit user gesture
//     - Zero startup overhead; GPU-first with automatic graceful CPU fallback
//     - Zero-Trust read-only static asset download (WASM + face_landmarker.task cached by browser);
//       100% inference runs locally on host GPU/CPU with 0 B uploaded and 0 B persisted to disk
// (C) Single-Stream FaceMeshController tightly synced to Day 49 CameraSandboxController:
//     - Never opens a 2nd MediaStream; plugs into subscribeLocalFrameProcessor('day50-mediapipe-face-mesh')
//     - Adaptive FPS power saving (5 FPS after 5s no-face; 10 FPS if latency > 65ms)
//     - Instant RAM zero-fill wipe on PAUSED_SHUTTER and hardware kill switch (Cmd+Shift+X)
//     - Downstream RAM subscriber port ready for Days 51–54

import {
  CAMERA_ZERO_TRUST_POLICY,
  CameraSandboxController,
  cameraSandboxController,
  detectCameraCapability,
  type CameraLocalFramePacket,
  type CameraPrivacyTelemetry,
} from './cameraSandboxService';

export const FACE_MESH_POLICY = Object.freeze({
  expectedLandmarkCount: 478,        // 468 lưới mặt + 10 điểm mống mắt (iris)
  expectedBlendshapeCount: 52,       // 52 chỉ số cơ mặt ARKit/MediaPipe
  maxFaces: 1,                       // Tập trung duy nhất khuôn mặt chủ nhân phía trước
  allowCloudInference: false,
  allowLandmarkDiskPersistence: false,
  allowRawLandmarkAiUpload: false,
  requireActiveSandboxCamera: true,  // Cấm mở MediaStream thứ 2; bám vào Day 49 Sandbox
  defaultInferenceFps: 15,
  throttledNoFaceFps: 5,             // Tự giảm xuống 5 FPS sau 5 giây không thấy mặt (tiết kiệm pin)
  throttledSlowCpuFps: 10,           // Tự giảm FPS nếu độ trễ suy luận > 65ms
  noFaceThrottleAfterMs: 5_000,
  slowInferenceThresholdMs: 65,
  minFaceDetectionConfidence: 0.5,
  minFacePresenceConfidence: 0.5,
  minTrackingConfidence: 0.5,
});

export type FaceMeshState =
  | 'IDLE'
  | 'LOADING_MODEL'
  | 'TRACKING_GPU'
  | 'TRACKING_CPU'
  | 'NO_FACE'
  | 'PAUSED_SHUTTER'
  | 'ERROR';

export type FaceMeshOverlayMode =
  | 'CONTOURS_IRIS'
  | 'FULL_TESSELATION'
  | 'LANDMARKS_DOTS'
  | 'OFF';

export interface FaceLandmark3D {
  x: number; // Chuẩn hóa 0..1
  y: number; // Chuẩn hóa 0..1
  z: number; // Độ sâu tương đối
}

export interface FaceBlendshapeScore {
  name: string;
  score: number; // 0..1
}

export interface FaceHeadPose {
  yawDeg: number;     // Quay trái (-) / phải (+)
  pitchDeg: number;   // Ngẩng (+) / cúi (-)
  rollDeg: number;    // Nghiêng đầu trái / phải
  facingScreen: boolean; // |yaw| <= 22° && |pitch| <= 20°
}

export interface FaceGeometrySummary {
  faceDetected: boolean;
  faceCount: number;
  landmarkCount: number;
  boundingBoxNorm: { x: number; y: number; width: number; height: number };
  centerOffsetNorm: { dx: number; dy: number }; // Lệch tâm khung hình (-0.5..+0.5)
  interOcularDistanceNorm: number;              // Khoảng cách 2 khóe mắt ngoài (#33 - #263)
  distanceHint: 'TOO_CLOSE' | 'OPTIMAL' | 'TOO_FAR';
  eyeAspectRatio: {
    left: number;
    right: number;
    avg: number;
    eyesClosed: boolean;                        // avg < 0.20 (nền cho Ngày 53 Eye Fatigue)
  };
  mouthAspectRatio: number;                     // Tỷ lệ mở môi MAR (nền cho Ngày 54 Lip Tracking)
  lipApertureNorm: number;                      // Độ mở dọc giữa môi trên #13 & môi dưới #14
  headPose: FaceHeadPose;
  topBlendshapes: FaceBlendshapeScore[];        // Top 5 cơ mặt nổi bật nhất trên RAM (nền Ngày 52)
  invariantAnchorCount: number;                 // Độ dài vector 16 tỷ lệ hình học bất biến (nền Ngày 51 Face ID)
  sampleTimestampMs: number;
}

export interface FaceMeshRamSnapshot {
  summary: FaceGeometrySummary;
  // Các mảng thô dưới đây CHỈ tồn tại trên RAM để vẽ Canvas & truyền subscriber cục bộ (Ngày 51–54),
  // bị tường lửa Zero-Cloud chặn tuyệt đối nếu có bất kỳ nỗ lực đẩy ra mạng.
  landmarks: readonly FaceLandmark3D[];
  blendshapes: readonly FaceBlendshapeScore[];
  invariantAnchors: readonly number[];          // 16 tỷ lệ hình học bất biến tỷ lệ & vị trí
}

export interface FaceMeshTelemetry {
  state: FaceMeshState;
  delegate: 'GPU' | 'CPU' | 'MOCK' | 'NONE';
  overlayMode: FaceMeshOverlayMode;
  targetFps: number;
  effectiveFps: number;
  autoThrottled: boolean;
  throttleReason?: 'NO_FACE_POWER_SAVE' | 'HIGH_LATENCY_CPU';
  lastInferenceMs: number;
  avgInferenceMs: number;
  totalFramesInferred: number;
  bytesSentToCloud: 0;                          // Bất biến luôn bằng 0
  bytesPersistedToDisk: 0;                      // Bất biến luôn bằng 0
  activeDownstreamSubscribers: string[];        // Cổng chờ cho Ngày 51–54
  latestSummary: FaceGeometrySummary | null;
  lastErrorCode?: string;
  lastErrorMessageVi?: string;
}

export interface FaceMeshRawDetection {
  landmarks: FaceLandmark3D[];
  faceCount?: number;
  blendshapes?: FaceBlendshapeScore[];
  transformationMatrix4x4?: Float32Array | number[];
  inferenceMs?: number;
}

export interface FaceMeshInitResult {
  delegate: 'GPU' | 'CPU' | 'MOCK';
}

export interface FaceMeshRuntimeAdapter {
  initialize: (options: { preferGpu: boolean }) => Promise<FaceMeshInitResult>;
  detectForVideo: (
    videoElement: HTMLVideoElement | null,
    timestampMs: number,
    packet: CameraLocalFramePacket
  ) => FaceMeshRawDetection | null;
  close: () => void;
  now?: () => number;
}

export interface FaceMeshEnableOptions {
  userInitiated: boolean;
  overlayMode?: FaceMeshOverlayMode;
  targetFps?: number;
}

export interface FaceMeshEnableResult {
  ok: boolean;
  state: FaceMeshState;
  delegate: FaceMeshTelemetry['delegate'];
  errorCode?: string;
  errorMessageVi?: string;
}

export type FaceMeshTelemetryListener = (telemetry: FaceMeshTelemetry) => void;
export type FaceMeshSnapshotListener = (snapshot: FaceMeshRamSnapshot | null) => void;

export interface FaceMeshControllerConfig {
  sandboxController?: CameraSandboxController;
  runtimeAdapter?: FaceMeshRuntimeAdapter;
  preferGpuOverride?: boolean;
  now?: () => number;
}

const SANDBOX_SUBSCRIBER_ID = 'day50-mediapipe-face-mesh';
const MEDIAPIPE_WASM_CDN =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const MEDIAPIPE_FACE_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

// MediaPipe 478-point landmark indices
const LEFT_EYE_EAR_INDICES = [33, 160, 158, 133, 153, 144] as const;
const RIGHT_EYE_EAR_INDICES = [362, 385, 387, 263, 373, 380] as const;

const RAD_TO_DEG = 180 / Math.PI;

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function roundTo(val: number, digits: number): number {
  if (!Number.isFinite(val)) return 0;
  const factor = Math.pow(10, digits);
  return Math.round(val * factor) / factor;
}

function dist2D(a: FaceLandmark3D, b: FaceLandmark3D): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function getLandmark(landmarks: readonly FaceLandmark3D[], index: number): FaceLandmark3D | null {
  if (!landmarks || index < 0 || index >= landmarks.length) return null;
  const pt = landmarks[index];
  if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return null;
  return {
    x: pt.x,
    y: pt.y,
    z: Number.isFinite(pt.z) ? pt.z : 0,
  };
}

// ==================== (A) PURE TYPESCRIPT 478-POINT GEOMETRY CORE (< 1ms) ====================

/**
 * Trích xuất tư thế đầu (Yaw, Pitch, Roll theo độ, kẹp [-90, 90]) từ ma trận 4x4 của MediaPipe.
 * Hỗ trợ tự động cả row-major và column-major; nếu chưa có ma trận sẽ fallback nhẹ từ mốc 3D khuôn mặt.
 */
export function computeHeadPoseFromMatrix(
  matrix4x4?: Float32Array | number[] | null,
  landmarks?: readonly FaceLandmark3D[]
): FaceHeadPose {
  if (matrix4x4 && matrix4x4.length >= 16) {
    // Detect column-major (translation at indices 12,13,14) vs row-major (translation at 3,7,11)
    const colTransMag =
      Math.abs(matrix4x4[12] || 0) +
      Math.abs(matrix4x4[13] || 0) +
      Math.abs(matrix4x4[14] || 0);
    const rowTransMag =
      Math.abs(matrix4x4[3] || 0) +
      Math.abs(matrix4x4[7] || 0) +
      Math.abs(matrix4x4[11] || 0);
    const isColumnMajor = colTransMag > 1e-4 && rowTransMag < 1e-4;

    const r00 = isColumnMajor ? matrix4x4[0] : matrix4x4[0];
    const r10 = isColumnMajor ? matrix4x4[1] : matrix4x4[4];
    const r20 = isColumnMajor ? matrix4x4[2] : matrix4x4[8];
    const r21 = isColumnMajor ? matrix4x4[6] : matrix4x4[9];
    const r22 = isColumnMajor ? matrix4x4[10] : matrix4x4[10];

    if (
      Number.isFinite(r00) &&
      Number.isFinite(r10) &&
      Number.isFinite(r20) &&
      Number.isFinite(r21) &&
      Number.isFinite(r22)
    ) {
      const sy = Math.hypot(r21, r22);
      const pitchRad = Math.atan2(r21, r22);
      const yawRad = Math.atan2(-r20, sy > 1e-6 ? sy : Math.hypot(r00, r10));
      const rollRad = Math.atan2(r10, r00);

      const yawDeg = roundTo(clamp(yawRad * RAD_TO_DEG, -90, 90), 1);
      const pitchDeg = roundTo(clamp(pitchRad * RAD_TO_DEG, -90, 90), 1);
      const rollDeg = roundTo(clamp(rollRad * RAD_TO_DEG, -90, 90), 1);

      return {
        yawDeg,
        pitchDeg,
        rollDeg,
        facingScreen: Math.abs(yawDeg) <= 22 && Math.abs(pitchDeg) <= 20,
      };
    }
  }

  // Fallback hình học 3D nhẹ từ sống mũi (#1), 2 khóe mắt ngoài (#33, #263), trán (#10) và cằm (#152)
  if (landmarks && landmarks.length >= 264) {
    const nose = getLandmark(landmarks, 1);
    const leftEye = getLandmark(landmarks, 33);
    const rightEye = getLandmark(landmarks, 263);
    const forehead = getLandmark(landmarks, 10);
    const chin = getLandmark(landmarks, 152);

    if (nose && leftEye && rightEye && chin) {
      const iod = Math.max(1e-6, dist2D(leftEye, rightEye));
      const midEyeX = (leftEye.x + rightEye.x) / 2;
      const midEyeY = (leftEye.y + rightEye.y) / 2;

      const rollDeg = roundTo(
        clamp(Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x) * RAD_TO_DEG, -90, 90),
        1
      );
      const yawDeg = roundTo(clamp(((nose.x - midEyeX) / (iod * 0.5)) * 45, -90, 90), 1);

      let pitchDeg = 0;
      if (forehead) {
        const faceH = Math.max(1e-6, dist2D(forehead, chin));
        const noseRatio = (nose.y - forehead.y) / faceH;
        pitchDeg = roundTo(clamp((0.55 - noseRatio) * 110, -90, 90), 1);
      } else {
        const eyeToChin = Math.max(1e-6, chin.y - midEyeY);
        const noseRatio = (nose.y - midEyeY) / eyeToChin;
        pitchDeg = roundTo(clamp((0.45 - noseRatio) * 100, -90, 90), 1);
      }

      return {
        yawDeg,
        pitchDeg,
        rollDeg,
        facingScreen: Math.abs(yawDeg) <= 22 && Math.abs(pitchDeg) <= 20,
      };
    }
  }

  return {
    yawDeg: 0,
    pitchDeg: 0,
    rollDeg: 0,
    facingScreen: true,
  };
}

function computeSingleEyeEar(
  landmarks: readonly FaceLandmark3D[],
  indices: readonly [number, number, number, number, number, number]
): number {
  const p1 = getLandmark(landmarks, indices[0]);
  const p2 = getLandmark(landmarks, indices[1]);
  const p3 = getLandmark(landmarks, indices[2]);
  const p4 = getLandmark(landmarks, indices[3]);
  const p5 = getLandmark(landmarks, indices[4]);
  const p6 = getLandmark(landmarks, indices[5]);

  if (!p1 || !p2 || !p3 || !p4 || !p5 || !p6) return 0;

  const horizontal = dist2D(p1, p4);
  if (horizontal < 1e-6) return 0;

  const v1 = dist2D(p2, p6);
  const v2 = dist2D(p3, p5);
  return (v1 + v2) / (2 * horizontal);
}

/**
 * Tính Eye Aspect Ratio (EAR) cho 2 mắt theo 6 mốc chuẩn MediaPipe.
 * Mắt trái: [33, 160, 158, 133, 153, 144]; Mắt phải: [362, 385, 387, 263, 373, 380].
 * Nền tảng cho Ngày 53 (Eye Fatigue & Blink Rate).
 */
export function computeEyeAspectRatio(landmarks: readonly FaceLandmark3D[]): {
  left: number;
  right: number;
  avg: number;
  eyesClosed: boolean;
} {
  const leftRaw = computeSingleEyeEar(landmarks, LEFT_EYE_EAR_INDICES);
  const rightRaw = computeSingleEyeEar(landmarks, RIGHT_EYE_EAR_INDICES);
  const avgRaw = (leftRaw + rightRaw) / 2;

  const left = roundTo(clamp(leftRaw, 0, 2), 3);
  const right = roundTo(clamp(rightRaw, 0, 2), 3);
  const avg = roundTo(clamp(avgRaw, 0, 2), 3);

  return {
    left,
    right,
    avg,
    eyesClosed: avg < 0.2,
  };
}

/**
 * Tính tỷ lệ mở môi (MAR) và độ mở dọc giữa môi trên (#13) và môi dưới (#14).
 * Nền tảng cho Ngày 54 (Lip Tracking & Speech Activity).
 */
export function computeMouthMetrics(landmarks: readonly FaceLandmark3D[]): {
  mouthAspectRatio: number;
  lipApertureNorm: number;
} {
  const upperInner = getLandmark(landmarks, 13);
  const lowerInner = getLandmark(landmarks, 14);
  const leftCorner = getLandmark(landmarks, 78);
  const rightCorner = getLandmark(landmarks, 308);
  const leftUpper = getLandmark(landmarks, 82);
  const leftLower = getLandmark(landmarks, 87);
  const rightUpper = getLandmark(landmarks, 312);
  const rightLower = getLandmark(landmarks, 317);

  if (!upperInner || !lowerInner || !leftCorner || !rightCorner) {
    return { mouthAspectRatio: 0, lipApertureNorm: 0 };
  }

  const lipAperture = dist2D(upperInner, lowerInner);
  const mouthWidth = dist2D(leftCorner, rightCorner);
  if (mouthWidth < 1e-6) {
    return { mouthAspectRatio: 0, lipApertureNorm: roundTo(lipAperture, 4) };
  }

  const vLeft = leftUpper && leftLower ? dist2D(leftUpper, leftLower) : lipAperture;
  const vRight = rightUpper && rightLower ? dist2D(rightUpper, rightLower) : lipAperture;
  const avgVertical = (lipAperture + vLeft + vRight) / 3;

  return {
    mouthAspectRatio: roundTo(clamp(avgVertical / mouthWidth, 0, 3), 3),
    lipApertureNorm: roundTo(clamp(lipAperture, 0, 1), 4),
  };
}

/**
 * Trích xuất đúng 16 tỷ lệ hình học bất biến theo khoảng cách liên khóe mắt ngoài IOD = dist(#33, #263).
 * Bất biến 100% theo phép tịnh tiến và co giãn đồng nhất trong khung hình.
 * Nền tảng trực tiếp cho Ngày 51 (Local Face ID) — chỉ giữ tạm trên RAM ở Ngày 50.
 */
export function extractInvariantFaceAnchors(landmarks: readonly FaceLandmark3D[]): number[] {
  if (!landmarks || landmarks.length < 455) return [];

  const pLeftEyeOuter = getLandmark(landmarks, 33);
  const pLeftEyeInner = getLandmark(landmarks, 133);
  const pRightEyeInner = getLandmark(landmarks, 362);
  const pRightEyeOuter = getLandmark(landmarks, 263);
  const pForehead = getLandmark(landmarks, 10);
  const pChin = getLandmark(landmarks, 152);
  const pNoseBridge = getLandmark(landmarks, 168);
  const pNoseTip = getLandmark(landmarks, 1);
  const pNoseLeft = getLandmark(landmarks, 129);
  const pNoseRight = getLandmark(landmarks, 358);
  const pMouthLeft = getLandmark(landmarks, 78);
  const pMouthRight = getLandmark(landmarks, 308);
  const pCheekLeft = getLandmark(landmarks, 234);
  const pCheekRight = getLandmark(landmarks, 454);
  const pJawLeft = getLandmark(landmarks, 172);
  const pJawRight = getLandmark(landmarks, 397);

  if (
    !pLeftEyeOuter ||
    !pLeftEyeInner ||
    !pRightEyeInner ||
    !pRightEyeOuter ||
    !pForehead ||
    !pChin ||
    !pNoseBridge ||
    !pNoseTip ||
    !pNoseLeft ||
    !pNoseRight ||
    !pMouthLeft ||
    !pMouthRight ||
    !pCheekLeft ||
    !pCheekRight ||
    !pJawLeft ||
    !pJawRight
  ) {
    return [];
  }

  const iod = dist2D(pLeftEyeOuter, pRightEyeOuter);
  if (iod < 1e-6) return [];

  const midEye: FaceLandmark3D = {
    x: (pLeftEyeOuter.x + pRightEyeOuter.x) / 2,
    y: (pLeftEyeOuter.y + pRightEyeOuter.y) / 2,
    z: (pLeftEyeOuter.z + pRightEyeOuter.z) / 2,
  };

  const ratios = [
    dist2D(pCheekLeft, pCheekRight) / iod,          // 1. Bề rộng gò má / IOD
    dist2D(pForehead, pChin) / iod,                 // 2. Chiều dài khuôn mặt / IOD
    dist2D(pJawLeft, pJawRight) / iod,              // 3. Bề rộng hàm / IOD
    dist2D(pLeftEyeOuter, pLeftEyeInner) / iod,     // 4. Rộng mắt trái / IOD
    dist2D(pRightEyeInner, pRightEyeOuter) / iod,   // 5. Rộng mắt phải / IOD
    dist2D(pLeftEyeInner, pRightEyeInner) / iod,    // 6. Khoảng cách 2 khóe mắt trong / IOD
    dist2D(pNoseBridge, pNoseTip) / iod,            // 7. Chiều dài sống mũi / IOD
    dist2D(pNoseLeft, pNoseRight) / iod,            // 8. Bề rộng cánh mũi / IOD
    dist2D(pMouthLeft, pMouthRight) / iod,          // 9. Bề rộng miệng / IOD
    dist2D(pNoseTip, pChin) / iod,                  // 10. Khoảng cách đầu mũi - cằm / IOD
    dist2D(pForehead, midEye) / iod,                // 11. Độ cao trán - trục mắt / IOD
    dist2D(pLeftEyeOuter, pMouthLeft) / iod,        // 12. Tam giác mắt trái - khóe miệng trái / IOD
    dist2D(pRightEyeOuter, pMouthRight) / iod,      // 13. Tam giác mắt phải - khóe miệng phải / IOD
    dist2D(pCheekLeft, pChin) / iod,                // 14. Đường viền má trái - cằm / IOD
    dist2D(pCheekRight, pChin) / iod,               // 15. Đường viền má phải - cằm / IOD
    (midEye.z - pNoseTip.z) / iod,                  // 16. Độ nhô 3D sống mũi (z-delta) / IOD
  ];

  return ratios.map((r) => roundTo(r, 4));
}

/**
 * Phân tích trọn vẹn 1 khung hình Face Mesh 478 điểm thành FaceMeshRamSnapshot.
 * Tất cả dữ liệu chỉ nằm trên RAM, không ghi đĩa và không đẩy lên đám mây.
 */
export function analyzeFaceMeshFrame(
  landmarks: readonly FaceLandmark3D[] | null | undefined,
  blendshapes?: readonly FaceBlendshapeScore[] | null,
  matrix4x4?: Float32Array | number[] | null,
  timestampMs: number = Date.now(),
  detectedFaceCount?: number
): FaceMeshRamSnapshot {
  if (!landmarks || landmarks.length === 0) {
    return {
      summary: {
        faceDetected: false,
        faceCount: 0,
        landmarkCount: 0,
        boundingBoxNorm: { x: 0, y: 0, width: 0, height: 0 },
        centerOffsetNorm: { dx: 0, dy: 0 },
        interOcularDistanceNorm: 0,
        distanceHint: 'TOO_FAR',
        eyeAspectRatio: { left: 0, right: 0, avg: 0, eyesClosed: false },
        mouthAspectRatio: 0,
        lipApertureNorm: 0,
        headPose: { yawDeg: 0, pitchDeg: 0, rollDeg: 0, facingScreen: false },
        topBlendshapes: [],
        invariantAnchorCount: 0,
        sampleTimestampMs: timestampMs,
      },
      landmarks: [],
      blendshapes: [],
      invariantAnchors: [],
    };
  }

  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  const copiedLandmarks: FaceLandmark3D[] = new Array(landmarks.length);
  for (let i = 0; i < landmarks.length; i++) {
    const pt = landmarks[i];
    const x = clamp(pt.x, 0, 1);
    const y = clamp(pt.y, 0, 1);
    const z = Number.isFinite(pt.z) ? pt.z : 0;
    copiedLandmarks[i] = { x, y, z };
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }

  const boxWidth = clamp(maxX - minX, 0, 1);
  const boxHeight = clamp(maxY - minY, 0, 1);
  const centerX = minX + boxWidth / 2;
  const centerY = minY + boxHeight / 2;

  const pLeftOuter = getLandmark(copiedLandmarks, 33);
  const pRightOuter = getLandmark(copiedLandmarks, 263);
  const iod = pLeftOuter && pRightOuter ? dist2D(pLeftOuter, pRightOuter) : boxWidth * 0.55;

  let distanceHint: 'TOO_CLOSE' | 'OPTIMAL' | 'TOO_FAR' = 'OPTIMAL';
  if (iod > 0.34) {
    distanceHint = 'TOO_CLOSE';
  } else if (iod < 0.13) {
    distanceHint = 'TOO_FAR';
  }

  const eyeAspectRatio = computeEyeAspectRatio(copiedLandmarks);
  const { mouthAspectRatio, lipApertureNorm } = computeMouthMetrics(copiedLandmarks);
  const headPose = computeHeadPoseFromMatrix(matrix4x4, copiedLandmarks);
  const invariantAnchors = extractInvariantFaceAnchors(copiedLandmarks);

  const normalizedBlendshapes: FaceBlendshapeScore[] = (blendshapes || [])
    .filter((b) => Boolean(b && typeof b.name === 'string' && Number.isFinite(b.score)))
    .map((b) => ({
      name: b.name,
      score: roundTo(clamp(b.score, 0, 1), 3),
    }));

  const topBlendshapes = [...normalizedBlendshapes]
    .filter((b) => b.name !== '_neutral')
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  const resolvedFaceCount =
    typeof detectedFaceCount === 'number' && Number.isFinite(detectedFaceCount) && detectedFaceCount >= 1
      ? Math.round(detectedFaceCount)
      : 1;

  const summary: FaceGeometrySummary = {
    faceDetected: true,
    faceCount: resolvedFaceCount,
    landmarkCount: copiedLandmarks.length,
    boundingBoxNorm: {
      x: roundTo(minX, 4),
      y: roundTo(minY, 4),
      width: roundTo(boxWidth, 4),
      height: roundTo(boxHeight, 4),
    },
    centerOffsetNorm: {
      dx: roundTo(clamp(centerX - 0.5, -0.5, 0.5), 3),
      dy: roundTo(clamp(centerY - 0.5, -0.5, 0.5), 3),
    },
    interOcularDistanceNorm: roundTo(iod, 4),
    distanceHint,
    eyeAspectRatio,
    mouthAspectRatio,
    lipApertureNorm,
    headPose,
    topBlendshapes,
    invariantAnchorCount: invariantAnchors.length,
    sampleTimestampMs: timestampMs,
  };

  return {
    summary,
    landmarks: copiedLandmarks,
    blendshapes: normalizedBlendshapes,
    invariantAnchors,
  };
}

// ==================== (B) LAZY BROWSER MEDIAPIPE ADAPTER ====================

interface MediaPipeFaceLandmarkerLike {
  detectForVideo: (
    videoFrame: HTMLVideoElement,
    timestamp: number
  ) => {
    faceLandmarks?: Array<Array<{ x: number; y: number; z: number }>>;
    faceBlendshapes?: Array<{
      categories?: Array<{ categoryName: string; score: number }>;
    }>;
    facialTransformationMatrixes?: Array<{ data?: number[] | Float32Array }>;
  };
  close: () => void;
}

/**
 * Adapter MediaPipe nạp lười (Zero Startup Overhead):
 * - Chỉ gọi `await import('@mediapipe/tasks-vision')` khi người dùng chủ động bật Face Mesh trên trình duyệt.
 * - Trình duyệt chỉ tải tĩnh 1 chiều (GET read-only) WASM & model face_landmarker.task (cache cục bộ);
 *   100% suy luận chạy trên GPU/CPU máy chủ nhân, 0 B video/khuôn mặt tải lên mạng.
 * - Thử GPU trước; nếu WebGL/WKWebView từ chối sẽ tự trượt êm sang CPU (không crash).
 */
export function createBrowserMediaPipeFaceMeshAdapter(): FaceMeshRuntimeAdapter {
  let landmarker: MediaPipeFaceLandmarkerLike | null = null;
  let lastVideoTimestampMs = -1;

  return {
    initialize: async ({ preferGpu }): Promise<FaceMeshInitResult> => {
      if (typeof window === 'undefined') {
        throw Object.assign(
          new Error('MediaPipe Face Mesh chỉ chạy trên môi trường trình duyệt cục bộ.'),
          { name: 'NotSupportedError' }
        );
      }

      // Dynamic lazy import — 0 KB overhead lúc khởi động, không ảnh hưởng Node.js
      const visionMod = await import('@mediapipe/tasks-vision');
      const { FilesetResolver, FaceLandmarker } = visionMod;

      const fileset = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_CDN);

      const buildOptions = (delegate: 'GPU' | 'CPU') => ({
        baseOptions: {
          modelAssetPath: MEDIAPIPE_FACE_LANDMARKER_MODEL_URL,
          delegate,
        },
        runningMode: 'VIDEO' as const,
        numFaces: Math.max(2, FACE_MESH_POLICY.maxFaces),
        minFaceDetectionConfidence: FACE_MESH_POLICY.minFaceDetectionConfidence,
        minFacePresenceConfidence: FACE_MESH_POLICY.minFacePresenceConfidence,
        minTrackingConfidence: FACE_MESH_POLICY.minTrackingConfidence,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
      });

      if (preferGpu) {
        try {
          landmarker = (await FaceLandmarker.createFromOptions(
            fileset,
            buildOptions('GPU')
          )) as unknown as MediaPipeFaceLandmarkerLike;
          lastVideoTimestampMs = -1;
          return { delegate: 'GPU' };
        } catch (gpuErr) {
          console.warn('[FaceMesh] GPU delegate không khả dụng, tự động trượt sang CPU:', gpuErr);
        }
      }

      landmarker = (await FaceLandmarker.createFromOptions(
        fileset,
        buildOptions('CPU')
      )) as unknown as MediaPipeFaceLandmarkerLike;
      lastVideoTimestampMs = -1;
      return { delegate: 'CPU' };
    },

    detectForVideo: (
      videoElement: HTMLVideoElement | null,
      timestampMs: number
    ): FaceMeshRawDetection | null => {
      if (!landmarker || !videoElement) return null;
      if (videoElement.readyState < 2 || videoElement.videoWidth === 0 || videoElement.videoHeight === 0) {
        return null;
      }

      // MediaPipe VIDEO mode requires strictly increasing timestamps
      const monoTs = timestampMs > lastVideoTimestampMs ? timestampMs : lastVideoTimestampMs + 1;
      lastVideoTimestampMs = monoTs;

      const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const raw = landmarker.detectForVideo(videoElement, monoTs);
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();

      const firstFace = raw.faceLandmarks?.[0] || [];
      const detectedFaceCount = raw.faceLandmarks?.length || 0;
      const rawCategories = raw.faceBlendshapes?.[0]?.categories || [];
      const blendshapes: FaceBlendshapeScore[] = rawCategories.map((c) => ({
        name: c.categoryName,
        score: c.score,
      }));
      const matrixData = raw.facialTransformationMatrixes?.[0]?.data;

      return {
        landmarks: firstFace.map((pt) => ({ x: pt.x, y: pt.y, z: pt.z })),
        faceCount: detectedFaceCount,
        blendshapes,
        transformationMatrix4x4: matrixData,
        inferenceMs: Math.max(0, t1 - t0),
      };
    },

    close: (): void => {
      if (landmarker) {
        try {
          landmarker.close();
        } catch {
          // ignore cleanup errors
        }
        landmarker = null;
      }
      lastVideoTimestampMs = -1;
    },

    now: () => Date.now(),
  };
}

// ==================== (C) SINGLE-STREAM FACE MESH CONTROLLER ====================

export class FaceMeshController {
  private sandboxCtrl: CameraSandboxController;
  private runtimeAdapter: FaceMeshRuntimeAdapter;
  private preferGpuOverride?: boolean;
  private nowFn: () => number;

  private telemetry: FaceMeshTelemetry;
  private telemetryListeners = new Set<FaceMeshTelemetryListener>();
  private snapshotListeners = new Map<string, FaceMeshSnapshotListener>();

  // RAM-only mutable backing arrays so kill/shutter can explicitly zero-fill before releasing
  private latestMutableAnchors: number[] = [];
  private latestMutableLandmarks: FaceLandmark3D[] = [];
  private latestMutableBlendshapes: FaceBlendshapeScore[] = [];
  private latestSnapshot: FaceMeshRamSnapshot | null = null;

  private externalVideoElement: HTMLVideoElement | null = null;
  private unsubSandboxFrame: (() => void) | null = null;
  private unsubSandboxTelemetry: (() => void) | null = null;
  private isRuntimeInitialized = false;
  private isEnabled = false;
  private isDisposing = false;
  private activeTrackingState: 'TRACKING_GPU' | 'TRACKING_CPU' = 'TRACKING_GPU';
  private initToken = 0;

  // Adaptive FPS & latency tracking
  private lastInferenceTimestampMs = 0;
  private noFaceSinceMs: number | null = null;
  private recentInferenceMs: number[] = [];

  constructor(config?: FaceMeshControllerConfig) {
    this.sandboxCtrl = config?.sandboxController || cameraSandboxController;
    this.runtimeAdapter = config?.runtimeAdapter || createBrowserMediaPipeFaceMeshAdapter();
    this.preferGpuOverride = config?.preferGpuOverride;
    this.nowFn = config?.now || this.runtimeAdapter.now || (() => Date.now());
    this.telemetry = this.createInitialTelemetry();

    // Sync lifecycle continuously with Day 49 CameraSandboxController
    this.unsubSandboxTelemetry = this.sandboxCtrl.subscribeTelemetry((camTel) => {
      this.handleSandboxTelemetrySync(camTel);
    });
  }

  private createInitialTelemetry(): FaceMeshTelemetry {
    return {
      state: 'IDLE',
      delegate: 'NONE',
      overlayMode: 'CONTOURS_IRIS',
      targetFps: FACE_MESH_POLICY.defaultInferenceFps,
      effectiveFps: FACE_MESH_POLICY.defaultInferenceFps,
      autoThrottled: false,
      lastInferenceMs: 0,
      avgInferenceMs: 0,
      totalFramesInferred: 0,
      bytesSentToCloud: 0,
      bytesPersistedToDisk: 0,
      activeDownstreamSubscribers: [],
      latestSummary: null,
    };
  }

  private emitTelemetry(): void {
    const snap = this.getTelemetry();
    for (const listener of this.telemetryListeners) {
      try {
        listener(snap);
      } catch {
        // isolate UI listener errors
      }
    }
  }

  private emitSnapshot(snapshot: FaceMeshRamSnapshot | null): void {
    for (const fn of this.snapshotListeners.values()) {
      try {
        fn(snapshot);
      } catch {
        // isolate downstream subscriber errors
      }
    }
  }

  /**
   * Xóa trắng toàn bộ tọa độ 478 điểm, 52 blendshapes & 16 neo hình học khỏi RAM.
   */
  private wipeRamSnapshot(): void {
    if (this.latestMutableAnchors.length > 0) {
      this.latestMutableAnchors.fill(0);
      this.latestMutableAnchors.length = 0;
    }
    if (this.latestMutableLandmarks.length > 0) {
      for (let i = 0; i < this.latestMutableLandmarks.length; i++) {
        this.latestMutableLandmarks[i].x = 0;
        this.latestMutableLandmarks[i].y = 0;
        this.latestMutableLandmarks[i].z = 0;
      }
      this.latestMutableLandmarks.length = 0;
    }
    if (this.latestMutableBlendshapes.length > 0) {
      for (let i = 0; i < this.latestMutableBlendshapes.length; i++) {
        this.latestMutableBlendshapes[i].score = 0;
      }
      this.latestMutableBlendshapes.length = 0;
    }
    this.latestSnapshot = null;
    this.telemetry.latestSummary = null;
    this.emitSnapshot(null);
  }

  private handleSandboxTelemetrySync(camTel: CameraPrivacyTelemetry): void {
    if (!this.isEnabled && this.telemetry.state === 'IDLE') return;

    if (camTel.state === 'OFF' || camTel.state === 'ERROR') {
      this.disposeFaceMesh('camera_killed');
      return;
    }

    if (camTel.state === 'PAUSED_SHUTTER') {
      if (this.telemetry.state !== 'PAUSED_SHUTTER' && this.telemetry.state !== 'IDLE') {
        this.telemetry.state = 'PAUSED_SHUTTER';
        this.noFaceSinceMs = null;
        this.wipeRamSnapshot();
        this.emitTelemetry();
      }
      return;
    }

    if (camTel.state === 'LIVE_LOCAL' && this.isEnabled && this.telemetry.state === 'PAUSED_SHUTTER') {
      this.telemetry.state = this.activeTrackingState;
      this.lastInferenceTimestampMs = 0;
      this.noFaceSinceMs = null;
      this.emitTelemetry();
    }
  }

  public getTelemetry(): FaceMeshTelemetry {
    return {
      ...this.telemetry,
      bytesSentToCloud: 0,
      bytesPersistedToDisk: 0,
      activeDownstreamSubscribers: Array.from(this.snapshotListeners.keys()),
      latestSummary: this.telemetry.latestSummary
        ? {
            ...this.telemetry.latestSummary,
            boundingBoxNorm: { ...this.telemetry.latestSummary.boundingBoxNorm },
            centerOffsetNorm: { ...this.telemetry.latestSummary.centerOffsetNorm },
            eyeAspectRatio: { ...this.telemetry.latestSummary.eyeAspectRatio },
            headPose: { ...this.telemetry.latestSummary.headPose },
            topBlendshapes: this.telemetry.latestSummary.topBlendshapes.map((b) => ({ ...b })),
          }
        : null,
    };
  }

  public getLatestRamSnapshot(): FaceMeshRamSnapshot | null {
    return this.latestSnapshot;
  }

  /**
   * Cho phép CameraSandboxModal gắn phần tử <video> cục bộ đang phát trực tiếp
   * (dùng chung MediaStream duy nhất từ Day 49 Sandbox).
   */
  public bindLocalVideoElement(videoEl: HTMLVideoElement | null): void {
    this.externalVideoElement = videoEl;
  }

  public subscribeTelemetry(listener: FaceMeshTelemetryListener): () => void {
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
   * Cổng mở rộng cho Ngày 51–54 (day51-local-face-id, day52-micro-expression,
   * day53-eye-fatigue, day54-lip-tracker) và FaceMeshOverlayCanvas nhận dữ liệu trực tiếp trên RAM.
   */
  public subscribeFaceMeshSnapshot(id: string, fn: FaceMeshSnapshotListener): () => void {
    const cleanId = String(id || '').trim().slice(0, 48) || `mesh-sub-${this.snapshotListeners.size + 1}`;
    this.snapshotListeners.set(cleanId, fn);
    this.telemetry.activeDownstreamSubscribers = Array.from(this.snapshotListeners.keys());
    this.emitTelemetry();
    return () => {
      this.snapshotListeners.delete(cleanId);
      this.telemetry.activeDownstreamSubscribers = Array.from(this.snapshotListeners.keys());
      this.emitTelemetry();
    };
  }

  public setOverlayMode(mode: FaceMeshOverlayMode): void {
    this.telemetry.overlayMode = mode;
    this.emitTelemetry();
  }

  public setTargetFps(fps: number): void {
    const clamped = Math.round(clamp(fps, 5, 30));
    this.telemetry.targetFps = clamped;
    if (!this.telemetry.autoThrottled) {
      this.telemetry.effectiveFps = clamped;
    }
    this.emitTelemetry();
  }

  /**
   * Khởi động Face Mesh 478 cục bộ.
   * BẮT BUỘC userInitiated === true và Camera Sandbox Ngày 49 phải đang LIVE_LOCAL hoặc PAUSED_SHUTTER.
   * Cấm tuyệt đối mở MediaStream thứ 2 hoặc tự bật webcam ngầm.
   */
  public async enableFaceMesh(options: FaceMeshEnableOptions): Promise<FaceMeshEnableResult> {
    if (!options || options.userInitiated !== true) {
      return {
        ok: false,
        state: this.telemetry.state,
        delegate: this.telemetry.delegate,
        errorCode: 'SILENT_START_BLOCKED',
        errorMessageVi:
          'Chính sách Zero-Trust yêu cầu thao tác chủ động của người dùng để bật Face Mesh 478.',
      };
    }

    const camState = this.sandboxCtrl.getTelemetry().state;
    if (
      FACE_MESH_POLICY.requireActiveSandboxCamera &&
      camState !== 'LIVE_LOCAL' &&
      camState !== 'PAUSED_SHUTTER'
    ) {
      return {
        ok: false,
        state: 'IDLE',
        delegate: 'NONE',
        errorCode: 'CAMERA_SANDBOX_OFF',
        errorMessageVi:
          'Camera Sandbox đang TẮT. Hãy bấm "Bật Camera Cục bộ (RAM)" trước khi kích hoạt Face Mesh 478.',
      };
    }

    if (options.overlayMode) {
      this.telemetry.overlayMode = options.overlayMode;
    }
    if (typeof options.targetFps === 'number' && Number.isFinite(options.targetFps)) {
      this.telemetry.targetFps = Math.round(clamp(options.targetFps, 5, 30));
    }

    // Nếu đã chạy sẵn -> trả về ngay
    if (this.isEnabled && this.isRuntimeInitialized) {
      return {
        ok: true,
        state: this.telemetry.state,
        delegate: this.telemetry.delegate,
      };
    }

    const currentToken = ++this.initToken;
    this.isEnabled = true;
    this.telemetry.state = 'LOADING_MODEL';
    this.telemetry.lastErrorCode = undefined;
    this.telemetry.lastErrorMessageVi = undefined;
    this.emitTelemetry();

    const preferGpu =
      typeof this.preferGpuOverride === 'boolean'
        ? this.preferGpuOverride
        : detectCameraCapability().webgl2Ready;

    try {
      let initRes: FaceMeshInitResult;
      if (preferGpu) {
        try {
          initRes = await this.runtimeAdapter.initialize({ preferGpu: true });
        } catch (gpuErr) {
          console.warn('[FaceMeshController] GPU khởi tạo thất bại, tự động trượt sang CPU:', gpuErr);
          initRes = await this.runtimeAdapter.initialize({ preferGpu: false });
        }
      } else {
        initRes = await this.runtimeAdapter.initialize({ preferGpu: false });
      }

      // Nếu camera bị ngắt hoặc user tắt Mesh ngay trong lúc đang nạp model -> hủy sạch
      const postCamState = this.sandboxCtrl.getTelemetry().state;
      if (
        currentToken !== this.initToken ||
        !this.isEnabled ||
        (postCamState !== 'LIVE_LOCAL' && postCamState !== 'PAUSED_SHUTTER')
      ) {
        try {
          this.runtimeAdapter.close();
        } catch {
          // ignore
        }
        this.isRuntimeInitialized = false;
        this.isEnabled = false;
        this.telemetry.state = 'IDLE';
        this.telemetry.delegate = 'NONE';
        this.emitTelemetry();
        return {
          ok: false,
          state: 'IDLE',
          delegate: 'NONE',
          errorCode: 'CANCELLED_DURING_LOAD',
          errorMessageVi: 'Face Mesh đã bị hủy vì Camera Sandbox đã ngắt trong lúc nạp mô hình.',
        };
      }

      this.isRuntimeInitialized = true;
      this.telemetry.delegate = initRes.delegate;
      this.activeTrackingState =
        initRes.delegate === 'CPU' ? 'TRACKING_CPU' : 'TRACKING_GPU';
      this.telemetry.effectiveFps = this.telemetry.targetFps;
      this.telemetry.autoThrottled = false;
      this.telemetry.throttleReason = undefined;
      this.lastInferenceTimestampMs = 0;
      this.noFaceSinceMs = null;
      this.recentInferenceMs = [];

      // Cắm vào vòng lặp khung hình duy nhất của Day 49 Sandbox (tuyệt đối không mở stream thứ 2)
      if (!this.unsubSandboxFrame) {
        this.unsubSandboxFrame = this.sandboxCtrl.subscribeLocalFrameProcessor(
          SANDBOX_SUBSCRIBER_ID,
          (packet) => this.handleSandboxFrame(packet)
        );
      }

      this.telemetry.state =
        postCamState === 'PAUSED_SHUTTER' ? 'PAUSED_SHUTTER' : this.activeTrackingState;
      this.emitTelemetry();

      return {
        ok: true,
        state: this.telemetry.state,
        delegate: this.telemetry.delegate,
      };
    } catch (err: unknown) {
      const errName = err instanceof Error ? err.name : 'FaceMeshInitError';
      const errMsg = err instanceof Error ? err.message : String(err);

      this.isEnabled = false;
      this.isRuntimeInitialized = false;
      this.telemetry.state = 'ERROR';
      this.telemetry.delegate = 'NONE';
      this.telemetry.lastErrorCode = errName;
      this.telemetry.lastErrorMessageVi = `Không thể nạp mô hình Face Mesh 478 cục bộ (${errName}): ${errMsg.slice(0, 110)}`;
      this.emitTelemetry();

      return {
        ok: false,
        state: 'ERROR',
        delegate: 'NONE',
        errorCode: errName,
        errorMessageVi: this.telemetry.lastErrorMessageVi,
      };
    }
  }

  private handleSandboxFrame(packet: CameraLocalFramePacket): void {
    if (!this.isEnabled || !this.isRuntimeInitialized) return;
    if (this.telemetry.state === 'PAUSED_SHUTTER' || this.telemetry.state === 'IDLE') return;

    const nowMs = Number.isFinite(packet.timestampMs) ? packet.timestampMs : this.nowFn();
    const minIntervalMs = Math.floor(1000 / Math.max(1, this.telemetry.effectiveFps));
    if (this.lastInferenceTimestampMs > 0 && nowMs - this.lastInferenceTimestampMs < minIntervalMs - 2) {
      return;
    }

    const videoEl = this.externalVideoElement || this.sandboxCtrl.getLocalVideoElement();
    const t0 = this.nowFn();
    let detection: FaceMeshRawDetection | null = null;
    try {
      detection = this.runtimeAdapter.detectForVideo(videoEl, nowMs, packet);
    } catch (err: unknown) {
      this.telemetry.lastErrorCode = err instanceof Error ? err.name : 'InferenceError';
      this.telemetry.lastErrorMessageVi = 'Tạm bỏ qua 1 khung hình Face Mesh cục bộ.';
      return;
    }
    if (!detection) return;

    const measuredMs =
      typeof detection.inferenceMs === 'number' && Number.isFinite(detection.inferenceMs)
        ? Math.max(0, detection.inferenceMs)
        : Math.max(0, this.nowFn() - t0);

    this.lastInferenceTimestampMs = nowMs;
    this.telemetry.totalFramesInferred += 1;
    this.telemetry.lastInferenceMs = roundTo(measuredMs, 1);

    this.recentInferenceMs.push(measuredMs);
    if (this.recentInferenceMs.length > 10) {
      this.recentInferenceMs.shift();
    }
    const avgMs =
      this.recentInferenceMs.reduce((acc, v) => acc + v, 0) / this.recentInferenceMs.length;
    this.telemetry.avgInferenceMs = roundTo(avgMs, 1);

    const snapshot = analyzeFaceMeshFrame(
      detection.landmarks,
      detection.blendshapes,
      detection.transformationMatrix4x4,
      nowMs,
      detection.faceCount
    );

    if (!snapshot.summary.faceDetected) {
      if (this.noFaceSinceMs === null) {
        this.noFaceSinceMs = nowMs;
      }
      const noFaceElapsed = nowMs - this.noFaceSinceMs;
      this.telemetry.state = 'NO_FACE';
      if (noFaceElapsed >= FACE_MESH_POLICY.noFaceThrottleAfterMs) {
        this.telemetry.effectiveFps = Math.min(
          this.telemetry.targetFps,
          FACE_MESH_POLICY.throttledNoFaceFps
        );
        this.telemetry.autoThrottled = true;
        this.telemetry.throttleReason = 'NO_FACE_POWER_SAVE';
      }
      this.wipeRamSnapshot();
      this.telemetry.latestSummary = snapshot.summary;
      this.emitTelemetry();
      return;
    }

    // Face detected -> restore from NO_FACE immediately, check high-latency CPU throttle
    this.noFaceSinceMs = null;
    this.telemetry.state = this.activeTrackingState;

    if (avgMs > FACE_MESH_POLICY.slowInferenceThresholdMs) {
      this.telemetry.effectiveFps = Math.min(
        this.telemetry.targetFps,
        FACE_MESH_POLICY.throttledSlowCpuFps
      );
      this.telemetry.autoThrottled = true;
      this.telemetry.throttleReason = 'HIGH_LATENCY_CPU';
    } else {
      this.telemetry.effectiveFps = this.telemetry.targetFps;
      this.telemetry.autoThrottled = false;
      this.telemetry.throttleReason = undefined;
    }

    // Store mutable backing arrays on RAM so dispose/shutter can explicitly zero-fill
    this.latestMutableLandmarks = snapshot.landmarks.map((pt) => ({ ...pt }));
    this.latestMutableBlendshapes = snapshot.blendshapes.map((b) => ({ ...b }));
    this.latestMutableAnchors = [...snapshot.invariantAnchors];

    const storedSnapshot: FaceMeshRamSnapshot = {
      summary: snapshot.summary,
      landmarks: this.latestMutableLandmarks,
      blendshapes: this.latestMutableBlendshapes,
      invariantAnchors: this.latestMutableAnchors,
    };
    this.latestSnapshot = storedSnapshot;
    this.telemetry.latestSummary = snapshot.summary;
    this.telemetry.bytesSentToCloud = 0;
    this.telemetry.bytesPersistedToDisk = 0;

    this.emitSnapshot(storedSnapshot);
    this.emitTelemetry();
  }

  /**
   * Tắt Face Mesh cục bộ và giải phóng sạch tài nguyên:
   * - Gỡ subscriber khỏi CameraSandboxController
   * - Gọi landmarker.close() đúng 1 lần
   * - Xóa trắng toàn bộ mảng tọa độ 478 điểm, blendshapes và 16 neo hình học khỏi RAM
   * - Đưa trạng thái về IDLE (bytesSentToCloud = 0, bytesPersistedToDisk = 0)
   */
  public disposeFaceMesh(_reason: string = 'user_disabled'): boolean {
    if (this.isDisposing) return false;
    this.isDisposing = true;
    try {
      const wasActive =
        this.isEnabled ||
        this.isRuntimeInitialized ||
        this.unsubSandboxFrame !== null ||
        this.telemetry.state !== 'IDLE';

      this.initToken += 1;
      this.isEnabled = false;

      if (this.isRuntimeInitialized) {
        this.isRuntimeInitialized = false;
        try {
          this.runtimeAdapter.close();
        } catch {
          // ignore
        }
      }

      if (this.unsubSandboxFrame) {
        const unsub = this.unsubSandboxFrame;
        this.unsubSandboxFrame = null;
        try {
          unsub();
        } catch {
          // ignore
        }
      }

      this.wipeRamSnapshot();

      this.lastInferenceTimestampMs = 0;
      this.noFaceSinceMs = null;
      this.recentInferenceMs = [];

      this.telemetry.state = 'IDLE';
      this.telemetry.delegate = 'NONE';
      this.telemetry.effectiveFps = this.telemetry.targetFps;
      this.telemetry.autoThrottled = false;
      this.telemetry.throttleReason = undefined;
      this.telemetry.lastInferenceMs = 0;
      this.telemetry.avgInferenceMs = 0;
      this.telemetry.latestSummary = null;
      this.telemetry.bytesSentToCloud = 0;
      this.telemetry.bytesPersistedToDisk = 0;

      this.emitTelemetry();
      return wasActive;
    } finally {
      this.isDisposing = false;
    }
  }

  public destroyController(): void {
    this.disposeFaceMesh('controller_destroyed');
    if (this.unsubSandboxTelemetry) {
      try {
        this.unsubSandboxTelemetry();
      } catch {
        // ignore
      }
      this.unsubSandboxTelemetry = null;
    }
    this.telemetryListeners.clear();
    this.snapshotListeners.clear();
  }
}

export const faceMeshController = new FaceMeshController();
export { CAMERA_ZERO_TRUST_POLICY };
