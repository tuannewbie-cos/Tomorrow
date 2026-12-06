// components/StudentBudgetCard.tsx — Tomorrow v4.21 Inline Student Budget Receipt HUD Card
// Ember Monochrome Dark/Light Parity (DESIGN.md), 0-token local render inside AI ChatBubble

import React from 'react';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import {
  Utensils,
  Car,
  BookOpen,
  Home,
  Gamepad2,
  HeartPulse,
  Receipt,
  Wallet,
  ArrowUpRight,
  Undo2,
  Check,
} from 'lucide-react-native';
import { ThemeColors } from '../constants/theme';
import {
  BudgetCategory,
  BudgetAlertLevel,
  StudentBudgetMessagePayload,
  BUDGET_CATEGORY_SHORT_LABELS,
  formatVnd,
} from '../services/studentBudgetService';

export interface StudentBudgetCardProps {
  payload: StudentBudgetMessagePayload;
  theme: ThemeColors;
  compact?: boolean;
  onOpenBudgetModal?: () => void;
  onUndoLogged?: (txIds: string[]) => void;
}

function renderCategoryIcon(category: BudgetCategory, color: string, size: number = 13) {
  switch (category) {
    case 'food':
      return <Utensils size={size} color={color} />;
    case 'transport':
      return <Car size={size} color={color} />;
    case 'study':
      return <BookOpen size={size} color={color} />;
    case 'housing':
      return <Home size={size} color={color} />;
    case 'entertainment':
      return <Gamepad2 size={size} color={color} />;
    case 'health':
      return <HeartPulse size={size} color={color} />;
    case 'income':
      return <Wallet size={size} color={color} />;
    case 'other_expense':
    default:
      return <Receipt size={size} color={color} />;
  }
}

export const StudentBudgetCard: React.FC<StudentBudgetCardProps> = ({
  payload,
  theme,
  compact = false,
  onOpenBudgetModal,
  onUndoLogged,
}) => {
  const isDark = theme.mode === 'dark';

  const colors = {
    cardBg: isDark ? '#1A1A1D' : '#FFFFFF',
    tileBg: isDark ? '#222226' : '#F7F7F8',
    trackBg: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)',
    border: isDark ? 'rgba(255, 255, 255, 0.09)' : '#E6E6EA',
    divider: isDark ? 'rgba(255, 255, 255, 0.06)' : '#ECECEF',
    textPrimary: isDark ? '#F4F4F5' : '#111113',
    textSecondary: isDark ? '#A1A1AA' : '#52525B',
    textMuted: isDark ? '#71717A' : '#71717A',
    positive: isDark ? '#6EE7B7' : '#15803D',
    warn: isDark ? '#FBBF24' : '#B45309',
    danger: isDark ? '#F87171' : '#B91C1C',
    neutralBar: isDark ? '#E4E4E7' : '#18181B',
    hoverBg: isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(0, 0, 0, 0.05)',
    monoFont: Platform.OS === 'web' ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : 'Courier',
  };

  const { summary, newlyLogged, updatedLimitVnd, updatedCategoryLimit, undone } = payload;

  const getAlertAccent = (level: BudgetAlertLevel): string => {
    if (level === 'exceeded') return colors.danger;
    if (level === 'warning_80' || level === 'pace_fast') return colors.warn;
    return colors.textPrimary;
  };

  const getProgressFillColor = (level: BudgetAlertLevel): string => {
    if (level === 'exceeded') return colors.danger;
    if (level === 'warning_80' || level === 'pace_fast') return colors.warn;
    return colors.neutralBar;
  };

  const clampedPct = Math.min(100, Math.max(0, summary.usagePct));
  const alertColor = getAlertAccent(summary.alertLevel);
  const progressFill = getProgressFillColor(summary.alertLevel);
  const canUndo = Boolean(!undone && newlyLogged.length > 0 && onUndoLogged);

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.cardBg,
          borderColor: colors.border,
          padding: compact ? 11 : 14,
        },
      ]}
    >
      {/* Header: BUDGET HUD • YYYY-MM + trạng thái lưu cục bộ */}
      <View style={[styles.headerRow, { borderBottomColor: colors.divider }]}>
        <Text
          style={[
            styles.hudLabel,
            { color: colors.textPrimary, fontFamily: colors.monoFont },
          ]}
          numberOfLines={1}
        >
          {`BUDGET HUD • ${summary.monthKey}`}
        </Text>

        <View style={styles.savedBadge}>
          <Check size={11} color={undone ? colors.textMuted : colors.positive} />
          <Text
            style={[
              styles.savedText,
              { color: undone ? colors.textMuted : colors.positive },
            ]}
            numberOfLines={1}
          >
            {undone ? 'Đã hoàn tác' : 'Đã lưu cục bộ'}
          </Text>
        </View>
      </View>

      {/* Dòng xác nhận giao dịch vừa ghi (nếu có) */}
      {newlyLogged.length > 0 && (
        <View style={styles.txList}>
          {newlyLogged.map((tx) => {
            const isIncome = tx.type === 'income';
            const sign = isIncome ? '+' : '-';
            const amountColor = undone
              ? colors.textMuted
              : isIncome
              ? colors.positive
              : colors.textPrimary;

            return (
              <View
                key={tx.id}
                style={[
                  styles.txRow,
                  {
                    backgroundColor: colors.tileBg,
                    borderColor: colors.border,
                    opacity: undone ? 0.55 : 1,
                  },
                ]}
              >
                <View style={styles.txLeft}>
                  <View
                    style={[
                      styles.iconWrap,
                      {
                        backgroundColor: isDark
                          ? 'rgba(255, 255, 255, 0.06)'
                          : 'rgba(0, 0, 0, 0.05)',
                      },
                    ]}
                  >
                    {renderCategoryIcon(
                      tx.category,
                      isIncome ? colors.positive : colors.textSecondary,
                      13
                    )}
                  </View>
                  <View style={styles.txMeta}>
                    <Text
                      style={[
                        styles.txNote,
                        { color: colors.textPrimary },
                        undone && { textDecorationLine: 'line-through' },
                      ]}
                      numberOfLines={1}
                    >
                      {tx.note}
                    </Text>
                    <Text style={[styles.txCategory, { color: colors.textMuted }]} numberOfLines={1}>
                      {BUDGET_CATEGORY_SHORT_LABELS[tx.category]}
                    </Text>
                  </View>
                </View>

                <Text
                  style={[
                    styles.txAmount,
                    { color: amountColor, fontFamily: colors.monoFont },
                    undone && { textDecorationLine: 'line-through' },
                  ]}
                  numberOfLines={1}
                >
                  {`${sign}${formatVnd(tx.amountVnd)}`}
                </Text>
              </View>
            );
          })}
        </View>
      )}

      {/* Dòng xác nhận cập nhật hạn mức (nếu là thao tác set_limit) */}
      {(updatedLimitVnd || updatedCategoryLimit) && (
        <View
          style={[
            styles.limitNoticeRow,
            { backgroundColor: colors.tileBg, borderColor: colors.border },
          ]}
        >
          <Wallet size={13} color={colors.textSecondary} />
          <Text style={[styles.limitNoticeText, { color: colors.textPrimary }]} numberOfLines={1}>
            {updatedCategoryLimit
              ? `Hạn mức ${BUDGET_CATEGORY_SHORT_LABELS[updatedCategoryLimit.category]}: ${formatVnd(updatedCategoryLimit.amountVnd)}/tháng`
              : `Hạn mức tháng mới: ${formatVnd(updatedLimitVnd || summary.monthlyLimitVnd)}`}
          </Text>
        </View>
      )}

      {/* Thanh tiến độ ngân sách tháng */}
      <View style={styles.progressSection}>
        <View style={styles.progressHeader}>
          <Text style={[styles.progressLabel, { color: colors.textSecondary }]} numberOfLines={1}>
            {`Đã chi ${formatVnd(summary.totalExpenseVnd)} / ${formatVnd(summary.monthlyLimitVnd)}`}
          </Text>
          <Text
            style={[
              styles.progressPct,
              { color: alertColor, fontFamily: colors.monoFont },
            ]}
          >
            {`${summary.usagePct}%`}
          </Text>
        </View>

        <View style={[styles.progressTrack, { backgroundColor: colors.trackBg }]}>
          <View
            style={[
              styles.progressBar,
              {
                width: `${clampedPct}%`,
                backgroundColor: progressFill,
              },
            ]}
          />
        </View>
      </View>

      {/* Dải 3 chỉ số nhỏ: Còn lại | An toàn/ngày | Nhịp tiêu */}
      <View style={styles.metricsGrid}>
        <View style={[styles.metricTile, { backgroundColor: colors.tileBg, borderColor: colors.border }]}>
          <Text style={[styles.metricLabel, { color: colors.textMuted }]} numberOfLines={1}>
            Còn lại
          </Text>
          <Text
            style={[
              styles.metricValue,
              {
                color: summary.remainingBudgetVnd < 0 ? colors.danger : colors.textPrimary,
                fontFamily: colors.monoFont,
              },
            ]}
            numberOfLines={1}
          >
            {formatVnd(summary.remainingBudgetVnd, true)}
          </Text>
        </View>

        <View style={[styles.metricTile, { backgroundColor: colors.tileBg, borderColor: colors.border }]}>
          <Text style={[styles.metricLabel, { color: colors.textMuted }]} numberOfLines={1}>
            An toàn/ngày
          </Text>
          <Text
            style={[
              styles.metricValue,
              { color: colors.textPrimary, fontFamily: colors.monoFont },
            ]}
            numberOfLines={1}
          >
            {`~${formatVnd(summary.dailySafeSpendVnd, true)}/ngày`}
          </Text>
        </View>

        <View style={[styles.metricTile, { backgroundColor: colors.tileBg, borderColor: colors.border }]}>
          <Text style={[styles.metricLabel, { color: colors.textMuted }]} numberOfLines={1}>
            Nhịp tiêu
          </Text>
          <Text
            style={[
              styles.metricValue,
              { color: alertColor },
            ]}
            numberOfLines={1}
          >
            {summary.alertLabel}
          </Text>
        </View>
      </View>

      {/* Ghi chú đồng bộ mục tiêu tiết kiệm (nếu có trong Memory Vault) */}
      {Boolean(summary.goalSynergyNote) && (
        <Text style={[styles.goalNote, { color: colors.textSecondary }]} numberOfLines={2}>
          {summary.goalSynergyNote}
        </Text>
      )}

      {/* Hàng nút hành động siêu gọn: Mở Sổ Chi Tiêu ↗ + Hoàn tác */}
      <View style={[styles.footerActions, { borderTopColor: colors.divider }]}>
        {onOpenBudgetModal && (
          <Pressable
            onPress={onOpenBudgetModal}
            style={({ hovered, pressed }: any) => [
              styles.actionBtn,
              {
                borderColor: colors.border,
                backgroundColor: hovered || pressed ? colors.hoverBg : 'transparent',
              },
              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
            ]}
          >
            <Text style={[styles.actionBtnText, { color: colors.textPrimary }]}>
              Mở Sổ Chi Tiêu
            </Text>
            <ArrowUpRight size={13} color={colors.textSecondary} />
          </Pressable>
        )}

        {canUndo && (
          <Pressable
            onPress={() => onUndoLogged?.(newlyLogged.map((tx) => tx.id))}
            style={({ hovered, pressed }: any) => [
              styles.undoBtn,
              {
                backgroundColor: hovered || pressed ? colors.hoverBg : 'transparent',
              },
              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
            ]}
          >
            <Undo2 size={12} color={colors.textSecondary} />
            <Text style={[styles.undoBtnText, { color: colors.textSecondary }]}>
              Hoàn tác
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: 1,
    width: '100%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
    marginBottom: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  hudLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    flexShrink: 1,
  },
  savedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  savedText: {
    fontSize: 11,
    fontWeight: '600',
  },
  txList: {
    gap: 6,
    marginBottom: 10,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    gap: 8,
  },
  txLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  iconWrap: {
    width: 24,
    height: 24,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  txMeta: {
    flex: 1,
    minWidth: 0,
  },
  txNote: {
    fontSize: 13,
    fontWeight: '600',
  },
  txCategory: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 1,
  },
  txAmount: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 0,
  },
  limitNoticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 10,
  },
  limitNoticeText: {
    fontSize: 12.5,
    fontWeight: '600',
    flex: 1,
  },
  progressSection: {
    marginBottom: 10,
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
    gap: 8,
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '500',
    flexShrink: 1,
  },
  progressPct: {
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 0,
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
    width: '100%',
  },
  progressBar: {
    height: '100%',
    borderRadius: 999,
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 8,
  },
  metricTile: {
    flex: 1,
    minWidth: 0,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  metricLabel: {
    fontSize: 10.5,
    fontWeight: '500',
    marginBottom: 2,
  },
  metricValue: {
    fontSize: 12,
    fontWeight: '700',
  },
  goalNote: {
    fontSize: 11.5,
    lineHeight: 16,
    marginBottom: 8,
  },
  footerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    gap: 8,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  undoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  undoBtnText: {
    fontSize: 12,
    fontWeight: '500',
  },
});
