// services/localFaceIdService.ts — Tomorrow v4.47 (Day 51 — Phase 4 Vision Lab Security)
// On-Device Local Face ID & Zero-Image Geometric Biometric Verification (< 1ms, 100% Local, 0% Cloud)
// Architecture:
// - Plugs directly into Day 50 FaceMeshController (478 landmarks -> 16 Invariant Anchors, Head Pose, EAR, faceCount)
//   and Day 49 CameraSandboxController lifecycle (never opens a 2nd MediaStream or 2nd MediaPipe instance).
// - Extracts a 24D L2-normalized geometric ratio descriptor invariant to translation, uniform scaling, and in-plane roll.
// - Supports 3-pose owner enrollment (FRONT, SLIGHT_LEFT, SLIGHT_RIGHT), serialized <= 1400 bytes (0 bytes image/base64).
// - Anti-flicker Hysteresis state machine (strangerConfirmFrames, ownerRestoreFrames), Shoulder-Surfing Guard (faceCount >= 2),
//   Away Auto-Lock (awayTimeoutSec), 25-frame Static Liveness Guard, Shutter Pause safety & Post-Kill-Switch Hold.

import {
  CameraSandboxController,
  cameraSandboxController,
  type CameraPrivacyTelemetry,
  type LightingQuality,
} from './cameraSandboxService';
import {
  FaceMeshController,
  faceMeshController,
  type FaceHeadPose,
  type FaceLandmark3D,
  type FaceMeshRamSnapshot,
} from './faceMeshService';

export type FaceIdSensitivity = 'RELAXED' | 'BALANCED' | 'STRICT';
export type FaceIdPersistenceMode = 'DEVICE_VAULT' | 'RAM_ONLY';
export type FaceIdPoseBucket = 'FRONT' | 'SLIGHT_LEFT' | 'SLIGHT_RIGHT';

export type FaceVerificationStatus =
  | 'UNENROLLED'
  | 'PAUSED_OFF'
  | 'SCANNING'
  | 'OWNER_VERIFIED'
  | 'STRANGER_DETECTED'
  | 'SHOULDER_SURFING'
  | 'OWNER_AWAY';

export type PrivacyShieldScope = 'SENSITIVE_ONLY' | 'FULL_WORKSPACE';

export interface LocalFaceIdShieldConfig {
  enabled: boolean;
  scope: PrivacyShieldScope;            // Mặc định: 'SENSITIVE_ONLY'
  sensitivity: FaceIdSensitivity;       // Mặc định: 'BALANCED'
  enableShoulderSurfingGuard: boolean;  // Mặc định: true (cảnh báo khi faceCount >= 2)
  enableAwayAutoLock: boolean;          // Mặc định: true
  awayTimeoutSec: number;               // Mặc định: 12 (giới hạn 5..120)
  enableStaticLivenessCheck: boolean;   // Mặc định: true
  strangerConfirmFrames: number;        // Mặc định: 3 (chống nhấp nháy)
  ownerRestoreFrames: number;           // Mặc định: 3 (hysteresis mở khóa)
}

export interface LocalFaceIdProfile {
  schemaVersion: 1;
  ownerLabel: string;                   // Mặc định: "Chủ nhân"
  descriptorDim: 24;
  centroid: number[];                   // Vector 24 chiều L2-normalized (làm tròn 4 chữ số thập phân)
  poseVectors: Partial<Record<FaceIdPoseBucket, number[]>>;
  intraClassSpread: number;             // Độ phân tán tự nhiên giữa 3 góc của chủ nhân
  enrolledAt: number;
  persistenceMode: FaceIdPersistenceMode;
  profileChecksum: string;              // Checksum FNV-1a ngắn kiểm tra toàn vẹn
  shieldConfig: LocalFaceIdShieldConfig;
}

export interface FaceDescriptorExtractionResult {
  valid: boolean;
  descriptor: number[] | null;          // 24 số thực L2-normalized
  poseBucket: FaceIdPoseBucket | 'EXTREME_ANGLE';
  iod: number;                          // Inter-Ocular Distance chuẩn hóa
  rejectReason?:
    | 'INSUFFICIENT_ANCHORS'
    | 'IOD_TOO_SMALL'
    | 'EXTREME_HEAD_POSE'
    | 'POOR_LIGHTING';
}

export interface FaceIdVerificationSnapshot {
  status: FaceVerificationStatus;
  matchScore: number;                   // 0..1 (0 khi không khớp / không có mặt)
  effectiveThreshold: number;           // Ngưỡng sau khi bù nhẹ góc đầu
  faceCount: number;
  poseBucket: FaceIdPoseBucket | 'EXTREME_ANGLE' | 'NONE';
  livenessFlag: 'OK' | 'STATIC_FRAME_SUSPECTED' | 'NOT_ENOUGH_FRAMES';
  shieldActive: boolean;
  shieldReason?:
    | 'STRANGER_DETECTED'
    | 'SHOULDER_SURFING'
    | 'OWNER_AWAY'
    | 'MANUAL_LOCK'
    | 'POST_KILL_SWITCH_HOLD';
  consecutiveStrangerFrames: number;
  consecutiveOwnerFrames: number;
  lastVerifiedAt: number | null;
  updatedAt: number;
}

export interface FaceAnchorPoint {
  x: number;
  y: number;
  z?: number;
}

export interface NamedFaceAnchors16 {
  leftEyeOuter: FaceAnchorPoint;
  leftEyeInner: FaceAnchorPoint;
  rightEyeInner: FaceAnchorPoint;
  rightEyeOuter: FaceAnchorPoint;
  forehead: FaceAnchorPoint;
  chin: FaceAnchorPoint;
  noseBridge: FaceAnchorPoint;
  noseTip: FaceAnchorPoint;
  noseLeft: FaceAnchorPoint;
  noseRight: FaceAnchorPoint;
  mouthLeft: FaceAnchorPoint;
  mouthRight: FaceAnchorPoint;
  cheekLeft: FaceAnchorPoint;
  cheekRight: FaceAnchorPoint;
  jawLeft: FaceAnchorPoint;
  jawRight: FaceAnchorPoint;
}

export type FaceHeadPoseInput =
  | Partial<FaceHeadPose>
  | { yaw?: number; pitch?: number; roll?: number };

export interface ExtractDescriptorOptions {
  headPose?: FaceHeadPoseInput | null;
  lightingQuality?: LightingQuality;
  forEnrollment?: boolean;
}

export interface LocalFaceIdFrameInput {
  faceCount: number;
  anchors?: readonly FaceAnchorPoint[] | NamedFaceAnchors16 | readonly FaceLandmark3D[] | null;
  descriptor?: readonly number[] | null;
  headPose?: FaceHeadPoseInput | null;
  ear?: number;
  iod?: number;
  lightingQuality?: LightingQuality;
  timestampMs?: number;
}

export type CameraLifecycleEvent =
  | 'PAUSED_SHUTTER'
  | 'RESUMED_SHUTTER'
  | 'KILL_SWITCH'
  | 'CAMERA_OFF'
  | 'CAMERA_LIVE';

export type FaceIdSnapshotListener = (snapshot: FaceIdVerificationSnapshot) => void;
export type FaceIdProfileListener = (profile: LocalFaceIdProfile | null) => void;

export const LOCAL_FACE_ID_POLICY = Object.freeze({
  schemaVersion: 1 as const,
  descriptorDim: 24 as const,
  maxSerializedVaultBytes: 1400,
  minIodNorm: 0.035,
  enrollMaxYawDeg: 26,
  enrollMaxPitchDeg: 22,
  extremeHoldYawDeg: 28,
  extremeHoldMaxFrames: 3,
  shoulderSurfingConfirmFrames: 2,
  livenessWindowSize: 25,
  livenessMinVariance: 1e-5,
  strictLivenessThresholdBoost: 0.05,
  thresholds: Object.freeze({
    RELAXED: 0.78,
    BALANCED: 0.84,
    STRICT: 0.9,
  }) as Readonly<Record<FaceIdSensitivity, number>>,
});

export const DEFAULT_LOCAL_FACE_ID_SHIELD_CONFIG: LocalFaceIdShieldConfig = Object.freeze({
  enabled: true,
  scope: 'SENSITIVE_ONLY',
  sensitivity: 'BALANCED',
  enableShoulderSurfingGuard: true,
  enableAwayAutoLock: true,
  awayTimeoutSec: 12,
  enableStaticLivenessCheck: true,
  strangerConfirmFrames: 3,
  ownerRestoreFrames: 3,
});

// MediaPipe 478-point indices corresponding to the 16 canonical structural anchors (matching Day 50 faceMeshService.ts)
export const CANONICAL_ANCHOR_INDICES_478 = [
  33,  // 0: leftEyeOuter
  133, // 1: leftEyeInner
  362, // 2: rightEyeInner
  263, // 3: rightEyeOuter
  10,  // 4: forehead
  152, // 5: chin
  168, // 6: noseBridge
  1,   // 7: noseTip
  129, // 8: noseLeft
  358, // 9: noseRight
  78,  // 10: mouthLeft
  308, // 11: mouthRight
  234, // 12: cheekLeft
  454, // 13: cheekRight
  172, // 14: jawLeft
  397, // 15: jawRight
] as const;

const FACE_ID_MESH_SUBSCRIBER_ID = 'day51-local-face-id';

// Anthropometric canonical reference values for 24D geometric ratios.
// Offsetting by (0.85 * mean) / (0.15 * mean) keeps all realistic faces non-singular
// while amplifying inter-person skeletal proportion differences for clean separation.
const CANONICAL_RATIO_REF_24: readonly number[] = [
  0.42, // 0: noseLength / IOD
  0.34, // 1: noseWidth / IOD
  0.48, // 2: noseDepthRatio (relative 3D or 2D vertical ratio)
  0.48, // 3: midEye -> noseTip / IOD
  1.26, // 4: midEye -> chin / IOD
  1.32, // 5: cheekWidth / IOD
  1.06, // 6: jawWidth / IOD
  0.64, // 7: forehead -> midEye / IOD
  1.90, // 8: faceHeight (forehead -> chin) / IOD
  0.30, // 9: leftEyeWidth / IOD
  0.30, // 10: rightEyeWidth / IOD
  0.40, // 11: innerEyeGap / IOD
  0.96, // 12: cheekLeft -> chin / IOD
  0.96, // 13: cheekRight -> chin / IOD
  0.64, // 14: jawLeft -> chin / IOD
  0.64, // 15: jawRight -> chin / IOD
  0.78, // 16: noseTip -> chin / IOD
  0.54, // 17: mouthWidth / IOD
  0.52, // 18: angle(leftEyeOuter, noseTip, rightEyeOuter) / PI
  0.48, // 19: angle(cheekLeft, chin, cheekRight) / PI
  0.58, // 20: angle(jawLeft, chin, jawRight) / PI
  0.50, // 21: nose-cheek symmetry ratio (0.5 + diff)
  0.80, // 22: jawWidth / cheekWidth
  0.26, // 23: noseWidth / cheekWidth
];

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function roundTo(val: number, digits: number): number {
  if (!Number.isFinite(val)) return 0;
  const factor = Math.pow(10, digits);
  return Math.round(val * factor) / factor;
}

function dist2D(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function angleAtVertexNorm(
  a: { x: number; y: number },
  vertex: { x: number; y: number },
  b: { x: number; y: number }
): number {
  const v1x = a.x - vertex.x;
  const v1y = a.y - vertex.y;
  const v2x = b.x - vertex.x;
  const v2y = b.y - vertex.y;
  const m1 = Math.hypot(v1x, v1y);
  const m2 = Math.hypot(v2x, v2y);
  if (m1 < 1e-6 || m2 < 1e-6) return 0.5;
  const cosAngle = clamp((v1x * v2x + v1y * v2y) / (m1 * m2), -1, 1);
  return Math.acos(cosAngle) / Math.PI;
}

function l2Normalize(vec: readonly number[], roundDigits?: number): number[] {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) {
    const v = Number.isFinite(vec[i]) ? vec[i] : 0;
    sumSq += v * v;
  }
  const norm = Math.sqrt(sumSq);
  if (norm < 1e-9) {
    const fallback = new Array<number>(vec.length).fill(0);
    if (fallback.length > 0) fallback[0] = 1;
    return fallback;
  }
  return vec.map((v) => {
    const unit = (Number.isFinite(v) ? v : 0) / norm;
    return typeof roundDigits === 'number' ? roundTo(unit, roundDigits) : unit;
  });
}

function parsePoseAngles(pose?: FaceHeadPoseInput | null): {
  yaw: number;
  pitch: number;
  roll: number;
} {
  if (!pose) return { yaw: 0, pitch: 0, roll: 0 };
  const rec = pose as Record<string, unknown>;
  const yaw =
    typeof rec.yawDeg === 'number'
      ? rec.yawDeg
      : typeof rec.yaw === 'number'
      ? rec.yaw
      : 0;
  const pitch =
    typeof rec.pitchDeg === 'number'
      ? rec.pitchDeg
      : typeof rec.pitch === 'number'
      ? rec.pitch
      : 0;
  const roll =
    typeof rec.rollDeg === 'number'
      ? rec.rollDeg
      : typeof rec.roll === 'number'
      ? rec.roll
      : 0;
  return {
    yaw: Number.isFinite(yaw) ? yaw : 0,
    pitch: Number.isFinite(pitch) ? pitch : 0,
    roll: Number.isFinite(roll) ? roll : 0,
  };
}

export function classifyPoseBucket(
  yawDeg: number,
  pitchDeg: number
): FaceIdPoseBucket | 'EXTREME_ANGLE' {
  if (
    Math.abs(yawDeg) > LOCAL_FACE_ID_POLICY.enrollMaxYawDeg ||
    Math.abs(pitchDeg) > LOCAL_FACE_ID_POLICY.enrollMaxPitchDeg
  ) {
    return 'EXTREME_ANGLE';
  }
  if (yawDeg <= -7) return 'SLIGHT_LEFT';
  if (yawDeg >= 7) return 'SLIGHT_RIGHT';
  return 'FRONT';
}

export function normalizeShieldConfig(
  raw?: Partial<LocalFaceIdShieldConfig> | null
): LocalFaceIdShieldConfig {
  const src = raw && typeof raw === 'object' ? raw : {};
  const scope: PrivacyShieldScope =
    src.scope === 'FULL_WORKSPACE' ? 'FULL_WORKSPACE' : 'SENSITIVE_ONLY';
  const sensitivity: FaceIdSensitivity =
    src.sensitivity === 'RELAXED' || src.sensitivity === 'STRICT'
      ? src.sensitivity
      : 'BALANCED';

  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_LOCAL_FACE_ID_SHIELD_CONFIG.enabled,
    scope,
    sensitivity,
    enableShoulderSurfingGuard:
      typeof src.enableShoulderSurfingGuard === 'boolean'
        ? src.enableShoulderSurfingGuard
        : DEFAULT_LOCAL_FACE_ID_SHIELD_CONFIG.enableShoulderSurfingGuard,
    enableAwayAutoLock:
      typeof src.enableAwayAutoLock === 'boolean'
        ? src.enableAwayAutoLock
        : DEFAULT_LOCAL_FACE_ID_SHIELD_CONFIG.enableAwayAutoLock,
    awayTimeoutSec: Math.round(
      clamp(
        typeof src.awayTimeoutSec === 'number'
          ? src.awayTimeoutSec
          : DEFAULT_LOCAL_FACE_ID_SHIELD_CONFIG.awayTimeoutSec,
        5,
        120
      )
    ),
    enableStaticLivenessCheck:
      typeof src.enableStaticLivenessCheck === 'boolean'
        ? src.enableStaticLivenessCheck
        : DEFAULT_LOCAL_FACE_ID_SHIELD_CONFIG.enableStaticLivenessCheck,
    strangerConfirmFrames: Math.round(
      clamp(
        typeof src.strangerConfirmFrames === 'number'
          ? src.strangerConfirmFrames
          : DEFAULT_LOCAL_FACE_ID_SHIELD_CONFIG.strangerConfirmFrames,
        1,
        10
      )
    ),
    ownerRestoreFrames: Math.round(
      clamp(
        typeof src.ownerRestoreFrames === 'number'
          ? src.ownerRestoreFrames
          : DEFAULT_LOCAL_FACE_ID_SHIELD_CONFIG.ownerRestoreFrames,
        1,
        10
      )
    ),
  };
}

/**
 * Trích xuất mảng 16 điểm neo cấu trúc chuẩn từ lưới 478 điểm MediaPipe Ngày 50.
 */
export function extract16AnchorPointsFromLandmarks478(
  landmarks: readonly FaceLandmark3D[] | null | undefined
): FaceAnchorPoint[] {
  if (!landmarks || landmarks.length < 455) return [];
  const out: FaceAnchorPoint[] = [];
  for (let i = 0; i < CANONICAL_ANCHOR_INDICES_478.length; i++) {
    const pt = landmarks[CANONICAL_ANCHOR_INDICES_478[i]];
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
      return [];
    }
    out.push({
      x: pt.x,
      y: pt.y,
      z: Number.isFinite(pt.z) ? pt.z : 0,
    });
  }
  return out;
}

function coerceAnchorsTo16Array(
  input: readonly FaceAnchorPoint[] | NamedFaceAnchors16 | readonly FaceLandmark3D[] | null | undefined
): FaceAnchorPoint[] | null {
  if (!input) return null;

  if (Array.isArray(input)) {
    if (input.length >= 455) {
      const from478 = extract16AnchorPointsFromLandmarks478(input as readonly FaceLandmark3D[]);
      return from478.length === 16 ? from478 : null;
    }
    if (input.length < 16) return null;
    const arr: FaceAnchorPoint[] = [];
    for (let i = 0; i < 16; i++) {
      const pt = input[i];
      if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return null;
      arr.push({ x: pt.x, y: pt.y, z: typeof pt.z === 'number' && Number.isFinite(pt.z) ? pt.z : 0 });
    }
    return arr;
  }

  if (typeof input === 'object') {
    const named = input as Partial<NamedFaceAnchors16>;
    const ordered: Array<FaceAnchorPoint | undefined> = [
      named.leftEyeOuter,
      named.leftEyeInner,
      named.rightEyeInner,
      named.rightEyeOuter,
      named.forehead,
      named.chin,
      named.noseBridge,
      named.noseTip,
      named.noseLeft,
      named.noseRight,
      named.mouthLeft,
      named.mouthRight,
      named.cheekLeft,
      named.cheekRight,
      named.jawLeft,
      named.jawRight,
    ];
    if (ordered.some((p) => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y))) {
      return null;
    }
    return ordered.map((p) => ({
      x: p!.x,
      y: p!.y,
      z: typeof p!.z === 'number' && Number.isFinite(p!.z) ? p!.z : 0,
    }));
  }

  return null;
}

/**
 * 1. Bộ trích xuất Vector Hình học 24 chiều Bất biến (Translation + Scale + Roll Invariance).
 * Nhận 16 điểm neo (mảng 16 điểm, map đặt tên, hoặc mảng 478 điểm MediaPipe Ngày 50).
 */
export function extractGeometricFaceDescriptor(
  anchorsInput:
    | readonly FaceAnchorPoint[]
    | NamedFaceAnchors16
    | readonly FaceLandmark3D[]
    | null
    | undefined,
  options: ExtractDescriptorOptions = {}
): FaceDescriptorExtractionResult {
  const { yaw, pitch } = parsePoseAngles(options.headPose);
  const poseBucket = classifyPoseBucket(yaw, pitch);

  const pts = coerceAnchorsTo16Array(anchorsInput);
  if (!pts || pts.length < 16) {
    return {
      valid: false,
      descriptor: null,
      poseBucket,
      iod: 0,
      rejectReason: 'INSUFFICIENT_ANCHORS',
    };
  }

  const leftEyeOuter = pts[0];
  const rightEyeOuter = pts[3];
  const iod = dist2D(leftEyeOuter, rightEyeOuter);

  if (!Number.isFinite(iod) || iod < LOCAL_FACE_ID_POLICY.minIodNorm) {
    return {
      valid: false,
      descriptor: null,
      poseBucket,
      iod: roundTo(iod, 4),
      rejectReason: 'IOD_TOO_SMALL',
    };
  }

  if (options.forEnrollment) {
    if (poseBucket === 'EXTREME_ANGLE') {
      return {
        valid: false,
        descriptor: null,
        poseBucket: 'EXTREME_ANGLE',
        iod: roundTo(iod, 4),
        rejectReason: 'EXTREME_HEAD_POSE',
      };
    }
    if (options.lightingQuality === 'DARK' || options.lightingQuality === 'OVEREXPOSED') {
      return {
        valid: false,
        descriptor: null,
        poseBucket,
        iod: roundTo(iod, 4),
        rejectReason: 'POOR_LIGHTING',
      };
    }
  }

  // Bước 2: Chuẩn hóa hệ tọa độ Bất biến (Translation + Roll + Scale Invariance)
  const ox = (leftEyeOuter.x + rightEyeOuter.x) / 2;
  const oy = (leftEyeOuter.y + rightEyeOuter.y) / 2;
  const oz = ((leftEyeOuter.z ?? 0) + (rightEyeOuter.z ?? 0)) / 2;

  const rollRad = Math.atan2(rightEyeOuter.y - leftEyeOuter.y, rightEyeOuter.x - leftEyeOuter.x);
  const cosT = Math.cos(rollRad);
  const sinT = Math.sin(rollRad);

  const normPts: Array<{ x: number; y: number; z: number }> = new Array(16);
  let maxAbsZ = 0;
  for (let i = 0; i < 16; i++) {
    const dx = pts[i].x - ox;
    const dy = pts[i].y - oy;
    const dz = (pts[i].z ?? 0) - oz;
    const rx = (dx * cosT + dy * sinT) / iod;
    const ry = (-dx * sinT + dy * cosT) / iod;
    if (Math.abs(dz) > maxAbsZ) maxAbsZ = Math.abs(dz);
    normPts[i] = { x: rx, y: ry, z: dz };
  }

  const [
    pLeftEyeOuter,
    pLeftEyeInner,
    pRightEyeInner,
    pRightEyeOuter,
    pForehead,
    pChin,
    pNoseBridge,
    pNoseTip,
    pNoseLeft,
    pNoseRight,
    pMouthLeft,
    pMouthRight,
    pCheekLeft,
    pCheekRight,
    pJawLeft,
    pJawRight,
  ] = normPts;

  const midEye = { x: 0, y: 0 };

  const cheekWidth = Math.max(1e-6, dist2D(pCheekLeft, pCheekRight));
  const jawWidth = dist2D(pJawLeft, pJawRight);
  const noseWidth = dist2D(pNoseLeft, pNoseRight);

  // Relative Z depth ratio normalized by z-span (invariant to BOTH 2D scaling and 3D scaling)
  const noseDepthRatio =
    maxAbsZ > 1e-5
      ? clamp((0 - pNoseTip.z) / (2 * maxAbsZ) + 0.5, 0.05, 1.5)
      : clamp(Math.abs(pNoseTip.y) / Math.max(1e-6, Math.abs(pChin.y)), 0.05, 1.5);

  const cheekNoseAsym =
    0.5 + (dist2D(pCheekLeft, pNoseTip) - dist2D(pCheekRight, pNoseTip));

  // Bước 3: 24 đặc trưng tỷ lệ hình học xương mặt cứng
  const rawRatios: number[] = [
    dist2D(pNoseBridge, pNoseTip),                                   // 0: sống mũi / IOD
    noseWidth,                                                       // 1: cánh mũi / IOD
    noseDepthRatio,                                                  // 2: độ sâu chóp mũi
    dist2D(midEye, pNoseTip),                                        // 3: mắt -> chóp mũi / IOD
    dist2D(midEye, pChin),                                           // 4: mắt -> cằm / IOD
    cheekWidth,                                                      // 5: gò má / IOD
    jawWidth,                                                        // 6: góc hàm / IOD
    dist2D(pForehead, midEye),                                       // 7: trán -> mắt / IOD
    dist2D(pForehead, pChin),                                        // 8: chiều cao mặt / IOD
    dist2D(pLeftEyeOuter, pLeftEyeInner),                            // 9: rộng mắt trái / IOD
    dist2D(pRightEyeInner, pRightEyeOuter),                          // 10: rộng mắt phải / IOD
    dist2D(pLeftEyeInner, pRightEyeInner),                           // 11: khoảng 2 khóe mắt trong / IOD
    dist2D(pCheekLeft, pChin),                                       // 12: gò má trái -> cằm / IOD
    dist2D(pCheekRight, pChin),                                      // 13: gò má phải -> cằm / IOD
    dist2D(pJawLeft, pChin),                                         // 14: góc hàm trái -> cằm / IOD
    dist2D(pJawRight, pChin),                                        // 15: góc hàm phải -> cằm / IOD
    dist2D(pNoseTip, pChin),                                         // 16: nhân trung + hàm dưới / IOD
    dist2D(pMouthLeft, pMouthRight),                                 // 17: rộng miệng / IOD
    angleAtVertexNorm(pLeftEyeOuter, pNoseTip, pRightEyeOuter),      // 18: góc tam giác mắt-mũi
    angleAtVertexNorm(pCheekLeft, pChin, pCheekRight),               // 19: góc tam giác gò má-cằm
    angleAtVertexNorm(pJawLeft, pChin, pJawRight),                   // 20: góc tam giác hàm-cằm
    cheekNoseAsym,                                                   // 21: bất đối xứng mũi-gò má
    jawWidth / cheekWidth,                                           // 22: tỷ lệ góc hàm / gò má
    noseWidth / cheekWidth,                                          // 23: tỷ lệ cánh mũi / gò má
  ];

  // Contrast-enhanced centering around anthropometric baseline (zero singularity, high identity separation)
  const centered24 = rawRatios.map((r, idx) => {
    const ref = CANONICAL_RATIO_REF_24[idx] || 0.5;
    const base = ref * 0.85;
    const scale = Math.max(0.04, ref * 0.15);
    return (r - base) / scale;
  });

  const descriptor = l2Normalize(centered24, 4);

  return {
    valid: true,
    descriptor,
    poseBucket,
    iod: roundTo(iod, 4),
  };
}

/**
 * 2. So khớp 2 vector hình học 24 chiều:
 * Kết hợp 0.70 * CosineSimilarity + 0.30 * (1 / (1 + L2Distance)) -> [0, 1].
 */
export function compareFaceDescriptors(
  a: readonly number[] | null | undefined,
  b: readonly number[] | null | undefined
): number {
  if (
    !a ||
    !b ||
    a.length !== LOCAL_FACE_ID_POLICY.descriptorDim ||
    b.length !== LOCAL_FACE_ID_POLICY.descriptorDim
  ) {
    return 0;
  }

  let dot = 0;
  let normASq = 0;
  let normBSq = 0;
  let diffSq = 0;

  for (let i = 0; i < LOCAL_FACE_ID_POLICY.descriptorDim; i++) {
    const va = Number.isFinite(a[i]) ? a[i] : 0;
    const vb = Number.isFinite(b[i]) ? b[i] : 0;
    dot += va * vb;
    normASq += va * va;
    normBSq += vb * vb;
    const d = va - vb;
    diffSq += d * d;
  }

  if (normASq < 1e-9 || normBSq < 1e-9) return 0;

  const cosSim = clamp(dot / Math.sqrt(normASq * normBSq), 0, 1);
  const l2Dist = Math.sqrt(diffSq);
  const invL2Sim = 1 / (1 + l2Dist);

  return roundTo(clamp(0.7 * cosSim + 0.3 * invL2Sim, 0, 1), 4);
}

/**
 * Hàm băm FNV-1a 32-bit ngắn kiểm tra toàn vẹn hồ sơ Local Face ID.
 */
export function computeFaceProfileChecksum(
  profile: Omit<LocalFaceIdProfile, 'profileChecksum'>
): string {
  const payload = JSON.stringify({
    v: profile.schemaVersion,
    l: profile.ownerLabel,
    d: profile.descriptorDim,
    c: profile.centroid,
    p: profile.poseVectors,
    s: profile.intraClassSpread,
    t: profile.enrolledAt,
    m: profile.persistenceMode,
  });

  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `fid1-${hash.toString(16).padStart(8, '0')}`;
}

export function verifyFaceProfileIntegrity(profile: LocalFaceIdProfile | null | undefined): boolean {
  if (!profile || typeof profile !== 'object') return false;
  if (profile.schemaVersion !== 1 || profile.descriptorDim !== 24) return false;
  if (!Array.isArray(profile.centroid) || profile.centroid.length !== 24) return false;
  const { profileChecksum, ...rest } = profile;
  if (typeof profileChecksum !== 'string' || !profileChecksum) return false;
  return computeFaceProfileChecksum(rest) === profileChecksum;
}

function averageDescriptors(vectors: readonly (readonly number[])[]): number[] {
  const dim = LOCAL_FACE_ID_POLICY.descriptorDim;
  const sum = new Array<number>(dim).fill(0);
  let validCount = 0;
  for (const v of vectors) {
    if (!v || v.length !== dim) continue;
    for (let i = 0; i < dim; i++) {
      sum[i] += Number.isFinite(v[i]) ? v[i] : 0;
    }
    validCount += 1;
  }
  if (validCount === 0) {
    const empty = new Array<number>(dim).fill(0);
    empty[0] = 1;
    return empty;
  }
  const avg = sum.map((s) => s / validCount);
  return l2Normalize(avg, 4);
}

export interface CreateOwnerFaceIdProfileInput {
  samplesByPose: Partial<Record<FaceIdPoseBucket, readonly (readonly number[])[]>>;
  ownerLabel?: string;
  persistenceMode?: FaceIdPersistenceMode;
  shieldConfig?: Partial<LocalFaceIdShieldConfig>;
  enrolledAt?: number;
}

/**
 * 3. Đăng ký Chủ nhân 3 góc (FRONT, SLIGHT_LEFT, SLIGHT_RIGHT) -> LocalFaceIdProfile <= 1400 bytes.
 */
export function createOwnerFaceIdProfile(
  input: CreateOwnerFaceIdProfileInput
): LocalFaceIdProfile {
  const poseVectors: Partial<Record<FaceIdPoseBucket, number[]>> = {};
  const bucketOrder: FaceIdPoseBucket[] = ['FRONT', 'SLIGHT_LEFT', 'SLIGHT_RIGHT'];
  const validBucketVecs: number[][] = [];

  for (const bucket of bucketOrder) {
    const samples = input.samplesByPose?.[bucket];
    if (Array.isArray(samples) && samples.length > 0) {
      const validSamples = samples.filter(
        (s) => Array.isArray(s) && s.length === LOCAL_FACE_ID_POLICY.descriptorDim
      );
      if (validSamples.length > 0) {
        const avgVec = averageDescriptors(validSamples);
        poseVectors[bucket] = avgVec;
        validBucketVecs.push(avgVec);
      }
    }
  }

  if (validBucketVecs.length === 0) {
    throw new Error('Cần ít nhất 1 mẫu vector 24 chiều hợp lệ để tạo hồ sơ Local Face ID.');
  }

  const centroid = averageDescriptors(validBucketVecs);

  let spreadSum = 0;
  for (const vec of validBucketVecs) {
    let diffSq = 0;
    for (let i = 0; i < LOCAL_FACE_ID_POLICY.descriptorDim; i++) {
      const d = vec[i] - centroid[i];
      diffSq += d * d;
    }
    spreadSum += Math.sqrt(diffSq);
  }
  const intraClassSpread = roundTo(spreadSum / validBucketVecs.length, 4);

  const cleanOwnerLabel =
    String(input.ownerLabel || 'Chủ nhân')
      .replace(/data:image\/[^\s]+/gi, '')
      .trim()
      .slice(0, 32) || 'Chủ nhân';

  const persistenceMode: FaceIdPersistenceMode =
    input.persistenceMode === 'RAM_ONLY' ? 'RAM_ONLY' : 'DEVICE_VAULT';

  const baseProfile: Omit<LocalFaceIdProfile, 'profileChecksum'> = {
    schemaVersion: 1,
    ownerLabel: cleanOwnerLabel,
    descriptorDim: 24,
    centroid,
    poseVectors,
    intraClassSpread,
    enrolledAt: typeof input.enrolledAt === 'number' ? input.enrolledAt : Date.now(),
    persistenceMode,
    shieldConfig: normalizeShieldConfig(input.shieldConfig),
  };

  return {
    ...baseProfile,
    profileChecksum: computeFaceProfileChecksum(baseProfile),
  };
}

/**
 * Bộ thu thập mẫu đăng ký 3 góc (FRONT, SLIGHT_LEFT, SLIGHT_RIGHT) trên RAM.
 */
export class EnrollmentCollector {
  private samples: Record<FaceIdPoseBucket, number[][]> = {
    FRONT: [],
    SLIGHT_LEFT: [],
    SLIGHT_RIGHT: [],
  };
  private targetPerBucket: number;

  constructor(targetPerBucket: number = 3) {
    this.targetPerBucket = Math.round(clamp(targetPerBucket, 1, 5));
  }

  public addSample(
    extraction: FaceDescriptorExtractionResult,
    forcedBucket?: FaceIdPoseBucket
  ): {
    accepted: boolean;
    bucket: FaceIdPoseBucket | 'EXTREME_ANGLE';
    counts: Record<FaceIdPoseBucket, number>;
    isReady: boolean;
    reason?: string;
  } {
    if (!extraction.valid || !extraction.descriptor || extraction.descriptor.length !== 24) {
      return {
        accepted: false,
        bucket: extraction.poseBucket,
        counts: this.getCounts(),
        isReady: this.isReady(),
        reason: extraction.rejectReason || 'INVALID_DESCRIPTOR',
      };
    }

    const bucket =
      forcedBucket ||
      (extraction.poseBucket !== 'EXTREME_ANGLE' ? extraction.poseBucket : null);

    if (!bucket) {
      return {
        accepted: false,
        bucket: 'EXTREME_ANGLE',
        counts: this.getCounts(),
        isReady: this.isReady(),
        reason: 'EXTREME_HEAD_POSE',
      };
    }

    if (this.samples[bucket].length < this.targetPerBucket) {
      this.samples[bucket].push([...extraction.descriptor]);
    } else {
      // Rolling replacement for fresher sample
      this.samples[bucket].shift();
      this.samples[bucket].push([...extraction.descriptor]);
    }

    return {
      accepted: true,
      bucket,
      counts: this.getCounts(),
      isReady: this.isReady(),
    };
  }

  public getCounts(): Record<FaceIdPoseBucket, number> {
    return {
      FRONT: this.samples.FRONT.length,
      SLIGHT_LEFT: this.samples.SLIGHT_LEFT.length,
      SLIGHT_RIGHT: this.samples.SLIGHT_RIGHT.length,
    };
  }

  public isReady(requireAllThreePoses: boolean = true): boolean {
    if (requireAllThreePoses) {
      return (
        this.samples.FRONT.length >= 1 &&
        this.samples.SLIGHT_LEFT.length >= 1 &&
        this.samples.SLIGHT_RIGHT.length >= 1
      );
    }
    return this.samples.FRONT.length >= 1;
  }

  public reset(): void {
    this.samples.FRONT = [];
    this.samples.SLIGHT_LEFT = [];
    this.samples.SLIGHT_RIGHT = [];
  }

  public buildProfile(options?: {
    ownerLabel?: string;
    persistenceMode?: FaceIdPersistenceMode;
    shieldConfig?: Partial<LocalFaceIdShieldConfig>;
    enrolledAt?: number;
  }): LocalFaceIdProfile {
    return createOwnerFaceIdProfile({
      samplesByPose: this.samples,
      ownerLabel: options?.ownerLabel,
      persistenceMode: options?.persistenceMode,
      shieldConfig: options?.shieldConfig,
      enrolledAt: options?.enrolledAt,
    });
  }
}

/**
 * Chuẩn hóa & tuần tự hóa an toàn hồ sơ Face ID xuống USER_MEMORY_PROFILE_V1:
 * - Đảm bảo JSON <= 1400 bytes
 * - Chặn tuyệt đối data:image/, base64 hoặc trường thừa / mảng 478 điểm thô.
 */
export function sanitizeLocalFaceIdProfile(
  raw: unknown
): LocalFaceIdProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<LocalFaceIdProfile>;
  if (obj.schemaVersion !== 1 || obj.descriptorDim !== 24) return null;
  if (!Array.isArray(obj.centroid) || obj.centroid.length !== 24) return null;

  const centroid = l2Normalize(
    obj.centroid.map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)),
    4
  );

  const poseVectors: Partial<Record<FaceIdPoseBucket, number[]>> = {};
  const rawPoses = obj.poseVectors && typeof obj.poseVectors === 'object' ? obj.poseVectors : {};
  for (const bucket of ['FRONT', 'SLIGHT_LEFT', 'SLIGHT_RIGHT'] as const) {
    const vec = rawPoses[bucket];
    if (Array.isArray(vec) && vec.length === 24) {
      poseVectors[bucket] = l2Normalize(
        vec.map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)),
        4
      );
    }
  }

  const ownerLabel =
    String(obj.ownerLabel || 'Chủ nhân')
      .replace(/data:(?:image|video)\/[^\s]+/gi, '')
      .trim()
      .slice(0, 32) || 'Chủ nhân';

  const persistenceMode: FaceIdPersistenceMode =
    obj.persistenceMode === 'RAM_ONLY' ? 'RAM_ONLY' : 'DEVICE_VAULT';

  const base: Omit<LocalFaceIdProfile, 'profileChecksum'> = {
    schemaVersion: 1,
    ownerLabel,
    descriptorDim: 24,
    centroid,
    poseVectors,
    intraClassSpread: roundTo(
      typeof obj.intraClassSpread === 'number' ? clamp(obj.intraClassSpread, 0, 2) : 0,
      4
    ),
    enrolledAt: typeof obj.enrolledAt === 'number' && Number.isFinite(obj.enrolledAt) ? obj.enrolledAt : Date.now(),
    persistenceMode,
    shieldConfig: normalizeShieldConfig(obj.shieldConfig),
  };

  return {
    ...base,
    profileChecksum:
      typeof obj.profileChecksum === 'string' && obj.profileChecksum.startsWith('fid1-')
        ? obj.profileChecksum
        : computeFaceProfileChecksum(base),
  };
}

export function serializeProfileForVault(profile: LocalFaceIdProfile): {
  json: string;
  byteLength: number;
  profile: LocalFaceIdProfile;
} {
  const clean = sanitizeLocalFaceIdProfile(profile);
  if (!clean) {
    throw new Error('Hồ sơ Local Face ID không hợp lệ để lưu trữ.');
  }

  // Round to 3 decimals if needed to strictly stay <= 1400 bytes
  let candidate: LocalFaceIdProfile = clean;
  let json = JSON.stringify(candidate);

  if (json.includes('data:image/') || json.includes('data:video/')) {
    throw new Error('Phát hiện dữ liệu ảnh cấm lưu trữ trong LocalFaceIdProfile.');
  }

  const utf8Len = (s: string) =>
    typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(s).length : s.length;

  let bytes = utf8Len(json);
  if (bytes > LOCAL_FACE_ID_POLICY.maxSerializedVaultBytes) {
    const compactPose: Partial<Record<FaceIdPoseBucket, number[]>> = {};
    for (const bucket of ['FRONT', 'SLIGHT_LEFT', 'SLIGHT_RIGHT'] as const) {
      if (candidate.poseVectors[bucket]) {
        compactPose[bucket] = candidate.poseVectors[bucket]!.map((v) => roundTo(v, 3));
      }
    }
    const baseCompact: Omit<LocalFaceIdProfile, 'profileChecksum'> = {
      ...candidate,
      centroid: candidate.centroid.map((v) => roundTo(v, 3)),
      poseVectors: compactPose,
    };
    candidate = {
      ...baseCompact,
      profileChecksum: computeFaceProfileChecksum(baseCompact),
    };
    json = JSON.stringify(candidate);
    bytes = utf8Len(json);
  }

  if (bytes > LOCAL_FACE_ID_POLICY.maxSerializedVaultBytes) {
    throw new Error(
      `LocalFaceIdProfile vượt giới hạn ${LOCAL_FACE_ID_POLICY.maxSerializedVaultBytes} bytes (${bytes} bytes).`
    );
  }

  return { json, byteLength: bytes, profile: candidate };
}

interface LivenessSample {
  yaw: number;
  pitch: number;
  ear: number;
  iod: number;
}

/**
 * 4. Đánh giá Liveness cơ bản chống ảnh tĩnh trên cửa sổ trượt 25 khung hình RAM.
 */
export function evaluateStaticLiveness(
  windowSamples: readonly LivenessSample[]
): 'OK' | 'STATIC_FRAME_SUSPECTED' | 'NOT_ENOUGH_FRAMES' {
  if (!windowSamples || windowSamples.length < LOCAL_FACE_ID_POLICY.livenessWindowSize) {
    return 'NOT_ENOUGH_FRAMES';
  }
  const recent = windowSamples.slice(-LOCAL_FACE_ID_POLICY.livenessWindowSize);
  let minYaw = Infinity, maxYaw = -Infinity;
  let minPitch = Infinity, maxPitch = -Infinity;
  let minEar = Infinity, maxEar = -Infinity;
  let minIod = Infinity, maxIod = -Infinity;

  for (let i = 0; i < recent.length; i++) {
    const s = recent[i];
    if (s.yaw < minYaw) minYaw = s.yaw;
    if (s.yaw > maxYaw) maxYaw = s.yaw;
    if (s.pitch < minPitch) minPitch = s.pitch;
    if (s.pitch > maxPitch) maxPitch = s.pitch;
    if (s.ear < minEar) minEar = s.ear;
    if (s.ear > maxEar) maxEar = s.ear;
    if (s.iod < minIod) minIod = s.iod;
    if (s.iod > maxIod) maxIod = s.iod;
  }

  const totalVariation =
    (maxYaw - minYaw) + (maxPitch - minPitch) + (maxEar - minEar) + (maxIod - minIod);

  if (totalVariation < LOCAL_FACE_ID_POLICY.livenessMinVariance) {
    return 'STATIC_FRAME_SUSPECTED';
  }
  return 'OK';
}

export interface LocalFaceIdEngineConfig {
  sandboxController?: CameraSandboxController | null;
  now?: () => number;
}

/**
 * 5. Động cơ Đối chiếu & Hysteresis cục bộ (LocalFaceIdEngine).
 */
export class LocalFaceIdEngine {
  private sandboxCtrl: CameraSandboxController | null;
  private nowFn: () => number;

  private profile: LocalFaceIdProfile | null = null;
  private snapshot: FaceIdVerificationSnapshot;

  // RAM-only sliding state (wiped on shutter/kill)
  private livenessWindow: LivenessSample[] = [];
  private consecutiveMultiFaceFrames = 0;
  private consecutiveExtremePoseFrames = 0;
  private ownerAwaySinceMs: number | null = null;
  private manualLockActive = false;
  private postKillSwitchHold = false;
  private manualOverrideUntilMs: number | null = null;
  private cameraState: CameraPrivacyTelemetry['state'] = 'OFF';

  private snapshotListeners = new Set<FaceIdSnapshotListener>();
  private profileListeners = new Set<FaceIdProfileListener>();
  private unsubMeshSnapshot: (() => void) | null = null;
  private unsubCameraTelemetry: (() => void) | null = null;

  constructor(config?: LocalFaceIdEngineConfig) {
    this.sandboxCtrl =
      config?.sandboxController === undefined
        ? cameraSandboxController
        : config.sandboxController;
    this.nowFn = config?.now || (() => Date.now());
    this.snapshot = this.createInitialSnapshot();
  }

  private createInitialSnapshot(): FaceIdVerificationSnapshot {
    return {
      status: 'UNENROLLED',
      matchScore: 0,
      effectiveThreshold: LOCAL_FACE_ID_POLICY.thresholds.BALANCED,
      faceCount: 0,
      poseBucket: 'NONE',
      livenessFlag: 'NOT_ENOUGH_FRAMES',
      shieldActive: false,
      consecutiveStrangerFrames: 0,
      consecutiveOwnerFrames: 0,
      lastVerifiedAt: null,
      updatedAt: this.nowFn(),
    };
  }

  private emitSnapshot(): void {
    const copy = this.getSnapshot();
    for (const listener of this.snapshotListeners) {
      try {
        listener(copy);
      } catch {
        // isolate UI errors
      }
    }
  }

  private emitProfile(): void {
    const copy = this.getProfile();
    for (const listener of this.profileListeners) {
      try {
        listener(copy);
      } catch {
        // isolate UI errors
      }
    }
  }

  private audit(
    event:
      | 'FACE_ID_ENROLLED'
      | 'FACE_ID_VERIFIED'
      | 'FACE_ID_SHIELD_TRIGGERED'
      | 'FACE_ID_MANUAL_OVERRIDE'
      | 'FACE_ID_WIPED',
    detail: string
  ): void {
    if (this.sandboxCtrl) {
      this.sandboxCtrl.recordFaceIdAuditEvent(event, detail);
    }
  }

  public getProfile(): LocalFaceIdProfile | null {
    if (!this.profile) return null;
    return {
      ...this.profile,
      centroid: [...this.profile.centroid],
      poseVectors: {
        ...(this.profile.poseVectors.FRONT ? { FRONT: [...this.profile.poseVectors.FRONT] } : {}),
        ...(this.profile.poseVectors.SLIGHT_LEFT ? { SLIGHT_LEFT: [...this.profile.poseVectors.SLIGHT_LEFT] } : {}),
        ...(this.profile.poseVectors.SLIGHT_RIGHT ? { SLIGHT_RIGHT: [...this.profile.poseVectors.SLIGHT_RIGHT] } : {}),
      },
      shieldConfig: { ...this.profile.shieldConfig },
    };
  }

  public getShieldConfig(): LocalFaceIdShieldConfig {
    return this.profile
      ? { ...this.profile.shieldConfig }
      : { ...DEFAULT_LOCAL_FACE_ID_SHIELD_CONFIG };
  }

  public getSnapshot(): FaceIdVerificationSnapshot {
    return { ...this.snapshot };
  }

  public isManualLockActive(): boolean {
    return this.manualLockActive;
  }

  public isManualOverrideActive(nowMs: number = this.nowFn()): boolean {
    return this.manualOverrideUntilMs !== null && nowMs < this.manualOverrideUntilMs;
  }

  public getManualOverrideRemainingMs(nowMs: number = this.nowFn()): number {
    if (this.manualOverrideUntilMs === null) return 0;
    return Math.max(0, this.manualOverrideUntilMs - nowMs);
  }

  public subscribeSnapshot(listener: FaceIdSnapshotListener): () => void {
    this.snapshotListeners.add(listener);
    try {
      listener(this.getSnapshot());
    } catch {
      // ignore
    }
    return () => {
      this.snapshotListeners.delete(listener);
    };
  }

  public subscribeProfile(listener: FaceIdProfileListener): () => void {
    this.profileListeners.add(listener);
    try {
      listener(this.getProfile());
    } catch {
      // ignore
    }
    return () => {
      this.profileListeners.delete(listener);
    };
  }

  public loadProfile(
    profile: LocalFaceIdProfile | null,
    options?: { emitEnrolledAudit?: boolean }
  ): void {
    const clean = profile ? sanitizeLocalFaceIdProfile(profile) : null;
    this.profile = clean;
    this.wipeRamBuffers();

    if (!clean) {
      this.postKillSwitchHold = false;
      this.snapshot = {
        ...this.createInitialSnapshot(),
        shieldActive: this.manualLockActive,
        ...(this.manualLockActive ? { shieldReason: 'MANUAL_LOCK' as const } : {}),
        updatedAt: this.nowFn(),
      };
    } else {
      const cfg = clean.shieldConfig;
      const baseThreshold = LOCAL_FACE_ID_POLICY.thresholds[cfg.sensitivity];
      const nextStatus: FaceVerificationStatus =
        this.cameraState === 'LIVE_LOCAL' ? 'SCANNING' : 'PAUSED_OFF';
      this.snapshot = {
        ...this.snapshot,
        status: nextStatus,
        effectiveThreshold: baseThreshold,
        shieldActive: this.manualLockActive || this.postKillSwitchHold,
        shieldReason: this.manualLockActive
          ? 'MANUAL_LOCK'
          : this.postKillSwitchHold
          ? 'POST_KILL_SWITCH_HOLD'
          : undefined,
        updatedAt: this.nowFn(),
      };
      if (options?.emitEnrolledAudit) {
        this.audit(
          'FACE_ID_ENROLLED',
          `Đăng ký Local Face ID 24D (${clean.persistenceMode}, 0 ảnh lưu đĩa)`
        );
      }
    }

    this.emitProfile();
    this.emitSnapshot();
  }

  public updateShieldConfig(partial: Partial<LocalFaceIdShieldConfig>): LocalFaceIdProfile | null {
    if (!this.profile) return null;
    const nextConfig = normalizeShieldConfig({
      ...this.profile.shieldConfig,
      ...partial,
    });
    this.profile = {
      ...this.profile,
      shieldConfig: nextConfig,
    };
    this.snapshot.effectiveThreshold = LOCAL_FACE_ID_POLICY.thresholds[nextConfig.sensitivity];
    if (!nextConfig.enabled && !this.manualLockActive && !this.postKillSwitchHold) {
      this.snapshot.shieldActive = false;
      this.snapshot.shieldReason = undefined;
    }
    this.snapshot.updatedAt = this.nowFn();
    this.emitProfile();
    this.emitSnapshot();
    return this.getProfile();
  }

  public wipeProfile(): void {
    this.profile = null;
    this.postKillSwitchHold = false;
    this.manualOverrideUntilMs = null;
    this.wipeRamBuffers();
    this.snapshot = {
      ...this.createInitialSnapshot(),
      shieldActive: this.manualLockActive,
      ...(this.manualLockActive ? { shieldReason: 'MANUAL_LOCK' as const } : {}),
      updatedAt: this.nowFn(),
    };
    this.audit('FACE_ID_WIPED', 'Đã xóa trắng mẫu vector Local Face ID trên RAM & Vault');
    this.emitProfile();
    this.emitSnapshot();
  }

  public wipeRamBuffers(): void {
    this.livenessWindow.length = 0;
    this.consecutiveMultiFaceFrames = 0;
    this.consecutiveExtremePoseFrames = 0;
    this.ownerAwaySinceMs = null;
    this.snapshot.consecutiveOwnerFrames = 0;
    this.snapshot.consecutiveStrangerFrames = 0;
    this.snapshot.livenessFlag = 'NOT_ENOUGH_FRAMES';
  }

  /**
   * Khóa / Mở khóa riêng tư thủ công (gắn phím Cmd+Shift+L, hoạt động ngay cả khi Camera OFF).
   */
  public setManualLock(locked: boolean): FaceIdVerificationSnapshot {
    this.manualLockActive = locked;
    if (locked) {
      this.manualOverrideUntilMs = null;
      this.snapshot.shieldActive = true;
      this.snapshot.shieldReason = 'MANUAL_LOCK';
      this.audit('FACE_ID_SHIELD_TRIGGERED', 'Bật Màn che Riêng tư thủ công (Cmd+Shift+L)');
    } else {
      this.postKillSwitchHold = false;
      this.snapshot.shieldActive = false;
      this.snapshot.shieldReason = undefined;
      this.audit('FACE_ID_MANUAL_OVERRIDE', 'Gỡ khóa thủ công Màn che Riêng tư');
    }
    this.snapshot.updatedAt = this.nowFn();
    this.emitSnapshot();
    return this.getSnapshot();
  }

  public toggleManualLock(): FaceIdVerificationSnapshot {
    return this.setManualLock(!this.manualLockActive);
  }

  /**
   * Gỡ che tạm thời bởi chủ nhân (VD: phòng tối, đeo khẩu trang, hoặc gỡ POST_KILL_SWITCH_HOLD).
   */
  public grantOwnerManualOverride(durationMs: number = 60_000): FaceIdVerificationSnapshot {
    const now = this.nowFn();
    const safeDur = Math.round(clamp(durationMs, 5_000, 600_000));
    this.manualLockActive = false;
    this.postKillSwitchHold = false;
    this.manualOverrideUntilMs = now + safeDur;
    this.snapshot.shieldActive = false;
    this.snapshot.shieldReason = undefined;
    this.snapshot.consecutiveStrangerFrames = 0;
    this.consecutiveMultiFaceFrames = 0;
    this.ownerAwaySinceMs = null;
    this.snapshot.updatedAt = now;
    this.audit(
      'FACE_ID_MANUAL_OVERRIDE',
      `Chủ nhân gỡ che thủ công tạm thời (${Math.round(safeDur / 1000)}s)`
    );
    this.emitSnapshot();
    return this.getSnapshot();
  }

  /**
   * Đồng bộ vòng đời Shutter & Kill Switch (Cmd+Shift+X).
   */
  public handleCameraLifecycleEvent(event: CameraLifecycleEvent): FaceIdVerificationSnapshot {
    const now = this.nowFn();

    if (event === 'PAUSED_SHUTTER') {
      this.cameraState = 'PAUSED_SHUTTER';
      // Giữ nguyên shieldActive & shieldReason hiện có — tuyệt đối KHÔNG báo giả STRANGER_DETECTED
      this.wipeRamBuffers();
      this.snapshot.status = this.profile ? 'PAUSED_OFF' : 'UNENROLLED';
      this.snapshot.faceCount = 0;
      this.snapshot.poseBucket = 'NONE';
      this.snapshot.updatedAt = now;
      this.emitSnapshot();
      return this.getSnapshot();
    }

    if (event === 'KILL_SWITCH' || event === 'CAMERA_OFF') {
      this.cameraState = 'OFF';
      const wasThreatShield =
        this.snapshot.shieldActive &&
        (this.snapshot.shieldReason === 'STRANGER_DETECTED' ||
          this.snapshot.shieldReason === 'SHOULDER_SURFING' ||
          this.snapshot.status === 'STRANGER_DETECTED' ||
          this.snapshot.status === 'SHOULDER_SURFING');

      this.wipeRamBuffers();

      if (wasThreatShield) {
        // Chống việc người lạ tắt webcam để vượt màn che
        this.postKillSwitchHold = true;
        this.snapshot.shieldActive = true;
        this.snapshot.shieldReason = 'POST_KILL_SWITCH_HOLD';
        this.audit(
          'FACE_ID_SHIELD_TRIGGERED',
          'Giữ nguyên Màn che sau khi ngắt Camera trong trạng thái cảnh báo (POST_KILL_SWITCH_HOLD)'
        );
      } else if (this.manualLockActive) {
        this.snapshot.shieldActive = true;
        this.snapshot.shieldReason = 'MANUAL_LOCK';
      } else {
        this.snapshot.shieldActive = false;
        this.snapshot.shieldReason = undefined;
      }

      this.snapshot.status = this.profile ? 'PAUSED_OFF' : 'UNENROLLED';
      this.snapshot.faceCount = 0;
      this.snapshot.poseBucket = 'NONE';
      this.snapshot.matchScore = 0;
      this.snapshot.updatedAt = now;
      this.emitSnapshot();
      return this.getSnapshot();
    }

    if (event === 'CAMERA_LIVE' || event === 'RESUMED_SHUTTER') {
      this.cameraState = 'LIVE_LOCAL';
      if (this.profile) {
        this.snapshot.status = 'SCANNING';
      }
      this.snapshot.updatedAt = now;
      this.emitSnapshot();
      return this.getSnapshot();
    }

    return this.getSnapshot();
  }

  /**
   * Đối chiếu 1 khung hình cục bộ trên RAM (< 1ms) với máy trạng thái Hysteresis.
   */
  public evaluateFrame(frame: LocalFaceIdFrameInput): FaceIdVerificationSnapshot {
    const now = typeof frame.timestampMs === 'number' ? frame.timestampMs : this.nowFn();
    const prevStatus = this.snapshot.status;
    const prevShieldActive = this.snapshot.shieldActive;

    if (!this.profile) {
      this.snapshot = {
        ...this.snapshot,
        status: 'UNENROLLED',
        faceCount: Math.max(0, Math.round(frame.faceCount || 0)),
        matchScore: 0,
        poseBucket: 'NONE',
        shieldActive: this.manualLockActive,
        shieldReason: this.manualLockActive ? 'MANUAL_LOCK' : undefined,
        updatedAt: now,
      };
      this.emitSnapshot();
      return this.getSnapshot();
    }

    if (this.cameraState === 'PAUSED_SHUTTER') {
      return this.getSnapshot();
    }

    const cfg = this.profile.shieldConfig;
    const faceCount = Math.max(0, Math.round(frame.faceCount || 0));
    const overrideActive = this.isManualOverrideActive(now);
    const { yaw, pitch } = parsePoseAngles(frame.headPose);
    const poseBucket = faceCount > 0 ? classifyPoseBucket(yaw, pitch) : 'NONE';

    let baseThreshold = LOCAL_FACE_ID_POLICY.thresholds[cfg.sensitivity];
    // Mild yaw compensation (12°..24° -> up to -0.025)
    if (Math.abs(yaw) > 12 && Math.abs(yaw) <= 24) {
      const ratio = (Math.abs(yaw) - 12) / 12;
      baseThreshold = roundTo(baseThreshold - 0.025 * ratio, 4);
    }

    // 1. Shoulder-Surfing Guard (faceCount >= 2 for 2 consecutive frames)
    if (faceCount >= 2 && cfg.enabled && cfg.enableShoulderSurfingGuard) {
      this.consecutiveMultiFaceFrames += 1;
      this.ownerAwaySinceMs = null;
      this.snapshot.faceCount = faceCount;
      this.snapshot.poseBucket = poseBucket;
      this.snapshot.effectiveThreshold = baseThreshold;
      this.snapshot.updatedAt = now;

      if (this.consecutiveMultiFaceFrames >= LOCAL_FACE_ID_POLICY.shoulderSurfingConfirmFrames) {
        this.snapshot.status = 'SHOULDER_SURFING';
        if (!overrideActive) {
          this.snapshot.shieldActive = true;
          this.snapshot.shieldReason = this.manualLockActive ? 'MANUAL_LOCK' : 'SHOULDER_SURFING';
        }
        if (prevStatus !== 'SHOULDER_SURFING' || !prevShieldActive) {
          this.audit('FACE_ID_SHIELD_TRIGGERED', `Phát hiện ${faceCount} khuôn mặt (Shoulder-Surfing Guard)`);
        }
      }
      this.emitSnapshot();
      return this.getSnapshot();
    } else {
      this.consecutiveMultiFaceFrames = 0;
    }

    // 2. Owner Away Auto-Lock (faceCount === 0)
    if (faceCount === 0) {
      this.snapshot.faceCount = 0;
      this.snapshot.poseBucket = 'NONE';
      this.snapshot.matchScore = 0;
      this.snapshot.consecutiveOwnerFrames = 0;
      this.snapshot.effectiveThreshold = baseThreshold;
      this.snapshot.updatedAt = now;

      if (cfg.enabled && cfg.enableAwayAutoLock) {
        if (
          this.ownerAwaySinceMs === null &&
          (this.snapshot.status === 'OWNER_VERIFIED' ||
            this.snapshot.status === 'SCANNING' ||
            this.snapshot.status === 'OWNER_AWAY')
        ) {
          this.ownerAwaySinceMs = now;
        }
        if (
          this.ownerAwaySinceMs !== null &&
          now - this.ownerAwaySinceMs >= cfg.awayTimeoutSec * 1000
        ) {
          this.snapshot.status = 'OWNER_AWAY';
          if (!overrideActive) {
            this.snapshot.shieldActive = true;
            this.snapshot.shieldReason = this.manualLockActive ? 'MANUAL_LOCK' : 'OWNER_AWAY';
          }
          if (prevStatus !== 'OWNER_AWAY' || !prevShieldActive) {
            this.audit(
              'FACE_ID_SHIELD_TRIGGERED',
              `Chủ nhân rời bàn quá ${cfg.awayTimeoutSec}s (OWNER_AWAY)`
            );
          }
        }
      }
      this.emitSnapshot();
      return this.getSnapshot();
    }

    // 3. Single Face Evaluation (faceCount === 1)
    this.ownerAwaySinceMs = null;

    // Extract or reuse 24D descriptor
    let descriptor: readonly number[] | null = null;
    let measuredIod = typeof frame.iod === 'number' && Number.isFinite(frame.iod) ? frame.iod : 0.2;

    if (frame.descriptor && frame.descriptor.length === LOCAL_FACE_ID_POLICY.descriptorDim) {
      descriptor = frame.descriptor;
    } else if (frame.anchors) {
      const ext = extractGeometricFaceDescriptor(frame.anchors, {
        headPose: frame.headPose,
        lightingQuality: frame.lightingQuality,
        forEnrollment: false,
      });
      if (ext.valid && ext.descriptor) {
        descriptor = ext.descriptor;
        measuredIod = ext.iod;
      }
    }

    // Update 25-frame static liveness sliding window on RAM
    this.livenessWindow.push({
      yaw,
      pitch,
      ear: typeof frame.ear === 'number' && Number.isFinite(frame.ear) ? frame.ear : 0.28,
      iod: measuredIod,
    });
    if (this.livenessWindow.length > LOCAL_FACE_ID_POLICY.livenessWindowSize) {
      this.livenessWindow.shift();
    }
    const livenessFlag = evaluateStaticLiveness(this.livenessWindow);
    this.snapshot.livenessFlag = livenessFlag;

    let effectiveThreshold = baseThreshold;
    if (
      cfg.enableStaticLivenessCheck &&
      livenessFlag === 'STATIC_FRAME_SUSPECTED' &&
      cfg.sensitivity === 'STRICT'
    ) {
      effectiveThreshold = roundTo(
        clamp(effectiveThreshold + LOCAL_FACE_ID_POLICY.strictLivenessThresholdBoost, 0.5, 0.97),
        4
      );
    }

    // Extreme yaw hold (|yaw| > 28°): hold previous status for up to 3 frames
    if (Math.abs(yaw) > LOCAL_FACE_ID_POLICY.extremeHoldYawDeg) {
      this.consecutiveExtremePoseFrames += 1;
      if (this.consecutiveExtremePoseFrames <= LOCAL_FACE_ID_POLICY.extremeHoldMaxFrames) {
        this.snapshot.faceCount = faceCount;
        this.snapshot.poseBucket = 'EXTREME_ANGLE';
        this.snapshot.effectiveThreshold = effectiveThreshold;
        this.snapshot.updatedAt = now;
        this.emitSnapshot();
        return this.getSnapshot();
      }
    } else {
      this.consecutiveExtremePoseFrames = 0;
    }

    if (!descriptor) {
      this.snapshot.faceCount = faceCount;
      this.snapshot.poseBucket = poseBucket;
      this.snapshot.effectiveThreshold = effectiveThreshold;
      this.snapshot.updatedAt = now;
      this.emitSnapshot();
      return this.getSnapshot();
    }

    const centroidScore = compareFaceDescriptors(descriptor, this.profile.centroid);
    let matchScore = centroidScore;

    if (poseBucket !== 'EXTREME_ANGLE' && poseBucket !== 'NONE') {
      const bucketVec = this.profile.poseVectors[poseBucket];
      if (bucketVec && bucketVec.length === LOCAL_FACE_ID_POLICY.descriptorDim) {
        const poseScore = compareFaceDescriptors(descriptor, bucketVec);
        matchScore = roundTo(0.55 * poseScore + 0.45 * centroidScore, 4);
      }
    }

    this.snapshot.faceCount = faceCount;
    this.snapshot.poseBucket = poseBucket;
    this.snapshot.matchScore = matchScore;
    this.snapshot.effectiveThreshold = effectiveThreshold;
    this.snapshot.updatedAt = now;

    if (matchScore >= effectiveThreshold) {
      this.snapshot.consecutiveOwnerFrames += 1;
      this.snapshot.consecutiveStrangerFrames = 0;

      const requiredRestore =
        this.snapshot.status === 'OWNER_VERIFIED' ? 1 : cfg.ownerRestoreFrames;

      if (this.snapshot.consecutiveOwnerFrames >= requiredRestore) {
        this.snapshot.status = 'OWNER_VERIFIED';
        this.snapshot.lastVerifiedAt = now;
        if (this.manualLockActive) {
          this.snapshot.shieldActive = true;
          this.snapshot.shieldReason = 'MANUAL_LOCK';
        } else if (this.postKillSwitchHold) {
          this.snapshot.shieldActive = true;
          this.snapshot.shieldReason = 'POST_KILL_SWITCH_HOLD';
        } else {
          this.snapshot.shieldActive = false;
          this.snapshot.shieldReason = undefined;
        }
        if (prevStatus !== 'OWNER_VERIFIED') {
          this.audit('FACE_ID_VERIFIED', `Xác thực Chủ nhân cục bộ thành công (score=${Math.round(matchScore * 100)}%)`);
        }
      }
    } else {
      this.snapshot.consecutiveStrangerFrames += 1;
      this.snapshot.consecutiveOwnerFrames = 0;

      if (this.snapshot.consecutiveStrangerFrames >= cfg.strangerConfirmFrames) {
        this.snapshot.status = 'STRANGER_DETECTED';
        if (cfg.enabled && !overrideActive) {
          this.snapshot.shieldActive = true;
          this.snapshot.shieldReason = this.manualLockActive ? 'MANUAL_LOCK' : 'STRANGER_DETECTED';
        }
        if (prevStatus !== 'STRANGER_DETECTED' || !prevShieldActive) {
          this.audit(
            'FACE_ID_SHIELD_TRIGGERED',
            `Phát hiện khuôn mặt lạ sau ${cfg.strangerConfirmFrames} khung liên tiếp`
          );
        }
      }
    }

    this.emitSnapshot();
    return this.getSnapshot();
  }

  /**
   * Kết nối đơn luồng vào FaceMeshController (Ngày 50) & CameraSandboxController (Ngày 49).
   * Tuyệt đối KHÔNG mở MediaStream thứ 2 hay MediaPipe thứ 2.
   */
  public attachToVisionPipeline(
    meshCtrl: FaceMeshController = faceMeshController,
    sandboxCtrl: CameraSandboxController = cameraSandboxController
  ): () => void {
    this.detachFromVisionPipeline();
    this.sandboxCtrl = sandboxCtrl;

    let lastCamState: CameraPrivacyTelemetry['state'] = sandboxCtrl.getTelemetry().state;
    this.cameraState = lastCamState;

    this.unsubCameraTelemetry = sandboxCtrl.subscribeTelemetry((camTel) => {
      if (camTel.state !== lastCamState) {
        const prev = lastCamState;
        lastCamState = camTel.state;
        if (camTel.state === 'PAUSED_SHUTTER') {
          this.handleCameraLifecycleEvent('PAUSED_SHUTTER');
        } else if (camTel.state === 'OFF' || camTel.state === 'ERROR') {
          const isKill = camTel.lastKillReason === 'hardware_kill_switch';
          this.handleCameraLifecycleEvent(isKill ? 'KILL_SWITCH' : 'CAMERA_OFF');
        } else if (camTel.state === 'LIVE_LOCAL') {
          this.handleCameraLifecycleEvent(
            prev === 'PAUSED_SHUTTER' ? 'RESUMED_SHUTTER' : 'CAMERA_LIVE'
          );
        }
      }
    });

    this.unsubMeshSnapshot = meshCtrl.subscribeFaceMeshSnapshot(
      FACE_ID_MESH_SUBSCRIBER_ID,
      (meshSnap: FaceMeshRamSnapshot | null) => {
        if (!this.profile) return;
        const camTel = sandboxCtrl.getTelemetry();
        if (camTel.state !== 'LIVE_LOCAL') return;

        if (!meshSnap || !meshSnap.summary.faceDetected) {
          this.evaluateFrame({
            faceCount: 0,
            timestampMs: this.nowFn(),
          });
          return;
        }

        const anchors16 = extract16AnchorPointsFromLandmarks478(meshSnap.landmarks);
        this.evaluateFrame({
          faceCount: meshSnap.summary.faceCount,
          anchors: anchors16,
          headPose: meshSnap.summary.headPose,
          ear: meshSnap.summary.eyeAspectRatio.avg,
          iod: meshSnap.summary.interOcularDistanceNorm,
          lightingQuality: camTel.latestMetrics?.lightingQuality,
          timestampMs: meshSnap.summary.sampleTimestampMs || this.nowFn(),
        });
      }
    );

    return () => this.detachFromVisionPipeline();
  }

  public detachFromVisionPipeline(): void {
    if (this.unsubMeshSnapshot) {
      try {
        this.unsubMeshSnapshot();
      } catch {
        // ignore
      }
      this.unsubMeshSnapshot = null;
    }
    if (this.unsubCameraTelemetry) {
      try {
        this.unsubCameraTelemetry();
      } catch {
        // ignore
      }
      this.unsubCameraTelemetry = null;
    }
  }
}

export const localFaceIdEngine = new LocalFaceIdEngine({
  sandboxController: cameraSandboxController,
});
