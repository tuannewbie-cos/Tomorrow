// components/StudentBudgetModal.tsx — Tomorrow v4.21 0-Token Student Budget Tracker Modal
// Ember Monochrome Dark/Light Parity (DESIGN.md), maxWidth: 640, Esc to close, Split-Screen friendly

import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  ScrollView,
  TextInput,
  StyleSheet,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import {
  X,
  Wallet,
  Plus,
  Sparkles,
  Utensils,
  Car,
  BookOpen,
  Home,
  Gamepad2,
  HeartPulse,
  Receipt,
  Check,
} from 'lucide-react-native';
import { ThemeColors, ThemeMode } from '../constants/theme';
import type { FinanceGoal } from '../types/chat';
import {
  BudgetCategory,
  BudgetAlertLevel,
  StudentBudgetState,
  BUDGET_CATEGORY_SHORT_LABELS,
  createDefaultBudgetState,
  normalizeStudentBudgetState,
  parseVietnameseVndAmount,
  detectAndParseStudentBudget,
  applyBudgetActionToState,
  removeBudgetTransactions,
  updateMonthlyLimit,
  computeMonthlyBudgetSummary,
  buildStudentBudgetContextTag,
  getDateKeys,
  formatVnd,
} from '../services/studentBudgetService';

export interface StudentBudgetModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ThemeColors;
  themeMode: ThemeMode;
  budgetState?: StudentBudgetState;
  financeGoals?: FinanceGoal[];
  onUpdateBudgetState: (nextState: StudentBudgetState) => void;
  onAskJarvisOptimize?: (promptText: string, budgetContextTag: string) => void;
}

function renderCatIcon(category: BudgetCategory, color: string, size: number = 14) {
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

export const StudentBudgetModal: React.FC<StudentBudgetModalProps> = ({
  visible,
  onClose,
  theme,
  themeMode,
  budgetState,
  financeGoals,
  onUpdateBudgetState,
  onAskJarvisOptimize,
}) => {
  const isDark = themeMode === 'dark' || theme.mode === 'dark';

  const normalizedState = useMemo(
    () => normalizeStudentBudgetState(budgetState) || createDefaultBudgetState(),
    [budgetState]
  );

  const nowKeys = useMemo(() => getDateKeys(new Date()), [visible]);
  const [quickInput, setQuickInput] = useState('');
  const [limitInput, setLimitInput] = useState(formatVnd(normalizedState.monthlyLimitVnd));
  const [statusNotice, setStatusNotice] = useState<{ text: string; isError?: boolean } | null>(null);

  useEffect(() => {
    if (visible) {
      setLimitInput(formatVnd(normalizedState.monthlyLimitVnd));
      setStatusNotice(null);
    }
  }, [visible, normalizedState.monthlyLimitVnd]);

  // Hỗ trợ nhấn Esc để đóng nhanh trên Web/macOS
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [visible, onClose]);

  const summary = useMemo(
    () => computeMonthlyBudgetSummary(normalizedState, nowKeys.monthKey, new Date(), financeGoals),
    [normalizedState, nowKeys.monthKey, financeGoals]
  );

  const monthTransactions = useMemo(
    () =>
      normalizedState.transactions
        .filter((tx) => tx.monthKey === summary.monthKey)
        .sort((a, b) => b.createdAt - a.createdAt),
    [normalizedState.transactions, summary.monthKey]
  );

  const colors = {
    overlay: isDark ? 'rgba(0, 0, 0, 0.72)' : 'rgba(15, 23, 42, 0.36)',
    modalBg: isDark ? '#141416' : '#FFFFFF',
    surface: isDark ? '#1C1C1F' : '#F7F7F8',
    inputBg: isDark ? '#232327' : '#FFFFFF',
    border: isDark ? 'rgba(255, 255, 255, 0.10)' : '#E6E6EA',
    divider: isDark ? 'rgba(255, 255, 255, 0.07)' : '#ECECEF',
    trackBg: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)',
    textPrimary: isDark ? '#F4F4F5' : '#111113',
    textSecondary: isDark ? '#A1A1AA' : '#52525B',
    textMuted: isDark ? '#71717A' : '#71717A',
    positive: isDark ? '#6EE7B7' : '#15803D',
    warn: isDark ? '#FBBF24' : '#B45309',
    danger: isDark ? '#F87171' : '#B91C1C',
    ctaBg: isDark ? '#F4F4F5' : '#111113',
    ctaText: isDark ? '#111113' : '#FFFFFF',
    hoverBg: isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(0, 0, 0, 0.05)',
    monoFont: Platform.OS === 'web' ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : 'Courier',
  };

  const getAlertColor = (level: BudgetAlertLevel) => {
    if (level === 'exceeded') return colors.danger;
    if (level === 'warning_80' || level === 'pace_fast') return colors.warn;
    return colors.textPrimary;
  };

  const alertColor = getAlertColor(summary.alertLevel);
  const clampedPct = Math.min(100, Math.max(0, summary.usagePct));

  const handleSaveLimit = () => {
    const parsedAmt = parseVietnameseVndAmount(limitInput);
    if (!parsedAmt || parsedAmt < 50_000) {
      setStatusNotice({
        text: 'Nhập hạn mức hợp lệ (VD: 3.500.000đ hoặc 4tr, tối thiểu 50k).',
        isError: true,
      });
      return;
    }
    const nextState = updateMonthlyLimit(normalizedState, parsedAmt);
    onUpdateBudgetState(nextState);
    setLimitInput(formatVnd(parsedAmt));
    setStatusNotice({ text: `✓ Đã cập nhật hạn mức tháng: ${formatVnd(parsedAmt)}` });
  };

  const handleQuickAdd = () => {
    const trimmed = quickInput.trim();
    if (!trimmed) return;

    const parsed = detectAndParseStudentBudget(trimmed, new Date());
    if (!parsed || (parsed.action !== 'log_transactions' && parsed.action !== 'set_limit')) {
      setStatusNotice({
        text: 'Chưa nhận diện được khoản thu/chi. Thử kiểu: "cơm trưa 35k, cà phê 25k" hoặc "nhận học bổng 2tr".',
        isError: true,
      });
      return;
    }

    const applied = applyBudgetActionToState(normalizedState, parsed, new Date());
    onUpdateBudgetState(applied.nextState);
    setQuickInput('');

    if (applied.updatedLimitVnd) {
      setLimitInput(formatVnd(applied.updatedLimitVnd));
      setStatusNotice({ text: `✓ Đã đặt hạn mức tháng: ${formatVnd(applied.updatedLimitVnd)}` });
    } else if (applied.updatedCategoryLimit) {
      setStatusNotice({
        text: `✓ Đã đặt hạn mức ${BUDGET_CATEGORY_SHORT_LABELS[applied.updatedCategoryLimit.category]}: ${formatVnd(applied.updatedCategoryLimit.amountVnd)}`,
      });
    } else if (applied.newlyLogged.length > 0) {
      const totalAmt = applied.newlyLogged.reduce(
        (acc, tx) => acc + (tx.type === 'income' ? tx.amountVnd : -tx.amountVnd),
        0
      );
      const sign = totalAmt >= 0 ? '+' : '-';
      setStatusNotice({
        text: `✓ Đã ghi ${applied.newlyLogged.length} khoản (${sign}${formatVnd(Math.abs(totalAmt))})`,
      });
    }
  };

  const handleDeleteTx = (txId: string) => {
    const nextState = removeBudgetTransactions(normalizedState, [txId]);
    onUpdateBudgetState(nextState);
    setStatusNotice({ text: '✓ Đã xóa giao dịch khỏi sổ tháng.' });
  };

  const handleOptimizeWithJarvis = () => {
    if (!onAskJarvisOptimize) return;
    const contextTag = buildStudentBudgetContextTag(summary, [], 900);
    const promptText = `Tối ưu ngân sách sinh viên tháng ${summary.monthKey} giúp mình dựa trên tình hình chi tiêu hiện tại`;
    onClose();
    onAskJarvisOptimize(promptText, contextTag);
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlayWrapper}
      >
        <Pressable
          style={[
            styles.backdrop,
            { backgroundColor: colors.overlay },
            Platform.OS === 'web' &&
              ({
                backdropFilter: 'blur(8px)',
                WebkitBackdropFilter: 'blur(8px)',
              } as any),
          ]}
          onPress={onClose}
        />

        <View
          style={[
            styles.modalCard,
            {
              backgroundColor: colors.modalBg,
              borderColor: colors.border,
            },
            Platform.OS === 'web' &&
              ({
                animation: 'macosPalettePop 200ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
              } as any),
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.divider }]}>
            <View style={styles.headerLeft}>
              <View
                style={[
                  styles.headerIconBox,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Wallet size={16} color={colors.textPrimary} />
              </View>
              <View style={styles.headerTitleCol}>
                <Text style={[styles.headerTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                  Sổ Chi Tiêu Sinh Viên
                </Text>
                <Text style={[styles.headerSubtitle, { color: colors.textMuted }]} numberOfLines={1}>
                  {`Tháng ${summary.monthKey} • Lưu cục bộ 0-token • Tối đa 250 giao dịch`}
                </Text>
              </View>
            </View>

            <Pressable
              onPress={onClose}
              hitSlop={8}
              style={({ hovered, pressed }: any) => [
                styles.closeBtn,
                {
                  backgroundColor: hovered || pressed ? colors.hoverBg : 'transparent',
                },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <X size={16} color={colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* KHỐI 1: Tổng quan Tháng & Hạn mức */}
            <View style={[styles.sectionBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.sectionTopRow}>
                <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                  Tổng quan tháng {summary.monthKey}
                </Text>
                <View
                  style={[
                    styles.alertPill,
                    {
                      borderColor: alertColor,
                      backgroundColor: isDark
                        ? 'rgba(255, 255, 255, 0.04)'
                        : 'rgba(0, 0, 0, 0.03)',
                    },
                  ]}
                >
                  <Text style={[styles.alertPillText, { color: alertColor }]}>
                    {`${summary.alertLabel} • ${summary.usagePct}%`}
                  </Text>
                </View>
              </View>

              {/* Progress bar */}
              <View style={[styles.progressTrack, { backgroundColor: colors.trackBg }]}>
                <View
                  style={[
                    styles.progressBar,
                    {
                      width: `${clampedPct}%`,
                      backgroundColor:
                        summary.alertLevel === 'exceeded'
                          ? colors.danger
                          : summary.alertLevel === 'warning_80' || summary.alertLevel === 'pace_fast'
                          ? colors.warn
                          : colors.textPrimary,
                    },
                  ]}
                />
              </View>

              {/* 4 chỉ số tổng quan */}
              <View style={styles.statsRow}>
                <View style={[styles.statBox, { backgroundColor: colors.modalBg, borderColor: colors.border }]}>
                  <Text style={[styles.statLabel, { color: colors.textMuted }]}>Đã chi</Text>
                  <Text
                    style={[styles.statValue, { color: colors.textPrimary, fontFamily: colors.monoFont }]}
                    numberOfLines={1}
                  >
                    {formatVnd(summary.totalExpenseVnd, true)}
                  </Text>
                </View>

                <View style={[styles.statBox, { backgroundColor: colors.modalBg, borderColor: colors.border }]}>
                  <Text style={[styles.statLabel, { color: colors.textMuted }]}>Thu nhập</Text>
                  <Text
                    style={[styles.statValue, { color: colors.positive, fontFamily: colors.monoFont }]}
                    numberOfLines={1}
                  >
                    {formatVnd(summary.totalIncomeVnd, true)}
                  </Text>
                </View>

                <View style={[styles.statBox, { backgroundColor: colors.modalBg, borderColor: colors.border }]}>
                  <Text style={[styles.statLabel, { color: colors.textMuted }]}>Còn lại</Text>
                  <Text
                    style={[
                      styles.statValue,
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

                <View style={[styles.statBox, { backgroundColor: colors.modalBg, borderColor: colors.border }]}>
                  <Text style={[styles.statLabel, { color: colors.textMuted }]}>An toàn/ngày</Text>
                  <Text
                    style={[styles.statValue, { color: colors.textPrimary, fontFamily: colors.monoFont }]}
                    numberOfLines={1}
                  >
                    {`~${formatVnd(summary.dailySafeSpendVnd, true)}`}
                  </Text>
                </View>
              </View>

              {Boolean(summary.goalSynergyNote) && (
                <Text style={[styles.goalSynergyText, { color: colors.textSecondary }]}>
                  {summary.goalSynergyNote}
                </Text>
              )}

              {/* Ô chỉnh nhanh Hạn mức tháng */}
              <View style={[styles.limitEditRow, { borderTopColor: colors.divider }]}>
                <Text style={[styles.limitEditLabel, { color: colors.textSecondary }]}>
                  Hạn mức tháng:
                </Text>
                <TextInput
                  value={limitInput}
                  onChangeText={setLimitInput}
                  onSubmitEditing={handleSaveLimit}
                  placeholder="3.500.000đ"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.limitInput,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: colors.border,
                      color: colors.textPrimary,
                      fontFamily: colors.monoFont,
                    },
                    Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
                  ]}
                />
                <Pressable
                  onPress={handleSaveLimit}
                  style={({ hovered, pressed }: any) => [
                    styles.limitSaveBtn,
                    {
                      borderColor: colors.border,
                      backgroundColor: hovered || pressed ? colors.hoverBg : colors.modalBg,
                    },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Check size={13} color={colors.textPrimary} />
                  <Text style={[styles.limitSaveText, { color: colors.textPrimary }]}>Lưu</Text>
                </Pressable>
              </View>
            </View>

            {/* KHỐI 2: Ô Nhập Nhanh Ngôn Ngữ Tự Nhiên (0-token) */}
            <View style={[styles.sectionBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary, marginBottom: 8 }]}>
                Nhập nhanh ngôn ngữ tự nhiên (0-token)
              </Text>
              <View style={styles.quickAddRow}>
                <TextInput
                  value={quickInput}
                  onChangeText={setQuickInput}
                  onSubmitEditing={handleQuickAdd}
                  placeholder="VD: cơm trưa 35k, cà phê 25k hoặc nhận học bổng 2tr"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.quickInput,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: colors.border,
                      color: colors.textPrimary,
                    },
                    Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
                  ]}
                />
                <Pressable
                  onPress={handleQuickAdd}
                  style={({ pressed }) => [
                    styles.quickAddBtn,
                    {
                      backgroundColor: colors.ctaBg,
                      opacity: pressed ? 0.82 : 1,
                    },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Plus size={14} color={colors.ctaText} />
                  <Text style={[styles.quickAddBtnText, { color: colors.ctaText }]}>Ghi</Text>
                </Pressable>
              </View>

              {statusNotice && (
                <Text
                  style={[
                    styles.noticeText,
                    { color: statusNotice.isError ? colors.danger : colors.positive },
                  ]}
                >
                  {statusNotice.text}
                </Text>
              )}
            </View>

            {/* KHỐI 3: Phân bổ Danh mục & Nhật ký Giao dịch Tháng */}
            <View style={[styles.sectionBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary, marginBottom: 10 }]}>
                Phân bổ danh mục chi tiêu
              </Text>

              {summary.categoryBreakdown.length === 0 ? (
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                  Chưa có khoản chi nào trong tháng {summary.monthKey}. Hãy nhập nhanh ở trên hoặc nhắn trong chat.
                </Text>
              ) : (
                <View style={styles.catList}>
                  {summary.categoryBreakdown.map((item) => (
                    <View key={item.category} style={styles.catRow}>
                      <View style={styles.catHeader}>
                        <View style={styles.catLeft}>
                          {renderCatIcon(item.category, colors.textSecondary, 13)}
                          <Text style={[styles.catName, { color: colors.textPrimary }]}>
                            {BUDGET_CATEGORY_SHORT_LABELS[item.category]}
                          </Text>
                          <Text style={[styles.catCount, { color: colors.textMuted }]}>
                            {`(${item.count})`}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.catAmount,
                            {
                              color: item.overLimit ? colors.danger : colors.textPrimary,
                              fontFamily: colors.monoFont,
                            },
                          ]}
                        >
                          {`${formatVnd(item.amountVnd)} • ${item.sharePct}%`}
                        </Text>
                      </View>
                      <View style={[styles.catTrack, { backgroundColor: colors.trackBg }]}>
                        <View
                          style={[
                            styles.catFill,
                            {
                              width: `${Math.min(100, Math.max(3, item.sharePct))}%`,
                              backgroundColor: item.overLimit ? colors.danger : colors.textPrimary,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  ))}
                </View>
              )}

              {/* Nhật ký giao dịch tháng */}
              <View style={[styles.logDivider, { borderTopColor: colors.divider }]} />
              <Text style={[styles.sectionTitle, { color: colors.textPrimary, marginBottom: 8 }]}>
                {`Nhật ký giao dịch (${monthTransactions.length})`}
              </Text>

              {monthTransactions.length === 0 ? (
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                  Chưa có giao dịch nào trong tháng này.
                </Text>
              ) : (
                <View style={styles.txLogList}>
                  {monthTransactions.slice(0, 40).map((tx) => {
                    const isIncome = tx.type === 'income';
                    const dayShort = tx.dateStr.slice(8, 10) + '/' + tx.dateStr.slice(5, 7);
                    return (
                      <View
                        key={tx.id}
                        style={[
                          styles.txLogRow,
                          { backgroundColor: colors.modalBg, borderColor: colors.border },
                        ]}
                      >
                        <View style={styles.txLogLeft}>
                          {renderCatIcon(
                            tx.category,
                            isIncome ? colors.positive : colors.textSecondary,
                            13
                          )}
                          <View style={styles.txLogMeta}>
                            <Text style={[styles.txLogNote, { color: colors.textPrimary }]} numberOfLines={1}>
                              {tx.note}
                            </Text>
                            <Text style={[styles.txLogSub, { color: colors.textMuted }]} numberOfLines={1}>
                              {`${dayShort} • ${BUDGET_CATEGORY_SHORT_LABELS[tx.category]}`}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.txLogRight}>
                          <Text
                            style={[
                              styles.txLogAmt,
                              {
                                color: isIncome ? colors.positive : colors.textPrimary,
                                fontFamily: colors.monoFont,
                              },
                            ]}
                          >
                            {`${isIncome ? '+' : '-'}${formatVnd(tx.amountVnd)}`}
                          </Text>
                          <Pressable
                            onPress={() => handleDeleteTx(tx.id)}
                            hitSlop={6}
                            accessibilityLabel={`Xóa giao dịch ${tx.note}`}
                            style={({ hovered, pressed }: any) => [
                              styles.deleteTxBtn,
                              {
                                backgroundColor: hovered || pressed ? colors.hoverBg : 'transparent',
                              },
                              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                            ]}
                          >
                            <X size={13} color={colors.textMuted} />
                          </Pressable>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </ScrollView>

          {/* Footer CTA: Nhờ J.A.R.V.I.S. tối ưu ngân sách */}
          {onAskJarvisOptimize && (
            <View style={[styles.footer, { borderTopColor: colors.divider }]}>
              <Pressable
                onPress={handleOptimizeWithJarvis}
                style={({ pressed }) => [
                  styles.jarvisCtaBtn,
                  {
                    backgroundColor: colors.ctaBg,
                    opacity: pressed ? 0.85 : 1,
                  },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                <Sparkles size={14} color={colors.ctaText} />
                <Text style={[styles.jarvisCtaText, { color: colors.ctaText }]}>
                  ✦ Nhờ J.A.R.V.I.S. tối ưu ngân sách ↗
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlayWrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 20,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  modalCard: {
    width: '100%',
    maxWidth: 640,
    maxHeight: '88%',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.35,
    shadowRadius: 28,
    elevation: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
    gap: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  headerIconBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  headerSubtitle: {
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 1,
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyScroll: {
    flexGrow: 0,
  },
  bodyContent: {
    padding: 14,
    gap: 12,
  },
  sectionBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  sectionTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  alertPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  alertPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  progressTrack: {
    height: 7,
    borderRadius: 999,
    overflow: 'hidden',
    width: '100%',
    marginBottom: 10,
  },
  progressBar: {
    height: '100%',
    borderRadius: 999,
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  statBox: {
    flex: 1,
    minWidth: 110,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  statLabel: {
    fontSize: 10.5,
    fontWeight: '500',
    marginBottom: 2,
  },
  statValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  goalSynergyText: {
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 8,
  },
  limitEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  limitEditLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  limitInput: {
    flex: 1,
    minWidth: 0,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 9,
    fontSize: 12.5,
    fontWeight: '600',
  },
  limitSaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  limitSaveText: {
    fontSize: 12,
    fontWeight: '600',
  },
  quickAddRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quickInput: {
    flex: 1,
    minWidth: 0,
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  quickAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 9,
  },
  quickAddBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  noticeText: {
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 7,
  },
  emptyText: {
    fontSize: 12,
    lineHeight: 17,
  },
  catList: {
    gap: 8,
  },
  catRow: {
    gap: 4,
  },
  catHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  catLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  catName: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  catCount: {
    fontSize: 11,
  },
  catAmount: {
    fontSize: 12,
    fontWeight: '600',
  },
  catTrack: {
    height: 5,
    borderRadius: 999,
    overflow: 'hidden',
    width: '100%',
  },
  catFill: {
    height: '100%',
    borderRadius: 999,
  },
  logDivider: {
    borderTopWidth: 1,
    marginVertical: 12,
  },
  txLogList: {
    gap: 6,
  },
  txLogRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
    gap: 8,
  },
  txLogLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  txLogMeta: {
    flex: 1,
    minWidth: 0,
  },
  txLogNote: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  txLogSub: {
    fontSize: 11,
    marginTop: 1,
  },
  txLogRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  txLogAmt: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  deleteTxBtn: {
    width: 22,
    height: 22,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderTopWidth: 1,
  },
  jarvisCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    borderRadius: 10,
    paddingHorizontal: 14,
  },
  jarvisCtaText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
