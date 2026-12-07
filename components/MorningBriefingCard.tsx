import React from 'react';
import { View, Text, Pressable, StyleSheet, Platform, Linking } from 'react-native';
import { RefreshCw, Droplets, ArrowUpRight, Sparkles } from 'lucide-react-native';
import { ThemeColors } from '../constants/theme';
import { MorningBriefingPayload } from '../services/morningBriefingService';

export interface MorningBriefingCardProps {
  payload: MorningBriefingPayload;
  theme: ThemeColors;
  compact?: boolean;
  isRefreshing?: boolean;
  onRefreshBriefing?: () => void;
  onDeepReadUrl?: (url: string, title: string) => void;
  onOpenSession?: (sessionId: string) => void;
  onAskJarvisCommentary?: (payload: MorningBriefingPayload) => void;
}

const CATEGORY_LABEL: Record<'tech' | 'economy' | 'world', string> = {
  tech: 'CÔNG NGHỆ',
  economy: 'KINH TẾ',
  world: 'THẾ GIỚI',
};

const TASK_KIND_LABEL: Record<'session' | 'project' | 'study' | 'finance', string> = {
  session: 'PHIÊN DỞ',
  study: 'HỌC TẬP',
  project: 'DỰ ÁN',
  finance: 'TÀI CHÍNH',
};

export const MorningBriefingCard: React.FC<MorningBriefingCardProps> = ({
  payload,
  theme,
  compact = false,
  isRefreshing = false,
  onRefreshBriefing,
  onDeepReadUrl,
  onOpenSession,
  onAskJarvisCommentary,
}) => {
  const isDark = theme.mode === 'dark';

  const colors = {
    cardBg: isDark ? '#1A1A1D' : '#FFFFFF',
    tileBg: isDark ? '#222226' : '#F7F7F8',
    border: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E6E6EA',
    divider: isDark ? 'rgba(255, 255, 255, 0.06)' : '#ECECEF',
    textPrimary: isDark ? '#F4F4F5' : '#111113',
    textSecondary: isDark ? '#A1A1AA' : '#52525B',
    textMuted: isDark ? '#71717A' : '#71717A',
    positive: isDark ? '#6EE7B7' : '#15803D',
    negative: isDark ? '#FCA5A5' : '#B91C1C',
    actionHoverBg: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.04)',
    monoFont: Platform.OS === 'web' ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : 'Courier',
  };

  const openExternalUrl = (url?: string) => {
    if (!url) return;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      Linking.openURL(url).catch(() => {});
    }
  };

  const { weather, marketWatch, topNews, pendingItems, partialWarnings } = payload;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.cardBg,
          borderColor: colors.border,
          padding: compact ? 12 : 16,
        },
      ]}
    >
      {/* Header: MORNING BRIEFING • HUD | dateLabel | refresh */}
      <View style={[styles.headerRow, { borderBottomColor: colors.divider }]}>
        <View style={styles.headerLeft}>
          <Text
            style={[
              styles.hudLabel,
              { color: colors.textPrimary, fontFamily: colors.monoFont },
            ]}
            numberOfLines={1}
          >
            MORNING BRIEFING • HUD
          </Text>
        </View>

        <View style={styles.headerRight}>
          <Text
            style={[styles.dateLabel, { color: colors.textMuted }]}
            numberOfLines={1}
          >
            {payload.dateLabel}
          </Text>
          {onRefreshBriefing && (
            <Pressable
              onPress={onRefreshBriefing}
              disabled={isRefreshing}
              hitSlop={6}
              accessibilityLabel="Làm mới Báo cáo Sáng"
              style={({ hovered, pressed }: any) => [
                styles.refreshBtn,
                {
                  backgroundColor: hovered || pressed ? colors.actionHoverBg : 'transparent',
                  opacity: isRefreshing ? 0.45 : 1,
                },
                Platform.OS === 'web' && ({ cursor: isRefreshing ? 'default' : 'pointer' } as any),
              ]}
            >
              <RefreshCw size={13} color={colors.textSecondary} />
            </Pressable>
          )}
        </View>
      </View>

      {/* Khối 1: Thời tiết Hà Nội */}
      <View
        style={[
          styles.weatherBlock,
          {
            backgroundColor: colors.tileBg,
            borderColor: colors.border,
            paddingHorizontal: compact ? 10 : 12,
            paddingVertical: compact ? 9 : 10,
          },
        ]}
      >
        {weather.status === 'ok' ? (
          <>
            <View style={styles.weatherTopRow}>
              <View style={styles.weatherTempGroup}>
                <Text style={[styles.weatherTemp, { color: colors.textPrimary }]}>
                  {weather.currentTempC}°C
                </Text>
                <Text style={[styles.weatherCity, { color: colors.textSecondary }]}>
                  {weather.city} • {weather.conditionLabel}
                </Text>
              </View>
              <View style={styles.weatherMetaGroup}>
                <Text style={[styles.weatherMetaText, { color: colors.textMuted }]}>
                  {weather.minTempC}°–{weather.maxTempC}°
                </Text>
                <View style={styles.rainBadge}>
                  <Droplets size={11} color={colors.textMuted} />
                  <Text style={[styles.weatherMetaText, { color: colors.textMuted }]}>
                    {weather.rainProbPct}%
                  </Text>
                </View>
              </View>
            </View>
            <Text style={[styles.weatherAdvice, { color: colors.textSecondary }]} numberOfLines={2}>
              {weather.advice}
            </Text>
          </>
        ) : (
          <View style={styles.weatherTopRow}>
            <Text style={[styles.weatherCity, { color: colors.textSecondary }]}>
              {weather.city} • {weather.conditionLabel}
            </Text>
            <Text style={[styles.weatherMetaText, { color: colors.textMuted }]}>
              Offline
            </Text>
          </View>
        )}
      </View>

      {/* Khối 2: Thị trường Quan tâm */}
      <View style={styles.sectionBlock}>
        <Text
          style={[styles.sectionTitle, { color: colors.textMuted, fontFamily: colors.monoFont }]}
        >
          THỊ TRƯỜNG QUAN TÂM
        </Text>
        {marketWatch.length > 0 ? (
          <View style={styles.marketGrid}>
            {marketWatch.slice(0, 4).map((item, idx) => {
              const hasPct = typeof item.changePct === 'number' && Number.isFinite(item.changePct);
              const pctColor = !hasPct
                ? colors.textMuted
                : (item.changePct as number) >= 0
                ? colors.positive
                : colors.negative;
              const pctText = hasPct
                ? `${(item.changePct as number) >= 0 ? '+' : ''}${(item.changePct as number).toFixed(2)}%`
                : '—';

              return (
                <Pressable
                  key={`mkt-${idx}-${item.symbol}`}
                  onPress={() => item.url && openExternalUrl(item.url)}
                  disabled={!item.url}
                  style={({ hovered }: any) => [
                    styles.marketTile,
                    {
                      backgroundColor: colors.tileBg,
                      borderColor: colors.border,
                      width: compact ? '48%' : '23.5%',
                      minWidth: compact ? 112 : 128,
                    },
                    hovered && item.url && { opacity: 0.88 },
                    Platform.OS === 'web' && item.url && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <View style={styles.marketTileTop}>
                    <Text
                      style={[styles.marketSymbol, { color: colors.textSecondary }]}
                      numberOfLines={1}
                    >
                      {item.symbol}
                    </Text>
                    <Text
                      style={[styles.marketPct, { color: pctColor, fontFamily: colors.monoFont }]}
                      numberOfLines={1}
                    >
                      {pctText}
                    </Text>
                  </View>
                  <Text
                    style={[styles.marketPrice, { color: colors.textPrimary }]}
                    numberOfLines={1}
                  >
                    {item.priceDisplay}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <Text style={[styles.emptyNote, { color: colors.textMuted }]}>
            Dữ liệu thị trường đang tạm gián đoạn.
          </Text>
        )}
      </View>

      {/* Khối 3: 3 Tin Công nghệ & Kinh tế Nóng */}
      <View style={[styles.sectionBlock, { borderTopColor: colors.divider, borderTopWidth: 1, paddingTop: 10 }]}>
        <Text
          style={[styles.sectionTitle, { color: colors.textMuted, fontFamily: colors.monoFont }]}
        >
          TIN NÓNG ĐẦU NGÀY
        </Text>
        {topNews.length > 0 ? (
          <View style={styles.listStack}>
            {topNews.slice(0, 3).map((news, idx) => (
              <View key={`news-${idx}-${news.url}`} style={styles.newsRow}>
                <Text
                  style={[styles.newsIndex, { color: colors.textMuted, fontFamily: colors.monoFont }]}
                >
                  {String(idx + 1).padStart(2, '0')}
                </Text>
                <View style={styles.newsContent}>
                  <Pressable
                    onPress={() => openExternalUrl(news.url)}
                    style={({ hovered }: any) => [
                      hovered && { opacity: 0.8 },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Text
                      style={[styles.newsTitle, { color: colors.textPrimary }]}
                      numberOfLines={2}
                    >
                      {news.title}
                    </Text>
                  </Pressable>
                  <View style={styles.newsMetaRow}>
                    <Text style={[styles.newsSource, { color: colors.textMuted }]} numberOfLines={1}>
                      {news.source} • {CATEGORY_LABEL[news.category] || 'TIN TỨC'}
                      {Array.isArray(news.matchedGraphTopics) && news.matchedGraphTopics.length > 0
                        ? ` • Theo dõi: ${news.matchedGraphTopics.slice(0, 2).join(', ')}`
                        : ''}
                    </Text>
                    {onDeepReadUrl && (
                      <Pressable
                        onPress={() => onDeepReadUrl(news.url, news.title)}
                        hitSlop={6}
                        style={({ hovered, pressed }: any) => [
                          styles.inlineActionBtn,
                          { opacity: pressed ? 0.55 : hovered ? 1 : 0.82 },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Text style={[styles.inlineActionText, { color: colors.textPrimary }]}>
                          Đọc sâu ↗
                        </Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <Text style={[styles.emptyNote, { color: colors.textMuted }]}>
            Chưa tải được danh sách tin tức đầu ngày.
          </Text>
        )}
      </View>

      {/* Khối 4: Việc Dang dở & Mục tiêu */}
      <View style={[styles.sectionBlock, { borderTopColor: colors.divider, borderTopWidth: 1, paddingTop: 10 }]}>
        <Text
          style={[styles.sectionTitle, { color: colors.textMuted, fontFamily: colors.monoFont }]}
        >
          VIỆC DANG DỞ & MỤC TIÊU
        </Text>
        {pendingItems.length > 0 ? (
          <View style={styles.listStack}>
            {pendingItems.slice(0, 3).map((task, idx) => (
              <View key={`task-${idx}-${task.title}`} style={styles.taskRow}>
                <View style={styles.taskMain}>
                  <View style={styles.taskTitleLine}>
                    <Text
                      style={[
                        styles.taskBadge,
                        { color: colors.textMuted, fontFamily: colors.monoFont },
                      ]}
                    >
                      {TASK_KIND_LABEL[task.kind] || 'MỤC TIÊU'}
                    </Text>
                    <Text
                      style={[styles.taskTitle, { color: colors.textPrimary }]}
                      numberOfLines={1}
                    >
                      {task.title}
                    </Text>
                  </View>
                  {!!task.detail && (
                    <Text style={[styles.taskDetail, { color: colors.textMuted }]} numberOfLines={1}>
                      {task.detail}
                    </Text>
                  )}
                </View>
                {!!task.targetSessionId && onOpenSession && (
                  <Pressable
                    onPress={() => onOpenSession(task.targetSessionId!)}
                    hitSlop={6}
                    style={({ hovered, pressed }: any) => [
                      styles.inlineActionBtn,
                      { opacity: pressed ? 0.55 : hovered ? 1 : 0.85 },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Text style={[styles.inlineActionText, { color: colors.textPrimary }]}>
                      Tiếp tục ↗
                    </Text>
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        ) : (
          <Text style={[styles.emptyNote, { color: colors.textMuted }]}>
            Chưa có đầu việc dang dở — không gian làm việc đang rất gọn.
          </Text>
        )}
      </View>

      {/* Footer 1 dòng tối giản: Bình luận nhanh cùng J.A.R.V.I.S. */}
      {onAskJarvisCommentary && (
        <View style={[styles.footerRow, { borderTopColor: colors.divider }]}>
          <Pressable
            onPress={() => onAskJarvisCommentary(payload)}
            hitSlop={6}
            style={({ hovered, pressed }: any) => [
              styles.jarvisBtn,
              {
                backgroundColor: hovered || pressed ? colors.actionHoverBg : 'transparent',
                opacity: pressed ? 0.65 : 1,
              },
              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
            ]}
          >
            <Sparkles size={13} color={colors.textPrimary} />
            <Text style={[styles.jarvisBtnText, { color: colors.textPrimary }]}>
              ✦ Bình luận nhanh cùng J.A.R.V.I.S.
            </Text>
            <ArrowUpRight size={12} color={colors.textSecondary} />
          </Pressable>
        </View>
      )}

      {/* Chú thích siêu mảnh nếu có nguồn offline */}
      {partialWarnings && partialWarnings.length > 0 && (
        <Text style={[styles.warningLine, { color: colors.textMuted }]} numberOfLines={2}>
          Lưu ý: {partialWarnings.join(' ')}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: 1,
    gap: 11,
    width: '100%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 9,
    borderBottomWidth: 1,
    gap: 8,
  },
  headerLeft: {
    flexShrink: 1,
    minWidth: 0,
  },
  hudLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  dateLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  refreshBtn: {
    width: 24,
    height: 24,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weatherBlock: {
    borderRadius: 10,
    borderWidth: 1,
    gap: 4,
  },
  weatherTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  weatherTempGroup: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    flexShrink: 1,
  },
  weatherTemp: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  weatherCity: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  weatherMetaGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rainBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  weatherMetaText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  weatherAdvice: {
    fontSize: 12,
    lineHeight: 17,
  },
  sectionBlock: {
    gap: 7,
  },
  sectionTitle: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.7,
  },
  marketGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  marketTile: {
    flexGrow: 1,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 7,
    gap: 3,
  },
  marketTileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  marketSymbol: {
    fontSize: 11,
    fontWeight: '600',
    flexShrink: 1,
  },
  marketPct: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  marketPrice: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  listStack: {
    gap: 8,
  },
  newsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  newsIndex: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
    width: 18,
  },
  newsContent: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  newsTitle: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  newsMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 1,
  },
  newsSource: {
    fontSize: 11,
    flexShrink: 1,
  },
  inlineActionBtn: {
    paddingVertical: 1,
    paddingHorizontal: 2,
    flexShrink: 0,
  },
  inlineActionText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  taskMain: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  taskTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  taskBadge: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  taskTitle: {
    fontSize: 12.5,
    fontWeight: '500',
    flexShrink: 1,
  },
  taskDetail: {
    fontSize: 11.5,
  },
  emptyNote: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  footerRow: {
    borderTopWidth: 1,
    paddingTop: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  jarvisBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  jarvisBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  warningLine: {
    fontSize: 10.5,
    lineHeight: 14,
    opacity: 0.85,
  },
});
