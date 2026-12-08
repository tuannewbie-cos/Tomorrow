import React, { useState } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
  LayoutChangeEvent,
} from 'react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import {
  formatVndCompact,
  type RedTeamDomain,
  type RedTeamMessageMeta,
} from '../services/redTeamStrategyService';

export interface RedTeamStrategyCardProps {
  meta: RedTeamMessageMeta;
  theme?: ThemeColors;
  compact?: boolean;
  onTightenKillCriteria?: (meta: RedTeamMessageMeta) => void;
  onReverseRedTeam?: (meta: RedTeamMessageMeta) => void;
}

const DOMAIN_SHORT_LABELS: Record<RedTeamDomain, string> = {
  INVESTMENT_ALLOCATION: 'Đầu tư',
  PERSONAL_FINANCE_BUDGET: 'Tài chính SV',
  PROJECT_STARTUP_CAREER: 'Dự án',
  DECISION_LOGIC_GENERAL: 'Chiến lược',
};

const RISK_LABELS: Record<RedTeamMessageMeta['riskLevel'], string> = {
  HIGH: 'Rủi ro: Cao',
  MEDIUM: 'Rủi ro: Trung bình',
  CONTROLLED: 'Rủi ro: Kiểm soát',
};

export const RedTeamStrategyCard: React.FC<RedTeamStrategyCardProps> = React.memo(
  ({
    meta,
    theme = DARK_THEME,
    compact = false,
    onTightenKillCriteria,
    onReverseRedTeam,
  }) => {
    const [expanded, setExpanded] = useState<boolean>(true);
    const [cardWidth, setCardWidth] = useState<number>(compact ? 340 : 600);

    const isDark = theme.mode === 'dark';
    const isNarrow = compact || cardWidth < 420;

    // Ember Monochrome surface & contrast tokens (strict DESIGN.md parity)
    const cardBg = isDark ? 'rgba(255, 255, 255, 0.03)' : '#FAFAFB';
    const subCardBg = isDark ? 'rgba(255, 255, 255, 0.025)' : '#FFFFFF';
    const borderHairline = isDark ? '#2E2E2E' : '#E5E7EB';
    const dividerColor = isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(0, 0, 0, 0.07)';
    const primaryText = isDark ? '#F4F4F5' : '#111113';
    const secondaryText = isDark ? '#D4D4D8' : '#27272A';
    const mutedText = isDark ? '#8E8E93' : '#6B7280';

    const riskBadgeBg =
      meta.riskLevel === 'HIGH'
        ? isDark
          ? 'rgba(255, 255, 255, 0.12)'
          : 'rgba(17, 17, 19, 0.09)'
        : isDark
          ? 'rgba(255, 255, 255, 0.05)'
          : 'rgba(0, 0, 0, 0.04)';

    const riskBadgeBorder =
      meta.riskLevel === 'HIGH'
        ? isDark
          ? 'rgba(255, 255, 255, 0.28)'
          : 'rgba(17, 17, 19, 0.25)'
        : borderHairline;

    const handleLayout = (e: LayoutChangeEvent) => {
      const w = e.nativeEvent.layout.width;
      if (w > 0 && Math.abs(w - cardWidth) > 8) {
        setCardWidth(w);
      }
    };

    const domainLabel = DOMAIN_SHORT_LABELS[meta.domain] || 'Chiến lược';
    const riskLabel = RISK_LABELS[meta.riskLevel] || 'Rủi ro: Trung bình';
    const sourceSuffix = meta.evidenceCount > 0 ? ` • ${meta.evidenceCount} nguồn` : '';

    return (
      <View
        onLayout={handleLayout}
        style={[
          styles.wrapper,
          {
            backgroundColor: cardBg,
            borderColor: borderHairline,
          },
        ]}
      >
        {/* Header thu gọn / mở rộng */}
        <Pressable
          onPress={() => setExpanded((prev) => !prev)}
          style={({ pressed }) => [
            styles.headerRow,
            isNarrow && styles.headerRowCompact,
            pressed && { opacity: 0.78 },
            Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
          ]}
          accessibilityRole="button"
          accessibilityLabel="Thu gọn hoặc mở rộng thẻ Phản biện Chiến lược"
        >
          <View style={styles.headerLeft}>
            <Text style={[styles.headerTitle, { color: primaryText }]} numberOfLines={1}>
              ⚔️ RED-TEAM STRATEGY
            </Text>
            <View
              style={[
                styles.domainPill,
                {
                  borderColor: dividerColor,
                  backgroundColor: isDark
                    ? 'rgba(255, 255, 255, 0.06)'
                    : 'rgba(0, 0, 0, 0.045)',
                },
              ]}
            >
              <Text style={[styles.domainPillText, { color: secondaryText }]} numberOfLines={1}>
                {domainLabel}
              </Text>
            </View>
          </View>

          <View style={styles.headerRight}>
            <View
              style={[
                styles.riskBadge,
                {
                  backgroundColor: riskBadgeBg,
                  borderColor: riskBadgeBorder,
                },
              ]}
            >
              <Text style={[styles.riskBadgeText, { color: primaryText }]} numberOfLines={1}>
                {`${riskLabel}${sourceSuffix}`}
              </Text>
            </View>
            <Text style={[styles.chevron, { color: mutedText }]}>
              {expanded ? '▴' : '▾'}
            </Text>
          </View>
        </Pressable>

        {expanded && (
          <View style={[styles.body, { borderTopColor: dividerColor }]}>
            {/* Hàng cảnh báo thiên kiến (chỉ hiện khi phát hiện) */}
            {meta.detectedBiases && meta.detectedBiases.length > 0 && (
              <View style={styles.biasRow}>
                {meta.detectedBiases.map((b, idx) => (
                  <View
                    key={`bias-${b.code}-${idx}`}
                    style={[
                      styles.biasPill,
                      {
                        borderColor: isDark
                          ? 'rgba(255, 255, 255, 0.16)'
                          : 'rgba(0, 0, 0, 0.15)',
                        backgroundColor: isDark
                          ? 'rgba(255, 255, 255, 0.04)'
                          : 'rgba(0, 0, 0, 0.03)',
                      },
                    ]}
                  >
                    <Text style={[styles.biasPillText, { color: primaryText }]} numberOfLines={1}>
                      {`⚠ ${b.label}`}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {/* Lưới 2 cột cân bằng (tự xếp dọc 1 cột nếu pane < 420px) */}
            <View style={[styles.matrixGrid, isNarrow && styles.matrixGridStacked]}>
              {/* Cột 1: Steelman / Cơ hội */}
              <View
                style={[
                  styles.matrixCol,
                  {
                    backgroundColor: subCardBg,
                    borderColor: dividerColor,
                  },
                ]}
              >
                <Text style={[styles.colHeader, { color: mutedText }]}>
                  + CƠ HỘI • STEELMAN
                </Text>
                <View style={styles.pointsList}>
                  {(meta.bullPoints || []).slice(0, 3).map((pt, idx) => (
                    <Text
                      key={`bull-${idx}`}
                      style={[styles.pointText, { color: secondaryText }]}
                    >
                      {`• ${pt}`}
                    </Text>
                  ))}
                </View>
              </View>

              {/* Cột 2: Red-Team / Rủi ro */}
              <View
                style={[
                  styles.matrixCol,
                  {
                    backgroundColor: subCardBg,
                    borderColor: dividerColor,
                  },
                ]}
              >
                <Text style={[styles.colHeader, { color: primaryText }]}>
                  − RỦI RO • RED-TEAM
                </Text>
                <View style={styles.pointsList}>
                  {(meta.bearPoints || []).slice(0, 3).map((pt, idx) => (
                    <Text
                      key={`bear-${idx}`}
                      style={[styles.pointText, { color: secondaryText }]}
                    >
                      {`• ${pt}`}
                    </Text>
                  ))}
                </View>
              </View>
            </View>

            {/* Điều kiện dừng cốt lõi (nếu có) */}
            {Boolean(meta.killCriteria) && (
              <View
                style={[
                  styles.killBox,
                  {
                    borderColor: dividerColor,
                    backgroundColor: isDark
                      ? 'rgba(255, 255, 255, 0.02)'
                      : 'rgba(0, 0, 0, 0.02)',
                  },
                ]}
              >
                <Text style={[styles.killText, { color: secondaryText }]} numberOfLines={2}>
                  <Text style={{ color: primaryText, fontWeight: '700' }}>
                    Điều kiện dừng:{' '}
                  </Text>
                  {meta.killCriteria}
                </Text>
              </View>
            )}

            {/* Khối Stress-Test Định lượng (chỉ hiện khi có stressTest) */}
            {meta.stressTest && meta.stressTest.scenarios && meta.stressTest.scenarios.length > 0 && (
              <View
                style={[
                  styles.stressBox,
                  {
                    borderColor: dividerColor,
                    backgroundColor: subCardBg,
                  },
                ]}
              >
                <View style={styles.stressHeaderRow}>
                  <Text style={[styles.stressTitle, { color: mutedText }]}>
                    STRESS-TEST ĐỊNH LƯỢNG (CỤC BỘ)
                  </Text>
                  {meta.stressTest.capitalVnd ? (
                    <Text style={[styles.stressMeta, { color: mutedText }]}>
                      {`Vốn: ${formatVndCompact(meta.stressTest.capitalVnd)}${
                        meta.stressTest.leverageMultiple
                          ? ` • ${meta.stressTest.leverageMultiple}x`
                          : ''
                      }`}
                    </Text>
                  ) : null}
                </View>

                <View style={[styles.scenariosRow, isNarrow && styles.scenariosRowStacked]}>
                  {meta.stressTest.scenarios.map((row, idx) => {
                    const pctStr = `${row.returnPct > 0 ? '+' : ''}${row.returnPct}%`;
                    const extra =
                      row.recoveryNeededPct !== undefined
                        ? `cần +${row.recoveryNeededPct}% hòa vốn`
                        : row.endingAmountVnd !== undefined
                          ? formatVndCompact(row.endingAmountVnd)
                          : '';
                    return (
                      <View
                        key={`sc-${row.label}-${idx}`}
                        style={[
                          styles.scenarioCell,
                          {
                            borderColor: dividerColor,
                            backgroundColor: isDark
                              ? 'rgba(255, 255, 255, 0.02)'
                              : 'rgba(0, 0, 0, 0.018)',
                          },
                        ]}
                      >
                        <Text style={[styles.scenarioLabel, { color: mutedText }]} numberOfLines={1}>
                          {row.label}
                        </Text>
                        <Text
                          style={[
                            styles.scenarioValue,
                            {
                              color: row.returnPct < 0 ? primaryText : secondaryText,
                            },
                          ]}
                          numberOfLines={1}
                        >
                          {pctStr}
                        </Text>
                        {Boolean(extra) && (
                          <Text style={[styles.scenarioSub, { color: mutedText }]} numberOfLines={1}>
                            {extra}
                          </Text>
                        )}
                      </View>
                    );
                  })}
                </View>

                {(meta.stressTest.liquidationDropPct !== undefined ||
                  meta.stressTest.studentRunwayMonthsAtRisk !== undefined) && (
                  <Text style={[styles.stressWarningLine, { color: primaryText }]}>
                    {[
                      meta.stressTest.liquidationDropPct !== undefined
                        ? `Ngưỡng cháy TK (${meta.stressTest.leverageMultiple}x): giảm −${meta.stressTest.liquidationDropPct}%`
                        : '',
                      meta.stressTest.studentRunwayMonthsAtRisk !== undefined
                        ? `Runway SV ảnh hưởng: ${meta.stressTest.studentRunwayMonthsAtRisk} tháng sinh hoạt`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </Text>
                )}
              </View>
            )}

            {/* Hàng nút 1 chạm siêu mảnh ở chân thẻ */}
            {(onTightenKillCriteria || onReverseRedTeam) && (
              <View style={styles.actionsRow}>
                {onTightenKillCriteria && (
                  <Pressable
                    onPress={() => onTightenKillCriteria(meta)}
                    style={({ pressed }) => [
                      styles.actionBtn,
                      {
                        borderColor: borderHairline,
                        backgroundColor: isDark
                          ? 'rgba(255, 255, 255, 0.05)'
                          : 'rgba(0, 0, 0, 0.035)',
                      },
                      pressed && { opacity: 0.72 },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Text style={[styles.actionBtnText, { color: primaryText }]}>
                      🎯 Siết điều kiện dừng
                    </Text>
                  </Pressable>
                )}
                {onReverseRedTeam && (
                  <Pressable
                    onPress={() => onReverseRedTeam(meta)}
                    style={({ pressed }) => [
                      styles.actionBtn,
                      {
                        borderColor: borderHairline,
                        backgroundColor: isDark
                          ? 'rgba(255, 255, 255, 0.05)'
                          : 'rgba(0, 0, 0, 0.035)',
                      },
                      pressed && { opacity: 0.72 },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Text style={[styles.actionBtnText, { color: primaryText }]}>
                      🔄 Đảo chiều phản biện
                    </Text>
                  </Pressable>
                )}
              </View>
            )}
          </View>
        )}
      </View>
    );
  }
);

const styles = StyleSheet.create({
  wrapper: {
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 10,
    width: '100%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 11,
    paddingVertical: 8,
    gap: 8,
    flexWrap: 'wrap',
  },
  headerRowCompact: {
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.45,
  },
  domainPill: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  domainPillText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  riskBadge: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  riskBadgeText: {
    fontSize: 10.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  chevron: {
    fontSize: 11,
    fontWeight: '600',
  },
  body: {
    borderTopWidth: 1,
    padding: 10,
    gap: 8,
  },
  biasRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  biasPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
  },
  biasPillText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  matrixGrid: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
  },
  matrixGridStacked: {
    flexDirection: 'column',
  },
  matrixCol: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 8,
    gap: 5,
  },
  colHeader: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  pointsList: {
    gap: 4,
  },
  pointText: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
  },
  killBox: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  killText: {
    fontSize: 11.5,
    lineHeight: 16.5,
  },
  stressBox: {
    borderWidth: 1,
    borderRadius: 9,
    padding: 8,
    gap: 6,
  },
  stressHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    flexWrap: 'wrap',
  },
  stressTitle: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  stressMeta: {
    fontSize: 10.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  scenariosRow: {
    flexDirection: 'row',
    gap: 6,
  },
  scenariosRowStacked: {
    flexDirection: 'column',
  },
  scenarioCell: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 5,
    gap: 1.5,
  },
  scenarioLabel: {
    fontSize: 10,
    fontWeight: '600',
  },
  scenarioValue: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  scenarioSub: {
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  stressWarningLine: {
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 15,
    fontVariant: ['tabular-nums'],
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 2,
  },
  actionBtn: {
    borderWidth: 1,
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  actionBtnText: {
    fontSize: 11,
    fontWeight: '600',
  },
});

export default RedTeamStrategyCard;
