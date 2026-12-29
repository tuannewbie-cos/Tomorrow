// components/ScreenCopilotCard.tsx — Tomorrow v4.44 (Day 48 — Phase 4 Vision Lab)
// Compact Ember Monochrome Screen Co-Pilot Card (strictly DESIGN.md)
// ONLY renders on AI messages that have `message.screenCopilotMeta`.
// Responsive across 1–4 tab Split Screen (Cmd+↑ / Cmd+↓).

import React from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
  type PressableStateCallbackType,
  type ViewStyle,
} from 'react-native';
import {
  Monitor,
  Crop,
  ShieldCheck,
  EyeOff,
  Sparkles,
  RotateCw,
  ArrowUpRight,
} from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import {
  SCREEN_WORKSPACE_LABELS_VI,
  type ScreenWorkspaceKind,
} from '../services/screenCopilotService';
import type { ScreenCopilotCompactMeta } from '../services/screenCopilotRouter';

export interface ScreenCopilotCardProps {
  meta: ScreenCopilotCompactMeta;
  theme?: ThemeColors;
  compact?: boolean;
  onRecaptureNextStep?: (workspace: ScreenWorkspaceKind) => void;
  onSelectQuickPrompt?: (prompt: string) => void;
}

type WebPressableState = PressableStateCallbackType & { hovered?: boolean };
const webPointerStyle: ViewStyle | false =
  Platform.OS === 'web' && ({ cursor: 'pointer' } as unknown as ViewStyle);

export const ScreenCopilotCard: React.FC<ScreenCopilotCardProps> = ({
  meta,
  theme = DARK_THEME,
  compact = false,
  onRecaptureNextStep,
  onSelectQuickPrompt,
}) => {
  const isDark = theme.mode === 'dark';

  const surfaceBg = isDark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.024)';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(0, 0, 0, 0.10)';
  const subtleBg = isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.05)';
  const primaryText = isDark ? '#F4F4F5' : '#111113';
  const secondaryText = isDark ? '#A1A1AA' : '#52525B';

  const workspaceLabel =
    SCREEN_WORKSPACE_LABELS_VI[meta.workspace] || 'Cửa sổ làm việc';

  const quickActions = (meta.suggestedQuickActions || []).slice(0, compact ? 2 : 3);

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: surfaceBg,
          borderColor: borderCol,
          maxWidth: compact ? '98%' : 740,
        },
      ]}
    >
      {/* Top Hairline Header */}
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <Monitor size={13} color={primaryText} strokeWidth={1.9} />
          <Text style={[styles.titleText, { color: primaryText }]} numberOfLines={1}>
            SCREEN CO-PILOT • {workspaceLabel.toUpperCase()}
          </Text>
          {meta.resolutionLabel ? (
            <View style={[styles.chip, { backgroundColor: subtleBg, borderColor: borderCol }]}>
              <Text
                style={[
                  styles.chipText,
                  {
                    color: secondaryText,
                    fontFamily:
                      Platform.OS === 'web'
                        ? 'ui-monospace, SFMono-Regular, Menlo, monospace'
                        : 'monospace',
                  },
                ]}
              >
                {meta.resolutionLabel}
              </Text>
            </View>
          ) : null}
          {meta.roiApplied ? (
            <View style={[styles.chip, { backgroundColor: subtleBg, borderColor: borderCol }]}>
              <Crop size={10} color={primaryText} style={{ marginRight: 3 }} />
              <Text style={[styles.chipText, { color: primaryText }]}>ROI</Text>
            </View>
          ) : null}
          {meta.redactionCount > 0 ? (
            <View style={[styles.chip, { backgroundColor: subtleBg, borderColor: borderCol }]}>
              <EyeOff size={10} color={primaryText} style={{ marginRight: 3 }} />
              <Text style={[styles.chipText, { color: primaryText }]}>
                Che {meta.redactionCount} vùng
              </Text>
            </View>
          ) : null}
          {meta.secretAlertMasked ? (
            <View style={[styles.chip, { backgroundColor: subtleBg, borderColor: borderCol }]}>
              <ShieldCheck size={10} color={primaryText} style={{ marginRight: 3 }} />
              <Text style={[styles.chipText, { color: primaryText }]}>Đã che Secret/PII</Text>
            </View>
          ) : null}
          {meta.estimatedTokensSaved > 0 ? (
            <View style={[styles.chip, { backgroundColor: subtleBg, borderColor: borderCol }]}>
              <Sparkles size={10} color={primaryText} style={{ marginRight: 3 }} />
              <Text style={[styles.chipText, { color: primaryText }]}>
                Tiết kiệm ~{meta.estimatedTokensSaved} tokens
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {meta.windowLabel ? (
        <View style={[styles.windowRow, { borderTopColor: borderCol }]}>
          <Text style={[styles.windowLabelText, { color: secondaryText }]} numberOfLines={1}>
            Cửa sổ: {meta.windowLabel}
            {typeof meta.frameDeltaPct === 'number' ? ` • Δ ${meta.frameDeltaPct}%` : ''}
          </Text>
        </View>
      ) : null}

      {/* 1-Tap Recapture & Workspace Follow-up Actions */}
      <View style={[styles.actionsRow, { borderTopColor: borderCol }]}>
        {onRecaptureNextStep ? (
          <Pressable
            onPress={() => onRecaptureNextStep(meta.workspace)}
            style={(state: PressableStateCallbackType) => [
              styles.actionBtn,
              {
                borderColor: primaryText,
                backgroundColor: (state as WebPressableState).hovered ? subtleBg : 'transparent',
              },
              webPointerStyle,
            ]}
          >
            <RotateCw size={11} color={primaryText} style={{ marginRight: 5 }} />
            <Text style={[styles.actionBtnText, { color: primaryText }]} numberOfLines={1}>
              ↻ Chụp lại bước tiếp theo
            </Text>
          </Pressable>
        ) : null}

        {onSelectQuickPrompt
          ? quickActions.map((act) => (
              <Pressable
                key={act.id}
                onPress={() => onSelectQuickPrompt(act.prompt)}
                style={(state: PressableStateCallbackType) => [
                  styles.actionBtn,
                  {
                    borderColor: borderCol,
                    backgroundColor: (state as WebPressableState).hovered ? subtleBg : 'transparent',
                  },
                  webPointerStyle,
                ]}
              >
                <Text style={[styles.actionBtnText, { color: secondaryText }]} numberOfLines={1}>
                  {act.label}
                </Text>
                <ArrowUpRight size={11} color={secondaryText} style={{ marginLeft: 3 }} />
              </Pressable>
            ))
          : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    width: '100%',
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 8,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    flex: 1,
  },
  titleText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.45,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  chipText: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  windowRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  windowLabelText: {
    fontSize: 11,
  },
  actionsRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
    maxWidth: '100%',
  },
  actionBtnText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
});
