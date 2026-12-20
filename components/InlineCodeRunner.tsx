// components/InlineCodeRunner.tsx — Tomorrow v4.36 (Day 40 — Phase 3 STEM Lab)
// Ember Monochrome inline output & isolated Visual Preview tray attached under runnable CodeBlocks.
// Hidden by default until user clicks "▶ Chạy thử"; RAM-only (zero AsyncStorage writes).

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  Platform,
} from 'react-native';
import { ThemeColors } from '../constants/theme';
import { MathFormulaView } from './MathFormulaView';
import {
  buildSandboxDebugPrompt,
  type SandboxExecutionResult,
  type SandboxLanguage,
  type SandboxLogEntry,
} from '../services/liveCodeSandboxService';
import {
  getPyodideStatus,
  subscribePyodideStatus,
  type PyodideRuntimeState,
  type PyodideRuntimeStatus,
} from '../services/pyodideRuntimeService';

export interface InlineCodeRunnerProps {
  language: SandboxLanguage;
  code: string;
  result: SandboxExecutionResult | null;
  isRunning: boolean;
  theme: ThemeColors;
  compact?: boolean;
  onRerun: () => void;
  onStop?: () => void;
  onClose: () => void;
  onOpenInLab?: (language: SandboxLanguage, code: string) => void;
  onFixWithJarvis?: (debugPrompt: string) => void;
}

const MONO_FONT = Platform.select({
  web: "'SFMono-Regular', ui-monospace, Menlo, Monaco, Consolas, monospace",
  ios: 'Menlo',
  default: 'monospace',
});

async function copyOutputText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    if (typeof document !== 'undefined') {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    }
  } catch {
    // Ignore clipboard fallback errors
  }
  return false;
}

function getEngineLabel(language: SandboxLanguage): string {
  switch (language) {
    case 'python':
      return 'Pyodide WASM';
    case 'javascript':
      return 'JS Sandbox';
    case 'html':
      return 'HTML Preview';
    case 'css':
      return 'CSS Preview';
    case 'svg':
      return 'SVG Preview';
    default:
      return 'Sandbox';
  }
}

function getPyodidePhaseLabel(state: PyodideRuntimeState): string {
  switch (state) {
    case 'LOADING_RUNTIME':
      return 'Đang nạp lõi Pyodide WASM...';
    case 'LOADING_PACKAGES':
      return 'Đang nạp SymPy & NumPy...';
    case 'BUSY':
      return 'Đang thực thi Python...';
    default:
      return 'Đang chạy...';
  }
}

export const InlineCodeRunner: React.FC<InlineCodeRunnerProps> = ({
  language,
  code,
  result,
  isRunning,
  theme,
  compact = false,
  onRerun,
  onStop,
  onClose,
  onOpenInLab,
  onFixWithJarvis,
}) => {
  const isDark = theme.mode === 'dark';
  const [pyStatus, setPyStatus] = useState<PyodideRuntimeStatus>(() => getPyodideStatus());
  const [previewTab, setPreviewTab] = useState<'preview' | 'console'>('preview');
  const [previewTall, setPreviewTall] = useState<boolean>(false);
  const [livePreviewLogs, setLivePreviewLogs] = useState<SandboxLogEntry[]>([]);
  const [livePreviewError, setLivePreviewError] = useState<string | null>(null);
  const [copiedOutput, setCopiedOutput] = useState<boolean>(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  // Subscribe to Pyodide live status only when running Python
  useEffect(() => {
    if (language !== 'python') return;
    setPyStatus(getPyodideStatus());
    return subscribePyodideStatus((next) => setPyStatus(next));
  }, [language]);

  // Reset live preview logs whenever a new runId starts
  useEffect(() => {
    setLivePreviewLogs([]);
    setLivePreviewError(null);
    setPreviewTab('preview');
  }, [result?.runId]);

  // Listen for postMessage logs/errors from visual preview <iframe sandbox="allow-scripts">
  useEffect(() => {
    if (
      Platform.OS !== 'web' ||
      typeof window === 'undefined' ||
      !result?.hasVisualPreview ||
      !result?.runId
    ) {
      return;
    }

    const activeRunId = result.runId;
    let settled = false;

    const watchdog = setTimeout(() => {
      if (!settled) {
        // Preview still interactive; watchdog only stops waiting for initial load
        settled = true;
      }
    }, 6000);

    const onMessage = (event: MessageEvent) => {
      const iframeWin = iframeRef.current?.contentWindow;
      if (iframeWin && event.source !== iframeWin) return;
      const data = event.data;
      if (!data || data.__tomorrowSandbox !== true || data.runId !== activeRunId) return;

      if (data.type === 'LOG') {
        const level: SandboxLogEntry['level'] =
          data.level === 'warn' || data.level === 'error' || data.level === 'info' || data.level === 'result'
            ? data.level
            : 'log';
        const text = typeof data.text === 'string' ? data.text : String(data.text ?? '');
        setLivePreviewLogs((prev) =>
          prev.length >= 80
            ? prev
            : [...prev, { level, text, timestampMs: typeof data.timestampMs === 'number' ? data.timestampMs : 0 }]
        );
      } else if (data.type === 'ERROR') {
        const errText = typeof data.text === 'string' ? data.text : 'Lỗi trong khung xem trước.';
        setLivePreviewError(errText);
        setLivePreviewLogs((prev) =>
          prev.length >= 80
            ? prev
            : [...prev, { level: 'error', text: errText, timestampMs: typeof data.timestampMs === 'number' ? data.timestampMs : 0 }]
        );
      } else if (data.type === 'DONE') {
        settled = true;
        clearTimeout(watchdog);
      }
    };

    window.addEventListener('message', onMessage);
    return () => {
      clearTimeout(watchdog);
      window.removeEventListener('message', onMessage);
    };
  }, [result?.hasVisualPreview, result?.runId]);

  const combinedLogs: SandboxLogEntry[] = useMemo(() => {
    const base = result?.logs ? [...result.logs] : [];
    if (result?.hasVisualPreview && livePreviewLogs.length > 0) {
      return [...base, ...livePreviewLogs];
    }
    return base;
  }, [result?.logs, result?.hasVisualPreview, livePreviewLogs]);

  const effectiveResult: SandboxExecutionResult | null = useMemo(() => {
    if (!result) return null;
    if (livePreviewError && result.ok) {
      return {
        ...result,
        ok: false,
        stderr: livePreviewError,
        error: livePreviewError,
        logs: combinedLogs,
      };
    }
    return result;
  }, [result, livePreviewError, combinedLogs]);

  const plainOutputForCopy = useMemo(() => {
    if (combinedLogs.length > 0) {
      return combinedLogs.map((l) => (l.level === 'result' ? `=> ${l.text}` : l.text)).join('\n');
    }
    if (effectiveResult?.stdout) return effectiveResult.stdout;
    if (effectiveResult?.returnValue) return effectiveResult.returnValue;
    if (effectiveResult?.stderr) return effectiveResult.stderr;
    if (effectiveResult?.error) return effectiveResult.error;
    return '';
  }, [combinedLogs, effectiveResult]);

  const handleCopyOutput = async () => {
    if (!plainOutputForCopy) return;
    const ok = await copyOutputText(plainOutputForCopy);
    if (ok) {
      setCopiedOutput(true);
      setTimeout(() => setCopiedOutput(false), 1800);
    }
  };

  const handleFixClick = () => {
    if (!onFixWithJarvis || !effectiveResult) return;
    const prompt = buildSandboxDebugPrompt(language, code, effectiveResult);
    onFixWithJarvis(prompt);
  };

  // Ember Monochrome Palette Tokens
  const trayBg = isDark ? '#111317' : '#F8F8FA';
  const barBg = isDark ? '#161B22' : '#EFEFF2';
  const consoleBg = isDark ? '#0B0E14' : '#FFFFFF';
  const borderCol = isDark ? '#2B313B' : '#E2E4E8';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = isDark ? '#71717A' : '#71717A';
  const warnColor = isDark ? '#FBBF24' : '#B45309';
  const errColor = isDark ? '#F87171' : '#DC2626';
  const okDotColor = isDark ? '#34D399' : '#059669';
  const chipBg = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
  const fixBtnBg = isDark ? '#F4F4F5' : '#111113';
  const fixBtnText = isDark ? '#111113' : '#FFFFFF';

  const engineLabel = getEngineLabel(language);
  const hasError = Boolean(effectiveResult && !effectiveResult.ok);

  return (
    <View
      style={[
        styles.trayContainer,
        { backgroundColor: trayBg, borderTopColor: borderCol },
      ]}
    >
      {/* 1. Compact Status & Control Bar */}
      <View style={[styles.statusBar, { backgroundColor: barBg, borderBottomColor: borderCol }]}>
        <View style={styles.statusLeft}>
          <View
            style={[
              styles.statusDot,
              {
                backgroundColor: isRunning
                  ? warnColor
                  : hasError
                    ? errColor
                    : okDotColor,
              },
            ]}
          />
          <Text
            style={[styles.engineText, { color: textPrimary }]}
            numberOfLines={1}
          >
            {engineLabel}
          </Text>
          {isRunning ? (
            <Text style={[styles.metaText, { color: textSecondary }]} numberOfLines={1}>
              {language === 'python' ? `• ${getPyodidePhaseLabel(pyStatus.state)}` : '• Đang chạy...'}
            </Text>
          ) : effectiveResult ? (
            <Text style={[styles.metaText, { color: textMuted, fontFamily: MONO_FONT }]} numberOfLines={1}>
              {`• ${effectiveResult.executionMs} ms`}
            </Text>
          ) : null}
        </View>

        <View style={styles.statusActions}>
          {isRunning && onStop ? (
            <Pressable
              onPress={onStop}
              hitSlop={4}
              style={({ pressed }) => [
                styles.miniBtn,
                { backgroundColor: chipBg, opacity: pressed ? 0.72 : 1 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <Text style={[styles.miniBtnText, { color: errColor }]}>■ Dừng</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={onRerun}
              hitSlop={4}
              style={({ pressed }) => [
                styles.miniBtn,
                { backgroundColor: chipBg, opacity: pressed ? 0.72 : 1 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <Text style={[styles.miniBtnText, { color: textPrimary }]}>
                {compact ? '↻' : '↻ Chạy lại'}
              </Text>
            </Pressable>
          )}

          {onOpenInLab ? (
            <Pressable
              onPress={() => onOpenInLab(language, code)}
              hitSlop={4}
              style={({ pressed }) => [
                styles.miniBtn,
                { backgroundColor: chipBg, opacity: pressed ? 0.72 : 1 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <Text style={[styles.miniBtnText, { color: textPrimary }]}>
                {compact ? 'Lab ↗' : 'Mở trong Lab ↗'}
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={onClose}
            hitSlop={6}
            style={({ pressed }) => [
              styles.closeIconBtn,
              { backgroundColor: chipBg, opacity: pressed ? 0.72 : 1 },
              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
            ]}
          >
            <Text style={[styles.miniBtnText, { color: textSecondary }]}>×</Text>
          </Pressable>
        </View>
      </View>

      {/* 2. Body: Loading / Visual Preview / Console Output */}
      {isRunning ? (
        <View style={styles.loadingBody}>
          <Text style={[styles.monoLine, { color: textSecondary, fontFamily: MONO_FONT }]}>
            {language === 'python'
              ? getPyodidePhaseLabel(pyStatus.state)
              : 'Đang khởi chạy trong hộp cát cách ly (CSP strict)...'}
          </Text>
        </View>
      ) : effectiveResult ? (
        <View style={styles.resultBody}>
          {/* Visual Preview Mode (HTML / CSS / SVG) */}
          {effectiveResult.hasVisualPreview && effectiveResult.srcDoc && Platform.OS === 'web' ? (
            <View style={styles.previewSection}>
              <View style={[styles.previewToolbar, { borderBottomColor: borderCol }]}>
                <View style={styles.previewTabGroup}>
                  <Pressable
                    onPress={() => setPreviewTab('preview')}
                    style={[
                      styles.previewTabBtn,
                      previewTab === 'preview' && { backgroundColor: chipBg },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Text
                      style={[
                        styles.previewTabText,
                        { color: previewTab === 'preview' ? textPrimary : textMuted },
                      ]}
                    >
                      Xem trước
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setPreviewTab('console')}
                    style={[
                      styles.previewTabBtn,
                      previewTab === 'console' && { backgroundColor: chipBg },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Text
                      style={[
                        styles.previewTabText,
                        {
                          color: livePreviewError
                            ? errColor
                            : previewTab === 'console'
                              ? textPrimary
                              : textMuted,
                        },
                      ]}
                    >
                      {`Console (${combinedLogs.length})`}
                    </Text>
                  </Pressable>
                </View>

                <Pressable
                  onPress={() => setPreviewTall((prev) => !prev)}
                  style={[
                    styles.miniBtn,
                    { backgroundColor: chipBg },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Text style={[styles.miniBtnText, { color: textSecondary }]}>
                    {previewTall ? '220px' : '380px'}
                  </Text>
                </Pressable>
              </View>

              {previewTab === 'preview' ? (
                <View
                  style={[
                    styles.iframeFrame,
                    {
                      height: previewTall ? 380 : 220,
                      borderColor: borderCol,
                      backgroundColor: isDark ? '#141416' : '#FFFFFF',
                    },
                  ]}
                >
                  {React.createElement('iframe', {
                    ref: iframeRef,
                    title: `Tomorrow Live Preview (${language})`,
                    sandbox: 'allow-scripts',
                    srcDoc: effectiveResult.srcDoc,
                    style: {
                      width: '100%',
                      height: '100%',
                      border: 'none',
                      display: 'block',
                      backgroundColor: isDark ? '#141416' : '#FFFFFF',
                    },
                  })}
                </View>
              ) : (
                <ScrollView
                  style={[styles.consoleScroll, { backgroundColor: consoleBg, borderColor: borderCol }]}
                  contentContainerStyle={styles.consoleContent}
                >
                  {combinedLogs.length === 0 ? (
                    <Text style={[styles.monoLine, { color: textMuted, fontFamily: MONO_FONT }]}>
                      (Chưa có log console từ khung xem trước)
                    </Text>
                  ) : (
                    combinedLogs.map((entry, idx) => (
                      <Text
                        key={`plog-${idx}`}
                        selectable
                        style={[
                          styles.monoLine,
                          {
                            fontFamily: MONO_FONT,
                            color:
                              entry.level === 'error'
                                ? errColor
                                : entry.level === 'warn'
                                  ? warnColor
                                  : textPrimary,
                          },
                        ]}
                      >
                        {entry.level === 'warn'
                          ? `[WARN] ${entry.text}`
                          : entry.level === 'error'
                            ? `[ERR] ${entry.text}`
                            : entry.text}
                      </Text>
                    ))
                  )}
                </ScrollView>
              )}
            </View>
          ) : (
            /* Console Output Mode (Python / JavaScript / Blocked Visual) */
            <View style={styles.consoleSection}>
              <View style={[styles.consoleBox, { backgroundColor: consoleBg, borderColor: borderCol }]}>
                <View style={styles.consoleTopRow}>
                  <Text style={[styles.consoleLabel, { color: textMuted }]}>
                    {hasError ? 'LỖI / STDERR' : 'CONSOLE OUTPUT'}
                  </Text>
                  {plainOutputForCopy ? (
                    <Pressable
                      onPress={handleCopyOutput}
                      hitSlop={6}
                      style={({ pressed }) => [
                        styles.miniBtn,
                        { backgroundColor: chipBg, opacity: pressed ? 0.72 : 1 },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Text
                        style={[
                          styles.miniBtnText,
                          { color: copiedOutput ? okDotColor : textSecondary },
                        ]}
                      >
                        {copiedOutput ? '✓ Đã chép' : 'Copy'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>

                <ScrollView
                  style={styles.consoleScrollInner}
                  contentContainerStyle={styles.consoleContent}
                  nestedScrollEnabled
                >
                  {combinedLogs.length > 0 ? (
                    combinedLogs.map((entry, idx) => (
                      <Text
                        key={`clog-${idx}`}
                        selectable
                        style={[
                          styles.monoLine,
                          {
                            fontFamily: MONO_FONT,
                            color:
                              entry.level === 'error'
                                ? errColor
                                : entry.level === 'warn'
                                  ? warnColor
                                  : entry.level === 'result'
                                    ? okDotColor
                                    : textPrimary,
                          },
                        ]}
                      >
                        {entry.level === 'result'
                          ? `=> ${entry.text}`
                          : entry.level === 'warn'
                            ? `[WARN] ${entry.text}`
                            : entry.text}
                      </Text>
                    ))
                  ) : effectiveResult.stdout ? (
                    <Text selectable style={[styles.monoLine, { color: textPrimary, fontFamily: MONO_FONT }]}>
                      {effectiveResult.stdout}
                    </Text>
                  ) : effectiveResult.returnValue ? (
                    <Text selectable style={[styles.monoLine, { color: okDotColor, fontFamily: MONO_FONT }]}>
                      {`=> ${effectiveResult.returnValue}`}
                    </Text>
                  ) : effectiveResult.error || effectiveResult.stderr ? (
                    <Text selectable style={[styles.monoLine, { color: errColor, fontFamily: MONO_FONT }]}>
                      {effectiveResult.error || effectiveResult.stderr}
                    </Text>
                  ) : (
                    <Text style={[styles.monoLine, { color: textMuted, fontFamily: MONO_FONT }]}>
                      (Thực thi hoàn tất, không có dữ liệu in ra)
                    </Text>
                  )}
                </ScrollView>
              </View>

              {/* SymPy LaTeX Rendering (Day 32 KaTeX Pro) */}
              {effectiveResult.latex ? (
                <View style={{ marginTop: 6 }}>
                  <MathFormulaView
                    latex={effectiveResult.latex}
                    displayMode
                    label="SymPy"
                    theme={theme}
                    compact={compact}
                  />
                </View>
              ) : null}
            </View>
          )}

          {/* 3. One-Click J.A.R.V.I.S. Fix Button (ONLY visible when execution failed) */}
          {hasError && onFixWithJarvis ? (
            <View style={styles.fixRow}>
              <Pressable
                onPress={handleFixClick}
                style={({ pressed }) => [
                  styles.fixBtn,
                  { backgroundColor: fixBtnBg, opacity: pressed ? 0.8 : 1 },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                <Text style={[styles.fixBtnText, { color: fixBtnText }]}>
                  ✦ Nhờ J.A.R.V.I.S. sửa lỗi
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  trayContainer: {
    borderTopWidth: 1,
    width: '100%',
  },
  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    minWidth: 0,
  },
  statusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    flexShrink: 0,
  },
  engineText: {
    fontSize: 11.5,
    fontWeight: '700',
    flexShrink: 0,
  },
  metaText: {
    fontSize: 11,
    flexShrink: 1,
  },
  statusActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
  },
  miniBtn: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 5,
    flexShrink: 0,
  },
  closeIconBtn: {
    width: 22,
    height: 22,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  miniBtnText: {
    fontSize: 11,
    fontWeight: '600',
  },
  loadingBody: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  resultBody: {
    padding: 8,
    gap: 8,
  },
  consoleSection: {
    width: '100%',
  },
  consoleBox: {
    borderRadius: 7,
    borderWidth: 1,
    overflow: 'hidden',
  },
  consoleTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 9,
    paddingTop: 6,
    paddingBottom: 2,
  },
  consoleLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  consoleScrollInner: {
    maxHeight: 220,
    width: '100%',
  },
  consoleScroll: {
    maxHeight: 220,
    width: '100%',
    borderRadius: 7,
    borderWidth: 1,
  },
  consoleContent: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    gap: 3,
  },
  monoLine: {
    fontSize: 12,
    lineHeight: 17.5,
  },
  previewSection: {
    width: '100%',
    gap: 6,
  },
  previewToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 5,
    borderBottomWidth: 1,
  },
  previewTabGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  previewTabBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 5,
  },
  previewTabText: {
    fontSize: 11,
    fontWeight: '600',
  },
  iframeFrame: {
    width: '100%',
    borderRadius: 7,
    borderWidth: 1,
    overflow: 'hidden',
  },
  fixRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  fixBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 7,
  },
  fixBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
});
