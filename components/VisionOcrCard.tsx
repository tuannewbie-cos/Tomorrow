// components/VisionOcrCard.tsx — Tomorrow v4.42 (Day 46 — Phase 4 Vision Lab)
// Collapsible 1-line Ember Monochrome OCR Metadata & Action Card (strictly DESIGN.md)
// ONLY renders on messages that have `visionOcrMeta`.

import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import {
  Eye,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  RefreshCw,
  Terminal,
  ShieldCheck,
} from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import { copyToClipboard } from './RichMarkdownView';
import type { VisionOcrMessageMeta } from '../services/visionOcrRouter';

export interface VisionOcrCardProps {
  meta: VisionOcrMessageMeta;
  theme?: ThemeColors;
  compact?: boolean;
  onResendWithOriginalImage?: (meta: VisionOcrMessageMeta) => void;
  onPushToLabOrSandbox?: (meta: VisionOcrMessageMeta) => void;
}

export const VisionOcrCard: React.FC<VisionOcrCardProps> = ({
  meta,
  theme = DARK_THEME,
  compact = false,
  onResendWithOriginalImage,
  onPushToLabOrSandbox,
}) => {
  const [expanded, setExpanded] = useState<boolean>(Boolean(meta.isZeroTokenCommand));
  const [copied, setCopied] = useState<boolean>(false);

  const isDark = theme.mode === 'dark';
  const surfaceBg = isDark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.025)';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(0, 0, 0, 0.10)';
  const subtleBg = isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.05)';
  const primaryText = isDark ? '#F4F4F5' : '#111113';
  const secondaryText = isDark ? '#A1A1AA' : '#52525B';

  const modeBadgeLabel =
    meta.routingMode === 'TEXT_FIRST_TOKEN_SAVER'
      ? meta.estimatedTokensSaved > 0
        ? `Tiết kiệm ~${meta.estimatedTokensSaved} token`
        : 'OCR Tiết kiệm'
      : meta.routingMode === 'HYBRID_OCR_PLUS_VISION'
      ? 'Hybrid Vision'
      : 'Vision gốc';

  const showLabAction = Boolean(
    onPushToLabOrSandbox &&
      meta.previewText &&
      (meta.category === 'CODE_ERROR_SCREENSHOT' ||
        (meta.category === 'HOMEWORK_MATH_STEM' &&
          /[=+\-*/^√∫]|(?:sin|cos|tan|log|lim|x\^|dx|mol|m\/s)/i.test(meta.previewText)))
  );

  const showResendAction = Boolean(
    onResendWithOriginalImage &&
      meta.routingMode === 'TEXT_FIRST_TOKEN_SAVER' &&
      !meta.isZeroTokenCommand
  );

  const handleCopy = async () => {
    if (!meta.previewText) return;
    const ok = await copyToClipboard(meta.previewText);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: surfaceBg,
          borderColor: borderCol,
          marginTop: 6,
          maxWidth: compact ? '98%' : 720,
        },
      ]}
    >
      {/* 1-Line Ember Monochrome Header */}
      <Pressable
        onPress={() => setExpanded((prev) => !prev)}
        style={({ hovered }: any) => [
          styles.headerRow,
          hovered && { backgroundColor: subtleBg },
          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
        ]}
      >
        <View style={styles.headerLeft}>
          <Eye size={13} color={secondaryText} strokeWidth={1.9} />
          <Text style={[styles.headerText, { color: primaryText }]} numberOfLines={1}>
            {meta.categoryLabelVi}
          </Text>
          <Text style={[styles.dotSep, { color: secondaryText }]}>•</Text>
          <Text style={[styles.metaStat, { color: secondaryText }]}>
            OCR {meta.confidence}%
          </Text>
          <Text style={[styles.dotSep, { color: secondaryText }]}>•</Text>
          <View style={[styles.modePill, { backgroundColor: subtleBg, borderColor: borderCol }]}>
            <Text style={[styles.modePillText, { color: primaryText }]} numberOfLines={1}>
              {modeBadgeLabel}
            </Text>
          </View>
          {meta.piiMaskedCount > 0 && (
            <View style={[styles.modePill, { backgroundColor: subtleBg, borderColor: borderCol }]}>
              <ShieldCheck size={10} color={primaryText} style={{ marginRight: 3 }} />
              <Text style={[styles.modePillText, { color: primaryText }]}>
                PII đã che ({meta.piiMaskedCount})
              </Text>
            </View>
          )}
        </View>
        {expanded ? (
          <ChevronUp size={14} color={secondaryText} />
        ) : (
          <ChevronDown size={14} color={secondaryText} />
        )}
      </Pressable>

      {/* Expandable OCR Preview + 1-Tap Monochrome Actions */}
      {expanded && (
        <View style={[styles.body, { borderTopColor: borderCol }]}>
          {meta.previewText ? (
            <View
              style={[
                styles.previewBox,
                {
                  backgroundColor: isDark ? 'rgba(0, 0, 0, 0.28)' : 'rgba(0, 0, 0, 0.03)',
                  borderColor: borderCol,
                },
              ]}
            >
              <Text
                style={[
                  styles.previewText,
                  {
                    color: primaryText,
                    fontFamily:
                      meta.category === 'CODE_ERROR_SCREENSHOT'
                        ? Platform.OS === 'web'
                          ? 'ui-monospace, SFMono-Regular, Menlo, monospace'
                          : 'monospace'
                        : undefined,
                  },
                ]}
                selectable
              >
                {meta.previewText}
              </Text>
            </View>
          ) : (
            <Text style={[styles.emptyHint, { color: secondaryText }]}>
              Không có văn bản trích xuất — hệ thống đã phân tích trực tiếp từ ảnh gốc.
            </Text>
          )}

          <View style={styles.actionsRow}>
            {!!meta.previewText && (
              <Pressable
                onPress={handleCopy}
                style={({ hovered }: any) => [
                  styles.actionBtn,
                  {
                    borderColor: borderCol,
                    backgroundColor: hovered ? subtleBg : 'transparent',
                  },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                {copied ? (
                  <Check size={12} color={primaryText} />
                ) : (
                  <Copy size={12} color={secondaryText} />
                )}
                <Text style={[styles.actionBtnText, { color: primaryText }]}>
                  {copied ? 'Đã chép OCR' : 'Sao chép OCR'}
                </Text>
              </Pressable>
            )}

            {showResendAction && (
              <Pressable
                onPress={() => onResendWithOriginalImage?.(meta)}
                style={({ hovered }: any) => [
                  styles.actionBtn,
                  {
                    borderColor: borderCol,
                    backgroundColor: hovered ? subtleBg : 'transparent',
                  },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                <RefreshCw size={12} color={secondaryText} />
                <Text style={[styles.actionBtnText, { color: primaryText }]}>
                  Gửi lại kèm ảnh gốc
                </Text>
              </Pressable>
            )}

            {showLabAction && (
              <Pressable
                onPress={() => onPushToLabOrSandbox?.(meta)}
                style={({ hovered }: any) => [
                  styles.actionBtn,
                  {
                    borderColor: borderCol,
                    backgroundColor: hovered ? subtleBg : 'transparent',
                  },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                <Terminal size={12} color={secondaryText} />
                <Text style={[styles.actionBtnText, { color: primaryText }]}>
                  Đẩy sang Lab / Sandbox ↗
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    width: '100%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    flex: 1,
    minWidth: 0,
  },
  headerText: {
    fontSize: 12,
    fontWeight: '600',
  },
  dotSep: {
    fontSize: 11,
  },
  metaStat: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  modePillText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  body: {
    borderTopWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  previewBox: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 7,
    maxHeight: 170,
  },
  previewText: {
    fontSize: 12,
    lineHeight: 17,
  },
  emptyHint: {
    fontSize: 11.5,
    fontStyle: 'italic',
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  actionBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
});

export default VisionOcrCard;
