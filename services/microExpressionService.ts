// services/microExpressionService.ts — Tomorrow v4.48 (Day 52 — Phase 4 Vision Lab)
// On-RAM 52-Blendshape Micro-Expression Classifier, Adaptive Personal EAR/PERCLOS Fatigue Engine,
// Yawn-vs-Laugh Detector, Posture Ergonomics Monitor & Calm 0-Token Nudge Engine.
// STRICT PRIVACY & ARCHITECTURE INVARIANTS:
// - 100% ephemeral in-memory RAM only (bytesSentToCloud: 0, bytesPersistedToDisk: 0).
// - Zero persistent storage writes, zero Vault/Backup leakage, zero AI prompt injection in Day 52.
// - Plugs into Day 50 FaceMeshController, Day 49 CameraSandboxController, and Day 51 LocalFaceIdEngine
//   without opening a 2nd MediaStream or 2nd MediaPipe Face Landmarker.
// - Instant RAM wipe on PAUSED_SHUTTER, hardware Kill Switch (Cmd+Shift+X), and Privacy Shield lock.
// - Exports pure testable Node.js factory `createMicroExpressionEngine` + RAM singleton & Day 54 port.

import {
  CameraSandboxController,
  cameraSandboxController,
  type CameraPrivacyTelemetry,
} from './cameraSandboxService';
import {
  FaceMeshController,
  faceMeshController,
  type FaceBlendshapeScore,
  type FaceMeshRamSnapshot,
} from './faceMeshService';
import {
  LocalFaceIdEngine,
  localFaceIdEngine,
  type FaceIdVerificationSnapshot,
} from './localFaceIdService';

export type FacialExpressionLabel =
  | 'NEUTRAL_CALM'
  | 'FOCUSED_CONCENTRATING'
  | 'SMILING_POSITIVE'
  | 'TENSE_STRESSED'
  | 'CONFUSED_PUZZLED'
  | 'LOW_SOMBER'
  | 'FATIGUED_DROWSY';

export type FatigueLevel = 'FRESH' | 'MILD_STRAIN' | 'TIRED' | 'CRITICAL_REST';

export type PostureStatus = 'GOOD' | 'TOO_CLOSE' | 'POSTURE_SLOUCH';

export type MicroExpressionEngineStatus =
  | 'IDLE'
  | 'CALIBRATING'
  | 'ACTIVE'
  | 'PAUSED_SHUTTER'
  | 'PAUSED_PRIVACY_SHIELD'
  | 'NO_FACE';

export type FatigueNudgeCategory =
  | 'EYE_STRAIN'
  | 'DROWSY_PERCLOS'
  | 'MICROSLEEP'
  | 'YAWN_CLUSTER'
  | 'POSTURE';

export interface FatigueNudgeEvent {
  id: string;
  category: FatigueNudgeCategory;
  severity: 'INFO' | 'WARN' | 'CRITICAL';
  message: string; // Tiếng Việt tự nhiên, điềm tĩnh kiểu J.A.R.V.I.S., 0% "bro"
  createdAt: number;
}

export interface MicroExpressionFlash {
  label: FacialExpressionLabel;
  peakScore: number;
  detectedAt: number;
}

export interface TopBlendshapeItem {
  name: string;
  labelVi: string;
  score: number;
}

export interface MicroExpressionRamSnapshot {
  status: MicroExpressionEngineStatus;
  stableExpression: FacialExpressionLabel;
  instantExpression: FacialExpressionLabel;
  expressionConfidence: number; // 0..1
  lastMicroFlash: MicroExpressionFlash | null;
  fatigueScore: number; // 0..100
  fatigueLevel: FatigueLevel;
  stressScore: number; // 0..100
  earCurrent: number;
  earBaseline: number;
  earClosedThreshold: number;
  perclos60s: number; // 0..1 (tỷ lệ thời gian mắt khép trong 60s gần nhất)
  blinkRateBpm: number; // số lần chớp mắt / phút
  dryEyeStrain: boolean; // blinkRateBpm < 8 liên tục sau cửa sổ đủ dữ liệu (>= 30s)
  microsleepCount: number;
  yawnsLast10Min: number;
  postureStatus: PostureStatus;
  topBlendshapes: TopBlendshapeItem[]; // tối đa 3 chỉ số cao nhất
  nudgesEnabled: boolean;
  activeNudge: FatigueNudgeEvent | null;
  trackedDurationSec: number;
  bytesSentToCloud: 0;
  bytesPersistedToDisk: 0;
  updatedAt: number;
}

export interface MicroExpressionFrameInput {
  timestampMs?: number;
  faceDetected?: boolean;
  earAvg?: number;
  earLeft?: number;
  earRight?: number;
  mar?: number;
  headPose?: {
    yawDeg?: number;
    pitchDeg?: number;
    rollDeg?: number;
    yaw?: number;
    pitch?: number;
    roll?: number;
  } | null;
  faceScale?: number; // Tỷ lệ kích thước mặt chuẩn hóa (IOD hoặc bề rộng khung mặt)
  blendshapes?:
    | readonly (FaceBlendshapeScore | { name?: string; categoryName?: string; score: number })[]
    | Record<string, number>
    | null;
}

export interface MicroExpressionEngineOptions {
  calibrationFrames?: number; // 25..30, mặc định 26
  emaAlpha?: number; // Mặc định 0.35
  hysteresisDwellMs?: number; // Mặc định 450ms
  hysteresisMinFrames?: number; // Mặc định 3 khung liên tiếp
  microFlashMinMs?: number; // Mặc định 180ms
  microFlashMaxMs?: number; // Mặc định 500ms
  microFlashTtlMs?: number; // Mặc định 8000ms
  nudgeCooldownMs?: number; // Mặc định 900_000ms (15 phút)
  microsleepCooldownMs?: number; // Mặc định 300_000ms (5 phút)
  nudgesEnabled?: boolean;
  now?: () => number;
}

export interface EvaluateFatigueNudgeOptions {
  nowMs?: number;
  lastNudgeByCategory?: Partial<Record<FatigueNudgeCategory, number>>;
  snoozedUntilMs?: number;
  nudgeCooldownMs?: number;
  microsleepCooldownMs?: number;
  microsleepTriggeredNow?: boolean;
  headNodding?: boolean;
}

export type PrivacyShieldSignalInput =
  | Pick<FaceIdVerificationSnapshot, 'status' | 'shieldActive' | 'shieldReason'>
  | 'UNKNOWN_LOCKED'
  | 'STRANGER_DETECTED'
  | 'SHOULDER_SURFING'
  | 'MANUAL_LOCKED'
  | 'MANUAL_LOCK'
  | 'NO_FACE_AWAY'
  | 'OWNER_AWAY'
  | 'POST_KILL_SWITCH_HOLD'
  | 'OWNER_VERIFIED'
  | 'UNLOCKED'
  | string;

export type MicroExpressionSnapshotListener = (snapshot: MicroExpressionRamSnapshot) => void;

export const MICRO_EXPRESSION_POLICY = Object.freeze({
  allowCloudUpload: false,
  allowDiskPersistence: false,
  allowPromptInjectionInDay52: false,
  calibrationFramesDefault: 26,
  earBaselineMin: 0.18,
  earBaselineMax: 0.38,
  earClosedRatio: 0.68,
  earClosedFloor: 0.125,
  eyeBlinkClosedThreshold: 0.58,
  emaAlpha: 0.35,
  blinkMinMs: 60,
  blinkMaxMs: 450,
  blinkExtrapolationMinSec: 15,
  dryEyeMinDurationSec: 30,
  dryEyeMaxBpm: 8,
  perclosWindowMs: 60_000,
  microsleepMinMs: 1200,
  yawnJawThreshold: 0.55,
  yawnMarThreshold: 0.58,
  yawnSmileRejectThreshold: 0.25,
  yawnMinMs: 1200,
  yawnMaxMs: 5500,
  yawnCooldownMs: 5000,
  yawnWindowMs: 600_000,
  postureTooCloseRatio: 1.32,
  postureTooCloseAbs: 0.42,
  postureTooCloseDwellMs: 15_000,
  postureRollDegLimit: 16,
  posturePitchDegLimit: -18,
  postureSlouchDwellMs: 20_000,
  postureRecoverDwellMs: 3_000,
  hysteresisDwellMs: 450,
  hysteresisMinFrames: 3,
  microFlashMinMs: 180,
  microFlashMaxMs: 500,
  microFlashPeakMin: 0.5,
  microFlashTtlMs: 8000,
  nudgeCooldownMs: 900_000,
  microsleepCooldownMs: 300_000,
});

export const EXPRESSION_LABEL_VI: Readonly<Record<FacialExpressionLabel, string>> = Object.freeze({
  NEUTRAL_CALM: 'Thư giãn',
  FOCUSED_CONCENTRATING: 'Tập trung',
  SMILING_POSITIVE: 'Mỉm cười',
  TENSE_STRESSED: 'Căng thẳng nhẹ',
  CONFUSED_PUZZLED: 'Đang phân vân',
  LOW_SOMBER: 'Trầm lắng',
  FATIGUED_DROWSY: 'Mỏi / Buồn ngủ',
});

export const FATIGUE_LEVEL_VI: Readonly<Record<FatigueLevel, string>> = Object.freeze({
  FRESH: 'Tỉnh táo',
  MILD_STRAIN: 'Hơi mỏi',
  TIRED: 'Mệt',
  CRITICAL_REST: 'Cần nghỉ',
});

export const POSTURE_STATUS_VI: Readonly<Record<PostureStatus, string>> = Object.freeze({
  GOOD: 'Ổn định',
  TOO_CLOSE: 'Hơi sát',
  POSTURE_SLOUCH: 'Nghiêng cổ',
});

export const BLENDSHAPE_LABEL_VI: Readonly<Record<string, string>> = Object.freeze({
  browDownLeft: 'Nhíu mày trái',
  browDownRight: 'Nhíu mày phải',
  browInnerUp: 'Nhướng mày trong',
  browOuterUpLeft: 'Nhướng mày ngoài trái',
  browOuterUpRight: 'Nhướng mày ngoài phải',
  cheekPuff: 'Phồng má',
  cheekSquintLeft: 'Nheo má trái',
  cheekSquintRight: 'Nheo má phải',
  eyeBlinkLeft: 'Chớp mắt trái',
  eyeBlinkRight: 'Chớp mắt phải',
  eyeLookDownLeft: 'Nhìn xuống trái',
  eyeLookDownRight: 'Nhìn xuống phải',
  eyeLookInLeft: 'Liếc vào trái',
  eyeLookInRight: 'Liếc vào phải',
  eyeLookOutLeft: 'Liếc ra trái',
  eyeLookOutRight: 'Liếc ra phải',
  eyeLookUpLeft: 'Nhìn lên trái',
  eyeLookUpRight: 'Nhìn lên phải',
  eyeSquintLeft: 'Nheo mắt trái',
  eyeSquintRight: 'Nheo mắt phải',
  eyeWideLeft: 'Mở to mắt trái',
  eyeWideRight: 'Mở to mắt phải',
  jawForward: 'Đẩy hàm trước',
  jawLeft: 'Lệch hàm trái',
  jawOpen: 'Mở hàm',
  jawRight: 'Lệch hàm phải',
  jawClench: 'Nghiến hàm',
  mouthClose: 'Ngậm chặt môi',
  mouthDimpleLeft: 'Má lúm trái',
  mouthDimpleRight: 'Má lúm phải',
  mouthFrownLeft: 'Trễ khóe miệng trái',
  mouthFrownRight: 'Trễ khóe miệng phải',
  mouthFunnel: 'Chu môi',
  mouthLeft: 'Kéo môi trái',
  mouthLowerDownLeft: 'Hạ môi dưới trái',
  mouthLowerDownRight: 'Hạ môi dưới phải',
  mouthPressLeft: 'Mím môi trái',
  mouthPressRight: 'Mím môi phải',
  mouthPucker: 'Mím chu môi',
  mouthRight: 'Kéo môi phải',
  mouthRollLower: 'Cuộn môi dưới',
  mouthRollUpper: 'Cuộn môi trên',
  mouthShrugLower: 'Nhún cằm',
  mouthShrugUpper: 'Nhún môi trên',
  mouthSmileLeft: 'Mỉm cười trái',
  mouthSmileRight: 'Mỉm cười phải',
  mouthStretchLeft: 'Căng khóe miệng trái',
  mouthStretchRight: 'Căng khóe miệng phải',
  mouthUpperUpLeft: 'Nâng môi trên trái',
  mouthUpperUpRight: 'Nâng môi trên phải',
  noseSneerLeft: 'Nhăn mũi trái',
  noseSneerRight: 'Nhăn mũi phải',
});

const SUBSCRIBER_ID = 'day52-micro-expression-fatigue';

const PRIVACY_LOCKED_STATUS_SET = new Set([
  'UNKNOWN_LOCKED',
  'STRANGER_DETECTED',
  'SHOULDER_SURFING',
  'MANUAL_LOCKED',
  'MANUAL_LOCK',
  'NO_FACE_AWAY',
  'OWNER_AWAY',
  'POST_KILL_SWITCH_HOLD',
]);

const MICRO_FLASH_ELIGIBLE_LABELS = new Set<FacialExpressionLabel>([
  'TENSE_STRESSED',
  'LOW_SOMBER',
  'CONFUSED_PUZZLED',
  'SMILING_POSITIVE',
]);

interface PerclosWindowSample {
  startMs: number;
  endMs: number;
  dtMs: number;
  closed: boolean;
}

interface EmaChannels {
  mouthSmileAvg: number;
  cheekSquintAvg: number;
  browDownAvg: number;
  browInnerUp: number;
  browOuterUpLeft: number;
  browOuterUpRight: number;
  mouthPressAvg: number;
  jawClench: number;
  eyeSquintAvg: number;
  mouthFrownAvg: number;
  avgEyeBlink: number;
  jawOpen: number;
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function roundTo(val: number, digits: number): number {
  if (!Number.isFinite(val)) return 0;
  const f = Math.pow(10, digits);
  return Math.round(val * f) / f;
}

function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = clamp((sorted.length - 1) * p, 0, sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const frac = idx - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

export function getBlendshapeLabelVi(name: string): string {
  return BLENDSHAPE_LABEL_VI[name] || name;
}

function normalizeBlendshapeMap(
  input: MicroExpressionFrameInput['blendshapes']
): { map: Record<string, number>; list: Array<{ name: string; score: number }> } {
  const map: Record<string, number> = {};
  const list: Array<{ name: string; score: number }> = [];

  if (!input) {
    return { map, list };
  }

  if (Array.isArray(input)) {
    for (let i = 0; i < input.length; i++) {
      const item = input[i] as { name?: string; categoryName?: string; score?: number };
      const key =
        typeof item?.name === 'string' && item.name
          ? item.name
          : typeof item?.categoryName === 'string' && item.categoryName
          ? item.categoryName
          : '';
      if (!key || typeof item?.score !== 'number' || !Number.isFinite(item.score)) continue;
      const sc = clamp(item.score, 0, 1);
      map[key] = sc;
      if (key !== '_neutral') {
        list.push({ name: key, score: roundTo(sc, 3) });
      }
    }
  } else if (typeof input === 'object') {
    for (const [key, rawScore] of Object.entries(input)) {
      if (!key || typeof rawScore !== 'number' || !Number.isFinite(rawScore)) continue;
      const sc = clamp(rawScore, 0, 1);
      map[key] = sc;
      if (key !== '_neutral') {
        list.push({ name: key, score: roundTo(sc, 3) });
      }
    }
  }

  list.sort((a, b) => b.score - a.score);
  return { map, list };
}

function extractChannels(map: Record<string, number>): EmaChannels {
  const g = (k: string): number => (typeof map[k] === 'number' && Number.isFinite(map[k]) ? map[k] : 0);

  const mouthSmileLeft = g('mouthSmileLeft');
  const mouthSmileRight = g('mouthSmileRight');
  const mouthSmileAvg =
    mouthSmileLeft > 0 || mouthSmileRight > 0
      ? (mouthSmileLeft + mouthSmileRight) / 2
      : g('mouthSmile');

  const cheekSquintAvg = (g('cheekSquintLeft') + g('cheekSquintRight')) / 2;

  const browDownLeft = g('browDownLeft');
  const browDownRight = g('browDownRight');
  const browDownAvg =
    browDownLeft > 0 || browDownRight > 0
      ? (browDownLeft + browDownRight) / 2
      : g('browDown');

  const mouthPressLeft = g('mouthPressLeft');
  const mouthPressRight = g('mouthPressRight');
  const mouthPressAvg =
    mouthPressLeft > 0 || mouthPressRight > 0
      ? (mouthPressLeft + mouthPressRight) / 2
      : g('mouthPress');

  const eyeSquintLeft = g('eyeSquintLeft');
  const eyeSquintRight = g('eyeSquintRight');
  const eyeSquintAvg =
    eyeSquintLeft > 0 || eyeSquintRight > 0
      ? (eyeSquintLeft + eyeSquintRight) / 2
      : g('eyeSquint');

  const mouthFrownLeft = g('mouthFrownLeft');
  const mouthFrownRight = g('mouthFrownRight');
  const mouthFrownAvg =
    mouthFrownLeft > 0 || mouthFrownRight > 0
      ? (mouthFrownLeft + mouthFrownRight) / 2
      : g('mouthFrown');

  const eyeBlinkLeft = g('eyeBlinkLeft');
  const eyeBlinkRight = g('eyeBlinkRight');
  const avgEyeBlink =
    eyeBlinkLeft > 0 || eyeBlinkRight > 0
      ? (eyeBlinkLeft + eyeBlinkRight) / 2
      : g('eyeBlink');

  const jawClench = Math.max(g('jawClench'), g('jawForward') * 0.9, g('mouthClose') * 0.85);

  return {
    mouthSmileAvg,
    cheekSquintAvg,
    browDownAvg,
    browInnerUp: g('browInnerUp'),
    browOuterUpLeft: g('browOuterUpLeft'),
    browOuterUpRight: g('browOuterUpRight'),
    mouthPressAvg,
    jawClench,
    eyeSquintAvg,
    mouthFrownAvg,
    avgEyeBlink,
    jawOpen: g('jawOpen'),
  };
}

function classifyExpressionFromChannels(
  ch: EmaChannels,
  yawDeg: number,
  pitchDeg: number,
  perclos60s: number,
  fatigueScore: number
): { label: FacialExpressionLabel; confidence: number } {
  // 1. FATIGUED_DROWSY
  if (
    perclos60s >= 0.18 ||
    fatigueScore >= 65 ||
    (ch.avgEyeBlink >= 0.42 && ch.mouthSmileAvg < 0.18)
  ) {
    const conf = clamp(
      Math.max(perclos60s * 2.4, fatigueScore / 100, ch.avgEyeBlink),
      0.55,
      0.99
    );
    return { label: 'FATIGUED_DROWSY', confidence: roundTo(conf, 3) };
  }

  // 2. SMILING_POSITIVE (Duchenne smile or strong smile)
  if ((ch.mouthSmileAvg >= 0.38 && ch.cheekSquintAvg >= 0.16) || ch.mouthSmileAvg >= 0.52) {
    const conf = clamp(ch.mouthSmileAvg * 0.78 + ch.cheekSquintAvg * 0.45, 0.55, 0.99);
    return { label: 'SMILING_POSITIVE', confidence: roundTo(conf, 3) };
  }

  // 3. TENSE_STRESSED
  const tensionAux = Math.max(ch.mouthPressAvg, ch.jawClench, ch.eyeSquintAvg);
  if (
    ch.browDownAvg >= 0.36 &&
    (ch.mouthPressAvg >= 0.28 || ch.jawClench >= 0.3 || ch.eyeSquintAvg >= 0.35)
  ) {
    const conf = clamp(ch.browDownAvg * 0.65 + tensionAux * 0.55, 0.52, 0.98);
    return { label: 'TENSE_STRESSED', confidence: roundTo(conf, 3) };
  }

  // 4. CONFUSED_PUZZLED
  const browAsym = Math.abs(ch.browOuterUpLeft - ch.browOuterUpRight);
  if (browAsym >= 0.22 || (ch.browDownAvg >= 0.28 && ch.browInnerUp >= 0.28)) {
    const conf = clamp(
      Math.max(browAsym * 1.45, (ch.browDownAvg + ch.browInnerUp) * 0.85),
      0.5,
      0.96
    );
    return { label: 'CONFUSED_PUZZLED', confidence: roundTo(conf, 3) };
  }

  // 5. LOW_SOMBER
  if (ch.browInnerUp >= 0.28 && ch.mouthFrownAvg >= 0.26 && ch.mouthSmileAvg < 0.18) {
    const conf = clamp((ch.browInnerUp + ch.mouthFrownAvg) * 0.9, 0.52, 0.96);
    return { label: 'LOW_SOMBER', confidence: roundTo(conf, 3) };
  }

  // 6. FOCUSED_CONCENTRATING
  if (
    ch.browDownAvg >= 0.16 &&
    ch.browDownAvg < 0.36 &&
    ch.eyeSquintAvg >= 0.18 &&
    ch.mouthSmileAvg < 0.2 &&
    Math.abs(yawDeg) < 18 &&
    Math.abs(pitchDeg) < 15
  ) {
    const conf = clamp(0.55 + ch.browDownAvg * 0.6 + ch.eyeSquintAvg * 0.45, 0.55, 0.92);
    return { label: 'FOCUSED_CONCENTRATING', confidence: roundTo(conf, 3) };
  }

  // 7. NEUTRAL_CALM
  const calmness = clamp(
    1 - Math.max(ch.browDownAvg, ch.mouthSmileAvg, ch.mouthFrownAvg, ch.browInnerUp) * 0.7,
    0.55,
    0.95
  );
  return { label: 'NEUTRAL_CALM', confidence: roundTo(calmness, 3) };
}

export function resolveFatigueLevel(fatigueScore: number): FatigueLevel {
  if (fatigueScore >= 85) return 'CRITICAL_REST';
  if (fatigueScore >= 65) return 'TIRED';
  if (fatigueScore >= 35) return 'MILD_STRAIN';
  return 'FRESH';
}

/**
 * Động cơ Nhắc Nhở 0-Token chống làm phiền (thuần hàm, dễ kiểm thử độc lập trên Node).
 * - Tắt sạch khi nudgesEnabled === false hoặc status !== 'ACTIVE' hoặc đang trong thời gian snooze.
 * - Tôn trọng cooldown 15 phút (900_000ms) cho EYE_STRAIN / DROWSY_PERCLOS / YAWN_CLUSTER / POSTURE,
 *   và 5 phút (300_000ms) cho MICROSLEEP.
 * - Văn phong tiếng Việt điềm tĩnh chuẩn J.A.R.V.I.S., 0% từ "bro".
 */
export function evaluateFatigueNudge(
  snapshot: Pick<
    MicroExpressionRamSnapshot,
    | 'status'
    | 'nudgesEnabled'
    | 'fatigueScore'
    | 'fatigueLevel'
    | 'perclos60s'
    | 'dryEyeStrain'
    | 'microsleepCount'
    | 'yawnsLast10Min'
    | 'postureStatus'
  >,
  options: EvaluateFatigueNudgeOptions = {}
): FatigueNudgeEvent | null {
  if (!snapshot.nudgesEnabled || snapshot.status !== 'ACTIVE') {
    return null;
  }

  const nowMs = typeof options.nowMs === 'number' ? options.nowMs : Date.now();
  if (typeof options.snoozedUntilMs === 'number' && nowMs < options.snoozedUntilMs) {
    return null;
  }

  const lastByCat = options.lastNudgeByCategory || {};
  const standardCooldown =
    typeof options.nudgeCooldownMs === 'number'
      ? options.nudgeCooldownMs
      : MICRO_EXPRESSION_POLICY.nudgeCooldownMs;
  const microsleepCooldown =
    typeof options.microsleepCooldownMs === 'number'
      ? options.microsleepCooldownMs
      : MICRO_EXPRESSION_POLICY.microsleepCooldownMs;

  const canFire = (category: FatigueNudgeCategory): boolean => {
    const lastTs = lastByCat[category];
    if (typeof lastTs !== 'number') return true;
    const cd = category === 'MICROSLEEP' ? microsleepCooldown : standardCooldown;
    return nowMs - lastTs >= cd;
  };

  // 1. MICROSLEEP (Highest urgency — 5 min cooldown)
  if (
    (options.microsleepTriggeredNow ||
      (snapshot.microsleepCount > 0 && snapshot.fatigueLevel === 'CRITICAL_REST')) &&
    canFire('MICROSLEEP')
  ) {
    const msg = options.headNodding
      ? 'Phát hiện dấu hiệu ngủ gục ngắn. Bạn nên dừng màn hình ngay và nghỉ ngơi ít phút để phục hồi sự tỉnh táo.'
      : 'Phát hiện mắt khép kéo dài như chợp mắt ngắn. Bạn nên tạm rời màn hình và nghỉ ngơi vài phút để hồi sức.';
    return {
      id: `nudge-microsleep-${nowMs}`,
      category: 'MICROSLEEP',
      severity: 'CRITICAL',
      message: msg,
      createdAt: nowMs,
    };
  }

  // 2. DROWSY_PERCLOS (15 min cooldown)
  if ((snapshot.perclos60s >= 0.2 || snapshot.fatigueScore >= 65) && canFire('DROWSY_PERCLOS')) {
    return {
      id: `nudge-perclos-${nowMs}`,
      category: 'DROWSY_PERCLOS',
      severity: snapshot.fatigueLevel === 'CRITICAL_REST' ? 'CRITICAL' : 'WARN',
      message:
        'Mắt bạn đang khép nhiều hơn mức bình thường. Hãy tạm nghỉ 5 phút và nhìn ra không gian thoáng để mắt dịu lại.',
      createdAt: nowMs,
    };
  }

  // 3. YAWN_CLUSTER (15 min cooldown)
  if (snapshot.yawnsLast10Min >= 3 && canFire('YAWN_CLUSTER')) {
    return {
      id: `nudge-yawn-${nowMs}`,
      category: 'YAWN_CLUSTER',
      severity: 'WARN',
      message:
        'Bạn đã ngáp liên tiếp vài lần trong 10 phút gần đây. Đứng dậy hít thở sâu hoặc uống một ngụm nước sẽ giúp tỉnh táo hơn.',
      createdAt: nowMs,
    };
  }

  // 4. EYE_STRAIN (20-20-20 rule — 15 min cooldown)
  if (snapshot.dryEyeStrain && canFire('EYE_STRAIN')) {
    return {
      id: `nudge-eyestrain-${nowMs}`,
      category: 'EYE_STRAIN',
      severity: 'INFO',
      message:
        'Nhịp chớp mắt đang khá thấp do tập trung lâu. Áp dụng quy tắc 20-20-20: nhìn xa 6 mét trong 20 giây để giảm khô mắt.',
      createdAt: nowMs,
    };
  }

  // 5. POSTURE (15 min cooldown)
  if (snapshot.postureStatus !== 'GOOD' && canFire('POSTURE')) {
    const msg =
      snapshot.postureStatus === 'TOO_CLOSE'
        ? 'Khoảng cách tới màn hình đang hơi gần. Ngồi lùi lại khoảng một cánh tay sẽ giúp mắt đỡ điều tiết quá mức.'
        : 'Tư thế cổ đang nghiêng hoặc cúi khá lâu. Hãy điều chỉnh lưng thẳng và thả lỏng vai để tránh mỏi gáy.';
    return {
      id: `nudge-posture-${nowMs}`,
      category: 'POSTURE',
      severity: 'INFO',
      message: msg,
      createdAt: nowMs,
    };
  }

  return null;
}

export function isPrivacyShieldBlockingSignal(signal: PrivacyShieldSignalInput | null | undefined): boolean {
  if (!signal) return false;
  if (typeof signal === 'string') {
    return PRIVACY_LOCKED_STATUS_SET.has(signal.trim().toUpperCase());
  }
  if (signal.shieldActive) return true;
  if (signal.status && PRIVACY_LOCKED_STATUS_SET.has(String(signal.status).toUpperCase())) {
    return true;
  }
  if (signal.shieldReason && PRIVACY_LOCKED_STATUS_SET.has(String(signal.shieldReason).toUpperCase())) {
    return true;
  }
  return false;
}

export interface MicroExpressionEngine {
  processFrame: (frame: MicroExpressionFrameInput) => MicroExpressionRamSnapshot;
  processFaceMeshSnapshot: (
    snapshot: FaceMeshRamSnapshot | null,
    nowMs?: number
  ) => MicroExpressionRamSnapshot;
  getSnapshot: () => MicroExpressionRamSnapshot;
  recalibrateBaseline: () => MicroExpressionRamSnapshot;
  setNudgesEnabled: (enabled: boolean) => MicroExpressionRamSnapshot;
  dismissActiveNudge: (snoozeMinutes?: number) => MicroExpressionRamSnapshot;
  suspendForPrivacyShield: (reason?: string) => MicroExpressionRamSnapshot;
  resumeFromPrivacyShield: () => MicroExpressionRamSnapshot;
  setShutterPaused: () => MicroExpressionRamSnapshot;
  wipeMicroExpressionRam: (
    reason?: string,
    targetStatus?: MicroExpressionEngineStatus
  ) => MicroExpressionRamSnapshot;
  handlePrivacyShieldState: (signal: PrivacyShieldSignalInput) => MicroExpressionRamSnapshot;
}

/**
 * Bộ xử lý thuần toán học / state-machine 100% RAM-only cho Ngày 52 (kiểm thử độc lập trên Node.js).
 */
export function createMicroExpressionEngine(
  options: MicroExpressionEngineOptions = {}
): MicroExpressionEngine {
  const calibrationFramesTarget = Math.round(
    clamp(
      options.calibrationFrames ?? MICRO_EXPRESSION_POLICY.calibrationFramesDefault,
      5,
      60
    )
  );
  const emaAlpha = clamp(options.emaAlpha ?? MICRO_EXPRESSION_POLICY.emaAlpha, 0.05, 0.95);
  const hysteresisDwellMs = Math.max(
    100,
    options.hysteresisDwellMs ?? MICRO_EXPRESSION_POLICY.hysteresisDwellMs
  );
  const hysteresisMinFrames = Math.max(
    2,
    options.hysteresisMinFrames ?? MICRO_EXPRESSION_POLICY.hysteresisMinFrames
  );
  const microFlashMinMs = options.microFlashMinMs ?? MICRO_EXPRESSION_POLICY.microFlashMinMs;
  const microFlashMaxMs = options.microFlashMaxMs ?? MICRO_EXPRESSION_POLICY.microFlashMaxMs;
  const microFlashTtlMs = options.microFlashTtlMs ?? MICRO_EXPRESSION_POLICY.microFlashTtlMs;
  const nudgeCooldownMs = options.nudgeCooldownMs ?? MICRO_EXPRESSION_POLICY.nudgeCooldownMs;
  const microsleepCooldownMs =
    options.microsleepCooldownMs ?? MICRO_EXPRESSION_POLICY.microsleepCooldownMs;
  const nowFn = options.now ?? (() => Date.now());

  // Persistent preference on RAM (preserved across soft recalibrate / shutter pause)
  let nudgesEnabled = options.nudgesEnabled !== false;

  // Engine internal RAM buffers (explicitly zero-wiped on shutter / kill / privacy shield)
  let status: MicroExpressionEngineStatus = 'IDLE';
  let privacyShieldSuspended = false;

  let calibrationEarSamples: number[] = [];
  let calibrationScaleSamples: number[] = [];
  let earBaseline = 0.28;
  let earClosedThreshold = Math.max(
    MICRO_EXPRESSION_POLICY.earClosedFloor,
    roundTo(earBaseline * MICRO_EXPRESSION_POLICY.earClosedRatio, 4)
  );
  let baselineFaceScale = 0.22;
  let isCalibrated = false;

  let ema: EmaChannels | null = null;
  let lastFrameTimestampMs: number | null = null;
  let trackedActiveMs = 0;

  // Blink, PERCLOS & Microsleep state
  let eyeState: 'OPEN' | 'CLOSED' = 'OPEN';
  let eyeClosedStartMs: number | null = null;
  let currentClosureCountedMicrosleep = false;
  let blinkTimestamps: number[] = [];
  let perclosSamples: PerclosWindowSample[] = [];
  let microsleepCount = 0;
  let lastMicrosleepAtMs: number | null = null;
  let lastMicrosleepHeadNod = false;

  // Yawn detector state
  let yawnStartMs: number | null = null;
  let yawnEpisodeCounted = false;
  let yawnCooldownUntilMs = 0;
  let yawnTimestamps: number[] = [];

  // Posture ergonomics state
  let postureStatus: PostureStatus = 'GOOD';
  let tooCloseSinceMs: number | null = null;
  let slouchSinceMs: number | null = null;
  let goodPostureSinceMs: number | null = null;

  // Expression Hysteresis & Micro-Expression Flash state
  let stableExpression: FacialExpressionLabel = 'NEUTRAL_CALM';
  let instantExpression: FacialExpressionLabel = 'NEUTRAL_CALM';
  let expressionConfidence = 0;

  let candidateLabel: FacialExpressionLabel = 'NEUTRAL_CALM';
  let candidateStartMs: number | null = null;
  let candidateFrames = 0;

  let flashTrackLabel: FacialExpressionLabel | null = null;
  let flashTrackStartMs: number | null = null;
  let flashTrackLastMs: number | null = null;
  let flashTrackFrames = 0;
  let flashTrackPeak = 0;
  let lastMicroFlash: MicroExpressionFlash | null = null;

  // Nudge state
  let lastNudgeByCategory: Partial<Record<FatigueNudgeCategory, number>> = {};
  let snoozedUntilMs = 0;
  let activeNudge: FatigueNudgeEvent | null = null;

  // Snapshot cache
  let latestSnapshot: MicroExpressionRamSnapshot = buildIdleSnapshot(nowFn());

  function buildIdleSnapshot(ts: number, nextStatus: MicroExpressionEngineStatus = 'IDLE'): MicroExpressionRamSnapshot {
    return {
      status: nextStatus,
      stableExpression: 'NEUTRAL_CALM',
      instantExpression: 'NEUTRAL_CALM',
      expressionConfidence: 0,
      lastMicroFlash: null,
      fatigueScore: 0,
      fatigueLevel: 'FRESH',
      stressScore: 0,
      earCurrent: 0,
      earBaseline: roundTo(earBaseline, 3),
      earClosedThreshold: roundTo(earClosedThreshold, 3),
      perclos60s: 0,
      blinkRateBpm: 0,
      dryEyeStrain: false,
      microsleepCount: 0,
      yawnsLast10Min: 0,
      postureStatus: 'GOOD',
      topBlendshapes: [],
      nudgesEnabled,
      activeNudge: null,
      trackedDurationSec: 0,
      bytesSentToCloud: 0,
      bytesPersistedToDisk: 0,
      updatedAt: ts,
    };
  }

  function clearVolatileTrackingState(): void {
    calibrationEarSamples.fill(0);
    calibrationEarSamples.length = 0;
    calibrationScaleSamples.fill(0);
    calibrationScaleSamples.length = 0;
    isCalibrated = false;
    earBaseline = 0.28;
    earClosedThreshold = Math.max(
      MICRO_EXPRESSION_POLICY.earClosedFloor,
      roundTo(earBaseline * MICRO_EXPRESSION_POLICY.earClosedRatio, 4)
    );
    baselineFaceScale = 0.22;

    ema = null;
    lastFrameTimestampMs = null;
    trackedActiveMs = 0;

    eyeState = 'OPEN';
    eyeClosedStartMs = null;
    currentClosureCountedMicrosleep = false;
    blinkTimestamps.fill(0);
    blinkTimestamps.length = 0;
    perclosSamples.length = 0;
    microsleepCount = 0;
    lastMicrosleepAtMs = null;
    lastMicrosleepHeadNod = false;

    yawnStartMs = null;
    yawnEpisodeCounted = false;
    yawnCooldownUntilMs = 0;
    yawnTimestamps.fill(0);
    yawnTimestamps.length = 0;

    postureStatus = 'GOOD';
    tooCloseSinceMs = null;
    slouchSinceMs = null;
    goodPostureSinceMs = null;

    stableExpression = 'NEUTRAL_CALM';
    instantExpression = 'NEUTRAL_CALM';
    expressionConfidence = 0;
    candidateLabel = 'NEUTRAL_CALM';
    candidateStartMs = null;
    candidateFrames = 0;

    flashTrackLabel = null;
    flashTrackStartMs = null;
    flashTrackLastMs = null;
    flashTrackFrames = 0;
    flashTrackPeak = 0;
    lastMicroFlash = null;

    activeNudge = null;
    lastNudgeByCategory = {};
    snoozedUntilMs = 0;
  }

  function cloneSnapshot(snap: MicroExpressionRamSnapshot): MicroExpressionRamSnapshot {
    return {
      ...snap,
      lastMicroFlash: snap.lastMicroFlash ? { ...snap.lastMicroFlash } : null,
      topBlendshapes: snap.topBlendshapes.map((item) => ({ ...item })),
      activeNudge: snap.activeNudge ? { ...snap.activeNudge } : null,
      bytesSentToCloud: 0,
      bytesPersistedToDisk: 0,
    };
  }

  function wipeMicroExpressionRam(
    _reason: string = 'manual_wipe',
    targetStatus: MicroExpressionEngineStatus = 'IDLE'
  ): MicroExpressionRamSnapshot {
    clearVolatileTrackingState();
    status = targetStatus;
    if (targetStatus === 'IDLE' || targetStatus === 'PAUSED_SHUTTER') {
      privacyShieldSuspended = false;
    }
    latestSnapshot = buildIdleSnapshot(nowFn(), status);
    return cloneSnapshot(latestSnapshot);
  }

  function suspendForPrivacyShield(_reason: string = 'privacy_shield_locked'): MicroExpressionRamSnapshot {
    privacyShieldSuspended = true;
    clearVolatileTrackingState();
    status = 'PAUSED_PRIVACY_SHIELD';
    latestSnapshot = buildIdleSnapshot(nowFn(), 'PAUSED_PRIVACY_SHIELD');
    return cloneSnapshot(latestSnapshot);
  }

  function resumeFromPrivacyShield(): MicroExpressionRamSnapshot {
    if (!privacyShieldSuspended) {
      return cloneSnapshot(latestSnapshot);
    }
    privacyShieldSuspended = false;
    status = 'IDLE';
    latestSnapshot = buildIdleSnapshot(nowFn(), 'IDLE');
    return cloneSnapshot(latestSnapshot);
  }

  function setShutterPaused(): MicroExpressionRamSnapshot {
    clearVolatileTrackingState();
    status = 'PAUSED_SHUTTER';
    latestSnapshot = buildIdleSnapshot(nowFn(), 'PAUSED_SHUTTER');
    return cloneSnapshot(latestSnapshot);
  }

  function handlePrivacyShieldState(signal: PrivacyShieldSignalInput): MicroExpressionRamSnapshot {
    if (isPrivacyShieldBlockingSignal(signal)) {
      const reason =
        typeof signal === 'string'
          ? signal
          : signal.shieldReason || signal.status || 'privacy_shield';
      return suspendForPrivacyShield(reason);
    }
    return resumeFromPrivacyShield();
  }

  function recalibrateBaseline(): MicroExpressionRamSnapshot {
    calibrationEarSamples.length = 0;
    calibrationScaleSamples.length = 0;
    isCalibrated = false;
    postureStatus = 'GOOD';
    tooCloseSinceMs = null;
    slouchSinceMs = null;
    goodPostureSinceMs = null;
    if (status === 'ACTIVE') {
      status = 'CALIBRATING';
    }
    latestSnapshot = {
      ...latestSnapshot,
      status,
      postureStatus: 'GOOD',
      updatedAt: nowFn(),
    };
    return cloneSnapshot(latestSnapshot);
  }

  function setNudgesEnabled(enabled: boolean): MicroExpressionRamSnapshot {
    nudgesEnabled = Boolean(enabled);
    if (!nudgesEnabled) {
      activeNudge = null;
    }
    latestSnapshot = {
      ...latestSnapshot,
      nudgesEnabled,
      activeNudge: nudgesEnabled ? activeNudge : null,
      updatedAt: nowFn(),
    };
    return cloneSnapshot(latestSnapshot);
  }

  function dismissActiveNudge(snoozeMinutes: number = 20): MicroExpressionRamSnapshot {
    const now = nowFn();
    activeNudge = null;
    if (typeof snoozeMinutes === 'number' && Number.isFinite(snoozeMinutes) && snoozeMinutes > 0) {
      snoozedUntilMs = Math.max(snoozedUntilMs, now + snoozeMinutes * 60_000);
    }
    latestSnapshot = {
      ...latestSnapshot,
      activeNudge: null,
      updatedAt: now,
    };
    return cloneSnapshot(latestSnapshot);
  }

  function updateEma(raw: EmaChannels): EmaChannels {
    if (!ema) {
      ema = { ...raw };
      return ema;
    }
    const a = emaAlpha;
    const inv = 1 - a;
    ema = {
      mouthSmileAvg: a * raw.mouthSmileAvg + inv * ema.mouthSmileAvg,
      cheekSquintAvg: a * raw.cheekSquintAvg + inv * ema.cheekSquintAvg,
      browDownAvg: a * raw.browDownAvg + inv * ema.browDownAvg,
      browInnerUp: a * raw.browInnerUp + inv * ema.browInnerUp,
      browOuterUpLeft: a * raw.browOuterUpLeft + inv * ema.browOuterUpLeft,
      browOuterUpRight: a * raw.browOuterUpRight + inv * ema.browOuterUpRight,
      mouthPressAvg: a * raw.mouthPressAvg + inv * ema.mouthPressAvg,
      jawClench: a * raw.jawClench + inv * ema.jawClench,
      eyeSquintAvg: a * raw.eyeSquintAvg + inv * ema.eyeSquintAvg,
      mouthFrownAvg: a * raw.mouthFrownAvg + inv * ema.mouthFrownAvg,
      avgEyeBlink: a * raw.avgEyeBlink + inv * ema.avgEyeBlink,
      jawOpen: a * raw.jawOpen + inv * ema.jawOpen,
    };
    return ema;
  }

  function computePerclos60s(nowMs: number): number {
    const windowStart = nowMs - MICRO_EXPRESSION_POLICY.perclosWindowMs;
    while (perclosSamples.length > 0 && perclosSamples[0].endMs <= windowStart) {
      perclosSamples.shift();
    }
    let totalMs = 0;
    let closedMs = 0;
    for (let i = 0; i < perclosSamples.length; i++) {
      const s = perclosSamples[i];
      const effStart = Math.max(s.startMs, windowStart);
      const effDt = Math.max(0, s.endMs - effStart);
      totalMs += effDt;
      if (s.closed) {
        closedMs += effDt;
      }
    }
    if (totalMs <= 0) return 0;
    return roundTo(clamp(closedMs / totalMs, 0, 1), 3);
  }

  function finalizeMicroFlashIfEligible(nowMs: number): void {
    if (
      flashTrackLabel &&
      flashTrackStartMs !== null &&
      flashTrackLastMs !== null &&
      flashTrackFrames >= 2 &&
      flashTrackPeak >= MICRO_EXPRESSION_POLICY.microFlashPeakMin &&
      flashTrackLabel !== stableExpression
    ) {
      const spanA = flashTrackLastMs - flashTrackStartMs;
      const spanB = nowMs - flashTrackStartMs;
      const durationMs =
        spanA >= microFlashMinMs && spanA <= microFlashMaxMs
          ? spanA
          : spanB >= microFlashMinMs && spanB <= microFlashMaxMs
          ? spanB
          : spanA;

      if (durationMs >= microFlashMinMs && durationMs <= microFlashMaxMs) {
        lastMicroFlash = {
          label: flashTrackLabel,
          peakScore: roundTo(flashTrackPeak, 3),
          detectedAt: nowMs,
        };
      }
    }
    flashTrackLabel = null;
    flashTrackStartMs = null;
    flashTrackLastMs = null;
    flashTrackFrames = 0;
    flashTrackPeak = 0;
  }

  function processFrame(frame: MicroExpressionFrameInput): MicroExpressionRamSnapshot {
    const nowMs =
      typeof frame.timestampMs === 'number' && Number.isFinite(frame.timestampMs)
        ? frame.timestampMs
        : nowFn();

    // Hard privacy lock: reject all frames & nudges while suspended by Privacy Shield or Shutter
    if (privacyShieldSuspended || status === 'PAUSED_PRIVACY_SHIELD') {
      latestSnapshot = buildIdleSnapshot(nowMs, 'PAUSED_PRIVACY_SHIELD');
      return cloneSnapshot(latestSnapshot);
    }
    if (status === 'PAUSED_SHUTTER') {
      latestSnapshot = buildIdleSnapshot(nowMs, 'PAUSED_SHUTTER');
      return cloneSnapshot(latestSnapshot);
    }

    if (frame.faceDetected === false) {
      status = 'NO_FACE';
      lastFrameTimestampMs = null;
      eyeState = 'OPEN';
      eyeClosedStartMs = null;
      currentClosureCountedMicrosleep = false;
      yawnStartMs = null;
      yawnEpisodeCounted = false;
      finalizeMicroFlashIfEligible(nowMs);

      latestSnapshot = {
        ...latestSnapshot,
        status: 'NO_FACE',
        instantExpression: 'NEUTRAL_CALM',
        activeNudge: null,
        updatedAt: nowMs,
      };
      return cloneSnapshot(latestSnapshot);
    }

    // Expire transient micro-expression flash after TTL (8s)
    if (lastMicroFlash && nowMs - lastMicroFlash.detectedAt > microFlashTtlMs) {
      lastMicroFlash = null;
    }

    // Parse head pose
    const pose = frame.headPose;
    const yawDeg =
      typeof pose?.yawDeg === 'number'
        ? pose.yawDeg
        : typeof pose?.yaw === 'number'
        ? pose.yaw
        : 0;
    const pitchDeg =
      typeof pose?.pitchDeg === 'number'
        ? pose.pitchDeg
        : typeof pose?.pitch === 'number'
        ? pose.pitch
        : 0;
    const rollDeg =
      typeof pose?.rollDeg === 'number'
        ? pose.rollDeg
        : typeof pose?.roll === 'number'
        ? pose.roll
        : 0;

    // Parse blendshapes & raw channels
    const { map: bsMap, list: bsList } = normalizeBlendshapeMap(frame.blendshapes);
    const rawChannels = extractChannels(bsMap);
    const smoothed = updateEma(rawChannels);

    // Parse EAR
    let earCurrent = 0;
    if (typeof frame.earAvg === 'number' && Number.isFinite(frame.earAvg)) {
      earCurrent = clamp(frame.earAvg, 0, 1.5);
    } else if (
      typeof frame.earLeft === 'number' &&
      typeof frame.earRight === 'number' &&
      Number.isFinite(frame.earLeft) &&
      Number.isFinite(frame.earRight)
    ) {
      earCurrent = clamp((frame.earLeft + frame.earRight) / 2, 0, 1.5);
    } else {
      // Derive conservative fallback EAR from eyeBlink blendshapes when geometric EAR not provided
      earCurrent = roundTo(clamp(earBaseline * (1 - rawChannels.avgEyeBlink * 0.72), 0.08, 0.38), 3);
    }

    const marCurrent =
      typeof frame.mar === 'number' && Number.isFinite(frame.mar) ? clamp(frame.mar, 0, 2) : 0;
    const faceScale =
      typeof frame.faceScale === 'number' && Number.isFinite(frame.faceScale) && frame.faceScale > 0
        ? frame.faceScale
        : baselineFaceScale;

    // Adaptive personal EAR & posture baseline calibration (first 25-30 open-eye frames)
    if (!isCalibrated) {
      status = 'CALIBRATING';
      if (earCurrent > 0.05 && rawChannels.avgEyeBlink <= 0.45) {
        calibrationEarSamples.push(earCurrent);
      }
      if (typeof frame.faceScale === 'number' && frame.faceScale > 0.02) {
        calibrationScaleSamples.push(frame.faceScale);
      }

      if (calibrationEarSamples.length >= calibrationFramesTarget) {
        const p80Ear = percentile(calibrationEarSamples, 0.8);
        earBaseline = roundTo(
          clamp(p80Ear, MICRO_EXPRESSION_POLICY.earBaselineMin, MICRO_EXPRESSION_POLICY.earBaselineMax),
          4
        );
        earClosedThreshold = roundTo(
          Math.max(
            MICRO_EXPRESSION_POLICY.earClosedFloor,
            earBaseline * MICRO_EXPRESSION_POLICY.earClosedRatio
          ),
          4
        );
        if (calibrationScaleSamples.length >= 5) {
          baselineFaceScale = roundTo(percentile(calibrationScaleSamples, 0.5), 4);
        }
        isCalibrated = true;
        status = 'ACTIVE';
      } else if (calibrationEarSamples.length > 0) {
        const provisional = percentile(calibrationEarSamples, 0.8);
        earBaseline = roundTo(
          clamp(
            provisional,
            MICRO_EXPRESSION_POLICY.earBaselineMin,
            MICRO_EXPRESSION_POLICY.earBaselineMax
          ),
          4
        );
        earClosedThreshold = roundTo(
          Math.max(
            MICRO_EXPRESSION_POLICY.earClosedFloor,
            earBaseline * MICRO_EXPRESSION_POLICY.earClosedRatio
          ),
          4
        );
      }
    } else {
      status = 'ACTIVE';
    }

    // Compute per-frame delta time (capped at 2000ms to guard against clock jumps)
    const dtMs =
      lastFrameTimestampMs !== null && nowMs > lastFrameTimestampMs
        ? Math.min(2000, nowMs - lastFrameTimestampMs)
        : 0;
    lastFrameTimestampMs = nowMs;

    // Eye closure state
    const isEyeClosed =
      earCurrent <= earClosedThreshold ||
      rawChannels.avgEyeBlink >= MICRO_EXPRESSION_POLICY.eyeBlinkClosedThreshold;

    let microsleepTriggeredNow = false;

    if (isCalibrated) {
      if (dtMs > 0) {
        trackedActiveMs += dtMs;
        perclosSamples.push({
          startMs: nowMs - dtMs,
          endMs: nowMs,
          dtMs,
          closed: isEyeClosed,
        });
      }

      // Blink & Microsleep State Machine (OPEN <-> CLOSED)
      if (isEyeClosed) {
        if (eyeState === 'OPEN') {
          eyeState = 'CLOSED';
          eyeClosedStartMs = nowMs;
          currentClosureCountedMicrosleep = false;
        } else if (eyeClosedStartMs !== null) {
          const closedDuration = nowMs - eyeClosedStartMs;
          if (
            closedDuration >= MICRO_EXPRESSION_POLICY.microsleepMinMs &&
            !currentClosureCountedMicrosleep
          ) {
            currentClosureCountedMicrosleep = true;
            microsleepCount += 1;
            lastMicrosleepAtMs = nowMs;
            lastMicrosleepHeadNod = pitchDeg < -12;
            microsleepTriggeredNow = true;
          }
        }
      } else {
        if (eyeState === 'CLOSED' && eyeClosedStartMs !== null) {
          const closedDuration = nowMs - eyeClosedStartMs;
          if (
            closedDuration >= MICRO_EXPRESSION_POLICY.blinkMinMs &&
            closedDuration <= MICRO_EXPRESSION_POLICY.blinkMaxMs
          ) {
            blinkTimestamps.push(nowMs);
          }
        }
        eyeState = 'OPEN';
        eyeClosedStartMs = null;
        currentClosureCountedMicrosleep = false;
      }

      // Prune 60s blink window
      const blinkCutoff = nowMs - MICRO_EXPRESSION_POLICY.perclosWindowMs;
      while (blinkTimestamps.length > 0 && blinkTimestamps[0] < blinkCutoff) {
        blinkTimestamps.shift();
      }

      // Yawn Detector (Ngáp vs Cười — rejects laughing with mouthSmileAvg >= 0.25)
      const isYawnPose =
        (rawChannels.jawOpen >= MICRO_EXPRESSION_POLICY.yawnJawThreshold ||
          marCurrent >= MICRO_EXPRESSION_POLICY.yawnMarThreshold) &&
        rawChannels.mouthSmileAvg < MICRO_EXPRESSION_POLICY.yawnSmileRejectThreshold;

      if (isYawnPose) {
        if (nowMs >= yawnCooldownUntilMs) {
          if (yawnStartMs === null) {
            yawnStartMs = nowMs;
            yawnEpisodeCounted = false;
          } else if (!yawnEpisodeCounted) {
            const yawnDur = nowMs - yawnStartMs;
            if (
              yawnDur >= MICRO_EXPRESSION_POLICY.yawnMinMs &&
              yawnDur <= MICRO_EXPRESSION_POLICY.yawnMaxMs
            ) {
              yawnEpisodeCounted = true;
              yawnTimestamps.push(nowMs);
              yawnCooldownUntilMs = nowMs + MICRO_EXPRESSION_POLICY.yawnCooldownMs;
            }
          }
        }
      } else {
        if (yawnEpisodeCounted) {
          // Ensure full 5s refractory cooldown from mouth closing as well
          yawnCooldownUntilMs = Math.max(
            yawnCooldownUntilMs,
            nowMs + MICRO_EXPRESSION_POLICY.yawnCooldownMs
          );
        }
        yawnStartMs = null;
        yawnEpisodeCounted = false;
      }

      // Prune 10-minute yawn window
      const yawnCutoff = nowMs - MICRO_EXPRESSION_POLICY.yawnWindowMs;
      while (yawnTimestamps.length > 0 && yawnTimestamps[0] < yawnCutoff) {
        yawnTimestamps.shift();
      }

      // Posture & Distance Ergonomics (RAM-only)
      const isTooCloseNow =
        (baselineFaceScale > 0 &&
          faceScale > baselineFaceScale * MICRO_EXPRESSION_POLICY.postureTooCloseRatio) ||
        faceScale > MICRO_EXPRESSION_POLICY.postureTooCloseAbs;
      const isSlouchNow =
        Math.abs(rollDeg) > MICRO_EXPRESSION_POLICY.postureRollDegLimit ||
        pitchDeg < MICRO_EXPRESSION_POLICY.posturePitchDegLimit;

      if (isTooCloseNow) {
        goodPostureSinceMs = null;
        if (tooCloseSinceMs === null) tooCloseSinceMs = nowMs;
        if (nowMs - tooCloseSinceMs >= MICRO_EXPRESSION_POLICY.postureTooCloseDwellMs) {
          postureStatus = 'TOO_CLOSE';
        }
      } else {
        tooCloseSinceMs = null;
      }

      if (isSlouchNow) {
        goodPostureSinceMs = null;
        if (slouchSinceMs === null) slouchSinceMs = nowMs;
        if (nowMs - slouchSinceMs >= MICRO_EXPRESSION_POLICY.postureSlouchDwellMs) {
          postureStatus = 'POSTURE_SLOUCH';
        }
      } else {
        slouchSinceMs = null;
      }

      if (!isTooCloseNow && !isSlouchNow) {
        if (postureStatus !== 'GOOD') {
          if (goodPostureSinceMs === null) goodPostureSinceMs = nowMs;
          if (nowMs - goodPostureSinceMs >= MICRO_EXPRESSION_POLICY.postureRecoverDwellMs) {
            postureStatus = 'GOOD';
            goodPostureSinceMs = null;
          }
        }
      }
    }

    // Derived eye/fatigue metrics
    const trackedDurationSec = roundTo(trackedActiveMs / 1000, 1);
    const perclos60s = isCalibrated ? computePerclos60s(nowMs) : 0;

    let blinkRateBpm = 0;
    if (isCalibrated) {
      if (trackedDurationSec >= MICRO_EXPRESSION_POLICY.blinkExtrapolationMinSec) {
        const effWindowMs = Math.min(MICRO_EXPRESSION_POLICY.perclosWindowMs, trackedActiveMs);
        blinkRateBpm = roundTo((blinkTimestamps.length * 60_000) / Math.max(1, effWindowMs), 1);
      } else {
        blinkRateBpm = blinkTimestamps.length;
      }
    }

    const dryEyeStrain =
      isCalibrated &&
      trackedDurationSec >= MICRO_EXPRESSION_POLICY.dryEyeMinDurationSec &&
      blinkRateBpm < MICRO_EXPRESSION_POLICY.dryEyeMaxBpm;

    const yawnsLast10Min = yawnTimestamps.length;

    // Fatigue Score (0..100)
    let fatigueScore = 0;
    if (isCalibrated) {
      // PERCLOS up to 45 pts (reaches ~45 at perclos >= 0.30, and >= 35 around 0.22+)
      const perclosPts = clamp((perclos60s / 0.26) * 45, 0, 45);
      // Yawns: +10 each, max 25 pts
      const yawnPts = Math.min(25, yawnsLast10Min * 10);
      // Dry eye / abnormal blink (+12 pts)
      const blinkPts = dryEyeStrain || (trackedDurationSec >= 30 && blinkRateBpm > 32) ? 12 : 0;
      // Posture (+8 pts)
      const posturePts = postureStatus !== 'GOOD' ? 8 : 0;
      // Microsleep (+35 pts instant + critical boost)
      const hasRecentMicrosleep =
        microsleepCount > 0 &&
        (lastMicrosleepAtMs === null || nowMs - lastMicrosleepAtMs <= 300_000);
      const microsleepPts = microsleepCount > 0 ? 35 : 0;

      // Also gently scale PERCLOS into TIRED band when perclos60s >= 0.22 (standard drowsiness mark)
      const drowsinessFloor = perclos60s >= 0.22 ? 66 : 0;
      let rawFatigue = Math.max(
        drowsinessFloor,
        perclosPts + yawnPts + blinkPts + posturePts + microsleepPts
      );
      if (hasRecentMicrosleep) {
        rawFatigue = Math.max(rawFatigue, lastMicrosleepHeadNod ? 95 : 86);
      }
      fatigueScore = Math.round(clamp(rawFatigue, 0, 100));
    }

    const fatigueLevel = resolveFatigueLevel(fatigueScore);

    // Raw & Smoothed Expression Classification
    const rawClassified = classifyExpressionFromChannels(
      rawChannels,
      yawDeg,
      pitchDeg,
      perclos60s,
      fatigueScore
    );
    const smoothedClassified = classifyExpressionFromChannels(
      smoothed,
      yawDeg,
      pitchDeg,
      perclos60s,
      fatigueScore
    );

    instantExpression = smoothedClassified.label;
    expressionConfidence = smoothedClassified.confidence;

    // Micro-Expression Flash tracker (180ms..500ms, peak >= 0.50, >= 2 frames)
    if (
      MICRO_FLASH_ELIGIBLE_LABELS.has(rawClassified.label) &&
      rawClassified.confidence >= MICRO_EXPRESSION_POLICY.microFlashPeakMin &&
      rawClassified.label !== stableExpression
    ) {
      if (flashTrackLabel === rawClassified.label) {
        flashTrackLastMs = nowMs;
        flashTrackFrames += 1;
        if (rawClassified.confidence > flashTrackPeak) {
          flashTrackPeak = rawClassified.confidence;
        }
      } else {
        finalizeMicroFlashIfEligible(nowMs);
        flashTrackLabel = rawClassified.label;
        flashTrackStartMs = nowMs;
        flashTrackLastMs = nowMs;
        flashTrackFrames = 1;
        flashTrackPeak = rawClassified.confidence;
      }
    } else if (flashTrackLabel !== null) {
      finalizeMicroFlashIfEligible(nowMs);
    }

    // Hysteresis Dwell-Time for stableExpression (>= 450ms AND >= 3 consecutive frames)
    if (smoothedClassified.label === stableExpression) {
      candidateLabel = stableExpression;
      candidateStartMs = nowMs;
      candidateFrames = 1;
    } else {
      if (candidateLabel === smoothedClassified.label) {
        candidateFrames += 1;
        const dwellMs = candidateStartMs !== null ? nowMs - candidateStartMs : 0;
        if (dwellMs >= hysteresisDwellMs && candidateFrames >= hysteresisMinFrames) {
          stableExpression = smoothedClassified.label;
          // Promoted to stable expression -> clear pending flash for this same label
          if (flashTrackLabel === stableExpression) {
            flashTrackLabel = null;
            flashTrackStartMs = null;
            flashTrackLastMs = null;
            flashTrackFrames = 0;
            flashTrackPeak = 0;
          }
        }
      } else {
        candidateLabel = smoothedClassified.label;
        candidateStartMs = nowMs;
        candidateFrames = 1;
      }
    }

    // Stress Score (0..100) from smoothed tension signals + recent tension flash
    const tensionFlashBonus =
      lastMicroFlash &&
      (lastMicroFlash.label === 'TENSE_STRESSED' || lastMicroFlash.label === 'LOW_SOMBER')
        ? 12
        : 0;
    const rawStress =
      smoothed.browDownAvg * 42 +
      Math.max(smoothed.mouthPressAvg, smoothed.jawClench) * 34 +
      smoothed.browInnerUp * 16 +
      smoothed.eyeSquintAvg * 12 +
      tensionFlashBonus;
    const stressScore = Math.round(clamp(rawStress, 0, 100));

    // Top 3 blendshapes with Vietnamese labels
    const topBlendshapes: TopBlendshapeItem[] = bsList.slice(0, 3).map((item) => ({
      name: item.name,
      labelVi: getBlendshapeLabelVi(item.name),
      score: roundTo(item.score, 3),
    }));

    // Evaluate 0-token Nudge
    const provisionalSnapshot: MicroExpressionRamSnapshot = {
      status,
      stableExpression,
      instantExpression,
      expressionConfidence,
      lastMicroFlash: lastMicroFlash ? { ...lastMicroFlash } : null,
      fatigueScore,
      fatigueLevel,
      stressScore,
      earCurrent: roundTo(earCurrent, 3),
      earBaseline: roundTo(earBaseline, 3),
      earClosedThreshold: roundTo(earClosedThreshold, 3),
      perclos60s,
      blinkRateBpm,
      dryEyeStrain,
      microsleepCount,
      yawnsLast10Min,
      postureStatus,
      topBlendshapes,
      nudgesEnabled,
      activeNudge,
      trackedDurationSec,
      bytesSentToCloud: 0,
      bytesPersistedToDisk: 0,
      updatedAt: nowMs,
    };

    const nextNudge = evaluateFatigueNudge(provisionalSnapshot, {
      nowMs,
      lastNudgeByCategory,
      snoozedUntilMs,
      nudgeCooldownMs,
      microsleepCooldownMs,
      microsleepTriggeredNow,
      headNodding: lastMicrosleepHeadNod,
    });

    if (nextNudge) {
      activeNudge = nextNudge;
      lastNudgeByCategory[nextNudge.category] = nowMs;
      provisionalSnapshot.activeNudge = nextNudge;
    }

    latestSnapshot = provisionalSnapshot;
    return cloneSnapshot(latestSnapshot);
  }

  function processFaceMeshSnapshot(
    meshSnap: FaceMeshRamSnapshot | null,
    nowMs?: number
  ): MicroExpressionRamSnapshot {
    const ts =
      typeof nowMs === 'number'
        ? nowMs
        : meshSnap?.summary.sampleTimestampMs || nowFn();

    if (!meshSnap || !meshSnap.summary.faceDetected) {
      return processFrame({
        timestampMs: ts,
        faceDetected: false,
      });
    }

    const { summary, blendshapes } = meshSnap;
    const faceScale =
      summary.interOcularDistanceNorm > 0
        ? summary.interOcularDistanceNorm
        : summary.boundingBoxNorm.width * 0.55;

    return processFrame({
      timestampMs: ts,
      faceDetected: true,
      earAvg: summary.eyeAspectRatio.avg,
      earLeft: summary.eyeAspectRatio.left,
      earRight: summary.eyeAspectRatio.right,
      mar: summary.mouthAspectRatio,
      headPose: summary.headPose,
      faceScale,
      blendshapes,
    });
  }

  return {
    processFrame,
    processFaceMeshSnapshot,
    getSnapshot: () => cloneSnapshot(latestSnapshot),
    recalibrateBaseline,
    setNudgesEnabled,
    dismissActiveNudge,
    suspendForPrivacyShield,
    resumeFromPrivacyShield,
    setShutterPaused,
    wipeMicroExpressionRam,
    handlePrivacyShieldState,
  };
}

// ==================== SINGLETON RAM CONTROLLER & DAY 54 EXTENSION PORT ====================

export class MicroExpressionController {
  private engine: MicroExpressionEngine;
  private listeners = new Map<string, MicroExpressionSnapshotListener>();

  private unsubMesh: (() => void) | null = null;
  private unsubCamera: (() => void) | null = null;
  private unsubFaceId: (() => void) | null = null;
  private lastCameraState: CameraPrivacyTelemetry['state'] = 'OFF';

  constructor(options?: MicroExpressionEngineOptions) {
    this.engine = createMicroExpressionEngine(options);
  }

  private emit(snapshot: MicroExpressionRamSnapshot): void {
    for (const fn of this.listeners.values()) {
      try {
        fn(snapshot);
      } catch {
        // isolate subscriber errors
      }
    }
  }

  public getLatestSnapshot(): MicroExpressionRamSnapshot {
    return this.engine.getSnapshot();
  }

  public subscribeSnapshot(id: string, fn: MicroExpressionSnapshotListener): () => void {
    const cleanId =
      String(id || '')
        .trim()
        .slice(0, 48) || `micro-exp-sub-${this.listeners.size + 1}`;
    this.listeners.set(cleanId, fn);
    try {
      fn(this.engine.getSnapshot());
    } catch {
      // ignore
    }
    return () => {
      this.listeners.delete(cleanId);
    };
  }

  public recalibrateBaseline(): MicroExpressionRamSnapshot {
    const snap = this.engine.recalibrateBaseline();
    this.emit(snap);
    return snap;
  }

  public setNudgesEnabled(enabled: boolean): MicroExpressionRamSnapshot {
    const snap = this.engine.setNudgesEnabled(enabled);
    this.emit(snap);
    return snap;
  }

  public dismissActiveNudge(snoozeMinutes: number = 20): MicroExpressionRamSnapshot {
    const snap = this.engine.dismissActiveNudge(snoozeMinutes);
    this.emit(snap);
    return snap;
  }

  public suspendForPrivacyShield(reason: string = 'privacy_shield_locked'): MicroExpressionRamSnapshot {
    const snap = this.engine.suspendForPrivacyShield(reason);
    this.emit(snap);
    return snap;
  }

  public wipeMicroExpressionRam(
    reason: string = 'manual_wipe',
    targetStatus: MicroExpressionEngineStatus = 'IDLE'
  ): MicroExpressionRamSnapshot {
    const snap = this.engine.wipeMicroExpressionRam(reason, targetStatus);
    this.emit(snap);
    return snap;
  }

  /**
   * Kết nối đồng bộ đơn luồng với FaceMesh (Ngày 50), CameraSandbox (Ngày 49) & LocalFaceID (Ngày 51).
   * Tuyệt đối KHÔNG mở MediaStream hay MediaPipe thứ 2.
   */
  public attachToVisionPipeline(
    meshCtrl: FaceMeshController = faceMeshController,
    sandboxCtrl: CameraSandboxController = cameraSandboxController,
    faceIdCtrl: LocalFaceIdEngine = localFaceIdEngine
  ): () => void {
    this.detachFromVisionPipeline();

    this.lastCameraState = sandboxCtrl.getTelemetry().state;

    // 1. Camera Sandbox lifecycle (PAUSED_SHUTTER / OFF / Kill Switch Cmd+Shift+X)
    this.unsubCamera = sandboxCtrl.subscribeTelemetry((camTel) => {
      if (camTel.state === this.lastCameraState) return;
      this.lastCameraState = camTel.state;

      if (camTel.state === 'PAUSED_SHUTTER') {
        const snap = this.engine.setShutterPaused();
        this.emit(snap);
      } else if (camTel.state === 'OFF' || camTel.state === 'ERROR') {
        const snap = this.engine.wipeMicroExpressionRam(
          camTel.lastKillReason || 'camera_off',
          'IDLE'
        );
        this.emit(snap);
      } else if (camTel.state === 'LIVE_LOCAL') {
        // Re-check if Privacy Shield is currently locking before allowing resume
        const faceIdSnap = faceIdCtrl.getSnapshot();
        if (isPrivacyShieldBlockingSignal(faceIdSnap)) {
          const snap = this.engine.suspendForPrivacyShield(
            faceIdSnap.shieldReason || faceIdSnap.status
          );
          this.emit(snap);
        } else {
          const snap = this.engine.wipeMicroExpressionRam('camera_resumed', 'IDLE');
          this.emit(snap);
        }
      }
    });

    // 2. Local Face ID & Privacy Shield (Day 51 — STRANGER / SHOULDER_SURFING / MANUAL_LOCK / OWNER_AWAY)
    this.unsubFaceId = faceIdCtrl.subscribeSnapshot((faceSnap) => {
      const hasProfileOrManualLock =
        Boolean(faceIdCtrl.getProfile()?.shieldConfig.enabled) || faceSnap.shieldActive;
      if (!hasProfileOrManualLock) {
        if (this.engine.getSnapshot().status === 'PAUSED_PRIVACY_SHIELD') {
          const snap = this.engine.resumeFromPrivacyShield();
          this.emit(snap);
        }
        return;
      }

      if (isPrivacyShieldBlockingSignal(faceSnap)) {
        const snap = this.engine.suspendForPrivacyShield(
          faceSnap.shieldReason || faceSnap.status
        );
        this.emit(snap);
      } else if (this.engine.getSnapshot().status === 'PAUSED_PRIVACY_SHIELD') {
        const snap = this.engine.resumeFromPrivacyShield();
        this.emit(snap);
      }
    });

    // 3. Face Mesh 478 + 52 Blendshapes RAM Snapshot stream (Day 50)
    this.unsubMesh = meshCtrl.subscribeFaceMeshSnapshot(SUBSCRIBER_ID, (meshSnap) => {
      const camState = sandboxCtrl.getTelemetry().state;
      if (camState !== 'LIVE_LOCAL') return;

      const faceIdSnap = faceIdCtrl.getSnapshot();
      if (isPrivacyShieldBlockingSignal(faceIdSnap)) {
        const snap = this.engine.suspendForPrivacyShield(
          faceIdSnap.shieldReason || faceIdSnap.status
        );
        this.emit(snap);
        return;
      }

      const next = this.engine.processFaceMeshSnapshot(meshSnap);
      this.emit(next);
    });

    return () => this.detachFromVisionPipeline();
  }

  public detachFromVisionPipeline(): void {
    if (this.unsubMesh) {
      try {
        this.unsubMesh();
      } catch {
        // ignore
      }
      this.unsubMesh = null;
    }
    if (this.unsubCamera) {
      try {
        this.unsubCamera();
      } catch {
        // ignore
      }
      this.unsubCamera = null;
    }
    if (this.unsubFaceId) {
      try {
        this.unsubFaceId();
      } catch {
        // ignore
      }
      this.unsubFaceId = null;
    }
  }
}

export const microExpressionController = new MicroExpressionController();

/**
 * Cổng mở rộng RAM-only cho Ngày 54 (`vision/visual-context-bridge`) và UI.
 */
export function subscribeMicroExpressionSnapshot(
  id: string,
  fn: MicroExpressionSnapshotListener
): () => void {
  return microExpressionController.subscribeSnapshot(id, fn);
}

export function getLatestMicroExpressionSnapshot(): MicroExpressionRamSnapshot {
  return microExpressionController.getLatestSnapshot();
}
