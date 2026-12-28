// components/VisionInspectorCard.tsx — Tomorrow v4.43 (Day 47 — Phase 4 Vision Lab)
// Compact Ember Monochrome Specialized Vision Inspector Card (strictly DESIGN.md)
// ONLY renders on AI messages that have `message.visionInspector`.
// Responsive across 1–4 tab Split Screen (Cmd+↑ / Cmd+↓).

import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import {
  Cpu,
  TrendingUp,
  Compass,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Crop,
  ArrowUpRight,
} from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import type {
  InspectorFinding,
  InspectorQuickBridge,
  VisionInspectorMessageMeta,
} from '../services/visionInspectorService';

export interface VisionInspectorCardProps {
  meta: VisionInspectorMessageMeta;
  theme?: ThemeColors;
  compact?: boolean;
  onTriggerBridge?: (bridge: InspectorQuickBridge, meta: VisionInspectorMessageMeta) => void;
  onOpenRedTeam?: (meta: VisionInspectorMessageMeta) => void;
  onOpenPhysicsPlot?: (meta: VisionInspectorMessageMeta) => void;
  onOpenPhysicsLab?: (meta: VisionInspectorMessageMeta) => void;
}

export const VisionInspectorCard: React.FC<VisionInspectorCardProps> = ({
  meta,
  theme = DARK_THEME,
  compact = false,
  onTriggerBridge,
  onOpenRedTeam,
  onOpenPhysicsPlot,
  onOpenPhysicsLab,
}) => {
  const [expanded, setExpanded] = useState<boolean>(true);
  const isDark = theme.mode === 'dark';

  const surfaceBg = isDark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.024)';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(0, 0, 0, 0.10)';
  const subtleBg = isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.05)';
  const primaryText = isDark ? '#F4F4F5' : '#111113';
  const secondaryText = isDark ? '#A1A1AA' : '#52525B';
  const emberCritical = isDark ? '#E8733A' : '#C84B11';
  const warningText = isDark ? '#D4A559' : '#9A6700';

  const modeTitle =
    meta.mode === 'CIRCUIT_BREADBOARD'
      ? 'VISION INSPECTOR • MẠCH ĐIỆN'
      : meta.mode === 'FINANCE_CHART'
      ? 'VISION INSPECTOR • BIỂU ĐỒ KỸ THUẬT'
      : 'VISION INSPECTOR • SƠ ĐỒ CƠ HỌC';

  const ModeIcon =
    meta.mode === 'CIRCUIT_BREADBOARD'
      ? Cpu
      : meta.mode === 'FINANCE_CHART'
      ? TrendingUp
      : Compass;

  const isBlurry = Boolean(meta.quality?.isBlurry);
  const sharpnessLabel = isBlurry
    ? `⚠ Ảnh hơi mờ (${meta.quality.sharpnessScore}%)`
    : `Nét • ${meta.quality?.sharpnessScore ?? 78}%`;

  // Build 2–4 concise monospace local signal pills
  const signalPills: string[] = [];
  const sig = meta.signals || {};
  if (meta.mode === 'CIRCUIT_BREADBOARD') {
    if (sig.detectedComponents && sig.detectedComponents.length > 0) {
      signalPills.push(sig.detectedComponents.slice(0, 4).join(' · '));
    }
    if (sig.jumperColorHints && sig.jumperColorHints.length > 0) {
      signalPills.push(`Dây: ${sig.jumperColorHints.slice(0, 2).join(', ')}`);
    }
    if (typeof sig.breadboardGridScore === 'number' && sig.breadboardGridScore >= 0.35) {
      signalPills.push(`Grid ${Math.round(sig.breadboardGridScore * 100)}%`);
    }
  } else if (meta.mode === 'FINANCE_CHART') {
    if (sig.detectedTicker) signalPills.push(`Ticker: ${sig.detectedTicker}`);
    if (sig.detectedTimeframe) signalPills.push(`TF: ${sig.detectedTimeframe}`);
    if (sig.detectedIndicators && sig.detectedIndicators.length > 0) {
      signalPills.push(sig.detectedIndicators.slice(0, 4).join(' · '));
    }
    if (sig.detectedPriceLevels && sig.detectedPriceLevels.length > 0) {
      signalPills.push(`Mốc: ${sig.detectedPriceLevels.slice(0, 2).join(' / ')}`);
    }
  } else {
    if (sig.diagramTypeHint) signalPills.push(sig.diagramTypeHint);
    if (sig.detectedQuantities && sig.detectedQuantities.length > 0) {
      signalPills.push(sig.detectedQuantities.slice(0, 3).join(' · '));
    }
    if (sig.hasCoordinateAxes) signalPills.push('Trục Oxy');
  }

  const findings = (meta.findings || []).slice(0, 6);

  // Build up to 2 concise 1-tap bridge buttons at the bottom
  const actionButtons: Array<{ key: string; label: string; onPress: () => void }> = [];

  if (meta.mode === 'CIRCUIT_BREADBOARD') {
    for (const b of (meta.quickBridges || []).slice(0, 2)) {
      if (onTriggerBridge) {
        actionButtons.push({
          key: `${b.type}-${b.payload || ''}`,
          label: b.label,
          onPress: () => onTriggerBridge(b, meta),
        });
      }
    }
  } else if (meta.mode === 'FINANCE_CHART') {
    const chartBridge = (meta.quickBridges || []).find((b) => b.type === 'MARKET_CHART_HUD');
    if (chartBridge && onTriggerBridge) {
      actionButtons.push({
        key: 'market-chart-bridge',
        label: `📈 Đối chiếu Biểu đồ Thực${chartBridge.payload ? ` (${chartBridge.payload})` : ''}`,
        onPress: () => onTriggerBridge(chartBridge, meta),
      });
    }
    if (onOpenRedTeam && actionButtons.length < 2) {
      actionButtons.push({
        key: 'red-team-bridge',
        label: '⚖️ Phản biện 2 chiều',
        onPress: () => onOpenRedTeam(meta),
      });
    }
  } else {
    if (onOpenPhysicsPlot) {
      actionButtons.push({
        key: 'physics-plot-bridge',
        label: '📐 Mở Đồ thị Vật lý',
        onPress: () => onOpenPhysicsPlot(meta),
      });
    }
    if (onOpenPhysicsLab && actionButtons.length < 2) {
      actionButtons.push({
        key: 'physics-lab-bridge',
        label: '🧪 Mở Giải Cơ học',
        onPress: () => onOpenPhysicsLab(meta),
      });
    }
  }

  const renderSeverityGlyph = (sev: InspectorFinding['severity']) => {
    if (sev === 'CRITICAL') {
      return <Text style={[styles.sevGlyph, { color: emberCritical }]}>●</Text>;
    }
    if (sev === 'WARNING') {
      return <Text style={[styles.sevGlyph, { color: warningText }]}>◐</Text>;
    }
    return <Text style={[styles.sevGlyph, { color: secondaryText }]}>○</Text>;
  };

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
      <Pressable
        onPress={() => setExpanded((prev) => !prev)}
        style={({ hovered }: any) => [
          styles.headerRow,
          hovered && { backgroundColor: subtleBg },
          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
        ]}
      >
        <View style={styles.headerLeft}>
          <ModeIcon size={13} color={primaryText} strokeWidth={1.9} />
          <Text style={[styles.modeLabel, { color: primaryText }]} numberOfLines={1}>
            {modeTitle}
          </Text>
          <View
            style={[
              styles.chip,
              {
                backgroundColor: subtleBg,
                borderColor: isBlurry ? warningText : borderCol,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                { color: isBlurry ? warningText : secondaryText },
              ]}
              numberOfLines={1}
            >
              {sharpnessLabel}
            </Text>
          </View>
          {meta.roiApplied && (
            <View style={[styles.chip, { backgroundColor: subtleBg, borderColor: borderCol }]}>
              <Crop size={10} color={primaryText} style={{ marginRight: 3 }} />
              <Text style={[styles.chipText, { color: primaryText }]}>ROI Zoom</Text>
            </View>
          )}
          {meta.piiRedactedCount > 0 && (
            <View style={[styles.chip, { backgroundColor: subtleBg, borderColor: borderCol }]}>
              <ShieldCheck size={10} color={primaryText} style={{ marginRight: 3 }} />
              <Text style={[styles.chipText, { color: primaryText }]}>
                PII đã che ({meta.piiRedactedCount})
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

      {/* Local Signals Strip (Monospace) */}
      {signalPills.length > 0 && (
        <View style={[styles.signalsRow, { borderTopColor: borderCol }]}>
          {signalPills.slice(0, 4).map((pill, idx) => (
            <View
              key={`sig-${idx}`}
              style={[styles.signalBox, { backgroundColor: subtleBg, borderColor: borderCol }]}
            >
              <Text
                style={[
                  styles.signalText,
                  {
                    color: primaryText,
                    fontFamily:
                      Platform.OS === 'web'
                        ? 'ui-monospace, SFMono-Regular, Menlo, monospace'
                        : 'monospace',
                  },
                ]}
                numberOfLines={1}
              >
                {pill}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* Collapsible Findings & 1-Tap Lab Bridges */}
      {expanded && (
        <View style={[styles.body, { borderTopColor: borderCol }]}>
          {meta.quality?.advisory && (
            <Text style={[styles.advisoryText, { color: warningText }]}>
              ⚠ {meta.quality.advisory}
            </Text>
          )}

          {findings.length > 0 && (
            <View style={styles.findingsList}>
              {findings.map((f, idx) => (
                <View key={`finding-${idx}`} style={styles.findingItem}>
                  {renderSeverityGlyph(f.severity)}
                  <View style={styles.findingContent}>
                    <Text style={[styles.findingTitle, { color: primaryText }]} numberOfLines={2}>
                      {f.title}
                    </Text>
                    {f.detail && f.detail !== f.title ? (
                      <Text style={[styles.findingDetail, { color: secondaryText }]} numberOfLines={3}>
                        {f.detail}
                      </Text>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
          )}

          {actionButtons.length > 0 && (
            <View style={[styles.bridgeRow, { borderTopColor: borderCol }]}>
              {actionButtons.map((btn) => (
                <Pressable
                  key={btn.key}
                  onPress={btn.onPress}
                  style={({ hovered }: any) => [
                    styles.bridgeBtn,
                    {
                      borderColor: borderCol,
                      backgroundColor: hovered ? subtleBg : 'transparent',
                    },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Text style={[styles.bridgeBtnText, { color: primaryText }]} numberOfLines={1}>
                    {btn.label}
                  </Text>
                  <ArrowUpRight size={12} color={secondaryText} />
                </Pressable>
              ))}
            </View>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    marginTop: 6,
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
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  modeLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.35,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  signalsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderTopWidth: 1,
  },
  signalBox: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    maxWidth: '100%',
  },
  signalText: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  body: {
    borderTopWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  advisoryText: {
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '500',
  },
  findingsList: {
    gap: 6,
  },
  findingItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
  },
  sevGlyph: {
    fontSize: 11,
    lineHeight: 17,
    width: 12,
    textAlign: 'center',
  },
  findingContent: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  findingTitle: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  findingDetail: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  bridgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    paddingTop: 7,
    borderTopWidth: 1,
  },
  bridgeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  bridgeBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
});

export default VisionInspectorCard;
