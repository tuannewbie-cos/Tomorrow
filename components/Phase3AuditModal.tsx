// components/Phase3AuditModal.tsx — Tomorrow v4.41 (Day 45 — Phase 3 STEM Lab Audit & Pyodide RAM Control)
// Ember Monochrome 0-Token Phase 3 Milestone Audit Dashboard (Dark/Light synced, Esc to close).
// Zero automatic network calls on open; live Pyodide WASM GC/RAM controls, 6-domain grid, 12-check audit,
// safe JSON export, and 1-click Backup handoff.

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
  FlaskConical,
  RefreshCw,
  Download,
  Archive,
  Trash2,
  Cpu,
} from 'lucide-react-native';
import { ThemeColors, ThemeMode } from '../constants/theme';
import type { ChatSession, StructuredMemoryVault, UserMemoryProfile } from '../types/chat';
import {
  runPhase3StemLabAudit,
  buildSafePhase3AuditExportJson,
  type Phase3AuditCheck,
  type Phase3AuditReport,
  type Phase3AuditStatus,
} from '../services/phase3AuditService';
import {
  getPyodideRamPolicy,
  reclaimPyodideMemory,
  subscribePyodideStatus,
} from '../services/pyodideRuntimeService';

export interface Phase3AuditModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ThemeColors;
  themeMode: ThemeMode;
  sessions: ChatSession[];
  memoryProfile?: UserMemoryProfile | null;
  memoryVault?: StructuredMemoryVault | null;
  onOpenBackupRestore: () => void;
}

const PILLAR_ORDER: Array<Phase3AuditCheck['pillar']> = [
  'STEM_6_DOMAINS',
  'PYODIDE_RAM',
  'ROUTING_SECURITY',
  'INFRA_STORAGE',
];

const PILLAR_LABELS: Record<Phase3AuditCheck['pillar'], string> = {
  STEM_6_DOMAINS: '1. PHÒNG LAB STEM 6 MÔN (NGÀY 31 – 44)',
  PYODIDE_RAM: '2. BỘ NHỚ RAM PYODIDE WASM & SANDBOX',
  ROUTING_SECURITY: '3. PHÂN TUYẾN 3 GIAI ĐOẠN & BẢO MẬT PII',
  INFRA_STORAGE: '4. HẠ TẦNG, NGÂN SÁCH & LƯU TRỮ',
};

function statusGlyph(status: Phase3AuditStatus): string {
  if (status === 'PASS') return '✓';
  if (status === 'WARN') return '◐';
  return '✕';
}

function formatIdleCountdown(nextIdleReclaimAt: number | null, nowMs: number): string {
  if (!nextIdleReclaimAt) return 'Auto-Idle 5p / Ẩn tab 2p';
  const remainSec = Math.max(0, Math.ceil((nextIdleReclaimAt - nowMs) / 1000));
  const min = Math.floor(remainSec / 60);
  const sec = remainSec % 60;
  return `Tự giải phóng sau ${min}p${sec.toString().padStart(2, '0')}s (Idle 5p / Ẩn 2p)`;
}

function triggerPhase3AuditJsonDownload(jsonString: string, filename: string): boolean {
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

export const Phase3AuditModal: React.FC<Phase3AuditModalProps> = ({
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

  const [report, setReport] = useState<Phase3AuditReport | null>(null);
  const [auditDurationMs, setAuditDurationMs] = useState<number>(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [ramActionBusy, setRamActionBusy] = useState<boolean>(false);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const executeLocalAudit = () => {
    const started = Date.now();
    const nextReport = runPhase3StemLabAudit({
      sessions,
      memoryProfile,
      memoryVault,
    });
    const elapsed = Math.max(1, Date.now() - started);
    setReport(nextReport);
    setAuditDurationMs(elapsed);
    setNowTick(Date.now());
  };

  useEffect(() => {
    if (!visible) return;
    executeLocalAudit();
    setNotice(null);
    const unsub = subscribePyodideStatus(() => {
      executeLocalAudit();
    });
    const timer = setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => {
      unsub();
      clearInterval(timer);
    };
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
    setNotice('Đã chạy lại kiểm toán 6 môn STEM & RAM Pyodide (0 token AI).');
  };

  const handleSoftGc = async () => {
    if (ramActionBusy) return;
    setRamActionBusy(true);
    try {
      const tel = await reclaimPyodideMemory('soft_gc', 'manual');
      executeLocalAudit();
      setNotice(
        tel.state === 'IDLE'
          ? 'Worker đang ở trạng thái IDLE (0 MB RAM) — không cần dọn rác.'
          : `Đã dọn rác mềm SymPy + GC (GC lần ${tel.gcCount} • ~${tel.estimatedHeapMb} MB).`
      );
    } finally {
      setRamActionBusy(false);
    }
  };

  const handleHardTerminate = async () => {
    if (ramActionBusy) return;
    setRamActionBusy(true);
    try {
      await reclaimPyodideMemory('hard_terminate', 'manual');
      executeLocalAudit();
      setNotice('Đã giải phóng hoàn toàn Worker Pyodide WASM về IDLE (0 MB RAM).');
    } finally {
      setRamActionBusy(false);
    }
  };

  const handleExportAuditJson = () => {
    if (!report) return;
    const filename = 'tomorrow-phase3-audit-v4.41.json';
    const json = buildSafePhase3AuditExportJson(report);
    const ok = triggerPhase3AuditJsonDownload(json, filename);
    setNotice(
      ok
        ? `Đã tải xuống ${filename} (sạch 100% PII & API key).`
        : `Đã tạo báo cáo ${filename} sẵn sàng xuất.`
    );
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

  const ramPolicy = getPyodideRamPolicy();
  const ram = report.pyodideRam;
  const ramKpiText =
    ram.state === 'IDLE'
      ? 'IDLE • 0 MB'
      : `${ram.state} • ~${ram.estimatedHeapMb} MB`;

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
              <FlaskConical size={18} color={primaryText} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.headerTitle, { color: primaryText }]} numberOfLines={1}>
                  Kiểm toán Phòng Lab STEM • Mốc 45 Ngày (GĐ 3)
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
                <Text style={[styles.kpiLabel, { color: mutedText }]}>6 Môn STEM</Text>
                <Text style={[styles.kpiValue, { color: primaryText, fontFamily: monoFont }]}>
                  {report.domainCoverage.passed}/{report.domainCoverage.total}
                </Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: panelBg, borderColor }]}>
                <Text style={[styles.kpiLabel, { color: mutedText }]}>Pyodide RAM</Text>
                <Text style={[styles.kpiValue, { color: primaryText, fontFamily: monoFont }]}>
                  {ramKpiText}
                </Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: panelBg, borderColor }]}>
                <Text style={[styles.kpiLabel, { color: mutedText }]}>Prompt • Cap</Text>
                <Text style={[styles.kpiValue, { color: primaryText, fontFamily: monoFont }]}>
                  {report.summary.systemPromptWords}t • {report.summary.compoundContextCapChars}c
                </Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: panelBg, borderColor }]}>
                <Text style={[styles.kpiLabel, { color: mutedText }]}>Slots • Keys</Text>
                <Text style={[styles.kpiValue, { color: primaryText, fontFamily: monoFont }]}>
                  {report.summary.vercelFunctionSlots}/12 • {report.summary.storageKeyCount} keys
                </Text>
              </View>
            </View>

            {notice ? (
              <View style={[styles.noticeBar, { backgroundColor: panelBg, borderColor }]}>
                <Text style={[styles.noticeText, { color: secondaryText }]}>{notice}</Text>
              </View>
            ) : null}

            {/* Pyodide WASM Memory Control Block (0-token, in-place) */}
            <View style={styles.sectionBlock}>
              <Text style={[styles.sectionTitle, { color: mutedText }]}>
                QUẢN LÝ BỘ NHỚ PYODIDE WASM (0-TOKEN • SINGLE WORKER)
              </Text>
              <View style={[styles.ramCard, { backgroundColor: panelBg, borderColor }]}>
                <View style={styles.ramInfoRow}>
                  <View style={styles.ramMetaCol}>
                    <View style={styles.ramStateLine}>
                      <Cpu size={13} color={primaryText} />
                      <Text style={[styles.ramStateText, { color: primaryText, fontFamily: monoFont }]}>
                        {`Worker: ${ram.state} • Lượt: ${ram.totalRuns} (tái chế ${ram.recycleCount}x • GC ${ram.gcCount}x)`}
                      </Text>
                    </View>
                    <Text style={[styles.ramDetailText, { color: secondaryText, fontFamily: monoFont }]}>
                      {`RAM hiện tại: ~${ram.estimatedHeapMb} MB / trần ${ramPolicy.softHeapLimitMb} MB • Đỉnh: ~${ram.peakHeapMb} MB • Chu kỳ: ${ram.runsSinceRecycle}/${ramPolicy.maxRunsBeforeRecycle}`}
                    </Text>
                    <Text style={[styles.ramDetailText, { color: mutedText }]}>
                      {`${formatIdleCountdown(ram.nextIdleReclaimAt, nowTick)}${ram.lastReclaimReason ? ` • Thu hồi gần nhất: ${ram.lastReclaimReason}` : ''}`}
                    </Text>
                  </View>
                </View>

                <View style={[styles.ramActionRow, { borderTopColor: borderColor }]}>
                  <Pressable
                    onPress={handleSoftGc}
                    disabled={ramActionBusy || ram.state === 'IDLE'}
                    style={({ pressed }) => [
                      styles.ramBtn,
                      {
                        borderColor,
                        backgroundColor: cardBg,
                        opacity: ramActionBusy || ram.state === 'IDLE' ? 0.45 : pressed ? 0.72 : 1,
                      },
                      Platform.OS === 'web' && ({ cursor: ram.state === 'IDLE' ? 'default' : 'pointer' } as any),
                    ]}
                  >
                    <RefreshCw size={12} color={primaryText} />
                    <Text style={[styles.ramBtnText, { color: primaryText }]}>
                      Dọn rác mềm (GC)
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={handleHardTerminate}
                    disabled={ramActionBusy || ram.state === 'IDLE'}
                    style={({ pressed }) => [
                      styles.ramBtn,
                      {
                        borderColor,
                        backgroundColor: cardBg,
                        opacity: ramActionBusy || ram.state === 'IDLE' ? 0.45 : pressed ? 0.72 : 1,
                      },
                      Platform.OS === 'web' && ({ cursor: ram.state === 'IDLE' ? 'default' : 'pointer' } as any),
                    ]}
                  >
                    <Trash2 size={12} color={secondaryText} />
                    <Text style={[styles.ramBtnText, { color: secondaryText }]}>
                      Giải phóng RAM ngay (0 MB)
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>

            {/* 6-Domain STEM Matrix Grid */}
            <View style={styles.sectionBlock}>
              <Text style={[styles.sectionTitle, { color: mutedText }]}>
                LƯỚI PHỦ SÓNG 6 MÔN PHÒNG LAB STEM ({report.domainCoverage.passed}/6 ĐẠT)
              </Text>
              <View style={styles.domainGrid}>
                {report.domainCoverage.domains.map((dom) => (
                  <View
                    key={dom.id}
                    style={[styles.domainCell, { backgroundColor: panelBg, borderColor }]}
                  >
                    <View style={styles.domainCellTop}>
                      <Text style={[styles.domainLabel, { color: primaryText }]} numberOfLines={1}>
                        {dom.label}
                      </Text>
                      <Text
                        style={[
                          styles.statusGlyph,
                          { color: dom.status === 'PASS' ? primaryText : secondaryText, fontFamily: monoFont },
                        ]}
                      >
                        {statusGlyph(dom.status)}
                      </Text>
                    </View>
                    <Text style={[styles.domainSummary, { color: mutedText }]} numberOfLines={2}>
                      {dom.summary}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            {/* 4 Audit Pillars (12 quantitative checks) */}
            {PILLAR_ORDER.map((pillar) => {
              const items = report.checks.filter((c) => c.pillar === pillar);
              if (items.length === 0) return null;
              return (
                <View key={pillar} style={styles.sectionBlock}>
                  <Text style={[styles.sectionTitle, { color: mutedText }]}>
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
                Xuất Báo cáo Mốc 45 (.json)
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
                Sao lưu Dữ liệu Mốc 45 ↗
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
    maxWidth: 700,
    maxHeight: '89%',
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
    minWidth: 138,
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
    fontSize: 13,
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
  sectionBlock: {
    gap: 6,
  },
  sectionTitle: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  ramCard: {
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
  },
  ramInfoRow: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  ramMetaCol: {
    gap: 4,
  },
  ramStateLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ramStateText: {
    fontSize: 12,
    fontWeight: '600',
  },
  ramDetailText: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  ramActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderTopWidth: 1,
  },
  ramBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  ramBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  domainGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  domainCell: {
    width: '31.5%',
    minWidth: 185,
    flexGrow: 1,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 4,
  },
  domainCellTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  domainLabel: {
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
  },
  domainSummary: {
    fontSize: 11,
    lineHeight: 15,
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
