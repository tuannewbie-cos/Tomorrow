// components/PrivacyCacheModal.tsx — Tomorrow v4.25 (Day 29)
// Ember Monochrome Control Center (maxWidth: 640, Dark/Light synced, Esc to close):
// Tab 1: Local PII Masker settings, session counters, custom terms & 0-token Live Redaction Preview
// Tab 2: Smart Cache SWR/LRU telemetry, warm entry list & per-namespace/full Clear controls

import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  TextInput,
  ScrollView,
  StyleSheet,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { X, Shield, Database, Trash2, RefreshCw, Plus } from 'lucide-react-native';
import { ThemeColors, ThemeMode } from '../constants/theme';
import {
  DEFAULT_PII_PRIVACY_SETTINGS,
  MAX_CUSTOM_PII_TERMS,
  PII_CATEGORY_LABELS,
  getSessionPiiStats,
  maskPiiLocally,
  normalizePrivacySettings,
  type PiiCategory,
  type PiiPrivacySettings,
  type SessionPiiStats,
} from '../services/piiMaskerService';
import {
  getSmartCacheSnapshot,
  invalidateSmartCache,
  type SmartCacheNamespace,
  type SmartCacheSnapshot,
} from '../services/smartCacheService';

export interface PrivacyCacheModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ThemeColors;
  themeMode: ThemeMode;
  privacySettings?: PiiPrivacySettings;
  onSavePrivacySettings: (next: PiiPrivacySettings) => void;
}

type ActiveTab = 'pii' | 'cache';

const CACHE_NAMESPACES: Array<{ id: SmartCacheNamespace; label: string }> = [
  { id: 'market', label: 'Market' },
  { id: 'news', label: 'News' },
  { id: 'weather', label: 'Weather' },
  { id: 'briefing', label: 'Briefing' },
  { id: 'science', label: 'Science' },
  { id: 'search', label: 'Search' },
  { id: 'url_reader', label: 'URL Reader' },
];

const DEFAULT_PREVIEW_SAMPLE =
  'Chuyển 15.000.000đ vào STK VCB 1023456789, SĐT 0912.345.678, email sv@uni.edu.vn, mật khẩu: Pass@2026';

export const PrivacyCacheModal: React.FC<PrivacyCacheModalProps> = ({
  visible,
  onClose,
  theme,
  themeMode,
  privacySettings,
  onSavePrivacySettings,
}) => {
  const isDark = themeMode === 'dark' || theme.mode === 'dark';

  const [activeTab, setActiveTab] = useState<ActiveTab>('pii');
  const [settings, setSettings] = useState<PiiPrivacySettings>(
    normalizePrivacySettings(privacySettings || DEFAULT_PII_PRIVACY_SETTINGS)
  );
  const [newTermInput, setNewTermInput] = useState('');
  const [previewInput, setPreviewInput] = useState(DEFAULT_PREVIEW_SAMPLE);
  const [piiStats, setPiiStats] = useState<SessionPiiStats>(getSessionPiiStats());
  const [cacheSnapshot, setCacheSnapshot] = useState<SmartCacheSnapshot>(getSmartCacheSnapshot());
  const [cacheNotice, setCacheNotice] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setSettings(normalizePrivacySettings(privacySettings || DEFAULT_PII_PRIVACY_SETTINGS));
      setPiiStats(getSessionPiiStats());
      setCacheSnapshot(getSmartCacheSnapshot());
      setCacheNotice(null);
    }
  }, [visible, privacySettings]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [visible, onClose]);

  const updateAndPersist = (partial: Partial<PiiPrivacySettings>) => {
    const next = normalizePrivacySettings({ ...settings, ...partial });
    setSettings(next);
    onSavePrivacySettings(next);
  };

  const handleAddCustomTerm = () => {
    const clean = newTermInput.trim();
    if (clean.length < 3) return;
    if (settings.customTerms.length >= MAX_CUSTOM_PII_TERMS) return;
    if (settings.customTerms.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setNewTermInput('');
      return;
    }
    updateAndPersist({ customTerms: [...settings.customTerms, clean] });
    setNewTermInput('');
  };

  const handleRemoveCustomTerm = (termToRemove: string) => {
    updateAndPersist({
      customTerms: settings.customTerms.filter((t) => t !== termToRemove),
    });
  };

  const livePreviewResult = useMemo(
    () => maskPiiLocally(previewInput, settings),
    [previewInput, settings]
  );

  const handleRefreshCacheView = () => {
    setCacheSnapshot(getSmartCacheSnapshot());
    setCacheNotice('Đã cập nhật số liệu bộ đệm L1.');
  };

  const handleClearNamespace = (ns?: SmartCacheNamespace) => {
    const removed = invalidateSmartCache(ns);
    setCacheSnapshot(getSmartCacheSnapshot());
    setCacheNotice(
      ns
        ? `Đã làm mới nhóm ${ns} (${removed} mục).`
        : `Đã xóa toàn bộ bộ đệm L1 (${removed} mục).`
    );
  };

  if (!visible) return null;

  // Ember Monochrome surface tokens
  const overlayBg = isDark ? 'rgba(0, 0, 0, 0.72)' : 'rgba(15, 23, 42, 0.36)';
  const cardBg = isDark ? '#141416' : '#FFFFFF';
  const panelBg = isDark ? '#1B1B1F' : '#F7F7F8';
  const borderColor = isDark ? 'rgba(255, 255, 255, 0.09)' : '#E5E7EB';
  const primaryText = isDark ? '#F4F4F5' : '#111113';
  const secondaryText = isDark ? '#A1A1AA' : '#52525B';
  const mutedText = isDark ? '#71717A' : '#71717A';
  const activeTabBg = isDark ? '#27272A' : '#18181B';
  const activeTabText = '#FFFFFF';
  const switchOnBg = isDark ? '#F4F4F5' : '#18181B';
  const switchOnKnob = isDark ? '#111113' : '#FFFFFF';
  const switchOffBg = isDark ? '#2E2E34' : '#D4D4D8';
  const switchOffKnob = isDark ? '#A1A1AA' : '#FFFFFF';

  const renderToggleRow = (
    title: string,
    description: string,
    value: boolean,
    onToggle: () => void,
    disabled?: boolean
  ) => (
    <Pressable
      onPress={disabled ? undefined : onToggle}
      style={[
        styles.toggleRow,
        {
          borderColor,
          backgroundColor: panelBg,
          opacity: disabled ? 0.5 : 1,
        },
        Platform.OS === 'web' && !disabled && ({ cursor: 'pointer' } as any),
      ]}
    >
      <View style={styles.toggleCopy}>
        <Text style={[styles.toggleTitle, { color: primaryText }]}>{title}</Text>
        <Text style={[styles.toggleDesc, { color: secondaryText }]}>{description}</Text>
      </View>
      <View
        style={[
          styles.switchTrack,
          { backgroundColor: value ? switchOnBg : switchOffBg },
        ]}
      >
        <View
          style={[
            styles.switchKnob,
            {
              backgroundColor: value ? switchOnKnob : switchOffKnob,
              transform: [{ translateX: value ? 18 : 2 }],
            },
          ]}
        />
      </View>
    </Pressable>
  );

  const sessionStatEntries = Object.entries(piiStats.countsByCategory || {}).filter(
    ([, count]) => typeof count === 'number' && count > 0
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.overlay, { backgroundColor: overlayBg }]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View
          style={[
            styles.modalCard,
            {
              backgroundColor: cardBg,
              borderColor,
            },
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: borderColor }]}>
            <View style={styles.headerLeft}>
              <Shield size={18} color={primaryText} />
              <View>
                <Text style={[styles.headerTitle, { color: primaryText }]}>
                  Smart Cache & Bảo mật PII
                </Text>
                <Text style={[styles.headerSubtitle, { color: mutedText }]}>
                  Privacy Shield cục bộ 0-token • Bộ đệm SWR Tin tức & Thị trường
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={8}
              style={({ pressed }) => [
                styles.closeBtn,
                { borderColor, backgroundColor: panelBg },
                pressed && { opacity: 0.7 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <X size={16} color={primaryText} />
            </Pressable>
          </View>

          {/* 2 Tabs */}
          <View style={[styles.tabsBar, { borderBottomColor: borderColor }]}>
            <Pressable
              onPress={() => setActiveTab('pii')}
              style={[
                styles.tabBtn,
                {
                  backgroundColor: activeTab === 'pii' ? activeTabBg : 'transparent',
                  borderColor: activeTab === 'pii' ? activeTabBg : borderColor,
                },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <Shield size={14} color={activeTab === 'pii' ? activeTabText : secondaryText} />
              <Text
                style={[
                  styles.tabText,
                  { color: activeTab === 'pii' ? activeTabText : secondaryText },
                ]}
              >
                Ẩn danh PII cục bộ
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setActiveTab('cache');
                setCacheSnapshot(getSmartCacheSnapshot());
              }}
              style={[
                styles.tabBtn,
                {
                  backgroundColor: activeTab === 'cache' ? activeTabBg : 'transparent',
                  borderColor: activeTab === 'cache' ? activeTabBg : borderColor,
                },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <Database size={14} color={activeTab === 'cache' ? activeTabText : secondaryText} />
              <Text
                style={[
                  styles.tabText,
                  { color: activeTab === 'cache' ? activeTabText : secondaryText },
                ]}
              >
                Smart Cache ({cacheSnapshot.totalEntries})
              </Text>
            </Pressable>
          </View>

          {/* Body */}
          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {activeTab === 'pii' ? (
              <View style={styles.sectionStack}>
                {/* Session Protection Summary */}
                <View style={[styles.statsBanner, { backgroundColor: panelBg, borderColor }]}>
                  <View style={styles.statsBannerTop}>
                    <Text style={[styles.sectionLabel, { color: mutedText }]}>
                      THỐNG KÊ BẢO VỆ TRONG PHIÊN (CHỈ TRÊN RAM)
                    </Text>
                    <Text style={[styles.statsCountBadge, { color: primaryText }]}>
                      {piiStats.totalMasked} trường / {piiStats.protectedTurns} lượt
                    </Text>
                  </View>
                  {sessionStatEntries.length > 0 ? (
                    <View style={styles.chipWrap}>
                      {sessionStatEntries.map(([cat, count]) => (
                        <View
                          key={cat}
                          style={[styles.miniChip, { borderColor, backgroundColor: cardBg }]}
                        >
                          <Text style={[styles.miniChipText, { color: secondaryText }]}>
                            {`${PII_CATEGORY_LABELS[cat as PiiCategory] || cat}: ${count}`}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Text style={[styles.helperText, { color: mutedText }]}>
                      Chưa phát hiện dữ liệu nhạy cảm nào trong phiên hiện tại. Không bao giờ lưu giá trị gốc.
                    </Text>
                  )}
                </View>

                {/* Toggles */}
                {renderToggleRow(
                  'Bật Local PII Masker',
                  'Tự động ẩn danh API Key, Mật khẩu, Số thẻ, STK, CCCD, SĐT trước khi gửi lên OpenAI / Gemini / Web Search.',
                  settings.enabled,
                  () => updateAndPersist({ enabled: !settings.enabled })
                )}
                {renderToggleRow(
                  'Ẩn địa chỉ Email',
                  'Thay thế địa chỉ email bằng <<PII_EMAIL_n>> trước khi rời khỏi thiết bị.',
                  settings.maskEmails,
                  () => updateAndPersist({ maskEmails: !settings.maskEmails }),
                  !settings.enabled
                )}
                {renderToggleRow(
                  'Khôi phục cục bộ nhóm không bí mật',
                  'Khôi phục SĐT/Email/STK trong câu trả lời hiển thị trên máy; luôn giữ kín API Key, Mật khẩu và Số thẻ.',
                  settings.rehydrateNonSecrets,
                  () => updateAndPersist({ rehydrateNonSecrets: !settings.rehydrateNonSecrets }),
                  !settings.enabled
                )}

                {/* Custom Terms */}
                <View style={[styles.boxPanel, { backgroundColor: panelBg, borderColor }]}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.sectionLabel, { color: mutedText }]}>
                      TỪ KHÓA CÁ NHÂN CẦN CHE THÊM ({settings.customTerms.length}/{MAX_CUSTOM_PII_TERMS})
                    </Text>
                  </View>
                  <View style={styles.customInputRow}>
                    <TextInput
                      value={newTermInput}
                      onChangeText={setNewTermInput}
                      placeholder="VD: tên nội bộ, mã lớp, bí danh (>= 3 ký tự)..."
                      placeholderTextColor={mutedText}
                      onSubmitEditing={handleAddCustomTerm}
                      style={[
                        styles.textInput,
                        {
                          color: primaryText,
                          backgroundColor: cardBg,
                          borderColor,
                        },
                        Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
                      ]}
                    />
                    <Pressable
                      onPress={handleAddCustomTerm}
                      disabled={
                        newTermInput.trim().length < 3 ||
                        settings.customTerms.length >= MAX_CUSTOM_PII_TERMS
                      }
                      style={({ pressed }) => [
                        styles.addBtn,
                        {
                          backgroundColor: activeTabBg,
                          opacity:
                            newTermInput.trim().length < 3 ||
                            settings.customTerms.length >= MAX_CUSTOM_PII_TERMS
                              ? 0.4
                              : pressed
                              ? 0.8
                              : 1,
                        },
                        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                      ]}
                    >
                      <Plus size={14} color={activeTabText} />
                      <Text style={[styles.addBtnText, { color: activeTabText }]}>Thêm</Text>
                    </Pressable>
                  </View>

                  {settings.customTerms.length > 0 && (
                    <View style={styles.chipWrap}>
                      {settings.customTerms.map((term) => (
                        <Pressable
                          key={term}
                          onPress={() => handleRemoveCustomTerm(term)}
                          style={[
                            styles.removableChip,
                            { borderColor, backgroundColor: cardBg },
                            Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                          ]}
                        >
                          <Text style={[styles.miniChipText, { color: primaryText }]}>{term}</Text>
                          <X size={11} color={mutedText} />
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>

                {/* Live 0-Token Redaction Preview */}
                <View style={[styles.boxPanel, { backgroundColor: panelBg, borderColor }]}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.sectionLabel, { color: mutedText }]}>
                      KHUNG THỬ NGHIỆM 0-TOKEN (LIVE REDACTION PREVIEW)
                    </Text>
                    <Text style={[styles.helperText, { color: secondaryText }]}>
                      {livePreviewResult.hadPii
                        ? `Đã che ${livePreviewResult.totalMasked} trường`
                        : 'Sạch (0 PII)'}
                    </Text>
                  </View>
                  <TextInput
                    value={previewInput}
                    onChangeText={setPreviewInput}
                    multiline
                    placeholder="Nhập thử câu chứa SĐT, STK, mật khẩu, API key..."
                    placeholderTextColor={mutedText}
                    style={[
                      styles.previewInput,
                      {
                        color: primaryText,
                        backgroundColor: cardBg,
                        borderColor,
                      },
                      Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
                    ]}
                  />
                  <Text style={[styles.subFieldLabel, { color: mutedText }]}>
                    Nội dung sạch sẽ gửi tới API:
                  </Text>
                  <View style={[styles.previewOutputBox, { backgroundColor: cardBg, borderColor }]}>
                    <Text style={[styles.previewOutputText, { color: primaryText }]}>
                      {livePreviewResult.maskedText || '(Trống)'}
                    </Text>
                  </View>
                  {livePreviewResult.redactionSummary.length > 0 && (
                    <View style={styles.chipWrap}>
                      {livePreviewResult.redactionSummary.map((tag) => (
                        <View
                          key={tag}
                          style={[styles.miniChip, { borderColor, backgroundColor: cardBg }]}
                        >
                          <Text style={[styles.miniChipText, { color: secondaryText }]}>{tag}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              </View>
            ) : (
              <View style={styles.sectionStack}>
                {/* 4 Monochrome Metric Cards */}
                <View style={styles.metricsGrid}>
                  <View style={[styles.metricCard, { backgroundColor: panelBg, borderColor }]}>
                    <Text style={[styles.metricLabel, { color: mutedText }]}>Hit Rate</Text>
                    <Text style={[styles.metricValue, { color: primaryText }]}>
                      {`${cacheSnapshot.hitRatePercent}%`}
                    </Text>
                  </View>
                  <View style={[styles.metricCard, { backgroundColor: panelBg, borderColor }]}>
                    <Text style={[styles.metricLabel, { color: mutedText }]}>Mục đang ấm</Text>
                    <Text style={[styles.metricValue, { color: primaryText }]}>
                      {`${cacheSnapshot.totalEntries}`}
                    </Text>
                    <Text style={[styles.metricSub, { color: mutedText }]}>
                      {`${cacheSnapshot.estimatedKb} KB`}
                    </Text>
                  </View>
                  <View style={[styles.metricCard, { backgroundColor: panelBg, borderColor }]}>
                    <Text style={[styles.metricLabel, { color: mutedText }]}>Tiết kiệm mạng</Text>
                    <Text style={[styles.metricValue, { color: primaryText }]}>
                      {`${cacheSnapshot.networkSaved}`}
                    </Text>
                    <Text style={[styles.metricSub, { color: mutedText }]}>
                      {`Gộp ${cacheSnapshot.coalesced}`}
                    </Text>
                  </View>
                  <View style={[styles.metricCard, { backgroundColor: panelBg, borderColor }]}>
                    <Text style={[styles.metricLabel, { color: mutedText }]}>Stale Fallback</Text>
                    <Text style={[styles.metricValue, { color: primaryText }]}>
                      {`${cacheSnapshot.staleFallbacks}`}
                    </Text>
                    <Text style={[styles.metricSub, { color: mutedText }]}>
                      {`LRU đẩy ${cacheSnapshot.evictions}`}
                    </Text>
                  </View>
                </View>

                {/* Clear Controls */}
                <View style={[styles.boxPanel, { backgroundColor: panelBg, borderColor }]}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.sectionLabel, { color: mutedText }]}>
                      LÀM MỚI CACHE THEO NHÓM (L1 RAM + SESSION MIRROR)
                    </Text>
                    <View style={styles.actionBtnRow}>
                      <Pressable
                        onPress={handleRefreshCacheView}
                        style={({ pressed }) => [
                          styles.ghostBtn,
                          { borderColor, backgroundColor: cardBg },
                          pressed && { opacity: 0.7 },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <RefreshCw size={12} color={primaryText} />
                        <Text style={[styles.ghostBtnText, { color: primaryText }]}>Đọc lại</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => handleClearNamespace()}
                        style={({ pressed }) => [
                          styles.ghostBtn,
                          { borderColor, backgroundColor: cardBg },
                          pressed && { opacity: 0.7 },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Trash2 size={12} color={primaryText} />
                        <Text style={[styles.ghostBtnText, { color: primaryText }]}>Xóa toàn bộ</Text>
                      </Pressable>
                    </View>
                  </View>

                  <View style={styles.chipWrap}>
                    {CACHE_NAMESPACES.map((ns) => (
                      <Pressable
                        key={ns.id}
                        onPress={() => handleClearNamespace(ns.id)}
                        style={({ pressed }) => [
                          styles.removableChip,
                          { borderColor, backgroundColor: cardBg },
                          pressed && { opacity: 0.7 },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Text style={[styles.miniChipText, { color: primaryText }]}>
                          {`Clear ${ns.label}`}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  {cacheNotice && (
                    <Text style={[styles.helperText, { color: secondaryText }]}>{cacheNotice}</Text>
                  )}
                </View>

                {/* Warm Entries List */}
                <View style={[styles.boxPanel, { backgroundColor: panelBg, borderColor }]}>
                  <Text style={[styles.sectionLabel, { color: mutedText }]}>
                    {`MỤC ĐANG NẰM TRONG L1 CACHE (${cacheSnapshot.entries.length}/15 GẦN NHẤT)`}
                  </Text>
                  {cacheSnapshot.entries.length === 0 ? (
                    <Text style={[styles.helperText, { color: mutedText }]}>
                      Bộ đệm L1 đang trống. Khi bạn tra cứu Thị trường, Tin tức, Thời tiết hoặc Báo cáo Sáng, các mục ấm sẽ hiển thị tại đây.
                    </Text>
                  ) : (
                    <View style={styles.entryList}>
                      {cacheSnapshot.entries.map((entry) => (
                        <View
                          key={entry.key}
                          style={[
                            styles.entryRow,
                            { borderColor, backgroundColor: cardBg },
                          ]}
                        >
                          <View style={styles.entryMain}>
                            <View style={styles.entryMetaRow}>
                              <View style={[styles.nsPill, { borderColor }]}>
                                <Text style={[styles.nsPillText, { color: secondaryText }]}>
                                  {entry.namespace}
                                </Text>
                              </View>
                              <Text
                                style={[
                                  styles.statusText,
                                  {
                                    color:
                                      entry.status === 'FRESH' ? primaryText : mutedText,
                                  },
                                ]}
                              >
                                {entry.status}
                              </Text>
                              <Text style={[styles.entryTimer, { color: mutedText }]}>
                                {`${entry.remainingSec}s • ${entry.estimatedKb}KB`}
                              </Text>
                            </View>
                            <Text
                              style={[styles.entryLabel, { color: primaryText }]}
                              numberOfLines={1}
                            >
                              {entry.label}
                            </Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              </View>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 640,
    maxHeight: '88%',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  headerTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  headerSubtitle: {
    fontSize: 11.5,
    marginTop: 1,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsBar: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  tabText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  bodyScroll: {
    flexGrow: 0,
  },
  bodyContent: {
    padding: 18,
  },
  sectionStack: {
    gap: 12,
  },
  statsBanner: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  statsBannerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statsCountBadge: {
    fontSize: 12.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  toggleCopy: {
    flex: 1,
    gap: 2,
  },
  toggleTitle: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  toggleDesc: {
    fontSize: 12,
    lineHeight: 17,
  },
  switchTrack: {
    width: 38,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
  },
  switchKnob: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  boxPanel: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  customInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  textInput: {
    flex: 1,
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  addBtn: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  miniChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
  },
  removableChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
  },
  miniChipText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  helperText: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  previewInput: {
    minHeight: 62,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12.5,
    lineHeight: 18,
    textAlignVertical: 'top',
  },
  subFieldLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  previewOutputBox: {
    borderRadius: 9,
    borderWidth: 1,
    padding: 10,
  },
  previewOutputText: {
    fontSize: 12.5,
    lineHeight: 18,
    fontFamily: Platform.OS === 'web' ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : undefined,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metricCard: {
    flex: 1,
    minWidth: 128,
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
    gap: 3,
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  metricValue: {
    fontSize: 18,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  metricSub: {
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
  },
  actionBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ghostBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  ghostBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  entryList: {
    gap: 6,
  },
  entryRow: {
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  entryMain: {
    gap: 4,
  },
  entryMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  nsPill: {
    borderRadius: 5,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  nsPillText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  statusText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  entryTimer: {
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
    marginLeft: 'auto',
  },
  entryLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
});
