// components/MicroExpressionTelemetryPanel.tsx — Tomorrow v4.48 (Day 52 — Phase 4 Vision Lab)
// Ember Monochrome Telemetry Panel rendered exclusively inside CameraSandboxModal.tsx.
// Strictly follows DESIGN.md (Dark & Light parity via TOMORROW_THEME_MODE):
// - Monochrome white/gray/black surfaces; restrained amber (#D97706) ONLY when fatigueScore >= 65.
// - Top row: stable Vietnamese expression label + transient micro-flash badge + EAR calibration status.
// - 3 compact thin-grid KPI tiles: Fatigue (0-100), Eyes & Blink (PERCLOS/BPM/EAR), Stress & Posture.
// - Top 3 active facial muscles (3px ultra-thin bars with Vietnamese labels).
// - Compact controls: 20-20-20 eye-rest nudge toggle + Recalibrate EAR/Posture + static RAM-only badge.
// - Clean zero-residue locked state when PAUSED_SHUTTER / PAUSED_PRIVACY_SHIELD / IDLE.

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
import { Eye, RefreshCw, Shield, Lock, Bell, BellOff } from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import {
  EXPRESSION_LABEL_VI,
  FATIGUE_LEVEL_VI,
  POSTURE_STATUS_VI,
  getLatestMicroExpressionSnapshot,
  microExpressionController,
  subscribeMicroExpressionSnapshot,
  type MicroExpressionRamSnapshot,
} from '../services/microExpressionService';

export interface MicroExpressionTelemetryPanelProps {
  theme?: ThemeColors;
  highlighted?: boolean;
}

type WebPressableState = PressableStateCallbackType & { hovered?: boolean };
const isHovered = (state: PressableStateCallbackType): boolean =>
  Boolean((state as WebPressableState).hovered);
const webCursor = (): ViewStyle | false =>
  Platform.OS === 'web' && ({ cursor: 'pointer' } as unknown as ViewStyle);

const AMBER_ACCENT = '#D97706';

export const MicroExpressionTelemetryPanel: React.FC<MicroExpressionTelemetryPanelProps> = ({
  theme = DARK_THEME,
  highlighted = false,
}) => {
  const isDark = theme.mode === 'dark';
  const [snap, setSnap] = useState<MicroExpressionRamSnapshot>(() =>
    getLatestMicroExpressionSnapshot()
  );

  useEffect(() => {
    const unsub = subscribeMicroExpressionSnapshot('ui-micro-expression-panel', (next) => {
      setSnap(next);
    });
    return () => unsub();
  }, []);

  const surfaceBg = isDark ? '#171717' : '#FFFFFF';
  const cardBg = isDark ? '#1C1C1F' : '#F7F7F8';
  const subtleBg = isDark ? '#242429' : '#EFEFF1';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.09)' : '#E5E5EA';
  const strongBorder = isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(9, 9, 11, 0.18)';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = isDark ? '#71717A' : '#71717A';
  const barTrack = isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(9, 9, 11, 0.10)';
  const barFill = isDark ? '#E4E4E7' : '#18181B';

  const isLockedOrIdle =
    snap.status === 'IDLE' ||
    snap.status === 'PAUSED_SHUTTER' ||
    snap.status === 'PAUSED_PRIVACY_SHIELD';

  const isFatigueAmber = !isLockedOrIdle && snap.fatigueScore >= 65;

  const calibrationLabel =
    snap.status === 'CALIBRATING'
      ? 'Đang hiệu chuẩn EAR...'
      : snap.status === 'ACTIVE'
      ? `EAR gốc ${snap.earBaseline.toFixed(2)}`
      : snap.status === 'NO_FACE'
      ? 'Không thấy mặt'
      : 'Chờ tín hiệu';

  const lockedMessage =
    snap.status === 'PAUSED_PRIVACY_SHIELD'
      ? 'Màn che Riêng tư đang khóa — toàn bộ đệm biểu cảm, EAR & nhắc nghỉ mắt đã xóa trắng khỏi RAM.'
      : snap.status === 'PAUSED_SHUTTER'
      ? 'Màn trập đang đóng — toàn bộ bộ đệm biểu cảm & mỏi mắt đã xóa về 0 trên RAM.'
      : 'Bật Camera Cục bộ và Face Mesh 478 phía trên để theo dõi 7 biểu cảm vi mô, EAR/PERCLOS 60s, ngáp & tư thế 100% trên RAM.';

  return (
    <View
      style={[
        styles.panelCard,
        {
          backgroundColor: cardBg,
          borderColor: highlighted ? strongBorder : borderCol,
        },
      ]}
    >
      {/* Top Header Row */}
      <View style={[styles.topRow, { borderBottomColor: borderCol }]}>
        <View style={styles.titleWrap}>
          <Eye size={14} color={textPrimary} strokeWidth={1.9} />
          <Text style={[styles.panelTitle, { color: textPrimary }]}>
            Biểu cảm & Mỏi mắt (52 Blendshapes)
          </Text>
        </View>

        <View style={styles.statusPills}>
          {!isLockedOrIdle && (
            <View
              style={[
                styles.expressionBadge,
                { backgroundColor: subtleBg, borderColor: strongBorder },
              ]}
            >
              <Text style={[styles.expressionBadgeText, { color: textPrimary }]}>
                {EXPRESSION_LABEL_VI[snap.stableExpression]}
              </Text>
            </View>
          )}

          {!isLockedOrIdle && snap.lastMicroFlash && (
            <View
              style={[
                styles.flashBadge,
                {
                  backgroundColor: surfaceBg,
                  borderColor:
                    snap.lastMicroFlash.label === 'TENSE_STRESSED' ||
                    snap.lastMicroFlash.label === 'LOW_SOMBER'
                      ? AMBER_ACCENT
                      : strongBorder,
                },
              ]}
            >
              <Text
                style={[
                  styles.flashBadgeText,
                  {
                    color:
                      snap.lastMicroFlash.label === 'TENSE_STRESSED' ||
                      snap.lastMicroFlash.label === 'LOW_SOMBER'
                        ? AMBER_ACCENT
                        : textSecondary,
                  },
                ]}
              >
                Tia vi mô: {EXPRESSION_LABEL_VI[snap.lastMicroFlash.label]} (
                {Math.round(snap.lastMicroFlash.peakScore * 100)}%)
              </Text>
            </View>
          )}

          <View style={[styles.calibPill, { backgroundColor: surfaceBg, borderColor: borderCol }]}>
            <Text style={[styles.calibPillText, { color: textSecondary }]}>
              {calibrationLabel}
            </Text>
          </View>
        </View>
      </View>

      {/* Body: Locked/Waiting OR Active Telemetry */}
      {isLockedOrIdle ? (
        <View style={[styles.lockedBox, { backgroundColor: surfaceBg, borderColor: borderCol }]}>
          <View style={styles.lockedIconRow}>
            {snap.status === 'PAUSED_PRIVACY_SHIELD' ? (
              <Shield size={14} color={textSecondary} />
            ) : (
              <Lock size={14} color={textSecondary} />
            )}
            <Text style={[styles.lockedTitle, { color: textPrimary }]}>
              {snap.status === 'PAUSED_PRIVACY_SHIELD'
                ? 'Tạm dừng bảo vệ (Privacy Shield)'
                : snap.status === 'PAUSED_SHUTTER'
                ? 'Tạm dừng (Màn trập đóng)'
                : 'Đang chờ Camera & Face Mesh 478'}
            </Text>
          </View>
          <Text style={[styles.lockedDesc, { color: textSecondary }]}>{lockedMessage}</Text>
        </View>
      ) : (
        <>
          {/* 3 Compact Thin-Grid Metric Tiles */}
          <View style={styles.metricsGrid}>
            {/* Tile 1: Mỏi mắt */}
            <View
              style={[
                styles.metricTile,
                {
                  backgroundColor: surfaceBg,
                  borderColor: isFatigueAmber ? AMBER_ACCENT : borderCol,
                },
              ]}
            >
              <Text style={[styles.metricLabel, { color: textMuted }]}>Mỏi mắt</Text>
              <View style={styles.metricValueRow}>
                <Text
                  style={[
                    styles.metricValue,
                    { color: isFatigueAmber ? AMBER_ACCENT : textPrimary },
                  ]}
                >
                  {snap.fatigueScore}/100
                </Text>
                <Text
                  style={[
                    styles.metricSubBadge,
                    { color: isFatigueAmber ? AMBER_ACCENT : textSecondary },
                  ]}
                >
                  {FATIGUE_LEVEL_VI[snap.fatigueLevel]}
                </Text>
              </View>
              <Text style={[styles.metricDetail, { color: textSecondary }]} numberOfLines={1}>
                {snap.microsleepCount > 0
                  ? `Chợp mắt ngắn: ${snap.microsleepCount}`
                  : snap.dryEyeStrain
                  ? 'Ít chớp mắt (< 8/p)'
                  : `Theo dõi: ${Math.round(snap.trackedDurationSec)}s`}
              </Text>
            </View>

            {/* Tile 2: Mắt & Chớp */}
            <View style={[styles.metricTile, { backgroundColor: surfaceBg, borderColor: borderCol }]}>
              <Text style={[styles.metricLabel, { color: textMuted }]}>Mắt & Chớp</Text>
              <Text style={[styles.metricValueSmall, { color: textPrimary }]} numberOfLines={1}>
                PERCLOS {Math.round(snap.perclos60s * 100)}% • {Math.round(snap.blinkRateBpm)} nhịp/p
              </Text>
              <Text style={[styles.metricDetail, { color: textSecondary }]} numberOfLines={1}>
                EAR {snap.earCurrent.toFixed(2)} (gốc {snap.earBaseline.toFixed(2)})
              </Text>
            </View>

            {/* Tile 3: Căng thẳng & Tư thế */}
            <View style={[styles.metricTile, { backgroundColor: surfaceBg, borderColor: borderCol }]}>
              <Text style={[styles.metricLabel, { color: textMuted }]}>Căng thẳng & Tư thế</Text>
              <Text style={[styles.metricValueSmall, { color: textPrimary }]} numberOfLines={1}>
                {snap.stressScore}/100 • Ngáp (10p): {snap.yawnsLast10Min}
              </Text>
              <Text
                style={[
                  styles.metricDetail,
                  {
                    color:
                      snap.postureStatus !== 'GOOD' ? AMBER_ACCENT : textSecondary,
                  },
                ]}
                numberOfLines={1}
              >
                Tư thế: {POSTURE_STATUS_VI[snap.postureStatus]}
              </Text>
            </View>
          </View>

          {/* Top 3 Active Facial Muscles (3px ultra-thin horizontal bars) */}
          <View style={[styles.musclesBox, { backgroundColor: surfaceBg, borderColor: borderCol }]}>
            <Text style={[styles.musclesTitle, { color: textMuted }]}>
              Top 3 cơ mặt hoạt động
            </Text>
            {snap.topBlendshapes.length === 0 ? (
              <Text style={[styles.emptyMuscleText, { color: textSecondary }]}>
                Đang đọc 52 chỉ số cơ mặt cục bộ...
              </Text>
            ) : (
              <View style={styles.muscleList}>
                {snap.topBlendshapes.slice(0, 3).map((item) => {
                  const pct = Math.max(0, Math.min(100, Math.round(item.score * 100)));
                  return (
                    <View key={item.name} style={styles.muscleRow}>
                      <View style={styles.muscleLabelRow}>
                        <Text
                          style={[styles.muscleLabel, { color: textPrimary }]}
                          numberOfLines={1}
                        >
                          {item.labelVi}
                        </Text>
                        <Text style={[styles.musclePct, { color: textSecondary }]}>
                          {pct}%
                        </Text>
                      </View>
                      <View style={[styles.muscleTrack, { backgroundColor: barTrack }]}>
                        <View
                          style={[
                            styles.muscleFill,
                            {
                              backgroundColor: barFill,
                              width: `${pct}%`,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        </>
      )}

      {/* Compact Control Row + Fixed RAM-Only Verification Badge */}
      <View style={[styles.controlsRow, { borderTopColor: borderCol }]}>
        <View style={styles.controlActions}>
          <Pressable
            onPress={() => microExpressionController.setNudgesEnabled(!snap.nudgesEnabled)}
            style={(state) => [
              styles.ctrlBtn,
              {
                backgroundColor: snap.nudgesEnabled ? subtleBg : surfaceBg,
                borderColor: snap.nudgesEnabled ? strongBorder : borderCol,
                opacity: state.pressed || isHovered(state) ? 0.85 : 1,
              },
              webCursor(),
            ]}
          >
            {snap.nudgesEnabled ? (
              <Bell size={11.5} color={textPrimary} />
            ) : (
              <BellOff size={11.5} color={textMuted} />
            )}
            <Text
              style={[
                styles.ctrlBtnText,
                { color: snap.nudgesEnabled ? textPrimary : textSecondary },
              ]}
            >
              Nhắc nghỉ mắt 20-20-20: {snap.nudgesEnabled ? 'Bật' : 'Tắt'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => microExpressionController.recalibrateBaseline()}
            style={(state) => [
              styles.ctrlBtn,
              {
                backgroundColor: state.pressed || isHovered(state) ? subtleBg : surfaceBg,
                borderColor: borderCol,
              },
              webCursor(),
            ]}
          >
            <RefreshCw size={11.5} color={textPrimary} />
            <Text style={[styles.ctrlBtnText, { color: textPrimary }]}>
              Đặt lại chuẩn EAR/Tư thế
            </Text>
          </Pressable>
        </View>

        <Text style={[styles.ramConfirmLabel, { color: textMuted }]}>
          RAM-only • 0 B cloud • 0 B ổ đĩa
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  panelCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
    flexWrap: 'wrap',
  },
  titleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  panelTitle: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  statusPills: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  expressionBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  expressionBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  flashBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  flashBadgeText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  calibPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  calibPillText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  lockedBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    gap: 4,
  },
  lockedIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  lockedTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  lockedDesc: {
    fontSize: 11.5,
    lineHeight: 16.5,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metricTile: {
    flex: 1,
    minWidth: 185,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 3,
  },
  metricLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  metricValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  metricValue: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  metricSubBadge: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  metricValueSmall: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  metricDetail: {
    fontSize: 11,
    fontWeight: '500',
  },
  musclesBox: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
  },
  musclesTitle: {
    fontSize: 10.5,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  emptyMuscleText: {
    fontSize: 11.5,
  },
  muscleList: {
    gap: 6,
  },
  muscleRow: {
    gap: 3,
  },
  muscleLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  muscleLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    flex: 1,
  },
  musclePct: {
    fontSize: 11,
    fontWeight: '600',
  },
  muscleTrack: {
    height: 3,
    borderRadius: 999,
    overflow: 'hidden',
    width: '100%',
  },
  muscleFill: {
    height: 3,
    borderRadius: 999,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 9,
    borderTopWidth: 1,
    flexWrap: 'wrap',
  },
  controlActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  ctrlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  ctrlBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  ramConfirmLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
});
