// services/cameraSandboxRouter.ts — Tomorrow v4.46 (Day 50 — Phase 4 Vision Lab)
// Zero-Collision, 0-Token (< 2ms) Camera Sandbox & On-Device Face Mesh 478 Command Router.
// Strict Safety Guarantees:
// - OPEN_CAMERA_MODAL ONLY opens CameraSandboxModal in OFF state (NEVER auto-starts camera or loads MediaPipe!)
// - KILL_CAMERA_IMMEDIATELY triggers synchronous Face Mesh disposal + track.stop() hardware kill switch & clears RAM buffers.
// - Absolute Zero-Collision Guard against COMPANION_MIRROR, MASKED_SADNESS, STOP_SIGNAL, PING,
//   casual/everyday mentions ("camera hành trình", "camera điện thoại", "mặt hôm nay mệt quá", "lưới tản nhiệt", "vẽ lưới tọa độ 3D"),
//   Day 48 Screen Co-Pilot (/screen, /copilot, /capture, "chụp màn hình"),
//   Day 47 Vision Inspector (/inspect, /soi), Day 46 OCR (/ocr), and all Phase 2-3 STEM/Finance commands.

import { isCasualEmotionalChitChat } from './personaRouter';

export type CameraSandboxAction =
  | 'OPEN_CAMERA_MODAL'
  | 'KILL_CAMERA_IMMEDIATELY';

export interface CameraSandboxIntentOptions {
  personaMode?: string;
  psychState?: string;
  intentMode?: string;
}

export interface CameraSandboxIntentResult {
  action: CameraSandboxAction;
  matchedCommand: string;
  autoStartHardware: false;
  focusFaceMesh?: boolean;
  focusFatigue?: boolean;
}

export const CAMERA_KILL_LOCAL_REPLY =
  '🔒 Đã ngắt vật lý Camera Sandbox và xóa sạch vùng đệm RAM (0% Cloud).';

export const CAMERA_OPEN_LOCAL_REPLY =
  '🔒 Đã mở Studio Camera Sandbox (mặc định TẮT • 0% Cloud). Bạn hãy kiểm tra trạng thái bảo mật và tự bấm nút Bật Camera Cục bộ khi sẵn sàng.';

function foldVietnamese(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

// Explicit slash commands ONLY — all other slash commands immediately return null
const CAMERA_KILL_SLASH_REGEX = /^\/(?:kill-cam|cam-off|stop-cam)(?:\s+[\s\S]*)?$/i;
const CAMERA_OPEN_SLASH_REGEX = /^\/(?:camera|cam|cam-sandbox)(?:\s+[\s\S]*)?$/i;
const FACE_MESH_OPEN_SLASH_REGEX = /^\/(?:facemesh|face-mesh|mesh)(?:\s+[\s\S]*)?$/i;
const FATIGUE_OPEN_SLASH_REGEX = /^\/(?:fatigue|expression|moodcam)(?:\s+[\s\S]*)?$/i;

// Casual / everyday / emotional mentions that must NEVER trigger Camera Sandbox or Face Mesh
const CAMERA_CASUAL_OR_PRODUCT_GUARD =
  /(?:camera\s+hanh\s+trinh|camera\s+dien\s+thoai|camera\s+iphone|camera\s+samsung|camera\s+android|camera\s+chup\s+dep|chup\s+anh|chup\s+hinh|chup\s+selfie|chup\s+bai|quay\s+bai|quay\s+phim|quay\s+clip|quay\s+video|quay\s+vlog|mat\s+hoi\s+mo|moi\s+mat|dau\s+mat|mat\s+(?:minh\s+)?hom\s+nay|luoi\s+tan\s+nhiet|luoi\s+toa\s+do|ve\s+luoi|met\s+qua|met\s+ghe|buon\s+qua|chan\s+qua|mua\s+camera|ban\s+camera|gia\s+camera|review\s+camera|so\s+sanh\s+camera|thong\s+so\s+camera|camera\s+giam\s+sat|camera\s+an\s+ninh|camera\s+nha|camera\s+truoc|camera\s+sau|may\s+anh|ong\s+kinh|chup\s+man\s+hinh|chup\s+cua\s+so|screen\s*co-?pilot|chia\s+se\s+man\s+hinh)/i;

// Natural language kill triggers (imperative/explicit hardware kill requests)
const CAMERA_KILL_NL_PATTERNS: RegExp[] = [
  /^(?:hay\s+|vui\s+long\s+|giup\s+minh\s+|lam\s+on\s+)?(?:tat|ngat|dung)\s+(?:camera|webcam|cam)(?:\s+(?:ngay|lien|lap\s+tuc|di|giup\s+minh|nha|nhe|sandbox|cuc\s+bo))?[.!?]*$/i,
  /\b(?:tat\s+camera\s+ngay|ngat\s+webcam|tat\s+webcam\s+ngay|ngat\s+camera\s+ngay|ngat\s+vat\s+ly\s+camera|kill\s+camera|stop\s+camera)\b/i,
];

// Natural language open Studio triggers (NEVER starts hardware, ONLY opens modal in OFF state)
const CAMERA_OPEN_NL_PATTERNS: RegExp[] = [
  /\b(?:mo|bat)\s+camera\s+sandbox\b/i,
  /\b(?:mo|bat)\s+camera\s+bao\s+mat\b/i,
  /\b(?:mo|bat)\s+camera\s+cuc\s+bo\b/i,
  /\b(?:kiem\s+tra|test|mo)\s+webcam\s+cuc\s+bo\b/i,
  /\bmo\s+phong\s+lab\s+camera\b/i,
  /\bmo\s+studio\s+camera(?:\s+sandbox)?\b/i,
  /^camera\s+sandbox[.!?]*$/i,
];

/**
 * Ultra-fast (< 2ms, 0 AI tokens) Zero-Collision Intent Detector for Day 49 Camera Sandbox.
 * Always returns autoStartHardware: false so chat messages NEVER silently turn on hardware.
 */
export function detectCameraSandboxIntent(
  userText: string,
  options?: CameraSandboxIntentOptions
): CameraSandboxIntentResult | null {
  const raw = (userText || '').trim();
  if (!raw) return null;

  // 1. Absolute Persona / Psych / Control Guards
  const upperIntent = (options?.intentMode || '').toUpperCase();
  const upperPsych = (options?.psychState || '').toUpperCase();
  if (
    options?.personaMode === 'COMPANION_MIRROR' ||
    upperPsych === 'MASKED_SADNESS' ||
    upperIntent === 'STOP_SIGNAL' ||
    upperIntent === 'PING'
  ) {
    return null;
  }

  // 2. Explicit Slash Command Path (Zero-Collision with Day 48 /screen /copilot /capture,
  //    Day 47 /inspect /soi, Day 46 /ocr, Phase 2-3 /py /physics /plot /chem /bio /ohm /mcu /run /js /algo /repo /paper /cheatsheet /flashcards /redteam)
  if (raw.startsWith('/')) {
    if (CAMERA_KILL_SLASH_REGEX.test(raw)) {
      const cmd = raw.split(/\s+/)[0].toLowerCase();
      return {
        action: 'KILL_CAMERA_IMMEDIATELY',
        matchedCommand: cmd,
        autoStartHardware: false,
      };
    }
    if (FATIGUE_OPEN_SLASH_REGEX.test(raw)) {
      const cmd = raw.split(/\s+/)[0].toLowerCase();
      return {
        action: 'OPEN_CAMERA_MODAL',
        matchedCommand: cmd,
        autoStartHardware: false,
        focusFaceMesh: true,
        focusFatigue: true,
      };
    }
    if (FACE_MESH_OPEN_SLASH_REGEX.test(raw)) {
      const cmd = raw.split(/\s+/)[0].toLowerCase();
      return {
        action: 'OPEN_CAMERA_MODAL',
        matchedCommand: cmd,
        autoStartHardware: false,
        focusFaceMesh: true,
        focusFatigue: false,
      };
    }
    if (CAMERA_OPEN_SLASH_REGEX.test(raw)) {
      const cmd = raw.split(/\s+/)[0].toLowerCase();
      return {
        action: 'OPEN_CAMERA_MODAL',
        matchedCommand: cmd,
        autoStartHardware: false,
        focusFaceMesh: false,
      };
    }
    return null;
  }

  // 3. Casual / Emotional / Everyday Product & Screen Co-Pilot Exclusion Guard
  const folded = foldVietnamese(raw);
  if (
    CAMERA_CASUAL_OR_PRODUCT_GUARD.test(folded) ||
    isCasualEmotionalChitChat(raw)
  ) {
    return null;
  }

  // 4. Priority 1: Emergency Hardware Kill NL triggers
  for (const rx of CAMERA_KILL_NL_PATTERNS) {
    if (rx.test(folded)) {
      return {
        action: 'KILL_CAMERA_IMMEDIATELY',
        matchedCommand: folded,
        autoStartHardware: false,
      };
    }
  }

  // 5. Priority 2: Open Camera Sandbox Studio Modal (in OFF state, 0 hardware start)
  for (const rx of CAMERA_OPEN_NL_PATTERNS) {
    if (rx.test(folded)) {
      return {
        action: 'OPEN_CAMERA_MODAL',
        matchedCommand: folded,
        autoStartHardware: false,
      };
    }
  }

  return null;
}
