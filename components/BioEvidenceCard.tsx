// components/BioEvidenceCard.tsx — Tomorrow v4.33 (Day 37 — Phase 3 STEM Lab)
// Ember Monochrome PubMed / NCBI Gene / Wikipedia Science Evidence Card.
// Supports lazy abstract expansion from RAM LRU Cache or /api/proxy (0 AI tokens),
// 1-tap citation copy, canonical external links, subtle clinical safety note, and 2-4 tab Split Screen.

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
  Linking,
  ActivityIndicator,
} from 'react-native';
import {
  BookOpen,
  Dna,
  Copy,
  Check,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Info,
} from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import {
  formatPubMedCitation,
  getCachedBioWiki,
  getCachedNcbiGene,
  getCachedPubMedArticle,
  searchPubMedArticles,
  fetchBioWikiSummary,
  fetchNcbiGene,
  type BioRagBundle,
  type BioWikiSummary,
  type NcbiGeneSummary,
  type PubMedArticleSummary,
} from '../services/biologyRagService';
import type { BioRagCompactMeta } from '../services/biologyRouter';

export interface BioEvidenceCardProps {
  meta?: BioRagCompactMeta;
  bundle?: BioRagBundle;
  isClinicalSafetyNote?: boolean;
  theme?: ThemeColors;
  compact?: boolean;
  isDesktop?: boolean;
  inModal?: boolean;
  onAskTomorrow?: (prompt: string) => void;
}

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function openExternalUrl(url: string): void {
  if (!url || !/^https:\/\//i.test(url)) return;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
  } else {
    Linking.openURL(url).catch(() => {});
  }
}

export const BioEvidenceCard: React.FC<BioEvidenceCardProps> = ({
  meta,
  bundle,
  isClinicalSafetyNote: propClinicalFlag,
  theme = DARK_THEME,
  compact = false,
  isDesktop = true,
  inModal = false,
  onAskTomorrow,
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

  const [expandedPmids, setExpandedPmids] = useState<Record<string, boolean>>({});
  const [loadedArticles, setLoadedArticles] = useState<Record<string, PubMedArticleSummary>>({});
  const [loadingPmid, setLoadingPmid] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [lazyGene, setLazyGene] = useState<NcbiGeneSummary | null>(null);
  const [loadingGene, setLoadingGene] = useState(false);
  const [lazyWiki, setLazyWiki] = useState<BioWikiSummary | null>(null);
  const [loadingWiki, setLoadingWiki] = useState(false);

  const clinicalFlag = Boolean(propClinicalFlag || meta?.isClinicalSafetyNote);

  // Merge full articles from bundle / RAM cache / compact meta
  const displayArticles: PubMedArticleSummary[] = React.useMemo(() => {
    if (bundle && bundle.articles.length > 0) {
      return bundle.articles;
    }
    if (meta?.articles && meta.articles.length > 0) {
      return meta.articles.map((a) => {
        const cached = loadedArticles[a.pmid] || getCachedPubMedArticle(a.pmid);
        if (cached) return cached;
        const url = `https://pubmed.ncbi.nlm.nih.gov/${a.pmid}/`;
        return {
          pmid: a.pmid,
          title: a.title,
          authors: [],
          hasMoreAuthors: false,
          journal: a.journal,
          year: a.year,
          ...(a.doi ? { doi: a.doi } : {}),
          url,
          citationShort: formatPubMedCitation({
            pmid: a.pmid,
            authors: [],
            hasMoreAuthors: false,
            journal: a.journal,
            year: a.year,
            doi: a.doi,
          }),
        };
      });
    }
    return [];
  }, [bundle, meta, loadedArticles]);

  const displayGene: NcbiGeneSummary | undefined = React.useMemo(() => {
    if (bundle?.gene) return bundle.gene;
    if (lazyGene) return lazyGene;
    if (meta?.gene) {
      const cached =
        getCachedNcbiGene(meta.gene.symbol) || getCachedNcbiGene(meta.gene.geneId);
      if (cached) return cached;
      return {
        geneId: meta.gene.geneId,
        symbol: meta.gene.symbol,
        description: '',
        organism: 'Homo sapiens',
        chromosome: meta.gene.chromosome,
        mapLocation: meta.gene.mapLocation,
        summary: '',
        url: `https://www.ncbi.nlm.nih.gov/gene/${meta.gene.geneId}`,
      };
    }
    return undefined;
  }, [bundle, lazyGene, meta]);

  const displayWiki: BioWikiSummary | undefined = React.useMemo(() => {
    if (bundle?.wiki) return bundle.wiki;
    if (lazyWiki) return lazyWiki;
    if (meta?.wiki) {
      const cacheKey = `${(meta.query || '').toLowerCase()}|${(meta.mappedQuery || '').toLowerCase()}`;
      const cached = getCachedBioWiki(cacheKey);
      if (cached) return cached;
      return {
        title: meta.wiki.title,
        lang: meta.wiki.lang,
        extract: '',
        url: `https://${meta.wiki.lang}.wikipedia.org/wiki/${encodeURIComponent(
          meta.wiki.title.replace(/\s+/g, '_')
        )}`,
      };
    }
    return undefined;
  }, [bundle, lazyWiki, meta]);

  const handleToggleAbstract = useCallback(
    async (article: PubMedArticleSummary) => {
      const pmid = article.pmid;
      const isOpen = Boolean(expandedPmids[pmid]);
      if (isOpen) {
        setExpandedPmids((prev) => ({ ...prev, [pmid]: false }));
        return;
      }

      setExpandedPmids((prev) => ({ ...prev, [pmid]: true }));

      const existing = loadedArticles[pmid] || getCachedPubMedArticle(pmid) || article;
      if (existing.abstractSections && existing.abstractSections.length > 0) {
        return;
      }

      setLoadingPmid((prev) => ({ ...prev, [pmid]: true }));
      try {
        const res = await searchPubMedArticles('', {
          pmidOverride: pmid,
          fetchAbstracts: true,
          timeoutMs: 4500,
        });
        if (res.ok && res.articles[0]) {
          setLoadedArticles((prev) => ({ ...prev, [pmid]: res.articles[0] }));
        }
      } finally {
        setLoadingPmid((prev) => ({ ...prev, [pmid]: false }));
      }
    },
    [expandedPmids, loadedArticles]
  );

  const handleLoadGeneSummary = useCallback(async () => {
    if (!displayGene || displayGene.summary || loadingGene) return;
    setLoadingGene(true);
    try {
      const g = await fetchNcbiGene(displayGene.symbol);
      if (g) setLazyGene(g);
    } finally {
      setLoadingGene(false);
    }
  }, [displayGene, loadingGene]);

  const handleLoadWikiExtract = useCallback(async () => {
    if (!displayWiki || displayWiki.extract || loadingWiki) return;
    setLoadingWiki(true);
    try {
      const w = await fetchBioWikiSummary(displayWiki.title, meta?.mappedQuery || displayWiki.title);
      if (w) setLazyWiki(w);
    } finally {
      setLoadingWiki(false);
    }
  }, [displayWiki, loadingWiki, meta]);

  const handleCopyCitation = useCallback(async (id: string, text: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((cur) => (cur === id ? null : cur));
      }, 1500);
    }
  }, []);

  const hasContent = Boolean(displayGene || displayWiki || displayArticles.length > 0 || clinicalFlag);
  if (!hasContent) return null;

  const headerTitle =
    displayGene && displayArticles.length === 0 && !displayWiki
      ? 'NCBI GENE • DI TRUYỀN HỌC'
      : displayArticles.length > 0 && displayWiki
        ? 'PUBMED / NCBI & WIKIPEDIA SCIENCE'
        : displayArticles.length > 0
          ? 'PUBMED / NCBI E-UTILITIES'
          : displayWiki
            ? 'WIKIPEDIA SCIENCE'
            : 'THAM KHẢO SINH HỌC & Y SINH';

  const queryLabel = bundle?.query || meta?.query || '';
  const mappedLabel = bundle?.mappedQuery || meta?.mappedQuery || '';

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: surfaceBg,
          borderColor: borderCol,
          maxWidth: inModal ? '100%' : compact ? '98%' : isDesktop ? 740 : '92%',
          width: inModal ? '100%' : compact ? '96%' : undefined,
        },
      ]}
    >
      {/* Header */}
      <View style={[styles.headerRow, { borderBottomColor: subtleBorder }]}>
        <View style={styles.headerLeft}>
          <Dna size={12} color={textSecondary} />
          <Text style={[styles.engineLabel, { color: textSecondary }]} numberOfLines={1}>
            {headerTitle}
          </Text>
        </View>
        {onAskTomorrow && queryLabel ? (
          <Pressable
            onPress={() => {
              const pmidNote =
                displayArticles.length > 0
                  ? ` (tham chiếu ${displayArticles
                      .slice(0, 2)
                      .map((a) => `PMID ${a.pmid}`)
                      .join(', ')})`
                  : '';
              onAskTomorrow(`Giải thích sâu về ${queryLabel}${pmidNote}`);
            }}
            style={({ pressed }) => [
              styles.miniBtn,
              { backgroundColor: pillBg, borderColor: subtleBorder },
              pressed && { opacity: 0.72 },
              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
            ]}
          >
            <Sparkles size={10} color={textPrimary} />
            <Text style={[styles.miniBtnText, { color: textPrimary }]}>Hỏi Tomorrow ↗</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.contentStack}>
        {/* NCBI Gene Block */}
        {displayGene ? (
          <View style={[styles.sectionBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
            <View style={styles.rowBetween}>
              <View style={styles.badgeRow}>
                <View style={[styles.tagPill, { backgroundColor: pillBg }]}>
                  <Text style={[styles.tagText, { color: textPrimary, fontFamily: MONO_FONT }]}>
                    GENE • {displayGene.symbol}
                  </Text>
                </View>
                {displayGene.chromosome ? (
                  <Text style={[styles.metaMuted, { color: textSecondary }]}>
                    Chr {displayGene.chromosome}
                    {displayGene.mapLocation ? ` (${displayGene.mapLocation})` : ''}
                  </Text>
                ) : null}
                <Text style={[styles.metaMuted, { color: textMuted }]}>
                  {displayGene.organism}
                </Text>
              </View>
              <Pressable
                onPress={() => openExternalUrl(displayGene.url)}
                style={({ pressed }) => [
                  styles.linkChip,
                  { borderColor: subtleBorder },
                  pressed && { opacity: 0.7 },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                <Text style={[styles.linkChipText, { color: textPrimary }]}>NCBI Gene ↗</Text>
              </Pressable>
            </View>

            {displayGene.description ? (
              <Text style={[styles.itemTitle, { color: textPrimary }]}>
                {displayGene.description}
              </Text>
            ) : null}

            {displayGene.summary ? (
              <Text style={[styles.bodyText, { color: textSecondary }]}>
                {displayGene.summary}
              </Text>
            ) : (
              <Pressable
                onPress={handleLoadGeneSummary}
                style={({ pressed }) => [
                  styles.inlineActionBtn,
                  pressed && { opacity: 0.7 },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                {loadingGene ? (
                  <ActivityIndicator size="small" color={textSecondary} />
                ) : (
                  <Text style={[styles.inlineActionText, { color: textSecondary }]}>
                    Nạp tóm tắt chi tiết từ NCBI Gene ▾
                  </Text>
                )}
              </Pressable>
            )}
          </View>
        ) : null}

        {/* Wikipedia Science Block */}
        {displayWiki ? (
          <View style={[styles.sectionBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}>
            <View style={styles.rowBetween}>
              <View style={styles.badgeRow}>
                <BookOpen size={12} color={textSecondary} />
                <Text style={[styles.itemTitle, { color: textPrimary }]} numberOfLines={1}>
                  {displayWiki.title}
                </Text>
                <View style={[styles.tagPill, { backgroundColor: pillBg }]}>
                  <Text style={[styles.tagText, { color: textSecondary, fontFamily: MONO_FONT }]}>
                    WIKI {displayWiki.lang.toUpperCase()}
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={() => openExternalUrl(displayWiki.url)}
                style={({ pressed }) => [
                  styles.linkChip,
                  { borderColor: subtleBorder },
                  pressed && { opacity: 0.7 },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                <Text style={[styles.linkChipText, { color: textPrimary }]}>Wikipedia ↗</Text>
              </Pressable>
            </View>

            {displayWiki.extract ? (
              <Text style={[styles.bodyText, { color: textSecondary }]}>
                {displayWiki.extract}
              </Text>
            ) : (
              <Pressable
                onPress={handleLoadWikiExtract}
                style={({ pressed }) => [
                  styles.inlineActionBtn,
                  pressed && { opacity: 0.7 },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                {loadingWiki ? (
                  <ActivityIndicator size="small" color={textSecondary} />
                ) : (
                  <Text style={[styles.inlineActionText, { color: textSecondary }]}>
                    Đọc trích đoạn Wikipedia Science ▾
                  </Text>
                )}
              </Pressable>
            )}
          </View>
        ) : null}

        {/* PubMed Articles List */}
        {displayArticles.length > 0 ? (
          <View style={styles.articleList}>
            {displayArticles.map((art) => {
              const rich = loadedArticles[art.pmid] || getCachedPubMedArticle(art.pmid) || art;
              const isOpen = Boolean(expandedPmids[art.pmid]);
              const isLoading = Boolean(loadingPmid[art.pmid]);
              const isCopied = copiedId === `cite-${art.pmid}`;

              const authorLabel =
                rich.authors.length > 0
                  ? `${rich.authors[0]}${rich.hasMoreAuthors || rich.authors.length > 1 ? ' et al.' : ''}`
                  : '';

              return (
                <View
                  key={`pmid-${art.pmid}`}
                  style={[styles.sectionBox, { backgroundColor: innerBg, borderColor: subtleBorder }]}
                >
                  <Text style={[styles.itemTitle, { color: textPrimary }]}>
                    {rich.title}
                  </Text>

                  <View style={styles.metaRow}>
                    <View style={[styles.tagPill, { backgroundColor: pillBg }]}>
                      <Text style={[styles.tagText, { color: textPrimary, fontFamily: MONO_FONT }]}>
                        PMID: {rich.pmid}
                      </Text>
                    </View>
                    {authorLabel ? (
                      <Text style={[styles.metaMuted, { color: textSecondary }]} numberOfLines={1}>
                        {authorLabel}
                      </Text>
                    ) : null}
                    {rich.journal ? (
                      <Text style={[styles.metaMuted, { color: textMuted }]} numberOfLines={1}>
                        • {rich.journal}
                        {rich.year ? ` (${rich.year})` : ''}
                      </Text>
                    ) : rich.year ? (
                      <Text style={[styles.metaMuted, { color: textMuted }]}>• {rich.year}</Text>
                    ) : null}
                  </View>

                  {/* Action bar */}
                  <View style={styles.actionBar}>
                    <Pressable
                      onPress={() => handleToggleAbstract(rich)}
                      style={({ pressed }) => [
                        styles.actionBtn,
                        { backgroundColor: pillBg, borderColor: subtleBorder },
                        pressed && { opacity: 0.72 },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      {isOpen ? (
                        <ChevronUp size={11} color={textPrimary} />
                      ) : (
                        <ChevronDown size={11} color={textPrimary} />
                      )}
                      <Text style={[styles.actionBtnText, { color: textPrimary }]}>
                        {isOpen ? 'Thu gọn tóm tắt' : 'Xem Abstract'}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => handleCopyCitation(`cite-${rich.pmid}`, rich.citationShort)}
                      style={({ pressed }) => [
                        styles.actionBtn,
                        { backgroundColor: 'transparent', borderColor: subtleBorder },
                        pressed && { opacity: 0.72 },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      {isCopied ? (
                        <Check size={11} color={textPrimary} />
                      ) : (
                        <Copy size={11} color={textSecondary} />
                      )}
                      <Text style={[styles.actionBtnText, { color: isCopied ? textPrimary : textSecondary }]}>
                        {isCopied ? '✓ Đã chép' : 'Chép trích dẫn'}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => openExternalUrl(rich.url)}
                      style={({ pressed }) => [
                        styles.linkChip,
                        { borderColor: subtleBorder },
                        pressed && { opacity: 0.7 },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <ExternalLink size={10} color={textSecondary} />
                      <Text style={[styles.linkChipText, { color: textPrimary }]}>PubMed ↗</Text>
                    </Pressable>

                    {rich.doi ? (
                      <Pressable
                        onPress={() => openExternalUrl(`https://doi.org/${rich.doi}`)}
                        style={({ pressed }) => [
                          styles.linkChip,
                          { borderColor: subtleBorder },
                          pressed && { opacity: 0.7 },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Text style={[styles.linkChipText, { color: textSecondary }]}>DOI ↗</Text>
                      </Pressable>
                    ) : null}
                  </View>

                  {/* Expanded structured abstract */}
                  {isOpen ? (
                    <View style={[styles.abstractBox, { borderTopColor: subtleBorder }]}>
                      {isLoading ? (
                        <View style={styles.loadingRow}>
                          <ActivityIndicator size="small" color={textSecondary} />
                          <Text style={[styles.metaMuted, { color: textMuted }]}>
                            Đang tải abstract từ PubMed EFetch…
                          </Text>
                        </View>
                      ) : rich.abstractSections && rich.abstractSections.length > 0 ? (
                        <View style={styles.abstractSections}>
                          {rich.abstractSections.map((sec, sIdx) => (
                            <View key={`abs-${rich.pmid}-${sIdx}`} style={styles.abstractSecRow}>
                              {sec.label ? (
                                <Text style={[styles.abstractLabel, { color: textPrimary, fontFamily: MONO_FONT }]}>
                                  {sec.label}
                                </Text>
                              ) : null}
                              <Text style={[styles.bodyText, { color: textSecondary }]}>
                                {sec.text}
                              </Text>
                            </View>
                          ))}
                          {rich.meshTerms && rich.meshTerms.length > 0 ? (
                            <View style={styles.meshRow}>
                              {rich.meshTerms.slice(0, 5).map((term, tIdx) => (
                                <View
                                  key={`mesh-${rich.pmid}-${tIdx}`}
                                  style={[styles.meshPill, { backgroundColor: pillBg }]}
                                >
                                  <Text style={[styles.meshText, { color: textMuted }]}>{term}</Text>
                                </View>
                              ))}
                            </View>
                          ) : null}
                        </View>
                      ) : (
                        <Text style={[styles.metaMuted, { color: textMuted }]}>
                          Chưa có abstract chi tiết trên PubMed EFetch — mở liên kết PubMed ↗ để xem toàn văn.
                        </Text>
                      )}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : null}

        {/* Subtle mapped query caption if VI -> EN mapping happened */}
        {mappedLabel && queryLabel && mappedLabel.toLowerCase() !== queryLabel.toLowerCase() && !compact ? (
          <Text style={[styles.mappedCaption, { color: textMuted }]}>
            Từ khóa PubMed: {mappedLabel}
          </Text>
        ) : null}

        {/* Subtle monochrome clinical safety disclaimer */}
        {clinicalFlag ? (
          <View style={[styles.clinicalRow, { borderTopColor: subtleBorder }]}>
            <Info size={12} color={textSecondary} />
            <Text style={[styles.clinicalText, { color: textSecondary }]}>
              Thông tin học thuật tham khảo — không thay thế chẩn đoán hay tư vấn y khoa trực tiếp.
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 12,
    marginTop: 8,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  engineLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  miniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  miniBtnText: {
    fontSize: 11,
    fontWeight: '500',
  },
  contentStack: {
    padding: 10,
    gap: 8,
  },
  articleList: {
    gap: 8,
  },
  sectionBox: {
    borderWidth: 1,
    borderRadius: 9,
    padding: 10,
    gap: 6,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    flexShrink: 1,
  },
  tagPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  tagText: {
    fontSize: 10,
    fontWeight: '600',
  },
  itemTitle: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  bodyText: {
    fontSize: 12.2,
    lineHeight: 18,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  metaMuted: {
    fontSize: 11.2,
    lineHeight: 15,
  },
  actionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  actionBtnText: {
    fontSize: 11,
    fontWeight: '500',
  },
  linkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3.5,
    borderRadius: 6,
    borderWidth: 1,
  },
  linkChipText: {
    fontSize: 11,
    fontWeight: '500',
  },
  inlineActionBtn: {
    paddingVertical: 2,
  },
  inlineActionText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  abstractBox: {
    borderTopWidth: 1,
    paddingTop: 8,
    marginTop: 4,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  abstractSections: {
    gap: 6,
  },
  abstractSecRow: {
    gap: 2,
  },
  abstractLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  meshRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 4,
  },
  meshPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  meshText: {
    fontSize: 10,
  },
  mappedCaption: {
    fontSize: 10.5,
    paddingHorizontal: 2,
  },
  clinicalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderTopWidth: 1,
    paddingTop: 7,
    marginTop: 2,
  },
  clinicalText: {
    fontSize: 11.2,
    lineHeight: 16,
    flex: 1,
  },
});
