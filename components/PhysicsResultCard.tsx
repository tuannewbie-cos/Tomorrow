// components/PhysicsResultCard.tsx — Tomorrow v4.29 (Day 33 — Phase 3 STEM Lab)
// Ember Monochrome compact SI Physics & Mechanics verification card rendered under assistant bubbles.
// Uses Day 32 MathFormulaView (KaTeX Pro) and optional on-demand Day 31 Pyodide SymPy cross-check.

import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform, ScrollView } from 'react-native';
import {
  Copy,
  Check,
  ChevronRight,
  ChevronDown,
  Play,
  Cpu,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import { copyToClipboard } from './RichMarkdownView';
import { MathFormulaView } from './MathFormulaView';
import {
  PHYSICS_DOMAIN_LABELS,
  formatPhysicsNumber,
  type PhysicsMessageMeta,
} from '../services/physicsMechanicsService';
import {
  executePythonInPyodide,
  type PyodideExecResult,
} from '../services/pyodideRuntimeService';

export interface PhysicsResultCardProps {
  meta: PhysicsMessageMeta;
  theme?: ThemeColors;
  compact?: boolean;
  isDesktop?: boolean;
}

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

export const PhysicsResultCard: React.FC<PhysicsResultCardProps> = ({
  meta,
  theme = DARK_THEME,
  compact = false,
  isDesktop = true,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [copiedLatex, setCopiedLatex] = useState(false);
  const [isRunningSympy, setIsRunningSympy] = useState(false);
  const [sympyOutput, setSympyOutput] = useState<PyodideExecResult | null>(null);

  const isDark = theme.mode === 'dark';
  const surfaceBg = isDark ? '#18181B' : '#F7F7F8';
  const innerBg = isDark ? '#111113' : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.09)' : '#E4E4E7';
  const subtleBorder = isDark ? 'rgba(255, 255, 255, 0.06)' : '#ECECEF';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = isDark ? '#71717A' : '#71717A';
  const pillBg = isDark ? '#242429' : '#EBEBED';

  const domainLabel = PHYSICS_DOMAIN_LABELS[meta.domain] || 'Cơ học';

  const handleCopyLatex = async () => {
    const payload = [meta.latexFormula, meta.latexSummary].filter(Boolean).join('\n');
    if (!payload) return;
    const ok = await copyToClipboard(payload);
    if (ok) {
      setCopiedLatex(true);
      setTimeout(() => setCopiedLatex(false), 1800);
    }
  };

  const handleRunSympyCheck = async () => {
    if (!meta.sympyScript || isRunningSympy) return;
    setIsRunningSympy(true);
    setExpanded(true);
    try {
      const res = await executePythonInPyodide(meta.sympyScript, {
        packages: ['sympy'],
        timeoutMs: 10000,
        captureLatex: true,
      });
      setSympyOutput(res);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Lỗi chạy SymPy WASM.';
      setSympyOutput({
        ok: false,
        stdout: '',
        stderr: message,
        packagesUsed: ['sympy'],
        executionMs: 0,
        error: message,
      });
    } finally {
      setIsRunningSympy(false);
    }
  };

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
      {/* Header Row: PHYSICS ENGINE • SI VERIFIED + Domain pill */}
      <View style={[styles.headerRow, { borderBottomColor: subtleBorder }]}>
        <View style={styles.headerLeft}>
          <Cpu size={12} color={textSecondary} />
          <Text style={[styles.engineLabel, { color: textSecondary }]} numberOfLines={1}>
            PHYSICS ENGINE • SI VERIFIED
          </Text>
          <View style={[styles.domainBadge, { backgroundColor: pillBg }]}>
            <Text style={[styles.domainText, { color: textPrimary }]} numberOfLines={1}>
              {domainLabel}
            </Text>
          </View>
        </View>
        <Text style={[styles.msText, { color: textMuted, fontFamily: MONO_FONT }]}>
          {`${Math.max(0, Math.round(meta.executionMs))}ms`}
        </Text>
      </View>

      {/* Optional SI Conversions Strip */}
      {meta.conversions && meta.conversions.length > 0 ? (
        <View style={[styles.convStrip, { borderBottomColor: subtleBorder }]}>
          <Text style={[styles.convText, { color: textSecondary, fontFamily: MONO_FONT }]} numberOfLines={2}>
            {meta.conversions
              .map((c) => `${c.original} → ${formatPhysicsNumber(c.siValue)} ${c.siUnit}`)
              .join('  •  ')}
          </Text>
        </View>
      ) : null}

      {/* Main Formula & Summary rendered with KaTeX Pro (Day 32) */}
      <View style={[styles.formulaBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
        {meta.latexFormula ? (
          <MathFormulaView
            latex={meta.latexFormula}
            displayMode
            label="Công thức"
            theme={theme}
            compact={compact}
          />
        ) : null}
        {meta.latexSummary ? (
          <MathFormulaView
            latex={meta.latexSummary}
            displayMode
            label="Kết quả SI"
            theme={theme}
            compact={compact}
          />
        ) : null}

        {/* Compact Metrics Grid */}
        {meta.metrics && meta.metrics.length > 0 ? (
          <View style={styles.metricsGrid}>
            {meta.metrics.map((m, idx) => (
              <View
                key={`${m.symbol}-${idx}`}
                style={[
                  styles.metricCell,
                  {
                    backgroundColor: surfaceBg,
                    borderColor: subtleBorder,
                    minWidth: compact ? '46%' : 124,
                  },
                ]}
              >
                <Text style={[styles.metricLabel, { color: textMuted }]} numberOfLines={1}>
                  {m.label}
                </Text>
                <Text
                  style={[styles.metricValue, { color: textPrimary, fontFamily: MONO_FONT }]}
                  numberOfLines={1}
                  selectable
                >
                  {m.formatted}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      {/* Collapsible Steps & SymPy Verification Drawer */}
      <View style={styles.drawerWrap}>
        <Pressable
          onPress={() => setExpanded((prev) => !prev)}
          style={({ pressed }) => [
            styles.drawerToggle,
            pressed && { opacity: 0.72 },
            Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
          ]}
        >
          {expanded ? (
            <ChevronDown size={13} color={textSecondary} />
          ) : (
            <ChevronRight size={13} color={textSecondary} />
          )}
          <Text style={[styles.drawerToggleText, { color: textSecondary }]}>
            Các bước giải & SymPy
          </Text>
        </Pressable>

        {expanded ? (
          <View style={[styles.drawerContent, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
            {meta.steps && meta.steps.length > 0 ? (
              <View style={styles.stepsList}>
                {meta.steps.map((step, idx) => (
                  <Text key={`step-${idx}`} style={[styles.stepText, { color: textPrimary }]}>
                    {`${idx + 1}. ${step}`}
                  </Text>
                ))}
              </View>
            ) : null}

            {/* Action buttons: Run SymPy Verification + Copy LaTeX */}
            <View style={styles.actionRow}>
              {meta.sympyScript ? (
                <Pressable
                  onPress={handleRunSympyCheck}
                  disabled={isRunningSympy}
                  style={({ pressed }) => [
                    styles.actionBtn,
                    { backgroundColor: pillBg, borderColor: borderCol },
                    pressed && { opacity: 0.72 },
                    Platform.OS === 'web' && ({ cursor: isRunningSympy ? 'wait' : 'pointer' } as any),
                  ]}
                >
                  <Play size={11} color={textPrimary} />
                  <Text style={[styles.actionBtnText, { color: textPrimary }]}>
                    {isRunningSympy ? 'Đang kiểm chứng SymPy...' : '▶ Kiểm chứng SymPy'}
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                onPress={handleCopyLatex}
                style={({ pressed }) => [
                  styles.actionBtn,
                  { backgroundColor: pillBg, borderColor: borderCol },
                  pressed && { opacity: 0.72 },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                {copiedLatex ? (
                  <Check size={11} color={textPrimary} />
                ) : (
                  <Copy size={11} color={textSecondary} />
                )}
                <Text style={[styles.actionBtnText, { color: copiedLatex ? textPrimary : textSecondary }]}>
                  {copiedLatex ? 'Đã chép LaTeX' : 'Sao chép LaTeX'}
                </Text>
              </Pressable>
            </View>

            {/* On-demand SymPy WASM Verification Result */}
            {sympyOutput ? (
              <View style={[styles.sympyResultBox, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
                <View style={styles.sympyHeader}>
                  {sympyOutput.ok ? (
                    <CheckCircle2 size={12} color={textPrimary} />
                  ) : (
                    <AlertCircle size={12} color={textSecondary} />
                  )}
                  <Text style={[styles.sympyTitle, { color: textPrimary }]}>
                    {sympyOutput.ok
                      ? `SymPy WASM xác nhận (${Math.round(sympyOutput.executionMs)}ms)`
                      : 'Không thể chạy SymPy WASM'}
                  </Text>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <Text
                    style={[styles.sympyStdout, { color: textSecondary, fontFamily: MONO_FONT }]}
                    selectable
                  >
                    {sympyOutput.ok
                      ? sympyOutput.stdout?.trim() || sympyOutput.resultText || 'Hoàn tất.'
                      : sympyOutput.error || sympyOutput.stderr || 'Lỗi thực thi.'}
                  </Text>
                </ScrollView>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    marginTop: 6,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderBottomWidth: 1,
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
    minWidth: 0,
  },
  engineLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  domainBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  domainText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  msText: {
    fontSize: 10.5,
  },
  convStrip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderBottomWidth: 1,
  },
  convText: {
    fontSize: 11,
    lineHeight: 16,
  },
  formulaBox: {
    margin: 8,
    padding: 8,
    borderRadius: 9,
    borderWidth: 1,
    gap: 6,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  metricCell: {
    flexGrow: 1,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  metricLabel: {
    fontSize: 10.5,
    marginBottom: 2,
  },
  metricValue: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  drawerWrap: {
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  drawerToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  drawerToggleText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  drawerContent: {
    marginTop: 4,
    padding: 9,
    borderRadius: 8,
    borderWidth: 1,
    gap: 8,
  },
  stepsList: {
    gap: 5,
  },
  stepText: {
    fontSize: 12,
    lineHeight: 18,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
  },
  actionBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  sympyResultBox: {
    padding: 8,
    borderRadius: 7,
    borderWidth: 1,
    gap: 4,
  },
  sympyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sympyTitle: {
    fontSize: 11,
    fontWeight: '600',
  },
  sympyStdout: {
    fontSize: 11.5,
    lineHeight: 17,
  },
});
