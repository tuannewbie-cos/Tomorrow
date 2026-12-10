// components/Phase2AuditModal.tsx — Tomorrow v4.26 (Day 30)
// Ember Monochrome 0-Token Phase 2 Milestone Audit Dashboard (maxWidth: 660, Dark/Light synced, Esc to close).
// Zero automatic network calls on open; on-demand /api/proxy Health ping, safe JSON export, and 1-click Backup handoff.

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Platform,
} from 'react-native';
import {
  X,
  CheckCircle2,
  RefreshCw,
  Download,
  Activity,
  Archive,
} from 'lucide-react-native';
import { ThemeColors, ThemeMode } from '../constants/theme';
import type { ChatSession, StructuredMemoryVault, UserMemoryProfile } from '../types/chat';
import {
  runPhase2SystemAudit,
  buildSafeAuditExportJson,
  type AuditCheckStatus,
  type AuditPillar,
  type Phase2AuditReport,
} from '../services/phase2AuditService';
import {
  checkProxyHubHealth,
  type ProxyHubHealthResponse,
} from '../services/edgeProxyService';

export interface Phase2AuditModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ThemeColors;
  themeMode: ThemeMode;
  sessions: ChatSession[];
  memoryProfile?: UserMemoryProfile | null;
  memoryVault?: StructuredMemoryVault | null;
  onOpenBackupRestore: () => void;
}

interface HubPingState {
  loading: boolean;
  checkedAt?: string;
  latencyMs?: number;
  response?: ProxyHubHealthResponse;
}

const PILLAR_ORDER: AuditPillar[] = [
  'ARCHITECTURE',
  'STORAGE_BACKUP',
  'ROUTING',
  'PRIVACY_SECURITY',
  'CACHE_PERF',
  'FACT_INTEGRITY',
];

const PILLAR_LABELS: Record<AuditPillar, string> = {
  ARCHITECTURE: '1. KIẾN TRÚC & NGÂN SÁCH',
  STORAGE_BACKUP: '2. LƯU TRỮ & SAO LƯU',
  ROUTING: '3. PHÂN TUYẾN KHÔNG XUNG ĐỘT',
  PRIVACY_SECURITY: '4. BẢO MẬT & ẨN DANH PII',
  CACHE_PERF: '5. BỘ ĐỆM SWR & HIỆU NĂNG',
  FACT_INTEGRITY: '6. KIỂM CHỨNG SỐ LIỆU',
};

const HUB_ENDPOINTS = ['proxy', 'search', 'news', 'market', 'research'] as const;

function statusGlyph(status: AuditCheckStatus): string {
  if (status === 'PASS') return '✓';
  if (status === 'WARN') return '◐';
  return '✕';
}

function triggerAuditJsonDownload(jsonString: string, filename: string): boolean {
  if (
    typeof document === 'undefined' ||
    typeof Blob === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return false;
  }
  try {
    const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
      } catch {}
    }, 1000);
    return true;
  } catch {
    return false;
  }
}

export const Phase2AuditModal: React.FC<Phase2AuditModalProps> = ({
  visible,
  onClose,
  theme,
  themeMode,
  sessions,
  memoryProfile,
  memoryVault,
  onOpenBackupRestore,
}) => {
  const isDark = themeMode === 'dark' || theme.mode === 'dark';

  const [report, setReport] = useState<Phase2AuditReport | null>(null);
  const [auditDurationMs, setAuditDurationMs] = useState<number>(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [hubPing, setHubPing] = useState<HubPingState>({ loading: false });

  const executeLocalAudit = () => {
    const started = Date.now();
    const nextReport = runPhase2SystemAudit({
      sessions,
      memoryProfile,
      memoryVault,
    });
    const elapsed = Math.max(1, Date.now() - started);
    setReport(nextReport);
    setAuditDurationMs(elapsed);
  };

  useEffect(() => {
    if (visible) {
      executeLocalAudit();
      setNotice(null);
      setHubPing({ loading: false });
    }
  }, [visible]);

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

  const handleRerunAudit = () => {
    executeLocalAudit();
    setNotice('Đã chạy lại kiểm toán cục bộ 6 trụ cột (0 token AI).');
  };

  const handleExportAuditJson = () => {
    if (!report) return;
    const filename = 'tomorrow-phase2-audit-v4.26.json';
    const json = buildSafeAuditExportJson(report);
    const ok = triggerAuditJsonDownload(json, filename);
    setNotice(
      ok
        ? `Đã tải xuống ${filename} (sạch PII & API key).`
        : `Đã tạo báo cáo ${filename} sẵn sàng xuất.`
    );
  };

  const handlePingProxyHealth = async () => {
    setHubPing({ loading: true });
    const started = Date.now();
    try {
      const response = await checkProxyHubHealth();
      const latencyMs = Math.max(1, Date.now() - started);
      setHubPing({
        loading: false,
        checkedAt: new Date().toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        latencyMs,
        response,
      });
    } catch (err: any) {
      const latencyMs = Math.max(1, Date.now() - started);
      setHubPing({
        loading: false,
        checkedAt: new Date().toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        latencyMs,
        response: { ok: false, error: err?.message || 'Không thể kết nối /api/proxy' },
      });
    }
  };

  const handleJumpToBackup = () => {
    onClose();
    setTimeout(() => {
      onOpenBackupRestore();
    }, 30);
  };

  if (!visible || !report) return null;

  // Ember Monochrome surface tokens
  const overlayBg = isDark ? 'rgba(0, 0, 0, 0.72)' : 'rgba(15, 23, 42, 0.36)';
  const cardBg = isDark ? '#141416' : '#FFFFFF';
  const panelBg = isDark ? '#1B1B1F' : '#F7F7F8';
  const borderColor = isDark ? 'rgba(255, 255, 255, 0.09)' : '#E5E7EB';
  const primaryText = isDark ? '#F4F4F5' : '#111113';
  const secondaryText = isDark ? '#A1A1AA' : '#52525B';
  const mutedText = isDark ? '#71717A' : '#71717A';
  const accentBtnBg = isDark ? '#F4F4F5' : '#18181B';
  const accentBtnText = isDark ? '#111113' : '#FFFFFF';
  const monoFont = Platform.OS === 'web' ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : 'Courier';

  const totalStorageKb = (
    (report.summary.memoryVaultBytes + report.summary.sessionsBytes) /
    1024
  ).toFixed(1);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: overlayBg }]}>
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
              <CheckCircle2 size={18} color={primaryText} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.headerTitle, { color: primaryText }]} numberOfLines={1}>
                  Kiểm toán Hệ thống • Mốc 30 Ngày (GĐ 2)
                </Text>
                <Text style={[styles.headerSubtitle, { color: mutedText }]} numberOfLines={1}>
                  Tomorrow {report.version} • {report.passCount}/{report.checks.length} đạt • Cục bộ {auditDurationMs}ms (0 token)
                </Text>
              </View>
            </View>
            <View style={styles.headerRight}>
              <View
                style={[
                  styles.scoreBadge,
                  {
                    backgroundColor: panelBg,
                    borderColor,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.scoreBadgeText,
                    { color: primaryText, fontFamily: monoFont },
                  ]}
                >
                  {report.score}/100 • {report.overallStatus}
                </Text>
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
                <X size={15} color={secondaryText} />
              </Pressable>
            </View>
          </View>

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
          >
            {/* 4-cell KPI Strip */}
            <View style={styles.kpiRow}>
              <View style={[styles.kpiCard, { backgroundColor: panelBg, borderColor }]}>
                <Text style={[styles.kpiLabel, { color: mutedText }]}>Prompt (&lt; 450 từ)</Text>
                <Text style={[styles.kpiValue, { color: primaryText, fontFamily: monoFont }]}>
                  {report.summary.systemPromptWords} từ
                </Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: panelBg, borderColor }]}>
                <Text style={[styles.kpiLabel, { color: mutedText }]}>Storage (5 khóa)</Text>
                <Text style={[styles.kpiValue, { color: primaryText, fontFamily: monoFont }]}>
                  {report.summary.storageKeyCount} • {totalStorageKb} KB
                </Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: panelBg, borderColor }]}>
                <Text style={[styles.kpiLabel, { color: mutedText }]}>Vercel Slots</Text>
                <Text style={[styles.kpiValue, { color: primaryText, fontFamily: monoFont }]}>
                  {report.summary.vercelFunctionSlots}/12
                </Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: panelBg, borderColor }]}>
                <Text style={[styles.kpiLabel, { color: mutedText }]}>Cache Hit</Text>
                <Text style={[styles.kpiValue, { color: primaryText, fontFamily: monoFont }]}>
                  {report.summary.cacheHitRatePct}% ({report.summary.cacheEntries})
                </Text>
              </View>
            </View>

            {notice ? (
              <View style={[styles.noticeBar, { backgroundColor: panelBg, borderColor }]}>
                <Text style={[styles.noticeText, { color: secondaryText }]}>{notice}</Text>
              </View>
            ) : null}

            {/* 6 Audit Pillars */}
            {PILLAR_ORDER.map((pillar) => {
              const items = report.checks.filter((c) => c.pillar === pillar);
              if (items.length === 0) return null;
              return (
                <View key={pillar} style={styles.pillarSection}>
                  <Text style={[styles.pillarTitle, { color: mutedText }]}>
                    {PILLAR_LABELS[pillar]}
                  </Text>
                  <View style={[styles.pillarCard, { backgroundColor: panelBg, borderColor }]}>
                    {items.map((item, idx) => (
                      <View
                        key={item.id}
                        style={[
                          styles.checkRow,
                          idx > 0 && { borderTopWidth: 1, borderTopColor: borderColor },
                        ]}
                      >
                        <View style={styles.checkTopRow}>
                          <View style={styles.checkTitleWrap}>
                            <Text
                              style={[
                                styles.statusGlyph,
                                {
                                  color: item.status === 'PASS' ? primaryText : secondaryText,
                                  fontFamily: monoFont,
                                },
                              ]}
                            >
                              {statusGlyph(item.status)}
                            </Text>
                            <Text style={[styles.checkTitle, { color: primaryText }]}>
                              {item.title}
                            </Text>
                          </View>
                          <Text
                            style={[
                              styles.checkMetric,
                              { color: secondaryText, fontFamily: monoFont },
                            ]}
                          >
                            {item.metric}
                          </Text>
                        </View>
                        <Text style={[styles.checkDetail, { color: mutedText }]} numberOfLines={2}>
                          {item.detail}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              );
            })}

            {/* On-demand Hub Connectivity Block (0 automatic network calls on open) */}
            <View style={styles.pillarSection}>
              <Text style={[styles.pillarTitle, { color: mutedText }]}>
                KIỂM TRA KẾT NỐI HUB (THEO YÊU CẦU • 0 GỌI MẠNG TỰ ĐỘNG)
              </Text>
              <View style={[styles.hubCard, { backgroundColor: panelBg, borderColor }]}>
                <View style={styles.hubHeaderRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.checkTitle, { color: primaryText }]}>
                      Edge Proxy Hub (/api/proxy?action=health)
                    </Text>
                    <Text style={[styles.checkDetail, { color: mutedText, paddingLeft: 0 }]}>
                      {hubPing.loading
                        ? 'Đang ping /api/proxy?action=health...'
                        : hubPing.response
                          ? hubPing.response.ok
                            ? `Kết nối thông suốt • ${hubPing.latencyMs}ms • lúc ${hubPing.checkedAt}`
                            : `Không phản hồi (${hubPing.response.error || 'offline'}) • ${hubPing.latencyMs}ms`
                          : 'Bấm nút bên cạnh khi cần đo độ trễ thực tế của Vercel Serverless Hub.'}
                    </Text>
                  </View>
                  <Pressable
                    onPress={handlePingProxyHealth}
                    disabled={hubPing.loading}
                    style={({ pressed }) => [
                      styles.pingBtn,
                      { borderColor, backgroundColor: cardBg },
                      pressed && { opacity: 0.72 },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Activity size={13} color={primaryText} />
                    <Text style={[styles.pingBtnText, { color: primaryText }]}>
                      {hubPing.loading ? 'Đang ping...' : 'Ping /api/proxy Health'}
                    </Text>
                  </Pressable>
                </View>

                <View style={[styles.endpointStrip, { borderTopColor: borderColor }]}>
                  {HUB_ENDPOINTS.map((ep) => {
                    const epState = hubPing.response
                      ? hubPing.response.ok
                        ? '✓'
                        : '✕'
                      : '·';
                    return (
                      <View
                        key={ep}
                        style={[styles.endpointPill, { borderColor, backgroundColor: cardBg }]}
                      >
                        <Text
                          style={[
                            styles.endpointText,
                            { color: secondaryText, fontFamily: monoFont },
                          ]}
                        >
                          {epState} /api/{ep}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            </View>
          </ScrollView>

          {/* Footer Action Bar (3 compact buttons) */}
          <View style={[styles.footer, { borderTopColor: borderColor }]}>
            <Pressable
              onPress={handleRerunAudit}
              style={({ pressed }) => [
                styles.secondaryBtn,
                { borderColor, backgroundColor: panelBg },
                pressed && { opacity: 0.75 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <RefreshCw size={13} color={primaryText} />
              <Text style={[styles.secondaryBtnText, { color: primaryText }]}>
                Chạy lại Kiểm toán
              </Text>
            </Pressable>

            <Pressable
              onPress={handleExportAuditJson}
              style={({ pressed }) => [
                styles.secondaryBtn,
                { borderColor, backgroundColor: panelBg },
                pressed && { opacity: 0.75 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <Download size={13} color={primaryText} />
              <Text style={[styles.secondaryBtnText, { color: primaryText }]}>
                Xuất Báo cáo (.json)
              </Text>
            </Pressable>

            <Pressable
              onPress={handleJumpToBackup}
              style={({ pressed }) => [
                styles.primaryBtn,
                { backgroundColor: accentBtnBg },
                pressed && { opacity: 0.85 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <Archive size={13} color={accentBtnText} />
              <Text style={[styles.primaryBtnText, { color: accentBtnText }]}>
                Sao lưu Dữ liệu Mốc 30 ↗
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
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
    maxWidth: 660,
    maxHeight: '88%',
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
    gap: 10,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  headerSubtitle: {
    fontSize: 11.5,
    marginTop: 2,
  },
  scoreBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
  },
  scoreBadgeText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 7,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyScroll: {
    flexGrow: 0,
  },
  bodyContent: {
    padding: 16,
    gap: 12,
  },
  kpiRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  kpiCard: {
    flex: 1,
    minWidth: 132,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  kpiLabel: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  kpiValue: {
    fontSize: 13.5,
    fontWeight: '600',
    marginTop: 4,
  },
  noticeBar: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  noticeText: {
    fontSize: 12,
  },
  pillarSection: {
    gap: 6,
  },
  pillarTitle: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  pillarCard: {
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
  },
  checkRow: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 3,
  },
  checkTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  checkTitleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minWidth: 0,
  },
  statusGlyph: {
    fontSize: 12.5,
    fontWeight: '700',
    width: 14,
    textAlign: 'center',
  },
  checkTitle: {
    fontSize: 12.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  checkMetric: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  checkDetail: {
    fontSize: 11.5,
    paddingLeft: 21,
    lineHeight: 16,
  },
  hubCard: {
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
  },
  hubHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  pingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  pingBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  endpointStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  endpointPill: {
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  endpointText: {
    fontSize: 11,
  },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  secondaryBtnText: {
    fontSize: 12,
    fontWeight: '500',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  primaryBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
