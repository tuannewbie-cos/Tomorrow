import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform, Linking } from 'react-native';
import { ExternalLink } from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import type {
  FactVerificationReport,
  SourceTrustTier,
  VerificationBasis,
} from '../services/factVerificationService';

export interface FactVerificationBadgeProps {
  report: FactVerificationReport;
  theme?: ThemeColors;
  compact?: boolean;
  forceExpanded?: boolean;
  onOpenUrl?: (url: string) => void;
  onReverifyLive?: () => void;
}

const BASIS_LABELS: Record<VerificationBasis, string> = {
  LOCAL_COMPUTE: 'Tính toán cục bộ',
  LIVE_SOURCE: 'Dữ liệu thị trường thực',
  SCIENCE_REFERENCE: 'Tra cứu khoa học',
  PDF_DOCUMENT: 'Tài liệu PDF',
  MODEL_ONLY: 'Tri thức nền AI',
};

const TIER_LABELS: Record<SourceTrustTier, string> = {
  LOCAL_ENGINE: 'Local',
  TIER_1_PRIMARY: 'Tier 1',
  TIER_2_MAINSTREAM: 'Tier 2',
  TIER_3_UNVERIFIED: 'Tier 3',
};

function formatShortTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
}

export const FactVerificationBadge: React.FC<FactVerificationBadgeProps> = React.memo(
  ({
    report,
    theme = DARK_THEME,
    compact = false,
    forceExpanded = false,
    onOpenUrl,
    onReverifyLive,
  }) => {
    const [expanded, setExpanded] = useState<boolean>(forceExpanded);

    useEffect(() => {
      if (forceExpanded) {
        setExpanded(true);
      }
    }, [forceExpanded]);

    const isDark = theme.mode === 'dark';
    const isCaution = report.level === 'CAUTION_UNVERIFIED';
    const hasLiveCaution =
      isCaution || report.warnings.some((w) => w.code === 'UNVERIFIED_LIVE_CLAIM');

    // Ember Monochrome palette: ultra-subtle neutral hairline, soft Ember amber ONLY for caution
    const hairlineBorder = isCaution
      ? isDark
        ? 'rgba(245, 158, 11, 0.34)'
        : 'rgba(217, 119, 6, 0.32)'
      : isDark
        ? '#2E2E2E'
        : '#E5E7EB';

    const surfaceBg = isCaution
      ? isDark
        ? 'rgba(245, 158, 11, 0.06)'
        : 'rgba(217, 119, 6, 0.05)'
      : isDark
        ? 'rgba(255, 255, 255, 0.025)'
        : 'rgba(0, 0, 0, 0.02)';

    const primaryTextColor = isCaution
      ? isDark
        ? '#F5B041'
        : '#B45309'
      : isDark
        ? '#D4D4D8'
        : '#3F3F46';

    const mutedTextColor = isDark ? '#8E8E93' : '#6B7280';
    const dividerColor = isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(0, 0, 0, 0.07)';

    const statusGlyph =
      report.level === 'VERIFIED_HIGH'
        ? '✓'
        : report.level === 'VERIFIED_MEDIUM'
          ? '◐'
          : '△';

    const sourceCount = report.sources.length;
    const collapsedSummary = (() => {
      if (report.level === 'CAUTION_UNVERIFIED') {
        const suffix =
          sourceCount > 0 ? `${sourceCount} nguồn` : 'Tri thức nền';
        return `${statusGlyph} ${report.badgeLabel} • ${suffix}`;
      }
      const sourcePart = sourceCount > 0 ? ` • ${sourceCount} nguồn` : '';
      return `${statusGlyph} ${report.badgeLabel} (${report.score}%)${sourcePart}`;
    })();

    const openLink = (url?: string) => {
      if (!url) return;
      if (onOpenUrl) {
        onOpenUrl(url);
        return;
      }
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        Linking.openURL(url).catch(() => {});
      }
    };

    return (
      <View
        style={[
          styles.wrapper,
          {
            borderColor: hairlineBorder,
            backgroundColor: surfaceBg,
          },
        ]}
      >
        <Pressable
          onPress={() => setExpanded((prev) => !prev)}
          style={({ pressed }) => [
            styles.headerRow,
            compact && styles.headerRowCompact,
            pressed && { opacity: 0.72 },
            Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
          ]}
          accessibilityRole="button"
          accessibilityLabel="Chi tiết kiểm chứng độ tin cậy"
        >
          <Text
            style={[
              styles.headerText,
              compact && styles.headerTextCompact,
              { color: primaryTextColor },
            ]}
            numberOfLines={1}
          >
            {collapsedSummary}
          </Text>
          <Text style={[styles.chevron, { color: mutedTextColor }]}>
            {expanded ? '▴' : '▾'}
          </Text>
        </Pressable>

        {expanded && (
          <View style={[styles.drawer, { borderTopColor: dividerColor }]}>
            {/* Dòng tóm tắt cơ sở kiểm chứng & tỷ lệ khớp số liệu */}
            <View style={styles.metaRow}>
              <Text style={[styles.metaLabel, { color: mutedTextColor }]}>
                Cơ sở: <Text style={{ color: primaryTextColor, fontWeight: '600' }}>{BASIS_LABELS[report.basis]}</Text>
              </Text>
              {report.checkedClaimsCount > 0 && (
                <Text style={[styles.metaRatio, { color: mutedTextColor }]}>
                  {`${report.groundedClaimsCount}/${report.checkedClaimsCount} chỉ số khớp nguồn`}
                </Text>
              )}
            </View>

            {/* Cảnh báo (nếu có NUMERIC_MISMATCH / UNVERIFIED_LIVE_CLAIM / MODEL_ONLY_NUMBERS) */}
            {report.warnings.length > 0 && (
              <View style={styles.warningsBox}>
                {report.warnings.map((w, idx) => (
                  <Text
                    key={`warn-${w.code}-${idx}`}
                    style={[
                      styles.warningText,
                      {
                        color:
                          w.code === 'NUMERIC_MISMATCH' || w.code === 'UNVERIFIED_LIVE_CLAIM'
                            ? isDark
                              ? '#F5B041'
                              : '#B45309'
                            : mutedTextColor,
                      },
                    ]}
                  >
                    {`• ${w.message}`}
                  </Text>
                ))}
              </View>
            )}

            {/* Danh sách nguồn trích dẫn có gắn nhãn tầng */}
            {report.sources.length > 0 && (
              <View style={styles.sourcesList}>
                {report.sources.map((src) => {
                  const timeStr = formatShortTime(src.fetchedAt || report.verifiedAt);
                  const tierTag = TIER_LABELS[src.tier] || 'Tier 3';
                  const rowContent = (
                    <View style={styles.sourceItemRow}>
                      <View
                        style={[
                          styles.tierChip,
                          {
                            borderColor: dividerColor,
                            backgroundColor: isDark
                              ? 'rgba(255, 255, 255, 0.05)'
                              : 'rgba(0, 0, 0, 0.04)',
                          },
                        ]}
                      >
                        <Text style={[styles.tierChipText, { color: primaryTextColor }]}>
                          {tierTag}
                        </Text>
                      </View>
                      <View style={styles.sourceInfo}>
                        <Text
                          style={[styles.sourceDomainText, { color: primaryTextColor }]}
                          numberOfLines={1}
                        >
                          {src.title || src.domain}
                        </Text>
                        <Text
                          style={[styles.sourceSubText, { color: mutedTextColor }]}
                          numberOfLines={1}
                        >
                          {`${src.domain}${timeStr ? ` • ${timeStr}` : ''}`}
                        </Text>
                      </View>
                      {Boolean(src.url) && (
                        <ExternalLink size={11} color={mutedTextColor} />
                      )}
                    </View>
                  );

                  if (src.url) {
                    return (
                      <Pressable
                        key={src.id}
                        onPress={() => openLink(src.url)}
                        style={({ pressed }) => [
                          styles.sourcePressable,
                          pressed && { opacity: 0.7 },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        {rowContent}
                      </Pressable>
                    );
                  }

                  return (
                    <View key={src.id} style={styles.sourcePressable}>
                      {rowContent}
                    </View>
                  );
                })}
              </View>
            )}

            {/* Nút 1 chạm đối chiếu lại với nguồn thực khi chưa kiểm chứng */}
            {hasLiveCaution && onReverifyLive && (
              <Pressable
                onPress={onReverifyLive}
                style={({ pressed }) => [
                  styles.reverifyBtn,
                  {
                    borderColor: hairlineBorder,
                    backgroundColor: isDark
                      ? 'rgba(245, 158, 11, 0.12)'
                      : 'rgba(217, 119, 6, 0.10)',
                  },
                  pressed && { opacity: 0.75 },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                <Text
                  style={[
                    styles.reverifyBtnText,
                    { color: isDark ? '#F5B041' : '#B45309' },
                  ]}
                >
                  🔍 Đối chiếu lại với nguồn thực
                </Text>
              </Pressable>
            )}
          </View>
        )}
      </View>
    );
  }
);

const styles = StyleSheet.create({
  wrapper: {
    marginTop: 8,
    borderWidth: 1,
    borderRadius: 10,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 6,
  },
  headerRowCompact: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  headerText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '500',
    letterSpacing: 0.1,
  },
  headerTextCompact: {
    fontSize: 11,
  },
  chevron: {
    fontSize: 11,
    fontWeight: '600',
  },
  drawer: {
    borderTopWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 7,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  metaLabel: {
    fontSize: 11.5,
  },
  metaRatio: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  warningsBox: {
    gap: 3,
  },
  warningText: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  sourcesList: {
    gap: 5,
  },
  sourcePressable: {
    paddingVertical: 2,
  },
  sourceItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  tierChip: {
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  tierChipText: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  sourceInfo: {
    flex: 1,
    minWidth: 0,
  },
  sourceDomainText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  sourceSubText: {
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
  },
  reverifyBtn: {
    marginTop: 2,
    borderWidth: 1,
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignSelf: 'flex-start',
  },
  reverifyBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
});
