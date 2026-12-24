// components/LabCheatsheetCard.tsx — Tomorrow v4.40 (Day 44 — Phase 3 STEM Lab)
// Ember Monochrome Offline STEM Cheatsheet & Quick SM-2 Flashcard Card.
// Responsive for 1–4 tab Split Screen, 0-token, uses Day 32 MathFormulaView (KaTeX Pro).

import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform, ScrollView } from 'react-native';
import { BookMarked, Copy, Check, Eye, EyeOff, ArrowUpRight, Layers } from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import { MathFormulaView } from './MathFormulaView';
import { copyToClipboard } from './RichMarkdownView';
import {
  LAB_DOMAIN_META,
  type LabFormulaDomain,
  type SrsRating,
} from '../services/labFormulaNotebookService';
import type { LabNotebookCompactMeta } from '../services/labNotebookRouter';

export interface LabNotebookModalSeed {
  tab?: 'cheatsheet' | 'flashcards' | 'add';
  domain?: LabFormulaDomain | 'all';
  query?: string;
}

export interface LabCheatsheetCardProps {
  meta: LabNotebookCompactMeta;
  theme?: ThemeColors;
  compact?: boolean;
  isDesktop?: boolean;
  onOpenLabNotebookModal?: (seed?: LabNotebookModalSeed) => void;
  onRateFlashcard?: (entryId: string, rating: SrsRating) => void;
}

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

export const LabCheatsheetCard: React.FC<LabCheatsheetCardProps> = ({
  meta,
  theme = DARK_THEME,
  compact = false,
  isDesktop = true,
  onOpenLabNotebookModal,
  onRateFlashcard,
}) => {
  const isDark = theme.mode === 'dark';
  const surfaceBg = isDark ? '#18181B' : '#F7F7F8';
  const innerBg = isDark ? '#111113' : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.09)' : '#E4E4E7';
  const subtleBorder = isDark ? 'rgba(255, 255, 255, 0.06)' : '#ECECEF';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = '#71717A';
  const pillBg = isDark ? '#242429' : '#EBEBED';
  const activeBg = isDark ? '#F4F4F5' : '#111113';
  const activeText = isDark ? '#111113' : '#FFFFFF';

  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Flashcards inline quick-quiz state
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [ratedCount, setRatedCount] = useState(0);

  const items = (meta.items || []).slice(0, 4);

  const handleCopyFormula = async (id: string, formula: string) => {
    const ok = await copyToClipboard(formula);
    if (ok) {
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
    }
  };

  const handleOpenModal = () => {
    onOpenLabNotebookModal?.({
      tab: meta.mode === 'flashcards' ? 'flashcards' : 'cheatsheet',
      domain: meta.domain || 'all',
      query: meta.mode === 'cheatsheet' ? meta.query || '' : '',
    });
  };

  const handleQuickRate = (entryId: string, rating: SrsRating) => {
    onRateFlashcard?.(entryId, rating);
    setRatedCount((c) => c + 1);
    setFlipped(false);
    setCardIndex((prev) => prev + 1);
  };

  const headerTitle =
    meta.mode === 'save'
      ? meta.savedStatus === 'updated'
        ? 'SỔ TAY LAB • ĐÃ CẬP NHẬT'
        : 'SỔ TAY LAB • ĐÃ LƯU MỚI'
      : meta.mode === 'flashcards'
      ? `FLASHCARDS SM-2 • CẦN ÔN: ${meta.dueCount}`
      : `SỔ TAY CÔNG THỨC LAB • ${meta.totalMatches} KẾT QUẢ`;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: surfaceBg,
          borderColor: borderCol,
          maxWidth: compact ? '98%' : isDesktop ? 740 : '94%',
          width: compact ? '96%' : undefined,
          padding: compact ? 10 : 12,
        },
      ]}
    >
      {/* Header Row */}
      <View style={[styles.headerRow, { borderBottomColor: subtleBorder }]}>
        <View style={styles.headerLeft}>
          {meta.mode === 'flashcards' ? (
            <Layers size={13} color={textSecondary} />
          ) : (
            <BookMarked size={13} color={textSecondary} />
          )}
          <Text style={[styles.headerTitle, { color: textPrimary }]} numberOfLines={1}>
            {headerTitle}
          </Text>
          {meta.domain ? (
            <View style={[styles.domainPill, { backgroundColor: pillBg }]}>
              <Text style={[styles.domainPillText, { color: textSecondary }]}>
                {LAB_DOMAIN_META[meta.domain]?.shortLabel || meta.domain}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={[styles.offlinePill, { backgroundColor: pillBg }]}>
          <Text style={[styles.offlinePillText, { color: textMuted }]}>0-token</Text>
        </View>
      </View>

      {/* Body: Flashcards Quick Sample Mode */}
      {meta.mode === 'flashcards' && items.length > 0 ? (
        cardIndex < items.length ? (
          (() => {
            const current = items[cardIndex];
            return (
              <View
                style={[
                  styles.flashSampleBox,
                  { backgroundColor: innerBg, borderColor: subtleBorder },
                ]}
              >
                <View style={styles.itemHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                    <View style={[styles.domainPill, { backgroundColor: pillBg }]}>
                      <Text style={[styles.domainPillText, { color: textSecondary }]}>
                        {LAB_DOMAIN_META[current.domain]?.shortLabel || current.domain}
                      </Text>
                    </View>
                    <Text style={[styles.itemTitle, { color: textPrimary }]} numberOfLines={2}>
                      {current.title}
                    </Text>
                  </View>
                  <Text style={[styles.stepCounter, { color: textMuted, fontFamily: MONO_FONT }]}>
                    {`${cardIndex + 1}/${items.length}`}
                  </Text>
                </View>

                {!flipped ? (
                  <View style={styles.frontPromptArea}>
                    <Text style={[styles.frontHint, { color: textSecondary }]}>
                      Thử nhớ lại công thức, ký hiệu biến và điều kiện áp dụng trước khi lật thẻ.
                    </Text>
                    <Pressable
                      onPress={() => setFlipped(true)}
                      style={({ pressed }) => [
                        styles.revealBtn,
                        { backgroundColor: activeBg, opacity: pressed ? 0.85 : 1 },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Eye size={13} color={activeText} />
                      <Text style={[styles.revealBtnText, { color: activeText }]}>
                        Lật xem đáp án
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  <View style={{ gap: 8 }}>
                    {current.formulaKind === 'latex' ? (
                      <MathFormulaView
                        latex={current.formula}
                        displayMode
                        theme={theme}
                        compact={compact}
                      />
                    ) : (
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        style={[styles.codeFormulaBox, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}
                      >
                        <Text
                          style={[styles.codeFormulaText, { color: textPrimary, fontFamily: MONO_FONT }]}
                          selectable
                        >
                          {current.formula}
                        </Text>
                      </ScrollView>
                    )}

                    {current.variables ? (
                      <Text style={[styles.metaLine, { color: textSecondary }]}>
                        Biến: {current.variables}
                      </Text>
                    ) : null}
                    {current.note ? (
                      <Text style={[styles.metaLine, { color: textMuted }]}>
                        Ghi chú: {current.note}
                      </Text>
                    ) : null}

                    {/* 4 quick SM-2 buttons */}
                    <View style={styles.ratingRow}>
                      {(
                        [
                          { id: 'again', label: 'Quên' },
                          { id: 'hard', label: 'Khó' },
                          { id: 'good', label: 'Nhớ' },
                          { id: 'easy', label: 'Dễ' },
                        ] as Array<{ id: SrsRating; label: string }>
                      ).map((r) => (
                        <Pressable
                          key={r.id}
                          onPress={() => handleQuickRate(current.id, r.id)}
                          style={({ pressed }) => [
                            styles.rateBtn,
                            {
                              backgroundColor: r.id === 'good' ? activeBg : pillBg,
                              borderColor: borderCol,
                              opacity: pressed ? 0.78 : 1,
                            },
                            Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                          ]}
                        >
                          <Text
                            style={[
                              styles.rateBtnText,
                              { color: r.id === 'good' ? activeText : textPrimary },
                            ]}
                          >
                            {r.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                )}
              </View>
            );
          })()
        ) : (
          <View
            style={[
              styles.flashSampleBox,
              { backgroundColor: innerBg, borderColor: subtleBorder, alignItems: 'center', paddingVertical: 14 },
            ]}
          >
            <Text style={[styles.itemTitle, { color: textPrimary }]}>
              {`✓ Đã chấm xong ${ratedCount} thẻ mẫu`}
            </Text>
            <Text style={[styles.metaLine, { color: textSecondary, textAlign: 'center' }]}>
              Mở Sổ tay Lab để tiếp tục ôn toàn bộ hàng đợi SM-2 với phím tắt 1–4 & Space.
            </Text>
          </View>
        )
      ) : items.length > 0 ? (
        /* Body: Cheatsheet / Save Items (up to 4 cards) */
        <View style={{ gap: 8 }}>
          {items.map((item) => {
            const isRevealed = Boolean(revealedIds[item.id]);
            const isCopied = copiedId === item.id;
            return (
              <View
                key={item.id}
                style={[
                  styles.itemBox,
                  { backgroundColor: innerBg, borderColor: subtleBorder },
                ]}
              >
                <View style={styles.itemHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                    <View style={[styles.domainPill, { backgroundColor: pillBg }]}>
                      <Text style={[styles.domainPillText, { color: textSecondary }]}>
                        {LAB_DOMAIN_META[item.domain]?.shortLabel || item.domain}
                      </Text>
                    </View>
                    <Text style={[styles.itemTitle, { color: textPrimary }]} numberOfLines={2}>
                      {item.title}
                    </Text>
                  </View>

                  <View style={styles.itemActions}>
                    {(item.variables || item.note) ? (
                      <Pressable
                        onPress={() =>
                          setRevealedIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                        }
                        style={({ pressed }) => [
                          styles.miniBtn,
                          { backgroundColor: pillBg, borderColor: subtleBorder, opacity: pressed ? 0.72 : 1 },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        {isRevealed ? (
                          <EyeOff size={11} color={textPrimary} />
                        ) : (
                          <Eye size={11} color={textSecondary} />
                        )}
                        <Text style={[styles.miniBtnText, { color: isRevealed ? textPrimary : textSecondary }]}>
                          {isRevealed ? 'Ẩn mẹo' : 'Giải thích'}
                        </Text>
                      </Pressable>
                    ) : null}

                    <Pressable
                      onPress={() => handleCopyFormula(item.id, item.formula)}
                      style={({ pressed }) => [
                        styles.miniBtn,
                        { backgroundColor: pillBg, borderColor: subtleBorder, opacity: pressed ? 0.72 : 1 },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      {isCopied ? (
                        <Check size={11} color={textPrimary} />
                      ) : (
                        <Copy size={11} color={textSecondary} />
                      )}
                      <Text style={[styles.miniBtnText, { color: isCopied ? textPrimary : textSecondary }]}>
                        {isCopied ? 'Đã chép' : 'Copy TeX'}
                      </Text>
                    </Pressable>
                  </View>
                </View>

                {item.formulaKind === 'latex' ? (
                  <MathFormulaView
                    latex={item.formula}
                    displayMode
                    theme={theme}
                    compact={compact}
                    showCopyButton={false}
                  />
                ) : (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={[styles.codeFormulaBox, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}
                  >
                    <Text
                      style={[styles.codeFormulaText, { color: textPrimary, fontFamily: MONO_FONT }]}
                      selectable
                    >
                      {item.formula}
                    </Text>
                  </ScrollView>
                )}

                {isRevealed ? (
                  <View style={[styles.revealDrawer, { borderTopColor: subtleBorder }]}>
                    {item.variables ? (
                      <Text style={[styles.metaLine, { color: textSecondary }]}>
                        Biến & SI: {item.variables}
                      </Text>
                    ) : null}
                    {item.note ? (
                      <Text style={[styles.metaLine, { color: textMuted }]}>
                        Mẹo nhớ: {item.note}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {/* Footer CTA to Open Full Modal */}
      {onOpenLabNotebookModal ? (
        <View style={[styles.footerRow, { borderTopColor: subtleBorder }]}>
          <Pressable
            onPress={handleOpenModal}
            style={({ pressed }) => [
              styles.openModalBtn,
              {
                backgroundColor: pillBg,
                borderColor: borderCol,
                opacity: pressed ? 0.78 : 1,
              },
              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
            ]}
          >
            <Text style={[styles.openModalBtnText, { color: textPrimary }]}>
              Mở Sổ tay Lab & Ôn Flashcards
            </Text>
            <ArrowUpRight size={13} color={textPrimary} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    marginTop: 7,
    marginLeft: 4,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    minWidth: 230,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingBottom: 7,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.3,
    flexShrink: 1,
  },
  domainPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    flexShrink: 0,
  },
  domainPillText: {
    fontSize: 10,
    fontWeight: '600',
  },
  offlinePill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    flexShrink: 0,
  },
  offlinePillText: {
    fontSize: 10,
    fontWeight: '600',
  },
  itemBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 9,
    gap: 4,
  },
  flashSampleBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 11,
    gap: 8,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  itemTitle: {
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  itemActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
  },
  miniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  miniBtnText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  codeFormulaBox: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginVertical: 4,
  },
  codeFormulaText: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  revealDrawer: {
    marginTop: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    gap: 3,
  },
  metaLine: {
    fontSize: 12,
    lineHeight: 17,
  },
  stepCounter: {
    fontSize: 11,
    fontWeight: '600',
  },
  frontPromptArea: {
    alignItems: 'center',
    paddingVertical: 10,
    gap: 10,
  },
  frontHint: {
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
  },
  revealBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
  },
  revealBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  rateBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  rateBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  footerRow: {
    paddingTop: 7,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  openModalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  openModalBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
