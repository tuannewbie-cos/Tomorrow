// components/FinancialAnalyzerModal.tsx — Tomorrow v4.19 0-Token Financial Statement Analyzer Modal
// Ember Monochrome Dark/Light Parity (DESIGN.md), maxWidth: 720, real-time < 3ms ratio & DuPont engine

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  ScrollView,
  TextInput,
  StyleSheet,
  Platform,
} from 'react-native';
import {
  X,
  BarChart3,
  FileSpreadsheet,
  Sparkles,
  RotateCcw,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  ClipboardPaste,
} from 'lucide-react-native';
import { ThemeColors, ThemeMode } from '../constants/theme';
import {
  FinancialSector,
  FinancialUnit,
  FinancialStatementInput,
  FinancialAnalysisResult,
  analyzeFinancialStatement,
  SAMPLE_FINANCIAL_PRESETS,
  SECTOR_LABELS,
  UNIT_LABELS,
  DUPONT_DRIVER_LABELS,
  formatStatementAmount,
} from '../services/financialStatementService';
import {
  parseVietnameseFinancialNumber,
  parseFinancialMetricsFromText,
} from '../services/financialStatementParser';

export interface FinancialAnalyzerModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ThemeColors;
  themeMode: ThemeMode;
  onAnalyzeWithJarvis?: (promptText: string, result: FinancialAnalysisResult) => void;
}

type ModalMode = 'form' | 'paste';

interface FormState {
  ticker: string;
  companyName: string;
  period: string;
  sector: FinancialSector;
  unit: FinancialUnit;
  revenue: string;
  cogs: string;
  grossProfit: string;
  operatingProfit: string;
  interestExpense: string;
  netIncome: string;
  totalAssets: string;
  currentAssets: string;
  inventory: string;
  cashAndEquivalents: string;
  totalLiabilities: string;
  currentLiabilities: string;
  totalDebt: string;
  equity: string;
  operatingCashFlow: string;
  capex: string;
  marketCap: string;
  sharePrice: string;
  sharesOutstanding: string;
  eps: string;
  bvps: string;
}

const EMPTY_FORM: FormState = {
  ticker: '',
  companyName: '',
  period: '',
  sector: 'general',
  unit: 'VND_TY',
  revenue: '',
  cogs: '',
  grossProfit: '',
  operatingProfit: '',
  interestExpense: '',
  netIncome: '',
  totalAssets: '',
  currentAssets: '',
  inventory: '',
  cashAndEquivalents: '',
  totalLiabilities: '',
  currentLiabilities: '',
  totalDebt: '',
  equity: '',
  operatingCashFlow: '',
  capex: '',
  marketCap: '',
  sharePrice: '',
  sharesOutstanding: '',
  eps: '',
  bvps: '',
};

const SECTOR_OPTIONS: Array<{ id: FinancialSector; label: string }> = [
  { id: 'general', label: 'Tổng hợp' },
  { id: 'tech', label: 'Công nghệ' },
  { id: 'banking', label: 'Ngân hàng' },
  { id: 'real_estate', label: 'BĐS' },
  { id: 'manufacturing', label: 'Sản xuất' },
  { id: 'retail', label: 'Bán lẻ' },
];

const UNIT_OPTIONS: Array<{ id: FinancialUnit; label: string }> = [
  { id: 'VND_TY', label: 'Tỷ VND' },
  { id: 'VND_TRIEU', label: 'Triệu VND' },
  { id: 'USD_M', label: 'Triệu USD' },
];

function numToStr(v: number | undefined): string {
  return typeof v === 'number' && Number.isFinite(v) ? String(v) : '';
}

function inputToForm(inp: FinancialStatementInput): FormState {
  const safeUnit: FinancialUnit =
    inp.unit === 'VND_TRIEU' || inp.unit === 'USD_M' ? inp.unit : 'VND_TY';
  return {
    ticker: inp.ticker || '',
    companyName: inp.companyName || '',
    period: inp.period || '',
    sector: inp.sector || 'general',
    unit: safeUnit,
    revenue: numToStr(inp.revenue),
    cogs: numToStr(inp.cogs),
    grossProfit: numToStr(inp.grossProfit),
    operatingProfit: numToStr(inp.operatingProfit),
    interestExpense: numToStr(inp.interestExpense),
    netIncome: numToStr(inp.netIncome),
    totalAssets: numToStr(inp.totalAssets),
    currentAssets: numToStr(inp.currentAssets),
    inventory: numToStr(inp.inventory),
    cashAndEquivalents: numToStr(inp.cashAndEquivalents),
    totalLiabilities: numToStr(inp.totalLiabilities),
    currentLiabilities: numToStr(inp.currentLiabilities),
    totalDebt: numToStr(inp.totalDebt),
    equity: numToStr(inp.equity),
    operatingCashFlow: numToStr(inp.operatingCashFlow),
    capex: numToStr(inp.capex),
    marketCap: numToStr(inp.marketCap),
    sharePrice: numToStr(inp.sharePrice),
    sharesOutstanding: numToStr(inp.sharesOutstanding),
    eps: numToStr(inp.eps),
    bvps: numToStr(inp.bvps),
  };
}

function parseFieldNum(raw: string, unit: FinancialUnit, isPerShare?: boolean): number | undefined {
  const trimmed = (raw || '').trim();
  if (!trimmed) return undefined;
  const target: FinancialUnit = isPerShare
    ? unit === 'USD_M' || unit === 'USD_B' || unit === 'USD'
      ? 'USD'
      : 'VND'
    : unit;
  const parsed = parseVietnameseFinancialNumber(trimmed, target);
  if (parsed !== null && Number.isFinite(parsed)) return parsed;
  const fallback = Number(trimmed.replace(',', '.'));
  return Number.isFinite(fallback) ? fallback : undefined;
}

function fmtRatio(val: number | null, suffix: string = 'x', decimals: number = 2): string {
  if (val === null || !Number.isFinite(val)) return '—';
  return `${val.toFixed(decimals)}${suffix}`;
}

export const FinancialAnalyzerModal: React.FC<FinancialAnalyzerModalProps> = ({
  visible,
  onClose,
  themeMode,
  onAnalyzeWithJarvis,
}) => {
  const isDark = themeMode === 'dark';
  const [mode, setMode] = useState<ModalMode>('form');
  const [form, setForm] = useState<FormState>(() =>
    inputToForm(SAMPLE_FINANCIAL_PRESETS.QUALITY_COMPOUNDER.input)
  );
  const [pasteText, setPasteText] = useState('');
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

  // Escape key closes modal on macOS / Web
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [visible, onClose]);

  const setField = useCallback(<K extends keyof FormState>(key: K, val: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  }, []);

  const loadPreset = useCallback((presetKey: 'QUALITY_COMPOUNDER' | 'LEVERAGE_RISK_CASE') => {
    setForm(inputToForm(SAMPLE_FINANCIAL_PRESETS[presetKey].input));
    setPasteNotice(null);
    setMode('form');
  }, []);

  const handleClear = useCallback(() => {
    setForm(EMPTY_FORM);
    setPasteText('');
    setPasteNotice(null);
  }, []);

  const handleExtractPaste = useCallback(() => {
    const parsed = parseFinancialMetricsFromText(pasteText);
    if (parsed.extractedCount === 0) {
      setPasteNotice('Chưa trích xuất được chỉ tiêu BCTC nào. Hãy kiểm tra nhãn (VD: Doanh thu 12.500 tỷ, LNST 1.800 tỷ, VCSH 10.000 tỷ).');
      return;
    }
    setForm(inputToForm(parsed.input));
    setPasteNotice(
      `Đã trích xuất ${parsed.extractedCount} chỉ tiêu: ${parsed.matchedLabels.slice(0, 6).join(', ')}${parsed.matchedLabels.length > 6 ? '...' : ''}`
    );
    setMode('form');
  }, [pasteText]);

  // Real-time 0-token calculation (< 3ms)
  const analysisResult = useMemo<FinancialAnalysisResult>(() => {
    const input: FinancialStatementInput = {
      ticker: form.ticker.trim() || undefined,
      companyName: form.companyName.trim() || undefined,
      period: form.period.trim() || undefined,
      sector: form.sector,
      unit: form.unit,
      revenue: parseFieldNum(form.revenue, form.unit),
      cogs: parseFieldNum(form.cogs, form.unit),
      grossProfit: parseFieldNum(form.grossProfit, form.unit),
      operatingProfit: parseFieldNum(form.operatingProfit, form.unit),
      interestExpense: parseFieldNum(form.interestExpense, form.unit),
      netIncome: parseFieldNum(form.netIncome, form.unit),
      totalAssets: parseFieldNum(form.totalAssets, form.unit),
      currentAssets: parseFieldNum(form.currentAssets, form.unit),
      inventory: parseFieldNum(form.inventory, form.unit),
      cashAndEquivalents: parseFieldNum(form.cashAndEquivalents, form.unit),
      totalLiabilities: parseFieldNum(form.totalLiabilities, form.unit),
      currentLiabilities: parseFieldNum(form.currentLiabilities, form.unit),
      totalDebt: parseFieldNum(form.totalDebt, form.unit),
      equity: parseFieldNum(form.equity, form.unit),
      operatingCashFlow: parseFieldNum(form.operatingCashFlow, form.unit),
      capex: parseFieldNum(form.capex, form.unit),
      marketCap: parseFieldNum(form.marketCap, form.unit),
      sharePrice: parseFieldNum(form.sharePrice, form.unit, true),
      sharesOutstanding: parseFieldNum(form.sharesOutstanding, form.unit),
      eps: parseFieldNum(form.eps, form.unit, true),
      bvps: parseFieldNum(form.bvps, form.unit, true),
    };
    return analyzeFinancialStatement(input);
  }, [form]);

  const handleAskJarvis = useCallback(() => {
    const inp = analysisResult.normalizedInput;
    const title = [inp.ticker, inp.companyName].filter(Boolean).join(' - ') || 'doanh nghiệp này';
    const periodPart = inp.period ? ` (${inp.period})` : '';
    const promptText = `Thẩm định sâu báo cáo tài chính của ${title}${periodPart} (ngành ${SECTOR_LABELS[analysisResult.sector]}) dựa trên bộ chỉ số đã kiểm toán cục bộ.`;
    onClose();
    onAnalyzeWithJarvis?.(promptText, analysisResult);
  }, [analysisResult, onClose, onAnalyzeWithJarvis]);

  // Ember Monochrome palette tokens (parity with QuantCalculatorModal & MemoryVaultModal)
  const surfaceBg = isDark ? '#18181B' : '#FFFFFF';
  const subSurfaceBg = isDark ? '#202024' : '#F4F4F6';
  const inputBg = isDark ? '#141417' : '#FAFAFA';
  const borderCol = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.09)';
  const subtleBorder = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = isDark ? '#71717A' : '#71717A';
  const activePillBg = isDark ? '#F4F4F5' : '#111113';
  const activePillText = isDark ? '#111113' : '#FFFFFF';

  const posBg = isDark ? 'rgba(16, 185, 129, 0.12)' : 'rgba(16, 185, 129, 0.08)';
  const posText = isDark ? '#34D399' : '#047857';
  const warnBg = isDark ? 'rgba(245, 158, 11, 0.12)' : 'rgba(217, 119, 6, 0.08)';
  const warnText = isDark ? '#FBBF24' : '#B45309';
  const dangerBg = isDark ? 'rgba(239, 68, 68, 0.13)' : 'rgba(220, 38, 38, 0.08)';
  const dangerText = isDark ? '#F87171' : '#B91C1C';

  const scoreBarColor =
    analysisResult.healthScore === null
      ? textMuted
      : analysisResult.healthScore >= 75
      ? '#10B981'
      : analysisResult.healthScore >= 50
      ? '#F59E0B'
      : '#EF4444';

  const renderInput = (
    label: string,
    key: keyof FormState,
    placeholder: string,
    third?: boolean
  ) => (
    <View style={[styles.fieldWrap, third ? styles.fieldThird : styles.fieldHalf]}>
      <Text style={[styles.fieldLabel, { color: textSecondary }]} numberOfLines={1}>
        {label}
      </Text>
      <TextInput
        value={String(form[key])}
        onChangeText={(v) => setField(key, v as FormState[typeof key])}
        placeholder={placeholder}
        placeholderTextColor={textMuted}
        style={[
          styles.input,
          {
            backgroundColor: inputBg,
            borderColor: borderCol,
            color: textPrimary,
          },
          Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
        ]}
      />
    </View>
  );

  const renderMetricCell = (label: string, value: string, highlight?: 'good' | 'warn' | 'bad') => {
    const valColor =
      highlight === 'good'
        ? posText
        : highlight === 'warn'
        ? warnText
        : highlight === 'bad'
        ? dangerText
        : textPrimary;
    return (
      <View
        style={[
          styles.metricCell,
          { backgroundColor: inputBg, borderColor: subtleBorder },
        ]}
      >
        <Text style={[styles.metricLabel, { color: textMuted }]} numberOfLines={1}>
          {label}
        </Text>
        <Text style={[styles.metricValue, { color: valColor }]} numberOfLines={1}>
          {value}
        </Text>
      </View>
    );
  };

  if (!visible) return null;

  const { valuation, profitability, leverage, cashQuality } = analysisResult;
  const canAskJarvis = analysisResult.availableMetricCount >= 1 || analysisResult.signals.length > 0;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.card,
            {
              backgroundColor: surfaceBg,
              borderColor: borderCol,
            },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: subtleBorder }]}>
            <View style={styles.headerTitleRow}>
              <BarChart3 size={18} color={textPrimary} />
              <Text style={[styles.headerTitle, { color: textPrimary }]}>
                Phân tích Báo cáo Tài chính
              </Text>
              <View style={[styles.zeroTokenBadge, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
                <Text style={[styles.zeroTokenText, { color: textSecondary }]}>0-token</Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              style={[styles.closeBtn, Platform.OS === 'web' && ({ cursor: 'pointer' } as any)]}
              hitSlop={8}
            >
              <X size={18} color={textSecondary} />
            </Pressable>
          </View>

          {/* Mode Switch Bar (2 Tabs) */}
          <View style={[styles.tabBar, { borderBottomColor: subtleBorder }]}>
            <Pressable
              onPress={() => setMode('form')}
              style={[
                styles.tabItem,
                mode === 'form' && { backgroundColor: activePillBg },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <FileSpreadsheet size={13} color={mode === 'form' ? activePillText : textSecondary} />
              <Text
                style={[
                  styles.tabText,
                  {
                    color: mode === 'form' ? activePillText : textSecondary,
                    fontWeight: mode === 'form' ? '600' : '500',
                  },
                ]}
              >
                Nhập chỉ tiêu BCTC
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setMode('paste')}
              style={[
                styles.tabItem,
                mode === 'paste' && { backgroundColor: activePillBg },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <ClipboardPaste size={13} color={mode === 'paste' ? activePillText : textSecondary} />
              <Text
                style={[
                  styles.tabText,
                  {
                    color: mode === 'paste' ? activePillText : textSecondary,
                    fontWeight: mode === 'paste' ? '600' : '500',
                  },
                ]}
              >
                Dán văn bản BCTC
              </Text>
            </Pressable>
          </View>

          {/* Scrollable Body */}
          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
          >
            {mode === 'paste' ? (
              <View style={styles.pasteSection}>
                <Text style={[styles.sectionDesc, { color: textSecondary }]}>
                  Dán nhanh đoạn tóm tắt KQKD, CĐKT, LCTT từ báo cáo tài chính, CafeF hoặc PDF. Động cơ sẽ tự trích xuất chỉ tiêu cục bộ trong &lt; 5ms.
                </Text>
                <TextInput
                  value={pasteText}
                  onChangeText={setPasteText}
                  multiline
                  numberOfLines={7}
                  textAlignVertical="top"
                  placeholder="VD: Phân tích BCTC FPT FY2025: Doanh thu 62.800 tỷ, lợi nhuận gộp 24.100 tỷ, LNST 9.400 tỷ, tổng tài sản 72.000 tỷ, nợ phải trả 36.000 tỷ, VCSH 36.000 tỷ, CFO 11.200 tỷ, vốn hóa 195.000 tỷ..."
                  placeholderTextColor={textMuted}
                  style={[
                    styles.pasteInput,
                    {
                      backgroundColor: inputBg,
                      borderColor: borderCol,
                      color: textPrimary,
                    },
                    Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
                  ]}
                />
                {pasteNotice && (
                  <Text style={[styles.noticeText, { color: textSecondary }]}>{pasteNotice}</Text>
                )}
                <View style={styles.pasteActions}>
                  <Pressable
                    onPress={handleExtractPaste}
                    style={[
                      styles.extractBtn,
                      { backgroundColor: activePillBg },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Text style={[styles.extractBtnText, { color: activePillText }]}>
                      Trích xuất chỉ số
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View>
                {/* Presets + Sector + Unit */}
                <View style={styles.presetRow}>
                  <Pressable
                    onPress={() => loadPreset('QUALITY_COMPOUNDER')}
                    style={[
                      styles.presetBtn,
                      { backgroundColor: subSurfaceBg, borderColor: borderCol },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Text style={[styles.presetBtnText, { color: textPrimary }]}>
                      Mẫu Tăng trưởng bền vững
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => loadPreset('LEVERAGE_RISK_CASE')}
                    style={[
                      styles.presetBtn,
                      { backgroundColor: subSurfaceBg, borderColor: borderCol },
                      Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                    ]}
                  >
                    <Text style={[styles.presetBtnText, { color: textPrimary }]}>
                      Mẫu Rủi ro đòn bẩy
                    </Text>
                  </Pressable>
                </View>

                {pasteNotice && (
                  <View style={[styles.inlineNotice, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
                    <Text style={[styles.noticeText, { color: textSecondary }]}>{pasteNotice}</Text>
                  </View>
                )}

                {/* Sector selector */}
                <Text style={[styles.groupLabel, { color: textMuted }]}>NGÀNH & ĐƠN VỊ</Text>
                <View style={styles.pillRow}>
                  {SECTOR_OPTIONS.map((opt) => {
                    const active = form.sector === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() => setField('sector', opt.id)}
                        style={[
                          styles.pillBtn,
                          {
                            backgroundColor: active ? activePillBg : subSurfaceBg,
                            borderColor: active ? activePillBg : borderCol,
                          },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Text
                          style={[
                            styles.pillText,
                            { color: active ? activePillText : textSecondary, fontWeight: active ? '600' : '500' },
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={[styles.pillRow, { marginTop: 6, marginBottom: 10 }]}>
                  {UNIT_OPTIONS.map((opt) => {
                    const active = form.unit === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() => setField('unit', opt.id)}
                        style={[
                          styles.pillBtn,
                          {
                            backgroundColor: active ? activePillBg : subSurfaceBg,
                            borderColor: active ? activePillBg : borderCol,
                          },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Text
                          style={[
                            styles.pillText,
                            { color: active ? activePillText : textSecondary, fontWeight: active ? '600' : '500' },
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.row}>
                  {renderInput('Mã CP', 'ticker', 'VD: FPT', true)}
                  {renderInput('Tên doanh nghiệp', 'companyName', 'VD: FPT Corp', true)}
                  {renderInput('Kỳ báo cáo', 'period', 'FY2025', true)}
                </View>

                {/* Group 1: KQKD */}
                <Text style={[styles.groupLabel, { color: textMuted }]}>
                  1. KẾT QUẢ KINH DOANH ({UNIT_LABELS[form.unit]})
                </Text>
                <View style={styles.row}>
                  {renderInput('Doanh thu thuần', 'revenue', '10000', true)}
                  {renderInput('Giá vốn (COGS)', 'cogs', '6000', true)}
                  {renderInput('Lợi nhuận gộp', 'grossProfit', 'Tự tính', true)}
                </View>
                <View style={styles.row}>
                  {renderInput('LN hoạt động (EBIT)', 'operatingProfit', '2200', true)}
                  {renderInput('Chi phí lãi vay', 'interestExpense', '200', true)}
                  {renderInput('LN sau thuế (LNST)', 'netIncome', '1600', true)}
                </View>

                {/* Group 2: CĐKT */}
                <Text style={[styles.groupLabel, { color: textMuted }]}>
                  2. BẢNG CÂN ĐỐI KẾ TOÁN ({UNIT_LABELS[form.unit]})
                </Text>
                <View style={styles.row}>
                  {renderInput('Tổng tài sản', 'totalAssets', '20000', true)}
                  {renderInput('Tài sản ngắn hạn', 'currentAssets', '8000', true)}
                  {renderInput('Hàng tồn kho', 'inventory', '2000', true)}
                </View>
                <View style={styles.row}>
                  {renderInput('Tổng nợ phải trả', 'totalLiabilities', '10000', true)}
                  {renderInput('Nợ ngắn hạn', 'currentLiabilities', '4000', true)}
                  {renderInput('Vốn chủ sở hữu', 'equity', '10000', true)}
                </View>
                <View style={styles.row}>
                  {renderInput('Tiền & TĐT', 'cashAndEquivalents', '3000')}
                  {renderInput('Tổng nợ vay chịu lãi', 'totalDebt', '5000')}
                </View>

                {/* Group 3: Dòng tiền */}
                <Text style={[styles.groupLabel, { color: textMuted }]}>
                  3. LƯU CHUYỂN TIỀN TỆ ({UNIT_LABELS[form.unit]})
                </Text>
                <View style={styles.row}>
                  {renderInput('Dòng tiền HĐKD (CFO)', 'operatingCashFlow', '1900')}
                  {renderInput('Chi mua TSCĐ (CapEx)', 'capex', '500')}
                </View>

                {/* Group 4: Thị trường & CP */}
                <Text style={[styles.groupLabel, { color: textMuted }]}>
                  4. THỊ TRƯỜNG & CỔ PHIẾU (TÙY CHỌN)
                </Text>
                <View style={styles.row}>
                  {renderInput(`Vốn hóa (${UNIT_LABELS[form.unit]})`, 'marketCap', '24000', true)}
                  {renderInput('Thị giá CP', 'sharePrice', '130000', true)}
                  {renderInput('Số CP (triệu)', 'sharesOutstanding', '1000', true)}
                </View>
                <View style={styles.row}>
                  {renderInput('EPS', 'eps', '5200')}
                  {renderInput('BVPS', 'bvps', '24500')}
                </View>
              </View>
            )}

            {/* ==================== KHỐI KẾT QUẢ TỨC THÌ (0-TOKEN AI) ==================== */}
            <View style={[styles.resultBox, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
              {/* Health Score Bar */}
              <View style={styles.scoreHeader}>
                <View>
                  <Text style={[styles.resultLabel, { color: textMuted }]}>
                    ĐIỂM SỨC KHỎE TÀI CHÍNH • {SECTOR_LABELS[analysisResult.sector].toUpperCase()}
                  </Text>
                  <View style={styles.scoreHeroRow}>
                    <Text style={[styles.scoreHero, { color: textPrimary }]}>
                      {analysisResult.healthScore !== null ? `${analysisResult.healthScore}/100` : 'N/A'}
                    </Text>
                    <View
                      style={[
                        styles.ratingPill,
                        { backgroundColor: inputBg, borderColor: borderCol },
                      ]}
                    >
                      <Text style={[styles.ratingPillText, { color: scoreBarColor }]}>
                        {analysisResult.rating}
                      </Text>
                    </View>
                  </View>
                </View>
                <Text style={[styles.coverageText, { color: textSecondary }]}>
                  Phủ dữ liệu: {analysisResult.coveragePct}% ({analysisResult.availableMetricCount}/{analysisResult.totalTrackedMetrics})
                </Text>
              </View>

              <View style={[styles.progressTrack, { backgroundColor: inputBg }]}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${analysisResult.healthScore ?? 0}%` as any,
                      backgroundColor: scoreBarColor,
                    },
                  ]}
                />
              </View>

              {/* 4-Pillar Ratio Grid */}
              <View style={styles.metricsGrid}>
                {renderMetricCell(
                  'P/E',
                  valuation.pe !== null ? fmtRatio(valuation.pe, 'x') : valuation.notes.includes('NEGATIVE_EARNINGS') ? 'N/A (Lỗ)' : '—',
                  valuation.notes.includes('NEGATIVE_EARNINGS') ? 'bad' : undefined
                )}
                {renderMetricCell(
                  'P/B',
                  valuation.pb !== null ? fmtRatio(valuation.pb, 'x') : valuation.notes.includes('NEGATIVE_EQUITY') ? 'N/A (Âm)' : '—',
                  valuation.notes.includes('NEGATIVE_EQUITY') ? 'bad' : undefined
                )}
                {renderMetricCell(
                  'ROE',
                  fmtRatio(profitability.roePct, '%', 1),
                  profitability.roePct !== null
                    ? profitability.roePct >= 15
                      ? 'good'
                      : profitability.roePct < 0
                      ? 'bad'
                      : undefined
                    : undefined
                )}
                {renderMetricCell('ROA', fmtRatio(profitability.roaPct, '%', 1))}
                {renderMetricCell('Biên gộp', fmtRatio(profitability.grossMarginPct, '%', 1))}
                {renderMetricCell('Biên EBIT', fmtRatio(profitability.operatingMarginPct, '%', 1))}
                {renderMetricCell('Biên ròng', fmtRatio(profitability.netMarginPct, '%', 1))}
                {renderMetricCell(
                  'Nợ / VCSH',
                  fmtRatio(leverage.debtToEquity, 'x'),
                  analysisResult.sector !== 'banking' && leverage.debtToEquity !== null
                    ? leverage.debtToEquity > 2.5
                      ? 'bad'
                      : leverage.debtToEquity > 1.5
                      ? 'warn'
                      : 'good'
                    : undefined
                )}
                {renderMetricCell('Nợ / Tổng TS', fmtRatio(leverage.debtToAssetsPct, '%', 1))}
                {renderMetricCell(
                  'Current Ratio',
                  fmtRatio(leverage.currentRatio, 'x'),
                  leverage.currentRatio !== null
                    ? leverage.currentRatio < 1.0
                      ? 'bad'
                      : leverage.currentRatio >= 1.5
                      ? 'good'
                      : undefined
                    : undefined
                )}
                {renderMetricCell('Quick Ratio', fmtRatio(leverage.quickRatio, 'x'))}
                {renderMetricCell(
                  'CFO / LNST',
                  fmtRatio(cashQuality.cfoToNetIncome, 'x'),
                  cashQuality.cfoToNetIncome !== null
                    ? cashQuality.cfoToNetIncome >= 0.9
                      ? 'good'
                      : cashQuality.cfoToNetIncome < 0.6
                      ? 'warn'
                      : undefined
                    : undefined
                )}
              </View>

              {cashQuality.freeCashFlow !== null && (
                <Text style={[styles.fcfLine, { color: textSecondary }]}>
                  Free Cash Flow (FCF):{' '}
                  <Text style={[styles.monoBold, { color: cashQuality.freeCashFlow >= 0 ? posText : dangerText }]}>
                    {formatStatementAmount(cashQuality.freeCashFlow, analysisResult.unit)}
                  </Text>
                </Text>
              )}

              {/* DuPont 3-Factor Card */}
              {profitability.dupont && (
                <View style={[styles.dupontBox, { backgroundColor: inputBg, borderColor: subtleBorder }]}>
                  <Text style={[styles.dupontTitle, { color: textSecondary }]}>
                    PHÂN RÃ DUPONT 3 NHÂN TỐ • ĐỘNG LỰC: {DUPONT_DRIVER_LABELS[profitability.dupont.primaryDriver].toUpperCase()}
                  </Text>
                  <Text style={[styles.dupontFormula, { color: textPrimary }]}>
                    ROE {profitability.dupont.reconstructedRoePct.toFixed(2)}% = Biên ròng{' '}
                    {(profitability.dupont.netMargin * 100).toFixed(2)}% × Vòng quay TS{' '}
                    {profitability.dupont.assetTurnover.toFixed(2)}x × Đòn bẩy{' '}
                    {profitability.dupont.equityMultiplier.toFixed(2)}x
                  </Text>
                  <Text style={[styles.dupontSummary, { color: textSecondary }]}>
                    {profitability.dupont.summary}
                  </Text>
                </View>
              )}

              {/* Signals List */}
              {analysisResult.signals.length > 0 && (
                <View style={styles.signalsWrap}>
                  {analysisResult.signals.map((sig) => {
                    const bg =
                      sig.severity === 'danger' ? dangerBg : sig.severity === 'warning' ? warnBg : posBg;
                    const fg =
                      sig.severity === 'danger' ? dangerText : sig.severity === 'warning' ? warnText : posText;
                    return (
                      <View key={`${sig.code}-${sig.severity}`} style={[styles.signalCard, { backgroundColor: bg }]}>
                        <View style={styles.signalHeader}>
                          {sig.severity === 'danger' ? (
                            <ShieldAlert size={13} color={fg} />
                          ) : sig.severity === 'warning' ? (
                            <AlertTriangle size={13} color={fg} />
                          ) : (
                            <CheckCircle2 size={13} color={fg} />
                          )}
                          <Text style={[styles.signalTitle, { color: fg }]}>{sig.title}</Text>
                        </View>
                        <Text style={[styles.signalDetail, { color: textPrimary }]}>{sig.detail}</Text>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </ScrollView>

          {/* Footer: 2 Action Buttons */}
          <View style={[styles.footer, { borderTopColor: subtleBorder }]}>
            <Pressable
              onPress={handleClear}
              style={[
                styles.clearBtn,
                { backgroundColor: subSurfaceBg, borderColor: borderCol },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <RotateCcw size={14} color={textSecondary} />
              <Text style={[styles.clearBtnText, { color: textSecondary }]}>Xóa số liệu</Text>
            </Pressable>

            <Pressable
              onPress={handleAskJarvis}
              disabled={!canAskJarvis}
              style={[
                styles.jarvisBtn,
                {
                  backgroundColor: canAskJarvis ? activePillBg : subSurfaceBg,
                  opacity: canAskJarvis ? 1 : 0.5,
                },
                Platform.OS === 'web' && ({ cursor: canAskJarvis ? 'pointer' : 'not-allowed' } as any),
              ]}
            >
              <Sparkles size={14} color={canAskJarvis ? activePillText : textMuted} />
              <Text style={[styles.jarvisBtnText, { color: canAskJarvis ? activePillText : textMuted }]}>
                Hỏi J.A.R.V.I.S. thẩm định sâu ↗
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.56)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 720,
    maxHeight: '90%',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.35,
    shadowRadius: 30,
    elevation: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  zeroTokenBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  zeroTokenText: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: MONO_FONT,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBar: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  tabItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  tabText: {
    fontSize: 13,
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    padding: 18,
    gap: 10,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  presetBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  presetBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  inlineNotice: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 8,
  },
  groupLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginTop: 6,
    marginBottom: 6,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  pillBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 12,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  fieldWrap: {
    minWidth: 0,
  },
  fieldHalf: {
    flex: 1,
  },
  fieldThird: {
    flex: 1,
  },
  fieldLabel: {
    fontSize: 11.5,
    fontWeight: '500',
    marginBottom: 4,
  },
  input: {
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
    fontFamily: MONO_FONT,
  },
  pasteSection: {
    gap: 10,
  },
  sectionDesc: {
    fontSize: 13,
    lineHeight: 19,
  },
  pasteInput: {
    minHeight: 140,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    fontSize: 13,
    lineHeight: 19,
  },
  noticeText: {
    fontSize: 12,
    lineHeight: 17,
  },
  pasteActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  extractBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
  },
  extractBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  resultBox: {
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  scoreHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  resultLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  scoreHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  scoreHero: {
    fontSize: 22,
    fontWeight: '700',
    fontFamily: MONO_FONT,
  },
  ratingPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 7,
    borderWidth: 1,
  },
  ratingPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  coverageText: {
    fontSize: 11.5,
    fontFamily: MONO_FONT,
  },
  progressTrack: {
    height: 6,
    borderRadius: 99,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 99,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  metricCell: {
    width: '23.5%' as any,
    minWidth: 120,
    flexGrow: 1,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '500',
    marginBottom: 2,
  },
  metricValue: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: MONO_FONT,
  },
  fcfLine: {
    fontSize: 12.5,
  },
  monoBold: {
    fontFamily: MONO_FONT,
    fontWeight: '700',
  },
  dupontBox: {
    borderRadius: 9,
    borderWidth: 1,
    padding: 10,
    gap: 4,
  },
  dupontTitle: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  dupontFormula: {
    fontSize: 12.5,
    fontWeight: '600',
    fontFamily: MONO_FONT,
  },
  dupontSummary: {
    fontSize: 12,
    lineHeight: 17,
  },
  signalsWrap: {
    gap: 6,
  },
  signalCard: {
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 3,
  },
  signalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  signalTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  signalDetail: {
    fontSize: 12,
    lineHeight: 17,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
    gap: 10,
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
  },
  clearBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  jarvisBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
  },
  jarvisBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
