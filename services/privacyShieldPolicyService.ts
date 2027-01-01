// services/privacyShieldPolicyService.ts — Tomorrow v4.47 (Day 51 — Phase 4 Vision Lab Security)
// Auto Privacy Shield Policy Classifier & Temporary Override Manager (100% Local < 1ms, 0 AI tokens)
// - Classifies sensitive messages/sessions (FINANCE, BUDGET, PII_SECRET, PRIVATE_MOOD, MEMORY_VAULT)
//   while strictly avoiding false positives on pure STEM/academic questions.
// - Manages temporary manual overrides (default 60s) and instant manual privacy lock (Cmd+Shift+L).
// - Produces safe, concise UI shield directives for FULL_WORKSPACE overlay, SENSITIVE_ONLY card masks,
//   and MemoryVaultModal locking.

import type { ChatMessage, ChatSession } from '../types/chat';
import type {
  FaceIdVerificationSnapshot,
  LocalFaceIdShieldConfig,
} from './localFaceIdService';
import { maskPiiLocally } from './piiMaskerService';

export type SensitiveReasonTag =
  | 'FINANCE'
  | 'BUDGET'
  | 'PII_SECRET'
  | 'PRIVATE_MOOD'
  | 'MEMORY_VAULT';

export interface SensitiveMessageInput {
  text?: string;
  domain?: string;
  hasBudgetReceipt?: boolean;
  hasFinanceStatement?: boolean;
  hasMarketChart?: boolean;
  hasRedTeamCard?: boolean;
  hasPiiMasked?: boolean;
  hasMorningBriefing?: boolean;
  isPrivateCompanionMood?: boolean;
  isMemoryVault?: boolean;
}

export interface SensitiveClassificationResult {
  isSensitive: boolean;
  reasons: SensitiveReasonTag[];
  primaryReason?: SensitiveReasonTag;
}

export interface TemporaryOverrideState {
  manualLockActive: boolean;
  overrideUntilMs: number | null;
  lastUpdatedAt: number;
}

export interface UiShieldDirectives {
  shouldBlurFullWorkspace: boolean;
  shouldBlurSensitiveCards: boolean;
  shouldLockMemoryVaultModal: boolean;
  bannerTitleVi: string;
  bannerSubVi: string;
  allowQuickRescan: boolean;
}

function foldVietnamese(input: string): string {
  return (input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

// Pure STEM academic guard: prevents false positives when user is studying STEM in SENSITIVE_ONLY mode
const PURE_STEM_ACADEMIC_REGEX =
  /\b(?:dien\s*tro|han\s*dong\s*led|dinh\s*luat\s*ohm|phuong\s*trinh\s*bac|tich\s*phan|dao\s*ham|gioi\s*han\s*ham|bao\s*toan\s*dong\s*luong|nem\s*xien|dao\s*dong\s*dieu\s*hoa|con\s*lac|quicksort|mergesort|heapsort|big-?o|do\s*phuc\s*tap\s*thuat\s*toan|can\s*bang\s*phuong\s*trinh\s*hoa|khoi\s*luong\s*mol|bang\s*tuan\s*hoan|arduino|esp32|stm32|mach\s*rlc|loc\s*rc|dna|rna|codon|hardy\s*weinberg)\b/i;

const BUDGET_KEYWORDS_REGEX =
  /\b(?:ngan\s*sach|chi\s*tieu|han\s*muc\s*thang|so\s*chi\s*tieu|quy\s*du\s*phong|tiet\s*kiem|tien\s*luong|luong\s*thang|luong\s*cua|thu\s*nhap\s*thang)\b/i;

const FINANCE_KEYWORDS_REGEX =
  /\b(?:so\s*du|tai\s*khoan\s*ngan\s*hang|danh\s*muc\s*dau\s*tu|tong\s*tai\s*san|chuyen\s*khoan|chung\s*khoan|co\s*phieu|cat\s*lo|chot\s*lai|lo\s+von|lai\s+suat\s+vay|vay\s+ngan\s*hang|no\s+the\s+tin\s+dung|so\s+tiet\s+kiem|bao\s*cao\s*tai\s*chinh|bctc)\b/i;

const FINANCE_PROFIT_LOSS_CONTEXT_REGEX =
  /(?:\b(?:lo|lai)\b\s*(?:\d|hon|gan|mat|duoc|bao\s*nhieu|nang|dam|to|nhieu)|(?:dang|bi)\s+\blo\b\s+\d)/i;

const PII_SECRET_KEYWORDS_REGEX =
  /\b(?:stk|so\s*tai\s*khoan|cccd|cmnd|can\s*cuoc|mat\s*khau|password|api\s*key|apikey|secret\s*key|access\s*token|private\s*key|ma\s*pin|so\s*the\s*tin\s*dung|cvv|cvc)\b/i;

const PRIVATE_MOOD_KEYWORDS_REGEX =
  /\b(?:tam\s*su\s*rieng|bi\s*mat\s*ca\s*nhan|tram\s*cam|muon\s*khoc|co\s*don\s*qua|be\s*tac\s*qua|ap\s*luc\s*qua|ton\s*thuong|chia\s*tay|nguoi\s*yeu\s*cu|nhat\s*ky\s*rieng)\b/i;

/**
 * Chuyển đổi ChatMessage của Tomorrow thành SensitiveMessageInput chuẩn.
 */
export function buildSensitiveInputFromChatMessage(
  msg: ChatMessage,
  domain?: string
): SensitiveMessageInput {
  const emotionLabel = (msg.emotion?.label || '').toLowerCase();
  const isPrivateCompanionMood = Boolean(
    msg.emotion &&
      (msg.emotion.level >= 4 ||
        /tủi thân|buồn|overthinking|khóc|áp lực|mệt|tổn thương/i.test(emotionLabel))
  );

  return {
    text: msg.text || '',
    domain,
    hasBudgetReceipt: Boolean(msg.budgetSummary),
    hasFinanceStatement: Boolean(msg.financialMeta || msg.quantMeta),
    hasMarketChart: Boolean(msg.chartPayload),
    hasRedTeamCard: Boolean(msg.redTeamMeta),
    hasPiiMasked: Boolean(msg.piiShield && msg.piiShield.totalMasked > 0),
    hasMorningBriefing: Boolean(msg.briefingPayload),
    isPrivateCompanionMood,
  };
}

/**
 * Phân loại 1 tin nhắn / thẻ nội dung có nhạy cảm hay không (< 1ms, 0-token).
 * Bảo vệ tuyệt đối không đánh nhầm câu hỏi STEM thuần túy ở chế độ SENSITIVE_ONLY.
 */
export function classifySensitiveMessage(
  input: SensitiveMessageInput | ChatMessage
): SensitiveClassificationResult {
  const normalized: SensitiveMessageInput =
    'role' in input && 'id' in input
      ? buildSensitiveInputFromChatMessage(input as ChatMessage)
      : (input as SensitiveMessageInput);

  const reasons: SensitiveReasonTag[] = [];
  const addReason = (tag: SensitiveReasonTag) => {
    if (!reasons.includes(tag)) reasons.push(tag);
  };

  if (normalized.isMemoryVault) {
    addReason('MEMORY_VAULT');
  }
  if (normalized.hasBudgetReceipt) {
    addReason('BUDGET');
  }
  if (
    normalized.hasFinanceStatement ||
    normalized.hasMarketChart ||
    normalized.hasRedTeamCard ||
    normalized.hasMorningBriefing ||
    normalized.domain === 'FINANCE_QUANT'
  ) {
    addReason('FINANCE');
  }
  if (normalized.hasPiiMasked) {
    addReason('PII_SECRET');
  }
  if (normalized.isPrivateCompanionMood) {
    addReason('PRIVATE_MOOD');
  }

  const rawText = (normalized.text || '').trim();
  if (rawText.length > 0) {
    // 1. Check Day 29 PII masker (actual secrets, STK, CCCD, phone, cards, passwords)
    const piiScan = maskPiiLocally(rawText, { enabled: true, maskEmails: true });
    if (piiScan.hadPii) {
      addReason('PII_SECRET');
    }

    const folded = foldVietnamese(rawText);

    // Explicit secret / PII terms always mark PII_SECRET
    if (PII_SECRET_KEYWORDS_REGEX.test(folded)) {
      addReason('PII_SECRET');
    }

    // False-Positive Guard for pure STEM questions (unless explicit PII or finance cards already present)
    const isPureStem =
      reasons.length === 0 &&
      (PURE_STEM_ACADEMIC_REGEX.test(folded) ||
        (typeof normalized.domain === 'string' &&
          (normalized.domain.startsWith('STEM_') || normalized.domain === 'CODE_CS')));

    if (!isPureStem) {
      if (BUDGET_KEYWORDS_REGEX.test(folded)) {
        addReason('BUDGET');
      }
      if (FINANCE_KEYWORDS_REGEX.test(folded) || FINANCE_PROFIT_LOSS_CONTEXT_REGEX.test(folded)) {
        addReason('FINANCE');
      }
      if (PRIVATE_MOOD_KEYWORDS_REGEX.test(folded)) {
        addReason('PRIVATE_MOOD');
      }
    }
  }

  return {
    isSensitive: reasons.length > 0,
    reasons,
    primaryReason: reasons[0],
  };
}

/**
 * Kiểm tra nhanh toàn bộ 1 phiên chat có chứa nội dung nhạy cảm hay không.
 */
export function isSessionSensitive(session: ChatSession | null | undefined): {
  isSensitive: boolean;
  reasons: SensitiveReasonTag[];
  sensitiveMessageCount: number;
} {
  if (!session || !Array.isArray(session.messages) || session.messages.length === 0) {
    return { isSensitive: false, reasons: [], sensitiveMessageCount: 0 };
  }

  const reasonSet = new Set<SensitiveReasonTag>();
  let sensitiveMessageCount = 0;

  // Check title too
  if (session.title) {
    const titleCheck = classifySensitiveMessage({ text: session.title });
    if (titleCheck.isSensitive) {
      for (const r of titleCheck.reasons) reasonSet.add(r);
    }
  }

  // Inspect last 30 messages for O(1) fast response
  const windowMsgs = session.messages.slice(-30);
  for (const msg of windowMsgs) {
    const res = classifySensitiveMessage(msg);
    if (res.isSensitive) {
      sensitiveMessageCount += 1;
      for (const r of res.reasons) reasonSet.add(r);
    }
  }

  const reasons = Array.from(reasonSet);
  return {
    isSensitive: reasons.length > 0,
    reasons,
    sensitiveMessageCount,
  };
}

// ==================== TEMPORARY OVERRIDE & MANUAL LOCK STATE ====================

export function createInitialOverrideState(nowMs: number = Date.now()): TemporaryOverrideState {
  return {
    manualLockActive: false,
    overrideUntilMs: null,
    lastUpdatedAt: nowMs,
  };
}

export function isManualOverrideActive(
  state: TemporaryOverrideState,
  nowMs: number = Date.now()
): boolean {
  return state.overrideUntilMs !== null && nowMs < state.overrideUntilMs && !state.manualLockActive;
}

export function grantManualOverride(
  state: TemporaryOverrideState,
  durationMs: number = 60_000,
  nowMs: number = Date.now()
): TemporaryOverrideState {
  const safeDuration = Math.max(5_000, Math.min(600_000, Math.round(durationMs || 60_000)));
  return {
    ...state,
    manualLockActive: false,
    overrideUntilMs: nowMs + safeDuration,
    lastUpdatedAt: nowMs,
  };
}

export function toggleManualLock(
  state: TemporaryOverrideState,
  nowMs: number = Date.now()
): TemporaryOverrideState {
  const nextLocked = !state.manualLockActive;
  return {
    manualLockActive: nextLocked,
    overrideUntilMs: nextLocked ? null : state.overrideUntilMs,
    lastUpdatedAt: nowMs,
  };
}

export function resolveReasonCopyVi(
  reason?: FaceIdVerificationSnapshot['shieldReason']
): { title: string; subtitle: string } {
  switch (reason) {
    case 'STRANGER_DETECTED':
      return {
        title: 'Phát hiện khuôn mặt lạ',
        subtitle:
          'Local Face ID tự động che thông tin nhạy cảm trên màn hình (100% cục bộ, 0% Cloud).',
      };
    case 'SHOULDER_SURFING':
      return {
        title: 'Có người thứ 2 sau màn hình',
        subtitle:
          'Phát hiện nhiều hơn 1 khuôn mặt trong khung hình. Dữ liệu riêng tư đã được bảo vệ tức thì.',
      };
    case 'OWNER_AWAY':
      return {
        title: 'Chủ nhân tạm rời bàn',
        subtitle:
          'Không phát hiện khuôn mặt chủ nhân vượt quá thời gian chờ. Tự động mở khóa khi bạn quay lại.',
      };
    case 'POST_KILL_SWITCH_HOLD':
      return {
        title: 'Giữ màn che sau khi ngắt Camera',
        subtitle:
          'Camera đã bị ngắt trong lúc cảnh báo bảo mật đang kích hoạt. Chủ nhân hãy xác nhận gỡ che thủ công.',
      };
    case 'MANUAL_LOCK':
    default:
      return {
        title: 'Khóa riêng tư (⌘⇧L)',
        subtitle:
          'Màn che riêng tư đang bật thủ công. Nhấn ⌘⇧L hoặc bấm nút bên dưới để mở lại không gian làm việc.',
      };
  }
}

/**
 * Đóng gói chỉ thị hiển thị an toàn cho UI (PrivacyShieldOverlay, ChatBubble, MemoryVaultModal).
 */
export function resolveUiShieldDirectives(params: {
  snapshot: FaceIdVerificationSnapshot;
  config: LocalFaceIdShieldConfig;
  overrideState?: TemporaryOverrideState;
  nowMs?: number;
}): UiShieldDirectives {
  const { snapshot, config, overrideState, nowMs = Date.now() } = params;

  const manualLock = Boolean(
    overrideState?.manualLockActive || snapshot.shieldReason === 'MANUAL_LOCK'
  );
  const overrideActive = Boolean(
    overrideState && isManualOverrideActive(overrideState, nowMs)
  );

  const effectiveShieldOn = manualLock || (snapshot.shieldActive && !overrideActive);

  if (!effectiveShieldOn) {
    return {
      shouldBlurFullWorkspace: false,
      shouldBlurSensitiveCards: false,
      shouldLockMemoryVaultModal: false,
      bannerTitleVi: '',
      bannerSubVi: '',
      allowQuickRescan: false,
    };
  }

  const effectiveReason: FaceIdVerificationSnapshot['shieldReason'] = manualLock
    ? 'MANUAL_LOCK'
    : snapshot.shieldReason || 'STRANGER_DETECTED';

  const copy = resolveReasonCopyVi(effectiveReason);
  const shouldBlurFullWorkspace =
    manualLock || config.scope === 'FULL_WORKSPACE';

  const allowQuickRescan =
    snapshot.status !== 'PAUSED_OFF' &&
    snapshot.status !== 'UNENROLLED' &&
    effectiveReason !== 'POST_KILL_SWITCH_HOLD';

  return {
    shouldBlurFullWorkspace,
    shouldBlurSensitiveCards: true,
    shouldLockMemoryVaultModal: true,
    bannerTitleVi: copy.title,
    bannerSubVi: copy.subtitle,
    allowQuickRescan,
  };
}
