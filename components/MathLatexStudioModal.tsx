// components/MathLatexStudioModal.tsx — Tomorrow v4.28 (Day 32 — Phase 3 STEM Lab)
// Ember Monochrome 0-Token Real-time KaTeX Formula Studio & Chemistry (\ce/\pu) Preview Modal (Cmd + K).
// Supports 5 STEM presets, real-time syntax diagnostics (< 5ms), 1-tap LaTeX copy, and chat handoff.

import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  ScrollView,
  TextInput,
  StyleSheet,
  Platform,
} from 'react-native';
import {
  X,
  Sigma,
  Copy,
  Check,
  ArrowUpRight,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react-native';
import { ThemeColors, ThemeMode } from '../constants/theme';
import { MathFormulaView } from './MathFormulaView';
import { copyToClipboard } from './RichMarkdownView';
import {
  ensureKatexStylesLoaded,
  renderMathToHtml,
} from '../services/mathLatexService';

export interface MathLatexStudioModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ThemeColors;
  themeMode: ThemeMode;
  onSendToChat?: (promptText: string) => void;
}

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

interface MathPreset {
  id: string;
  label: string;
  formula: string;
}

const MATH_STUDIO_PRESETS: MathPreset[] = [
  {
    id: 'matrix',
    label: 'Ma trận',
    formula:
      '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}^{-1} = \\frac{1}{ad-bc}\\begin{pmatrix} d & -b \\\\ -c & a \\end{pmatrix}',
  },
  {
    id: 'integral',
    label: 'Tích phân',
    formula: '\\int_{-\\infty}^{+\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}',
  },
  {
    id: 'maxwell',
    label: 'Hệ PT / Maxwell',
    formula: [
      '\\begin{cases}',
      '\\nabla \\cdot \\mathbf{E} = \\dfrac{\\rho}{\\varepsilon_0} \\\\',
      '\\nabla \\times \\mathbf{B} = \\mu_0 \\mathbf{J} + \\mu_0 \\varepsilon_0 \\dfrac{\\partial \\mathbf{E}}{\\partial t}',
      '\\end{cases}',
    ].join('\n'),
  },
  {
    id: 'chemistry',
    label: 'Hóa học (\\ce)',
    formula: [
      '\\begin{aligned}',
      '&\\ce{Fe2(SO4)3 + 6NaOH -> 2Fe(OH)3 v + 3Na2SO4} \\\\',
      '&\\ce{N2 + 3H2 <=>[\\text{xt}, t^\\circ] 2NH3}',
      '\\end{aligned}',
    ].join('\n'),
  },
  {
    id: 'quantum',
    label: 'Lượng tử',
    formula:
      'i\\hbar \\frac{\\partial}{\\partial t}\\Psi(\\mathbf{r}, t) = \\left[-\\frac{\\hbar^2}{2m}\\nabla^2 + V(\\mathbf{r}, t)\\right]\\Psi(\\mathbf{r}, t)',
  },
];

export const MathLatexStudioModal: React.FC<MathLatexStudioModalProps> = ({
  visible,
  onClose,
  theme,
  themeMode,
  onSendToChat,
}) => {
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    MATH_STUDIO_PRESETS[0].id
  );
  const [latexInput, setLatexInput] = useState<string>(
    MATH_STUDIO_PRESETS[0].formula
  );
  const [copied, setCopied] = useState<boolean>(false);

  const isDark = themeMode === 'dark';
  const modalBg = isDark ? '#141416' : '#FFFFFF';
  const cardBg = isDark ? '#1B1B1F' : '#F7F7F8';
  const inputBg = isDark ? '#101012' : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.09)' : '#E4E4E7';
  const subtleBorder = isDark ? 'rgba(255, 255, 255, 0.06)' : '#ECECEF';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = isDark ? '#71717A' : '#71717A';
  const btnPrimaryBg = isDark ? '#F4F4F5' : '#111113';
  const btnPrimaryText = isDark ? '#111113' : '#FFFFFF';
  const btnGhostBg = isDark ? '#242429' : '#EBEBED';

  useEffect(() => {
    if (visible && Platform.OS === 'web') {
      ensureKatexStylesLoaded();
    }
  }, [visible]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, onClose]);

  const trimmedLatex = latexInput.trim();
  const previewResult = useMemo(
    () => renderMathToHtml(trimmedLatex, true),
    [trimmedLatex]
  );

  const handleSelectPreset = (preset: MathPreset) => {
    setSelectedPresetId(preset.id);
    setLatexInput(preset.formula);
    setCopied(false);
  };

  const handleCopyLatex = async () => {
    if (!trimmedLatex) return;
    const ok = await copyToClipboard(trimmedLatex);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  const handleSendToChat = () => {
    if (!onSendToChat || !trimmedLatex) return;
    const prompt = `Giải thích ý nghĩa và phân tích chi tiết công thức sau giúp mình:\n\n$$\n${trimmedLatex}\n$$`;
    onClose();
    onSendToChat(prompt);
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.dialog,
            {
              backgroundColor: modalBg,
              borderColor: borderCol,
            },
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: subtleBorder }]}>
            <View style={styles.headerTitleGroup}>
              <Sigma size={17} color={textPrimary} />
              <View>
                <Text style={[styles.title, { color: textPrimary }]}>
                  Trình xem & Kiểm thử Công thức
                </Text>
                <Text style={[styles.subtitle, { color: textSecondary }]}>
                  KaTeX Pro • Toán / Lý / Hóa (\ce, \pu) • Xem trước tức thì (0-token)
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={8}
              style={({ pressed }) => [
                styles.closeBtn,
                { backgroundColor: btnGhostBg },
                pressed && { opacity: 0.7 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <X size={16} color={textPrimary} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* Region 1: 5 Quick STEM Presets */}
            <View style={styles.sectionBlock}>
              <Text style={[styles.sectionLabel, { color: textSecondary }]}>
                MẪU STEM NHANH (0-TOKEN)
              </Text>
              <View style={styles.presetRow}>
                {MATH_STUDIO_PRESETS.map((preset) => {
                  const isActive = selectedPresetId === preset.id;
                  return (
                    <Pressable
                      key={preset.id}
                      onPress={() => handleSelectPreset(preset)}
                      style={({ pressed }) => [
                        styles.presetChip,
                        {
                          backgroundColor: isActive ? btnPrimaryBg : cardBg,
                          borderColor: isActive ? btnPrimaryBg : borderCol,
                          opacity: pressed ? 0.78 : 1,
                        },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetChipText,
                          { color: isActive ? btnPrimaryText : textPrimary },
                        ]}
                      >
                        {preset.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Region 2A: Monospace LaTeX / \ce Input */}
            <View style={styles.sectionBlock}>
              <View style={styles.rowBetween}>
                <Text style={[styles.sectionLabel, { color: textSecondary }]}>
                  MÃ NGUỒN LATEX / \ce{'{...}'} / \pu{'{...}'}
                </Text>
                <View style={styles.statusPill}>
                  {trimmedLatex.length === 0 ? (
                    <Text style={[styles.statusText, { color: textMuted }]}>
                      Nhập công thức để xem trước
                    </Text>
                  ) : previewResult.ok ? (
                    <>
                      <CheckCircle2 size={12} color={textPrimary} />
                      <Text style={[styles.statusText, { color: textPrimary }]}>
                        {previewResult.hasChemistry
                          ? 'Hợp lệ • Đã biên dịch \\ce/\\pu'
                          : 'Hợp lệ • KaTeX sẵn sàng'}
                      </Text>
                    </>
                  ) : (
                    <>
                      <AlertCircle size={12} color={textSecondary} />
                      <Text
                        style={[styles.statusText, { color: textSecondary }]}
                        numberOfLines={1}
                      >
                        Lỗi cú pháp LaTeX
                      </Text>
                    </>
                  )}
                </View>
              </View>

              <TextInput
                value={latexInput}
                onChangeText={(txt) => {
                  setLatexInput(txt);
                  if (selectedPresetId) setSelectedPresetId('');
                }}
                multiline
                autoCapitalize="none"
                autoCorrect={false}
                spellCheck={false}
                placeholder="Nhập công thức LaTeX, ma trận, tích phân hoặc \ce{H2SO4}..."
                placeholderTextColor={textMuted}
                style={[
                  styles.latexInput,
                  {
                    backgroundColor: inputBg,
                    borderColor: borderCol,
                    color: textPrimary,
                    fontFamily: MONO_FONT,
                  },
                ]}
              />
            </View>

            {/* Region 2B: Real-time KaTeX Preview */}
            <View style={[styles.previewCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
              <View style={styles.rowBetween}>
                <Text style={[styles.sectionLabel, { color: textSecondary }]}>
                  XEM TRƯỚC KATEX THỜI GIAN THỰC
                </Text>
                <Text style={[styles.metaMono, { color: textMuted, fontFamily: MONO_FONT }]}>
                  {previewResult.fromCache ? 'LRU Cache • <1ms' : 'Offline Render • <5ms'}
                </Text>
              </View>

              {trimmedLatex ? (
                <MathFormulaView
                  latex={trimmedLatex}
                  displayMode
                  theme={theme}
                  showCopyButton={false}
                />
              ) : (
                <View style={[styles.emptyPreview, { borderColor: subtleBorder }]}>
                  <Text style={[styles.emptyPreviewText, { color: textMuted }]}>
                    Chọn một mẫu ở trên hoặc nhập biểu thức LaTeX để kiểm thử.
                  </Text>
                </View>
              )}

              {trimmedLatex && !previewResult.ok && previewResult.error ? (
                <Text
                  style={[styles.errorDetail, { color: textSecondary, fontFamily: MONO_FONT }]}
                  numberOfLines={3}
                >
                  {previewResult.error}
                </Text>
              ) : null}
            </View>

            {/* Region 3: Compact 2-Button Action Row */}
            <View style={styles.actionRow}>
              <Pressable
                onPress={handleCopyLatex}
                disabled={!trimmedLatex}
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  {
                    backgroundColor: btnGhostBg,
                    borderColor: borderCol,
                    opacity: !trimmedLatex ? 0.5 : pressed ? 0.78 : 1,
                  },
                  Platform.OS === 'web' && ({ cursor: trimmedLatex ? 'pointer' : 'default' } as any),
                ]}
              >
                {copied ? (
                  <Check size={14} color={textPrimary} />
                ) : (
                  <Copy size={14} color={textPrimary} />
                )}
                <Text style={[styles.secondaryBtnText, { color: textPrimary }]}>
                  {copied ? 'Đã chép LaTeX' : 'Sao chép LaTeX'}
                </Text>
              </Pressable>

              {onSendToChat ? (
                <Pressable
                  onPress={handleSendToChat}
                  disabled={!trimmedLatex}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    {
                      backgroundColor: btnPrimaryBg,
                      opacity: !trimmedLatex ? 0.5 : pressed ? 0.82 : 1,
                    },
                    Platform.OS === 'web' && ({ cursor: trimmedLatex ? 'pointer' : 'default' } as any),
                  ]}
                >
                  <Text style={[styles.primaryBtnText, { color: btnPrimaryText }]}>
                    Gửi vào khung chat
                  </Text>
                  <ArrowUpRight size={14} color={btnPrimaryText} />
                </Pressable>
              ) : null}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  dialog: {
    width: '100%',
    maxWidth: 680,
    maxHeight: '88%',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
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
    gap: 10,
    flexShrink: 1,
  },
  title: {
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 12,
    marginTop: 1,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyScroll: {
    width: '100%',
  },
  bodyContent: {
    padding: 18,
    gap: 14,
  },
  sectionBlock: {
    gap: 8,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.45,
  },
  metaMono: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statusText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  latexInput: {
    minHeight: 96,
    maxHeight: 190,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    fontSize: 13,
    lineHeight: 19,
    textAlignVertical: 'top',
  },
  previewCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 13,
    gap: 8,
  },
  emptyPreview: {
    borderRadius: 8,
    borderWidth: 1,
    paddingVertical: 20,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyPreviewText: {
    fontSize: 12.5,
  },
  errorDetail: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 9,
    borderWidth: 1,
  },
  secondaryBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 9,
  },
  primaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
