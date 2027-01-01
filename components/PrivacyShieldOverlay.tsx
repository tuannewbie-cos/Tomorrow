// components/PrivacyShieldOverlay.tsx — Tomorrow v4.47 (Day 51 — Phase 4 Vision Lab Security)
// Ember Monochrome Privacy Shield Overlay (FULL_WORKSPACE) & SensitiveContentMask (SENSITIVE_ONLY).
// Strictly adheres to DESIGN.md monochrome palette (Dark/Light adaptive, 0 clutter when inactive).

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
  type PressableStateCallbackType,
  type ViewStyle,
} from 'react-native';
import { Shield, Lock, RefreshCw, Eye } from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import type { UiShieldDirectives } from '../services/privacyShieldPolicyService';

type WebPressableState = PressableStateCallbackType & { hovered?: boolean };
const isHovered = (state: PressableStateCallbackType): boolean =>
  Boolean((state as WebPressableState).hovered);
const webCursor = (): ViewStyle | false =>
  Platform.OS === 'web' && ({ cursor: 'pointer' } as unknown as ViewStyle);

export interface PrivacyShieldOverlayProps {
  visible: boolean;
  directives: UiShieldDirectives;
  isPreviewCountdownSec?: number | null;
  onQuickRescan?: () => void;
  onManualUnlock: () => void;
  theme?: ThemeColors;
}

/**
 * Màn che Toàn không gian làm việc (FULL_WORKSPACE hoặc MANUAL_LOCK ⌘⇧L).
 * Phủ lớp kính mờ Ember Monochrome lên khung chat & Sidebar.
 */
export const PrivacyShieldOverlay: React.FC<PrivacyShieldOverlayProps> = ({
  visible,
  directives,
  isPreviewCountdownSec = null,
  onQuickRescan,
  onManualUnlock,
  theme = DARK_THEME,
}) => {
  if (!visible) return null;

  const isDark = theme.mode === 'dark';
  const backdropBg = isDark
    ? 'rgba(12, 12, 14, 0.80)'
    : 'rgba(248, 248, 250, 0.84)';
  const cardBg = isDark ? 'rgba(23, 23, 26, 0.96)' : 'rgba(255, 255, 255, 0.98)';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(9, 9, 11, 0.14)';
  const subtleBg = isDark ? '#27272A' : '#F4F4F5';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const primaryBtnBg = isDark ? '#F4F4F5' : '#111113';
  const primaryBtnText = isDark ? '#111113' : '#FFFFFF';

  const titleText =
    isPreviewCountdownSec !== null && isPreviewCountdownSec > 0
      ? `Thử nghiệm Màn che Riêng tư (${isPreviewCountdownSec}s)`
      : directives.bannerTitleVi || 'Khóa riêng tư (⌘⇧L)';

  const subText =
    isPreviewCountdownSec !== null && isPreviewCountdownSec > 0
      ? 'Đang mô phỏng lớp kính mờ bảo vệ toàn bộ khung chat & Sidebar. Tự động gỡ sau vài giây.'
      : directives.bannerSubVi ||
        'Thông tin cá nhân đang được bảo vệ cục bộ 100% (0% Cloud).';

  return (
    <View
      style={[
        styles.fullOverlay,
        { backgroundColor: backdropBg },
        Platform.OS === 'web'
          ? ({
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
            } as unknown as ViewStyle)
          : undefined,
      ]}
    >
      <View
        style={[
          styles.shieldCard,
          {
            backgroundColor: cardBg,
            borderColor: borderCol,
          },
          Platform.OS === 'web'
            ? ({
                boxShadow: isDark
                  ? '0 24px 64px rgba(0, 0, 0, 0.65)'
                  : '0 20px 56px rgba(0, 0, 0, 0.12)',
              } as unknown as ViewStyle)
            : undefined,
        ]}
      >
        <View
          style={[
            styles.iconCircle,
            { backgroundColor: subtleBg, borderColor: borderCol },
          ]}
        >
          <Shield size={24} color={textPrimary} strokeWidth={1.8} />
        </View>

        <Text style={[styles.cardTitle, { color: textPrimary }]}>{titleText}</Text>
        <Text style={[styles.cardSub, { color: textSecondary }]}>{subText}</Text>

        <View style={styles.actionsRow}>
          {directives.allowQuickRescan && onQuickRescan && (
            <Pressable
              onPress={onQuickRescan}
              style={(state) => [
                styles.secondaryBtn,
                {
                  backgroundColor:
                    state.pressed || isHovered(state) ? subtleBg : 'transparent',
                  borderColor: borderCol,
                },
                webCursor(),
              ]}
            >
              <RefreshCw size={13.5} color={textPrimary} />
              <Text style={[styles.secondaryBtnText, { color: textPrimary }]}>
                Quét lại Chủ nhân
              </Text>
            </Pressable>
          )}

          <Pressable
            onPress={onManualUnlock}
            style={(state) => [
              styles.primaryBtn,
              {
                backgroundColor: primaryBtnBg,
                opacity: state.pressed || isHovered(state) ? 0.88 : 1,
              },
              webCursor(),
            ]}
          >
            <Eye size={13.5} color={primaryBtnText} />
            <Text style={[styles.primaryBtnText, { color: primaryBtnText }]}>
              Gỡ che thủ công
            </Text>
          </Pressable>
        </View>

        <Text style={[styles.footerHint, { color: textSecondary }]}>
          Local Face ID • 0 B ảnh lưu đĩa • Phím tắt khóa nhanh ⌘⇧L
        </Text>
      </View>
    </View>
  );
};

export interface SensitiveContentMaskProps {
  active: boolean;
  reasonLabel?: string;
  theme?: ThemeColors;
  children: React.ReactNode;
}

/**
 * Màn che Cục bộ theo từng bong bóng nhạy cảm (SENSITIVE_ONLY).
 * Không làm vỡ bố cục Split Screen 2–4 tab; bấm để xem tạm nội dung đó.
 */
export const SensitiveContentMask: React.FC<SensitiveContentMaskProps> = ({
  active,
  reasonLabel,
  theme = DARK_THEME,
  children,
}) => {
  const [temporarilyRevealed, setTemporarilyRevealed] = useState(false);

  // Tự động che lại mỗi khi active bật lại từ false -> true
  useEffect(() => {
    if (!active) {
      setTemporarilyRevealed(false);
    }
  }, [active]);

  if (!active || temporarilyRevealed) {
    return <>{children}</>;
  }

  const isDark = theme.mode === 'dark';
  const maskBg = isDark ? 'rgba(20, 20, 23, 0.88)' : 'rgba(244, 244, 246, 0.92)';
  const maskBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(9, 9, 11, 0.14)';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textMuted = isDark ? '#A1A1AA' : '#52525B';

  return (
    <View style={styles.maskContainer}>
      <View
        style={[
          styles.blurredContentWrap,
          Platform.OS === 'web'
            ? ({
                filter: 'blur(10px)',
                userSelect: 'none',
                pointerEvents: 'none',
              } as unknown as ViewStyle)
            : { opacity: 0.08 },
        ]}
        pointerEvents="none"
      >
        {children}
      </View>

      <Pressable
        onPress={() => setTemporarilyRevealed(true)}
        accessibilityRole="button"
        accessibilityLabel="Bấm để xem tạm nội dung nhạy cảm đã che"
        style={(state) => [
          styles.maskCurtain,
          {
            backgroundColor: maskBg,
            borderColor: maskBorder,
            opacity: state.pressed || isHovered(state) ? 0.94 : 1,
          },
          Platform.OS === 'web'
            ? ({
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)',
              } as unknown as ViewStyle)
            : undefined,
          webCursor(),
        ]}
      >
        <View style={styles.maskPillRow}>
          <Lock size={12.5} color={textPrimary} />
          <Text style={[styles.maskLabel, { color: textPrimary }]} numberOfLines={1}>
            🔒 Nội dung nhạy cảm đã che • Bấm để xem tạm
          </Text>
        </View>
        {Boolean(reasonLabel) && (
          <Text style={[styles.maskSub, { color: textMuted }]} numberOfLines={1}>
            Nhóm bảo vệ: {reasonLabel}
          </Text>
        )}
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  fullOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 880,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  shieldCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 24,
    paddingVertical: 24,
    alignItems: 'center',
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  cardTitle: {
    fontSize: 16.5,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: -0.2,
    marginBottom: 6,
  },
  cardSub: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: 20,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    width: '100%',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    minWidth: 138,
  },
  primaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    minWidth: 138,
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  footerHint: {
    marginTop: 14,
    fontSize: 11,
    textAlign: 'center',
    letterSpacing: 0.1,
  },
  maskContainer: {
    position: 'relative',
    borderRadius: 14,
    overflow: 'hidden',
    width: '100%',
  },
  blurredContentWrap: {
    width: '100%',
  },
  maskCurtain: {
    ...StyleSheet.absoluteFill,
    borderWidth: 1,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 3,
  },
  maskPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
  },
  maskLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  maskSub: {
    fontSize: 11,
  },
});
