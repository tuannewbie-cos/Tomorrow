// components/PyodideResultCard.tsx — Tomorrow v4.27 (Day 31 — Phase 3 STEM Lab)
// Ember Monochrome compact execution card rendered under assistant bubbles with pyodideResult.
// Supports single-pane and 2–4 tab Split Screen cleanly without adding clutter.

import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform, ScrollView } from 'react-native';
import { Copy, Check, ChevronRight, ChevronDown, ShieldAlert, Terminal } from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import { copyToClipboard } from './RichMarkdownView';
import { MathFormulaView } from './MathFormulaView';
import type { PyodideMessageResult } from '../services/stemComputeBridge';

export interface PyodideResultCardProps {
  result: PyodideMessageResult;
  theme?: ThemeColors;
  compact?: boolean;
  isDesktop?: boolean;
  onSaveToLab?: () => void;
}

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

export const PyodideResultCard: React.FC<PyodideResultCardProps> = ({
  result,
  theme = DARK_THEME,
  compact = false,
  isDesktop = true,
  onSaveToLab,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [savedLab, setSavedLab] = useState(false);

  const isDark = theme.mode === 'dark';
  const surfaceBg = isDark ? '#18181B' : '#F7F7F8';
  const innerBg = isDark ? '#111113' : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.09)' : '#E4E4E7';
  const subtleBorder = isDark ? 'rgba(255, 255, 255, 0.06)' : '#ECECEF';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = isDark ? '#71717A' : '#71717A';
  const pillBg = isDark ? '#242429' : '#EBEBED';

  const pkgLabel =
    result.packagesUsed && result.packagesUsed.length > 0
      ? result.packagesUsed.map((p) => p.toUpperCase()).join('/')
      : 'SYMPY/NUMPY';

  const handleCopy = async () => {
    const payload = result.ok
      ? [
          result.resultText || '',
          result.latex ? `LaTeX: ${result.latex}` : '',
          result.stdout && result.stdout !== result.resultText ? result.stdout : '',
        ]
          .filter(Boolean)
          .join('\n')
      : result.blockedReason || result.error || '';
    if (!payload) return;
    const ok = await copyToClipboard(payload);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const hasDetailSection = Boolean(
    (result.code && result.code.trim()) ||
      (result.stdout && result.stdout.trim()) ||
      (result.stderr && result.stderr.trim())
  );

  const warningText =
    result.blockedReason ||
    (result.timedOut ? result.error || 'Quá thời gian thực thi — Worker đã được ngắt an toàn.' : result.error);

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: surfaceBg,
          borderColor: borderCol,
          maxWidth: compact ? '98%' : isDesktop ? 740 : '92%',
          width: compact ? '96%' : undefined,
        },
      ]}
    >
      {/* Top Row: PYODIDE WASM • SYMPY/NUMPY + execution time + 1-tap Copy */}
      <View style={[styles.headerRow, { borderBottomColor: subtleBorder }]}>
        <View style={styles.headerLeft}>
          <Terminal size={12} color={textSecondary} />
          <Text
            style={[styles.engineLabel, { color: textSecondary }]}
            numberOfLines={1}
          >
            {`PYODIDE WASM • ${pkgLabel}`}
          </Text>
          <View style={[styles.msBadge, { backgroundColor: pillBg }]}>
            <Text style={[styles.msText, { color: textSecondary, fontFamily: MONO_FONT }]}>
              {`${Math.max(0, Math.round(result.executionMs))}ms`}
            </Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {onSaveToLab && result.ok ? (
            <Pressable
              onPress={() => {
                onSaveToLab();
                setSavedLab(true);
                setTimeout(() => setSavedLab(false), 1500);
              }}
              hitSlop={6}
              style={({ pressed }) => [
                styles.copyBtn,
                { backgroundColor: pillBg },
                pressed && { opacity: 0.72 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <Text style={[styles.copyBtnText, { color: savedLab ? textPrimary : textSecondary }]}>
                {savedLab ? '✓ Đã lưu' : '+ Sổ tay Lab'}
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={handleCopy}
            hitSlop={6}
            style={({ pressed }) => [
              styles.copyBtn,
              { backgroundColor: pillBg },
              pressed && { opacity: 0.72 },
              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
            ]}
          >
            {copied ? (
              <Check size={11} color={textPrimary} />
            ) : (
              <Copy size={11} color={textSecondary} />
            )}
            <Text style={[styles.copyBtnText, { color: copied ? textPrimary : textSecondary }]}>
              {copied ? 'Đã chép' : 'Sao chép'}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Main Result Block or Monochrome Warning Alert */}
      {!result.ok ? (
        <View
          style={[
            styles.warningBox,
            {
              backgroundColor: innerBg,
              borderColor: borderCol,
            },
          ]}
        >
          <ShieldAlert size={14} color={textPrimary} style={{ marginTop: 1 }} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.warningTitle, { color: textPrimary }]}>
              {result.blockedReason
                ? 'Đã chặn bởi Sandbox Guard'
                : result.timedOut
                  ? 'Đã ngắt Worker do quá thời gian'
                  : 'Lỗi thực thi Python cục bộ'}
            </Text>
            <Text style={[styles.warningBody, { color: textSecondary }]}>
              {warningText || 'Không thể chạy đoạn mã này trong Pyodide WASM.'}
            </Text>
          </View>
        </View>
      ) : (
        <View
          style={[
            styles.resultBox,
            {
              backgroundColor: innerBg,
              borderColor: subtleBorder,
            },
          ]}
        >
          <Text
            style={[
              styles.resultMainText,
              {
                color: textPrimary,
                fontFamily: MONO_FONT,
                fontSize: compact ? 13 : 14,
              },
            ]}
            selectable
          >
            {result.resultText || result.stdout?.trim() || 'Hoàn tất (không có giá trị trả về)'}
          </Text>

          {result.latex ? (
            <MathFormulaView
              latex={result.latex}
              displayMode
              label="SymPy"
              theme={theme}
              compact={compact}
            />
          ) : null}

          {typeof result.numericValue === 'number' &&
          Number.isFinite(result.numericValue) &&
          String(result.numericValue) !== (result.resultText || '').trim() ? (
            <Text
              style={[styles.subMetaLine, { color: textMuted, fontFamily: MONO_FONT }]}
              selectable
            >
              {`≈ ${Number(result.numericValue.toPrecision(10))}`}
            </Text>
          ) : null}
        </View>
      )}

      {/* Collapsible Code & Output Drawer (Collapsed by default) */}
      {hasDetailSection ? (
        <View style={styles.drawerWrap}>
          <Pressable
            onPress={() => setExpanded((prev) => !prev)}
            style={({ pressed }) => [
              styles.drawerToggle,
              pressed && { opacity: 0.7 },
              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
            ]}
          >
            {expanded ? (
              <ChevronDown size={13} color={textSecondary} />
            ) : (
              <ChevronRight size={13} color={textSecondary} />
            )}
            <Text style={[styles.drawerToggleText, { color: textSecondary }]}>
              {expanded ? 'Ẩn mã Python & Output' : 'Xem mã Python & Output'}
            </Text>
          </Pressable>

          {expanded ? (
            <View
              style={[
                styles.drawerContent,
                {
                  backgroundColor: innerBg,
                  borderColor: subtleBorder,
                },
              ]}
            >
              {result.code ? (
                <View style={styles.sectionBlock}>
                  <Text style={[styles.sectionCaption, { color: textMuted }]}>PYTHON</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <Text
                      style={[styles.codeText, { color: textPrimary, fontFamily: MONO_FONT }]}
                      selectable
                    >
                      {result.code}
                    </Text>
                  </ScrollView>
                </View>
              ) : null}

              {result.stdout ? (
                <View style={[styles.sectionBlock, { borderTopColor: subtleBorder, borderTopWidth: result.code ? 1 : 0, paddingTop: result.code ? 8 : 0 }]}>
                  <Text style={[styles.sectionCaption, { color: textMuted }]}>STDOUT</Text>
                  <Text
                    style={[styles.codeText, { color: textSecondary, fontFamily: MONO_FONT }]}
                    selectable
                  >
                    {result.stdout}
                  </Text>
                </View>
              ) : null}

              {result.stderr ? (
                <View style={[styles.sectionBlock, { borderTopColor: subtleBorder, borderTopWidth: 1, paddingTop: 8 }]}>
                  <Text style={[styles.sectionCaption, { color: textMuted }]}>STDERR</Text>
                  <Text
                    style={[styles.codeText, { color: textSecondary, fontFamily: MONO_FONT }]}
                    selectable
                  >
                    {result.stderr}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    marginTop: 6,
    marginLeft: 4,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    minWidth: 220,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingBottom: 7,
    marginBottom: 8,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  engineLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.45,
    flexShrink: 1,
  },
  msBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 5,
  },
  msText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  copyBtnText: {
    fontSize: 11,
    fontWeight: '600',
  },
  resultBox: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 4,
  },
  resultMainText: {
    fontWeight: '600',
    lineHeight: 20,
  },
  subMetaLine: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  warningTitle: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 2,
  },
  warningBody: {
    fontSize: 12,
    lineHeight: 17,
  },
  drawerWrap: {
    marginTop: 7,
  },
  drawerToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  drawerToggleText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  drawerContent: {
    marginTop: 6,
    borderRadius: 8,
    borderWidth: 1,
    padding: 9,
    gap: 8,
  },
  sectionBlock: {
    gap: 4,
  },
  sectionCaption: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  codeText: {
    fontSize: 12,
    lineHeight: 17,
  },
});
