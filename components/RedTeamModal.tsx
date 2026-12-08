// components/RedTeamModal.tsx — Tomorrow v4.24 (Day 28)
// 0-Token Red-Team Strategy Configurator & Stress-Test Preview Modal (Ember Monochrome)

import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  TextInput,
  ScrollView,
  StyleSheet,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { X, Swords } from 'lucide-react-native';
import { ThemeColors, ThemeMode } from '../constants/theme';
import {
  detectCognitiveBiases,
  extractCapitalAndLeverage,
  formatVndCompact,
  runLocalRedTeamStressTest,
  type RedTeamDomain,
  type RedTeamOptions,
} from '../services/redTeamStrategyService';

export interface RedTeamModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ThemeColors;
  themeMode: ThemeMode;
  monthlyStudentBudgetVnd?: number;
  onRunRedTeam: (thesisText: string, options: RedTeamOptions) => void;
}

const DOMAIN_TABS: Array<{ id: RedTeamDomain; label: string }> = [
  { id: 'INVESTMENT_ALLOCATION', label: 'Đầu tư' },
  { id: 'PERSONAL_FINANCE_BUDGET', label: 'Tài chính SV' },
  { id: 'PROJECT_STARTUP_CAREER', label: 'Dự án / Startup' },
  { id: 'DECISION_LOGIC_GENERAL', label: 'Quyết định chung' },
];

interface SamplePreset {
  label: string;
  domain: RedTeamDomain;
  thesis: string;
  capitalText: string;
  leverageText: string;
}

const SAMPLE_PRESETS: SamplePreset[] = [
  {
    label: 'Phân bổ vốn CP / Crypto',
    domain: 'INVESTMENT_ALLOCATION',
    thesis: 'Có nên phân bổ 20tr vào FPT và NVDA (hoặc BTC) giữ trung hạn 2 năm không?',
    capitalText: '20000000',
    leverageText: '1',
  },
  {
    label: 'Ý tưởng dự án AI sinh viên',
    domain: 'PROJECT_STARTUP_CAREER',
    thesis: 'Phản biện ý tưởng làm app AI trợ lý học tập & ghi chú cho sinh viên VN trong 3 tháng',
    capitalText: '5000000',
    leverageText: '1',
  },
  {
    label: 'Mua laptop trả góp',
    domain: 'PERSONAL_FINANCE_BUDGET',
    thesis: 'Có nên mua laptop 24tr trả góp 12 tháng khi đang là sinh viên không?',
    capitalText: '24000000',
    leverageText: '1',
  },
];

function parseFlexibleCapital(input: string): number | undefined {
  const trimmed = (input || '').trim();
  if (!trimmed) return undefined;
  const extracted = extractCapitalAndLeverage(trimmed);
  if (extracted.capitalVnd && extracted.capitalVnd > 0) {
    return extracted.capitalVnd;
  }
  const digitsOnly = trimmed.replace(/[.,\s_đvnd]/gi, '');
  const num = Number(digitsOnly);
  if (Number.isFinite(num) && num > 0) {
    return Math.round(num);
  }
  return undefined;
}

function parseFlexibleLeverage(input: string): number | undefined {
  const trimmed = (input || '').trim().replace(/x/gi, '').replace(',', '.');
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  if (Number.isFinite(num) && num >= 1 && num <= 125) {
    return Math.round(num * 10) / 10;
  }
  return undefined;
}

export const RedTeamModal: React.FC<RedTeamModalProps> = ({
  visible,
  onClose,
  theme,
  themeMode,
  monthlyStudentBudgetVnd,
  onRunRedTeam,
}) => {
  const isDark = themeMode === 'dark' || theme.mode === 'dark';

  const [domain, setDomain] = useState<RedTeamDomain>('INVESTMENT_ALLOCATION');
  const [thesis, setThesis] = useState<string>('');
  const [capitalText, setCapitalText] = useState<string>('');
  const [leverageText, setLeverageText] = useState<string>('1');

  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [visible, onClose]);

  const parsedCapitalVnd = useMemo(() => {
    const fromField = parseFlexibleCapital(capitalText);
    if (fromField) return fromField;
    return extractCapitalAndLeverage(thesis).capitalVnd;
  }, [capitalText, thesis]);

  const parsedLeverage = useMemo(() => {
    const fromField = parseFlexibleLeverage(leverageText);
    if (fromField && fromField > 1) return fromField;
    const fromThesis = extractCapitalAndLeverage(thesis).leverageMultiple;
    return fromThesis || fromField || 1;
  }, [leverageText, thesis]);

  const liveBiases = useMemo(() => detectCognitiveBiases(thesis), [thesis]);

  const stressPreview = useMemo(
    () =>
      runLocalRedTeamStressTest({
        domain,
        capitalVnd: parsedCapitalVnd,
        leverageMultiple: parsedLeverage > 1 ? parsedLeverage : undefined,
        monthlyStudentBudgetVnd,
      }),
    [domain, parsedCapitalVnd, parsedLeverage, monthlyStudentBudgetVnd]
  );

  const canSubmit = thesis.trim().length >= 6;

  const handleApplyPreset = (preset: SamplePreset) => {
    setDomain(preset.domain);
    setThesis(preset.thesis);
    setCapitalText(preset.capitalText);
    setLeverageText(preset.leverageText);
  };

  const handleSubmit = () => {
    const cleanThesis = thesis.trim();
    if (cleanThesis.length < 6) return;
    const opts: RedTeamOptions = {
      forceRedTeam: true,
      forcedDomain: domain,
      ...(parsedCapitalVnd ? { capitalVnd: parsedCapitalVnd } : {}),
      ...(parsedLeverage > 1 ? { leverageMultiple: parsedLeverage } : {}),
    };
    onClose();
    onRunRedTeam(cleanThesis, opts);
  };

  if (!visible) return null;

  // Ember Monochrome tokens
  const surfaceBg = isDark ? '#161618' : '#FFFFFF';
  const subSurfaceBg = isDark ? '#1E1E22' : '#F7F7F8';
  const inputBg = isDark ? '#111113' : '#FFFFFF';
  const borderHairline = isDark ? 'rgba(255, 255, 255, 0.10)' : '#E4E4E7';
  const dividerColor = isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(0, 0, 0, 0.07)';
  const primaryText = isDark ? '#F4F4F5' : '#111113';
  const secondaryText = isDark ? '#D4D4D8' : '#27272A';
  const mutedText = isDark ? '#8E8E93' : '#6B7280';
  const ctaBg = isDark ? '#F4F4F5' : '#111113';
  const ctaText = isDark ? '#111113' : '#FFFFFF';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
      >
        <Pressable
          style={[
            styles.backdrop,
            {
              backgroundColor: isDark ? 'rgba(0, 0, 0, 0.72)' : 'rgba(15, 23, 42, 0.35)',
            },
            Platform.OS === 'web' &&
              ({ backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' } as any),
          ]}
          onPress={onClose}
        />

        <View
          style={[
            styles.modalCard,
            {
              backgroundColor: surfaceBg,
              borderColor: borderHairline,
            },
            Platform.OS === 'web' &&
              ({
                animation: 'macosPalettePop 200ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
              } as any),
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: dividerColor }]}>
            <View style={styles.headerTitleGroup}>
              <Swords size={17} color={primaryText} />
              <Text style={[styles.headerTitle, { color: primaryText }]}>
                Phản biện Chiến lược (Red-Team Mode)
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeBtn,
                { borderColor: dividerColor },
                pressed && { opacity: 0.7 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
              hitSlop={8}
            >
              <X size={15} color={mutedText} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.scrollBody}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* 4 Tab chọn lĩnh vực đơn sắc */}
            <View style={styles.section}>
              <Text style={[styles.label, { color: mutedText }]}>LĨNH VỰC PHẢN BIỆN</Text>
              <View style={styles.tabsRow}>
                {DOMAIN_TABS.map((tab) => {
                  const active = domain === tab.id;
                  return (
                    <Pressable
                      key={tab.id}
                      onPress={() => setDomain(tab.id)}
                      style={({ pressed }) => [
                        styles.domainTab,
                        {
                          backgroundColor: active
                            ? isDark
                              ? '#2A2A30'
                              : '#111113'
                            : subSurfaceBg,
                          borderColor: active
                            ? isDark
                              ? 'rgba(255, 255, 255, 0.24)'
                              : '#111113'
                            : borderHairline,
                        },
                        pressed && { opacity: 0.78 },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Text
                        style={[
                          styles.domainTabText,
                          {
                            color: active
                              ? '#FFFFFF'
                              : secondaryText,
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {tab.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Ô nhập Luận điểm + 3 chip mẫu 1 chạm */}
            <View style={styles.section}>
              <Text style={[styles.label, { color: mutedText }]}>
                LUẬN ĐIỂM / QUYẾT ĐỊNH CẦN MỔ XẺ
              </Text>
              <TextInput
                value={thesis}
                onChangeText={setThesis}
                placeholder="VD: Có nên phân bổ 20tr vào FPT & NVDA giữ 2 năm, hay dùng đòn bẩy 3x?"
                placeholderTextColor={mutedText}
                multiline
                numberOfLines={3}
                style={[
                  styles.thesisInput,
                  {
                    backgroundColor: inputBg,
                    borderColor: borderHairline,
                    color: primaryText,
                  },
                ]}
              />

              <View style={styles.presetsRow}>
                {SAMPLE_PRESETS.map((preset) => (
                  <Pressable
                    key={preset.label}
                    onPress={() => handleApplyPreset(preset)}
                    style={({ pressed }) => [
                      styles.presetChip,
                      {
                        backgroundColor: subSurfaceBg,
                        borderColor: borderHairline,
                      },
                      pressed && { opacity: 0.72 },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Text style={[styles.presetChipText, { color: secondaryText }]}>
                      {`+ ${preset.label}`}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {liveBiases.length > 0 && (
                <View style={styles.biasPreviewRow}>
                  {liveBiases.map((b) => (
                    <View
                      key={b.code}
                      style={[
                        styles.biasPill,
                        {
                          borderColor: isDark
                            ? 'rgba(255, 255, 255, 0.18)'
                            : 'rgba(0, 0, 0, 0.16)',
                        },
                      ]}
                    >
                      <Text style={[styles.biasPillText, { color: primaryText }]}>
                        {`⚠ ${b.label}`}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>

            {/* 2 ô số tùy chọn (0-token Preview) */}
            <View style={styles.numericRow}>
              <View style={styles.numericCol}>
                <Text style={[styles.label, { color: mutedText }]}>
                  SỐ VỐN / CHI PHÍ (VNĐ)
                </Text>
                <TextInput
                  value={capitalText}
                  onChangeText={setCapitalText}
                  placeholder="VD: 20000000 hoặc 20tr"
                  placeholderTextColor={mutedText}
                  keyboardType="default"
                  style={[
                    styles.numInput,
                    {
                      backgroundColor: inputBg,
                      borderColor: borderHairline,
                      color: primaryText,
                    },
                  ]}
                />
              </View>
              <View style={[styles.numericCol, { maxWidth: 155 }]}>
                <Text style={[styles.label, { color: mutedText }]}>
                  ĐÒN BẨY (X, MẶC ĐỊNH 1X)
                </Text>
                <TextInput
                  value={leverageText}
                  onChangeText={setLeverageText}
                  placeholder="1"
                  placeholderTextColor={mutedText}
                  keyboardType="numeric"
                  style={[
                    styles.numInput,
                    {
                      backgroundColor: inputBg,
                      borderColor: borderHairline,
                      color: primaryText,
                    },
                  ]}
                />
              </View>
            </View>

            {/* Bảng xem trước Stress-Test 0-token tức thì */}
            <View
              style={[
                styles.previewBox,
                {
                  backgroundColor: subSurfaceBg,
                  borderColor: borderHairline,
                },
              ]}
            >
              <View style={styles.previewHeader}>
                <Text style={[styles.label, { color: mutedText }]}>
                  XEM TRƯỚC STRESS-TEST (0-TOKEN CỤC BỘ)
                </Text>
                {parsedCapitalVnd ? (
                  <Text style={[styles.previewCapital, { color: primaryText }]}>
                    {formatVndCompact(parsedCapitalVnd)}
                  </Text>
                ) : null}
              </View>

              <View style={styles.previewScenarios}>
                {stressPreview.scenarios.map((row) => {
                  const pctStr = `${row.returnPct > 0 ? '+' : ''}${row.returnPct}%`;
                  const detailStr =
                    row.recoveryNeededPct !== undefined
                      ? `cần +${row.recoveryNeededPct}% hòa vốn`
                      : row.endingAmountVnd !== undefined
                        ? formatVndCompact(row.endingAmountVnd)
                        : '—';
                  return (
                    <View
                      key={row.label}
                      style={[
                        styles.previewCell,
                        {
                          backgroundColor: surfaceBg,
                          borderColor: dividerColor,
                        },
                      ]}
                    >
                      <Text style={[styles.previewCellLabel, { color: mutedText }]}>
                        {row.label}
                      </Text>
                      <Text style={[styles.previewCellVal, { color: primaryText }]}>
                        {pctStr}
                      </Text>
                      <Text
                        style={[styles.previewCellSub, { color: mutedText }]}
                        numberOfLines={1}
                      >
                        {detailStr}
                      </Text>
                    </View>
                  );
                })}
              </View>

              <Text style={[styles.previewSummary, { color: secondaryText }]}>
                {stressPreview.summaryNote}
              </Text>
            </View>

            {/* Nút hành động chính */}
            <Pressable
              onPress={handleSubmit}
              disabled={!canSubmit}
              style={({ pressed }) => [
                styles.ctaButton,
                {
                  backgroundColor: ctaBg,
                  opacity: !canSubmit ? 0.42 : pressed ? 0.85 : 1,
                },
                Platform.OS === 'web' &&
                  ({ cursor: canSubmit ? 'pointer' : 'not-allowed' } as any),
              ]}
            >
              <Text style={[styles.ctaText, { color: ctaText }]}>
                ⚔️ Chạy Phản biện cùng J.A.R.V.I.S. ↗
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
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
    maxWidth: 600,
    maxHeight: '90%',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.35,
    shadowRadius: 28,
    elevation: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    width: '100%',
  },
  scrollContent: {
    padding: 18,
    gap: 14,
  },
  section: {
    gap: 7,
  },
  label: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.45,
  },
  tabsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  domainTab: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 6.5,
  },
  domainTabText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  thesisInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 74,
    fontSize: 13.5,
    lineHeight: 20,
    textAlignVertical: 'top',
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  presetChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4.5,
  },
  presetChipText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  biasPreviewRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 2,
  },
  biasPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  biasPillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  numericRow: {
    flexDirection: 'row',
    gap: 10,
  },
  numericCol: {
    flex: 1,
    gap: 6,
    minWidth: 0,
  },
  numInput: {
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  previewBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 9,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  previewCapital: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  previewScenarios: {
    flexDirection: 'row',
    gap: 8,
  },
  previewCell: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 7,
    gap: 2,
  },
  previewCellLabel: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  previewCellVal: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  previewCellSub: {
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
  },
  previewSummary: {
    fontSize: 11.5,
    lineHeight: 16.5,
    fontVariant: ['tabular-nums'],
  },
  ctaButton: {
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  ctaText: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
});

export default RedTeamModal;
