// components/MathFormulaView.tsx — Tomorrow v4.28 (Day 32 — Phase 3 STEM Lab)
// Ember Monochrome KaTeX formula renderer (inline & display block).
// Supports Split Screen 2–4 tab horizontal scrolling, Retina typography, 1-tap TeX copy,
// and clean monospace fallback on native (iOS/Android).

import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, Platform } from 'react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import {
  ensureKatexStylesLoaded,
  renderMathToHtml,
} from '../services/mathLatexService';

export interface MathFormulaViewProps {
  latex: string;
  displayMode?: boolean;
  theme?: ThemeColors;
  compact?: boolean;
  label?: string;
  textColor?: string;
  showCopyButton?: boolean;
  onSaveToLab?: (latex: string) => void;
  savedToLab?: boolean;
}

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

async function copyLatexText(text: string): Promise<boolean> {
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      navigator.clipboard.writeText
    ) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    if (typeof document !== 'undefined') {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    }
  } catch {
    // Ignore clipboard fallback errors safely
  }
  return false;
}

export const MathFormulaView: React.FC<MathFormulaViewProps> = ({
  latex,
  displayMode = false,
  theme = DARK_THEME,
  compact = false,
  label,
  textColor,
  showCopyButton = true,
  onSaveToLab,
  savedToLab = false,
}) => {
  const [copied, setCopied] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const isSavedState = savedToLab || savedFlash;

  useEffect(() => {
    if (Platform.OS === 'web') {
      ensureKatexStylesLoaded();
    }
  }, []);

  const rendered = useMemo(
    () => renderMathToHtml(latex, displayMode),
    [latex, displayMode]
  );

  const isDark = theme.mode === 'dark';
  const resolvedTextColor =
    textColor || (isDark ? '#F4F4F5' : '#111113');
  const blockBg = isDark ? 'rgba(255, 255, 255, 0.035)' : '#F8F8FA';
  const blockBorder = isDark ? 'rgba(255, 255, 255, 0.09)' : '#E5E7EB';
  const mutedColor = isDark ? '#8E8E93' : '#6B7280';
  const copyBg = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(17, 17, 19, 0.06)';
  const copyBorder = isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(17, 17, 19, 0.10)';

  const handleCopyLatex = async () => {
    const clean = (latex || '').trim();
    if (!clean) return;
    const ok = await copyLatexText(clean);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  const handleSaveLatex = () => {
    const clean = (latex || '').trim();
    if (!clean || !onSaveToLab) return;
    onSaveToLab(clean);
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 1500);
  };

  // ==================== INLINE MODE ====================
  if (!displayMode) {
    if (Platform.OS === 'web') {
      return (
        <span
          className="tmr-math-inline"
          style={{
            display: 'inline-flex',
            alignItems: 'baseline',
            verticalAlign: 'baseline',
            maxWidth: '100%',
            overflowX: 'auto',
            overflowY: 'hidden',
            color: resolvedTextColor,
            fontSize: compact ? '0.95em' : '1em',
            paddingLeft: 1,
            paddingRight: 1,
          }}
          dangerouslySetInnerHTML={{ __html: rendered.html }}
        />
      );
    }

    return (
      <Text
        style={[
          styles.nativeInlineText,
          { color: resolvedTextColor, fontFamily: MONO_FONT },
          compact && { fontSize: 13.5 },
        ]}
      >
        {latex}
      </Text>
    );
  }

  // ==================== DISPLAY BLOCK MODE ====================
  if (Platform.OS === 'web') {
    return (
      <div
        className="tmr-math-block tmr-math-block-shell"
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '100%',
          minWidth: 0,
          boxSizing: 'border-box',
          backgroundColor: blockBg,
          border: `1px solid ${blockBorder}`,
          borderRadius: 10,
          padding: compact
            ? label
              ? '22px 10px 10px 10px'
              : '10px 10px'
            : label
              ? '24px 16px 13px 16px'
              : '13px 16px',
          marginTop: 6,
          marginBottom: 6,
          color: resolvedTextColor,
        }}
      >
        {label ? (
          <span
            style={{
              position: 'absolute',
              top: 6,
              left: 10,
              fontSize: 9.5,
              fontWeight: 700,
              letterSpacing: 0.55,
              textTransform: 'uppercase',
              color: mutedColor,
              fontFamily:
                "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
              userSelect: 'none',
            }}
          >
            {label}
          </span>
        ) : null}

        {showCopyButton || onSaveToLab ? (
          <div
            className={`tmr-math-actions${copied || isSavedState ? ' is-active' : ''}`}
            style={{
              position: 'absolute',
              top: 6,
              right: 8,
              zIndex: 2,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            {onSaveToLab ? (
              <button
                type="button"
                className={`tmr-math-save-btn${isSavedState ? ' is-saved' : ''}`}
                onClick={handleSaveLatex}
                title="Lưu công thức vào Sổ tay Lab"
                style={{
                  backgroundColor: copyBg,
                  border: `1px solid ${copyBorder}`,
                  borderRadius: 5,
                  padding: '2px 7px',
                  fontSize: 10.5,
                  fontWeight: 600,
                  letterSpacing: 0.2,
                  color: isSavedState ? resolvedTextColor : mutedColor,
                  cursor: 'pointer',
                  fontFamily:
                    "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                  lineHeight: '15px',
                }}
              >
                {isSavedState ? '✓ Đã lưu' : 'Lưu Lab'}
              </button>
            ) : null}

            {showCopyButton ? (
              <button
                type="button"
                className={`tmr-math-copy-btn${copied ? ' is-copied' : ''}`}
                onClick={handleCopyLatex}
                title="Sao chép mã nguồn LaTeX"
                style={{
                  opacity: 1,
                  backgroundColor: copyBg,
                  border: `1px solid ${copyBorder}`,
                  borderRadius: 5,
                  padding: '2px 7px',
                  fontSize: 10.5,
                  fontWeight: 600,
                  letterSpacing: 0.2,
                  color: copied ? resolvedTextColor : mutedColor,
                  cursor: 'pointer',
                  fontFamily:
                    "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                  lineHeight: '15px',
                }}
              >
                {copied ? '✓ Đã chép' : 'TeX'}
              </button>
            ) : null}
          </div>
        ) : null}

        <div
          className="tmr-math-scroll"
          style={{
            width: '100%',
            maxWidth: '100%',
            minWidth: 0,
            textAlign: 'center',
            color: resolvedTextColor,
            fontSize: compact ? '0.94em' : '1em',
          }}
          dangerouslySetInnerHTML={{ __html: rendered.html }}
        />
      </div>
    );
  }

  // Non-web native fallback (iOS / Android)
  return (
    <View
      style={[
        styles.nativeBlockShell,
        {
          backgroundColor: blockBg,
          borderColor: blockBorder,
        },
      ]}
    >
      <View style={styles.nativeBlockHeader}>
        {label ? (
          <Text style={[styles.nativeLabel, { color: mutedColor, fontFamily: MONO_FONT }]}>
            {label.toUpperCase()}
          </Text>
        ) : (
          <View />
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          {onSaveToLab ? (
            <Pressable
              onPress={handleSaveLatex}
              hitSlop={6}
              style={[
                styles.nativeCopyBtn,
                { backgroundColor: copyBg, borderColor: copyBorder },
              ]}
            >
              <Text
                style={[
                  styles.nativeCopyText,
                  { color: isSavedState ? resolvedTextColor : mutedColor, fontFamily: MONO_FONT },
                ]}
              >
                {isSavedState ? '✓ Đã lưu' : 'Lưu Lab'}
              </Text>
            </Pressable>
          ) : null}
          {showCopyButton ? (
            <Pressable
              onPress={handleCopyLatex}
              hitSlop={6}
              style={[
                styles.nativeCopyBtn,
                { backgroundColor: copyBg, borderColor: copyBorder },
              ]}
            >
              <Text
                style={[
                  styles.nativeCopyText,
                  { color: copied ? resolvedTextColor : mutedColor, fontFamily: MONO_FONT },
                ]}
              >
                {copied ? '✓ Đã chép' : 'TeX'}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.nativeScrollContent}
      >
        <Text
          style={[
            styles.nativeBlockText,
            { color: resolvedTextColor, fontFamily: MONO_FONT },
          ]}
          selectable
        >
          {latex}
        </Text>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  nativeInlineText: {
    fontSize: 14.5,
    fontWeight: '500',
  },
  nativeBlockShell: {
    width: '100%',
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginVertical: 6,
  },
  nativeBlockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  nativeLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  nativeCopyBtn: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
    borderWidth: 1,
  },
  nativeCopyText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  nativeScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: 2,
  },
  nativeBlockText: {
    fontSize: 14,
    lineHeight: 20,
  },
});
