// components/QuantCalculatorModal.tsx — Tomorrow v4.18 0-Token Quant Calculator Modal
// Ember Monochrome Dark/Light Parity (DESIGN.md), maxWidth: 660, 6 tabs, real-time < 1ms calculation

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
  ActivityIndicator,
} from 'react-native';
import { X, Calculator, Copy, Check, ArrowLeftRight, Sparkles, RefreshCw } from 'lucide-react-native';
import { ThemeColors, ThemeMode } from '../constants/theme';
import { copyToClipboard } from './RichMarkdownView';
import { fetchHubEndpoint } from '../services/edgeProxyService';
import { MarketApiResponse, formatVietnamTime } from '../services/marketTickerService';
import {
  LoanMethod,
  parseVietnameseMoney,
  formatCurrency,
  formatPercent,
  calculateCompoundInterest,
  calculateDca,
  calculateNpv,
  calculateIrr,
  calculateDcf,
  calculateLoan,
  convertCurrencyAmount,
} from '../services/quantCalculatorService';

export interface QuantCalculatorModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ThemeColors;
  themeMode: ThemeMode;
  onAnalyzeQuantResult?: (promptText: string) => void;
}

type QuantTabId = 'compound' | 'dca' | 'loan' | 'npv_irr' | 'dcf' | 'currency';

const TABS: Array<{ id: QuantTabId; label: string }> = [
  { id: 'compound', label: 'Lãi kép' },
  { id: 'dca', label: 'DCA' },
  { id: 'loan', label: 'Lãi vay' },
  { id: 'npv_irr', label: 'NPV & IRR' },
  { id: 'dcf', label: 'DCF' },
  { id: 'currency', label: 'Tiền tệ' },
];

const FX_CURRENCIES = ['USD', 'VND', 'EUR', 'JPY', 'GBP', 'KRW', 'CNY', 'SGD', 'AUD', 'THB'];

function parseNumOrMoney(raw: string, fallback: number = 0): number {
  const m = parseVietnameseMoney(raw);
  if (m !== null && Number.isFinite(m)) return m;
  const n = Number((raw || '').replace(',', '.').trim());
  return Number.isFinite(n) ? n : fallback;
}

function parseCashFlowList(raw: string): number[] {
  return (raw || '')
    .split(/[,;\n]+/)
    .map((s) => parseVietnameseMoney(s.trim()))
    .filter((v): v is number => v !== null && Number.isFinite(v));
}

export const QuantCalculatorModal: React.FC<QuantCalculatorModalProps> = ({
  visible,
  onClose,
  theme,
  themeMode,
  onAnalyzeQuantResult,
}) => {
  const isDark = themeMode === 'dark';
  const [activeTab, setActiveTab] = useState<QuantTabId>('compound');
  const [copied, setCopied] = useState(false);

  // 1. Compound Interest State
  const [compPrincipal, setCompPrincipal] = useState('100tr');
  const [compRate, setCompRate] = useState('8');
  const [compYears, setCompYears] = useState('10');
  const [compFreq, setCompFreq] = useState<'12' | '4' | '1'>('12');
  const [compInflation, setCompInflation] = useState('3');

  // 2. DCA State
  const [dcaInitial, setDcaInitial] = useState('20tr');
  const [dcaContrib, setDcaContrib] = useState('2tr');
  const [dcaFreq, setDcaFreq] = useState<'12' | '4' | '1'>('12');
  const [dcaRate, setDcaRate] = useState('10');
  const [dcaYears, setDcaYears] = useState('5');
  const [dcaAtBeginning, setDcaAtBeginning] = useState(false);

  // 3. Loan State
  const [loanPrincipal, setLoanPrincipal] = useState('500tr');
  const [loanRate, setLoanRate] = useState('9');
  const [loanMonths, setLoanMonths] = useState('60');
  const [loanMethod, setLoanMethod] = useState<LoanMethod>('declining_principal');

  // 4. NPV & IRR State
  const [npvDiscount, setNpvDiscount] = useState('10');
  const [npvCashFlows, setNpvCashFlows] = useState('-500tr, 150tr, 200tr, 250tr');

  // 5. DCF State
  const [dcfBaseFcf, setDcfBaseFcf] = useState('100 tỷ');
  const [dcfGrowth, setDcfGrowth] = useState('12');
  const [dcfYears, setDcfYears] = useState('5');
  const [dcfWacc, setDcfWacc] = useState('10');
  const [dcfTerminal, setDcfTerminal] = useState('3');
  const [dcfNetDebt, setDcfNetDebt] = useState('0');
  const [dcfShares, setDcfShares] = useState('');

  // 6. Currency State
  const [fxAmount, setFxAmount] = useState('250');
  const [fxFrom, setFxFrom] = useState('USD');
  const [fxTo, setFxTo] = useState('VND');
  const [fxRates, setFxRates] = useState<Record<string, number> | null>(null);
  const [fxFetchedAt, setFxFetchedAt] = useState<string>('');
  const [fxLoading, setFxLoading] = useState(false);
  const [fxError, setFxError] = useState<string>('');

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

  const loadLiveFxRates = useCallback(async () => {
    setFxLoading(true);
    setFxError('');
    try {
      const targets = FX_CURRENCIES.filter((c) => c !== 'USD').join(',');
      const res = await fetchHubEndpoint<MarketApiResponse>(
        `/api/market?category=fx&base=USD&targets=${targets}`,
        { method: 'GET', timeoutMs: 5500, ttlMs: 60_000 }
      );
      if (res.ok && res.data?.ok && res.data.fxRatesFromUsd) {
        setFxRates(res.data.fxRatesFromUsd);
        setFxFetchedAt(formatVietnamTime(res.data.fetchedAt));
      } else {
        setFxError('Không thể kéo tỷ giá thực lúc này. Hãy thử làm mới.');
      }
    } catch {
      setFxError('Mất kết nối nguồn tỷ giá thực (open.er-api.com).');
    } finally {
      setFxLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible && activeTab === 'currency' && !fxRates && !fxLoading) {
      loadLiveFxRates();
    }
  }, [visible, activeTab, fxRates, fxLoading, loadLiveFxRates]);

  // Real-time 0-token calculations (< 1ms)
  const compoundRes = useMemo(
    () =>
      calculateCompoundInterest({
        principal: parseNumOrMoney(compPrincipal, 0),
        annualRatePct: parseNumOrMoney(compRate, 0),
        years: parseNumOrMoney(compYears, 0),
        compoundingPerYear: Number(compFreq),
        inflationRatePct: parseNumOrMoney(compInflation, 0),
        currency: 'VND',
      }),
    [compPrincipal, compRate, compYears, compFreq, compInflation]
  );

  const dcaRes = useMemo(
    () =>
      calculateDca({
        initialPrincipal: parseNumOrMoney(dcaInitial, 0),
        periodicContribution: parseNumOrMoney(dcaContrib, 0),
        contributionsPerYear: Number(dcaFreq),
        annualRatePct: parseNumOrMoney(dcaRate, 0),
        years: parseNumOrMoney(dcaYears, 0),
        contributeAtBeginning: dcaAtBeginning,
        currency: 'VND',
      }),
    [dcaInitial, dcaContrib, dcaFreq, dcaRate, dcaYears, dcaAtBeginning]
  );

  const loanRes = useMemo(
    () =>
      calculateLoan({
        principal: parseNumOrMoney(loanPrincipal, 0),
        annualRatePct: parseNumOrMoney(loanRate, 0),
        termMonths: parseNumOrMoney(loanMonths, 0),
        method: loanMethod,
        currency: 'VND',
      }),
    [loanPrincipal, loanRate, loanMonths, loanMethod]
  );

  const parsedCfs = useMemo(() => parseCashFlowList(npvCashFlows), [npvCashFlows]);
  const npvRes = useMemo(
    () =>
      calculateNpv({
        discountRatePct: parseNumOrMoney(npvDiscount, 0),
        cashFlows: parsedCfs,
        currency: 'VND',
      }),
    [npvDiscount, parsedCfs]
  );
  const irrRes = useMemo(() => calculateIrr({ cashFlows: parsedCfs }), [parsedCfs]);

  const dcfRes = useMemo(() => {
    const sharesVal = parseNumOrMoney(dcfShares, 0);
    return calculateDcf({
      baseFcf: parseNumOrMoney(dcfBaseFcf, 0),
      growthRatePct: parseNumOrMoney(dcfGrowth, 10),
      projectionYears: parseNumOrMoney(dcfYears, 5),
      waccPct: parseNumOrMoney(dcfWacc, 10),
      terminalGrowthPct: parseNumOrMoney(dcfTerminal, 3),
      netDebt: parseNumOrMoney(dcfNetDebt, 0),
      sharesOutstanding: sharesVal > 0 ? sharesVal : undefined,
      currency: 'VND',
    });
  }, [dcfBaseFcf, dcfGrowth, dcfYears, dcfWacc, dcfTerminal, dcfNetDebt, dcfShares]);

  const fxRes = useMemo(() => {
    if (!fxRates) return null;
    return convertCurrencyAmount({
      amount: parseNumOrMoney(fxAmount, 0),
      fromCurrency: fxFrom,
      toCurrency: fxTo,
      ratesToUsd: fxRates,
      rateSource: 'open.er-api.com',
      fetchedAt: fxFetchedAt || undefined,
    });
  }, [fxAmount, fxFrom, fxTo, fxRates, fxFetchedAt]);

  // Build clean summary text for Copy & J.A.R.V.I.S. Handoff
  const buildCurrentSummary = useCallback((): { copyText: string; jarvisPrompt: string } => {
    if (activeTab === 'compound') {
      const lines = compoundRes.summaryLines.join('\n');
      return {
        copyText: `${compoundRes.headline}\n${lines}`,
        jarvisPrompt: `Phân tích rủi ro, độ nhạy lạm phát và đối chiếu với mục tiêu tài chính của tôi cho bài toán Lãi kép đã tính bằng Quant Engine:\n${lines}`,
      };
    }
    if (activeTab === 'dca') {
      const lines = dcaRes.summaryLines.join('\n');
      return {
        copyText: `${dcaRes.headline}\n${lines}`,
        jarvisPrompt: `Phân tích chiến lược DCA và đánh giá rủi ro/độ nhạy cho kết quả đã tính bằng Quant Engine:\n${lines}`,
      };
    }
    if (activeTab === 'loan') {
      const lines = loanRes.summaryLines.join('\n');
      return {
        copyText: `${loanRes.headline}\n${lines}`,
        jarvisPrompt: `Đánh giá áp lực dòng tiền và so sánh tối ưu phương án vay cho kết quả đã tính bằng Quant Engine:\n${lines}`,
      };
    }
    if (activeTab === 'npv_irr') {
      const lines = [...npvRes.summaryLines, ...irrRes.summaryLines].join('\n');
      return {
        copyText: `${npvRes.headline}\n${lines}`,
        jarvisPrompt: `Phân tích quyết định đầu tư NPV & IRR (rủi ro dòng tiền, chi phí cơ hội) cho kết quả đã tính bằng Quant Engine:\n${lines}`,
      };
    }
    if (activeTab === 'dcf') {
      const lines = dcfRes.summaryLines.join('\n');
      return {
        copyText: `${dcfRes.headline}\n${lines}`,
        jarvisPrompt: `Phân tích định giá DCF và độ nhạy WACC / Terminal Growth cho kết quả đã tính bằng Quant Engine:\n${lines}`,
      };
    }
    const lines = fxRes ? fxRes.summaryLines.join('\n') : `Quy đổi ${fxAmount} ${fxFrom} sang ${fxTo}`;
    return {
      copyText: fxRes ? `${fxRes.headline}\n${lines}` : lines,
      jarvisPrompt: `Phân tích nhanh kết quả quy đổi tiền tệ từ Quant Engine (tỷ giá thực):\n${lines}`,
    };
  }, [activeTab, compoundRes, dcaRes, loanRes, npvRes, irrRes, dcfRes, fxRes, fxAmount, fxFrom, fxTo]);

  const handleCopy = async () => {
    const { copyText } = buildCurrentSummary();
    const ok = await copyToClipboard(copyText);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleHandoffToJarvis = () => {
    const { jarvisPrompt } = buildCurrentSummary();
    onClose();
    if (onAnalyzeQuantResult) {
      onAnalyzeQuantResult(jarvisPrompt);
    }
  };

  // Ember Monochrome palette tokens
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
  const warnBg = isDark ? 'rgba(245, 158, 11, 0.12)' : 'rgba(217, 119, 6, 0.08)';
  const warnText = isDark ? '#FBBF24' : '#B45309';

  const renderField = (
    label: string,
    value: string,
    onChangeText: (v: string) => void,
    placeholder?: string,
    half?: boolean
  ) => (
    <View style={[styles.fieldWrap, half && styles.fieldHalf]}>
      <Text style={[styles.fieldLabel, { color: textSecondary }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={textMuted}
        style={[
          styles.input,
          {
            backgroundColor: inputBg,
            borderColor: borderCol,
            color: textPrimary,
          },
        ]}
      />
    </View>
  );

  const renderPills = <T extends string>(
    label: string,
    options: Array<{ id: T; label: string }>,
    selected: T,
    onSelect: (id: T) => void
  ) => (
    <View style={styles.fieldWrap}>
      <Text style={[styles.fieldLabel, { color: textSecondary }]}>{label}</Text>
      <View style={styles.pillRow}>
        {options.map((opt) => {
          const active = opt.id === selected;
          return (
            <Pressable
              key={opt.id}
              onPress={() => onSelect(opt.id)}
              style={[
                styles.pillBtn,
                {
                  backgroundColor: active ? activePillBg : subSurfaceBg,
                  borderColor: active ? activePillBg : borderCol,
                },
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
    </View>
  );

  if (!visible) return null;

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
              <Calculator size={18} color={textPrimary} />
              <Text style={[styles.headerTitle, { color: textPrimary }]}>
                Máy tính Tài chính Định lượng
              </Text>
              <View style={[styles.zeroTokenBadge, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
                <Text style={[styles.zeroTokenText, { color: textSecondary }]}>0-token</Text>
              </View>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
              <X size={18} color={textSecondary} />
            </Pressable>
          </View>

          {/* 6-Tab Slim Bar */}
          <View style={[styles.tabBar, { borderBottomColor: subtleBorder }]}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabBarInner}>
              {TABS.map((t) => {
                const active = activeTab === t.id;
                return (
                  <Pressable
                    key={t.id}
                    onPress={() => setActiveTab(t.id)}
                    style={[
                      styles.tabItem,
                      active && {
                        backgroundColor: activePillBg,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tabText,
                        {
                          color: active ? activePillText : textSecondary,
                          fontWeight: active ? '600' : '500',
                        },
                      ]}
                    >
                      {t.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Body */}
          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* TAB 1: LÃI KÉP */}
            {activeTab === 'compound' && (
              <View>
                <View style={styles.row}>
                  {renderField('Vốn gốc (VD: 100tr)', compPrincipal, setCompPrincipal, '100tr', true)}
                  {renderField('Lãi suất (%/năm)', compRate, setCompRate, '8', true)}
                </View>
                <View style={styles.row}>
                  {renderField('Số năm', compYears, setCompYears, '10', true)}
                  {renderField('Lạm phát (%/năm)', compInflation, setCompInflation, '3', true)}
                </View>
                {renderPills(
                  'Kỳ ghép lãi',
                  [
                    { id: '12', label: 'Hàng tháng' },
                    { id: '4', label: 'Hàng quý' },
                    { id: '1', label: 'Hàng năm' },
                  ],
                  compFreq,
                  setCompFreq
                )}

                <View style={[styles.resultBox, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
                  {compoundRes.ok ? (
                    <>
                      <Text style={[styles.resultLabel, { color: textSecondary }]}>
                        GIÁ TRỊ TƯƠNG LAI (FV)
                      </Text>
                      <Text style={[styles.resultHero, { color: textPrimary }]}>
                        {formatCurrency(compoundRes.futureValue, compoundRes.currency)}
                      </Text>
                      <View style={styles.metaGrid}>
                        <Text style={[styles.metaItem, { color: textSecondary }]}>
                          Tổng lãi: <Text style={{ color: textPrimary, fontWeight: '600' }}>{formatCurrency(compoundRes.totalInterest, compoundRes.currency)}</Text>
                        </Text>
                        <Text style={[styles.metaItem, { color: textSecondary }]}>
                          EAR: <Text style={{ color: textPrimary, fontWeight: '600' }}>{formatPercent(compoundRes.effectiveAnnualRatePct)}</Text>
                        </Text>
                        {compoundRes.realFutureValue !== undefined && (
                          <Text style={[styles.metaItem, { color: textSecondary }]}>
                            Giá trị thực (sau lạm phát): <Text style={{ color: textPrimary, fontWeight: '600' }}>{formatCurrency(compoundRes.realFutureValue, compoundRes.currency)}</Text>
                          </Text>
                        )}
                      </View>
                      {compoundRes.yearlyBreakdown.length > 0 && (
                        <View style={[styles.miniTable, { borderTopColor: subtleBorder }]}>
                          <View style={styles.miniTableRow}>
                            <Text style={[styles.miniTh, { color: textMuted }]}>Năm</Text>
                            <Text style={[styles.miniTh, { color: textMuted, textAlign: 'right' }]}>Số dư</Text>
                            <Text style={[styles.miniTh, { color: textMuted, textAlign: 'right' }]}>Lãi tích lũy</Text>
                          </View>
                          {compoundRes.yearlyBreakdown.slice(0, 6).map((row) => (
                            <View key={row.year} style={styles.miniTableRow}>
                              <Text style={[styles.miniTd, { color: textSecondary }]}>Năm {row.year}</Text>
                              <Text style={[styles.miniTd, { color: textPrimary, textAlign: 'right' }]}>
                                {formatCurrency(row.balance, compoundRes.currency)}
                              </Text>
                              <Text style={[styles.miniTd, { color: textSecondary, textAlign: 'right' }]}>
                                {formatCurrency(row.totalInterest, compoundRes.currency)}
                              </Text>
                            </View>
                          ))}
                        </View>
                      )}
                    </>
                  ) : (
                    <Text style={[styles.errorText, { color: warnText }]}>{compoundRes.summaryLines[0]}</Text>
                  )}
                </View>
              </View>
            )}

            {/* TAB 2: DCA */}
            {activeTab === 'dca' && (
              <View>
                <View style={styles.row}>
                  {renderField('Vốn ban đầu', dcaInitial, setDcaInitial, '20tr', true)}
                  {renderField('Góp định kỳ', dcaContrib, setDcaContrib, '2tr', true)}
                </View>
                <View style={styles.row}>
                  {renderField('Lãi kỳ vọng (%/năm)', dcaRate, setDcaRate, '10', true)}
                  {renderField('Số năm', dcaYears, setDcaYears, '5', true)}
                </View>
                <View style={styles.row}>
                  <View style={styles.fieldHalf}>
                    {renderPills(
                      'Chu kỳ góp',
                      [
                        { id: '12', label: 'Tháng' },
                        { id: '4', label: 'Quý' },
                        { id: '1', label: 'Năm' },
                      ],
                      dcaFreq,
                      setDcaFreq
                    )}
                  </View>
                  <View style={styles.fieldHalf}>
                    {renderPills(
                      'Thời điểm góp',
                      [
                        { id: 'end', label: 'Cuối kỳ' },
                        { id: 'begin', label: 'Đầu kỳ' },
                      ],
                      dcaAtBeginning ? 'begin' : 'end',
                      (v) => setDcaAtBeginning(v === 'begin')
                    )}
                  </View>
                </View>

                <View style={[styles.resultBox, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
                  {dcaRes.ok ? (
                    <>
                      <Text style={[styles.resultLabel, { color: textSecondary }]}>
                        TỔNG TÀI SẢN CUỐI KỲ
                      </Text>
                      <Text style={[styles.resultHero, { color: textPrimary }]}>
                        {formatCurrency(dcaRes.finalValue, dcaRes.currency)}
                      </Text>
                      <View style={styles.metaGrid}>
                        <Text style={[styles.metaItem, { color: textSecondary }]}>
                          Tổng vốn góp: <Text style={{ color: textPrimary, fontWeight: '600' }}>{formatCurrency(dcaRes.totalContributed, dcaRes.currency)}</Text>
                        </Text>
                        <Text style={[styles.metaItem, { color: textSecondary }]}>
                          Lợi nhuận: <Text style={{ color: textPrimary, fontWeight: '600' }}>{formatCurrency(dcaRes.totalProfit, dcaRes.currency)} (+{formatPercent(dcaRes.profitPct)})</Text>
                        </Text>
                        <Text style={[styles.metaItem, { color: textSecondary }]}>
                          Tỷ trọng lãi kép: <Text style={{ color: textPrimary, fontWeight: '600' }}>{formatPercent(dcaRes.profitShareOfFinalPct)}</Text>
                        </Text>
                      </View>
                    </>
                  ) : (
                    <Text style={[styles.errorText, { color: warnText }]}>{dcaRes.summaryLines[0]}</Text>
                  )}
                </View>
              </View>
            )}

            {/* TAB 3: LÃI VAY */}
            {activeTab === 'loan' && (
              <View>
                <View style={styles.row}>
                  {renderField('Khoản vay', loanPrincipal, setLoanPrincipal, '500tr', true)}
                  {renderField('Lãi suất (%/năm)', loanRate, setLoanRate, '9', true)}
                </View>
                {renderField('Kỳ hạn (tháng)', loanMonths, setLoanMonths, '60')}
                {renderPills(
                  'Phương thức tính lãi',
                  [
                    { id: 'declining_principal', label: 'Dư nợ giảm dần' },
                    { id: 'annuity', label: 'Trả đều (EMI)' },
                    { id: 'flat', label: 'Lãi phẳng (Flat)' },
                  ],
                  loanMethod,
                  setLoanMethod
                )}

                <View style={[styles.resultBox, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
                  {loanRes.ok ? (
                    <>
                      <Text style={[styles.resultLabel, { color: textSecondary }]}>
                        {loanMethod === 'declining_principal' ? 'TRẢ THÁNG ĐẦU TIÊN' : 'TRẢ HÀNG THÁNG'}
                      </Text>
                      <Text style={[styles.resultHero, { color: textPrimary }]}>
                        {formatCurrency(loanRes.monthlyPayment, loanRes.currency)}
                      </Text>
                      <View style={styles.metaGrid}>
                        {loanMethod === 'declining_principal' && (
                          <Text style={[styles.metaItem, { color: textSecondary }]}>
                            Tháng cuối: <Text style={{ color: textPrimary, fontWeight: '600' }}>{formatCurrency(loanRes.lastMonthPayment, loanRes.currency)}</Text>
                          </Text>
                        )}
                        <Text style={[styles.metaItem, { color: textSecondary }]}>
                          Tổng tiền lãi: <Text style={{ color: textPrimary, fontWeight: '600' }}>{formatCurrency(loanRes.totalInterest, loanRes.currency)}</Text>
                        </Text>
                        <Text style={[styles.metaItem, { color: textSecondary }]}>
                          Tổng phải trả: <Text style={{ color: textPrimary, fontWeight: '600' }}>{formatCurrency(loanRes.totalPayment, loanRes.currency)}</Text>
                        </Text>
                      </View>
                      {loanMethod === 'flat' && (
                        <View style={[styles.warnBox, { backgroundColor: warnBg }]}>
                          <Text style={[styles.warnText, { color: warnText }]}>
                            ⚠ Lãi suất thực tế quy đổi (EAR): {formatPercent(loanRes.effectiveAnnualRatePct)}/năm (so với danh nghĩa {formatPercent(loanRes.annualRatePct)}/năm)
                          </Text>
                        </View>
                      )}
                      <View style={[styles.miniTable, { borderTopColor: subtleBorder }]}>
                        <View style={styles.miniTableRow}>
                          <Text style={[styles.miniTh, { color: textMuted }]}>Kỳ</Text>
                          <Text style={[styles.miniTh, { color: textMuted, textAlign: 'right' }]}>Gốc + Lãi</Text>
                          <Text style={[styles.miniTh, { color: textMuted, textAlign: 'right' }]}>Dư nợ còn lại</Text>
                        </View>
                        {loanRes.sampleSchedule.map((row) => (
                          <View key={row.month} style={styles.miniTableRow}>
                            <Text style={[styles.miniTd, { color: textSecondary }]}>T{row.month}</Text>
                            <Text style={[styles.miniTd, { color: textPrimary, textAlign: 'right' }]}>
                              {formatCurrency(row.totalPayment, loanRes.currency)}
                            </Text>
                            <Text style={[styles.miniTd, { color: textSecondary, textAlign: 'right' }]}>
                              {formatCurrency(row.remainingBalance, loanRes.currency)}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </>
                  ) : (
                    <Text style={[styles.errorText, { color: warnText }]}>{loanRes.summaryLines[0]}</Text>
                  )}
                </View>
              </View>
            )}

            {/* TAB 4: NPV & IRR */}
            {activeTab === 'npv_irr' && (
              <View>
                {renderField('Lãi suất chiết khấu (%/năm)', npvDiscount, setNpvDiscount, '10')}
                {renderField(
                  'Chuỗi dòng tiền (phân cách bằng dấu phẩy, hỗ trợ tr / tỷ)',
                  npvCashFlows,
                  setNpvCashFlows,
                  '-500tr, 150tr, 200tr, 250tr'
                )}

                <View style={[styles.resultBox, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
                  {npvRes.ok ? (
                    <>
                      <Text style={[styles.resultLabel, { color: textSecondary }]}>
                        NPV ({npvRes.verdict}) • IRR
                      </Text>
                      <Text style={[styles.resultHero, { color: textPrimary }]}>
                        {formatCurrency(npvRes.npv, npvRes.currency)}
                      </Text>
                      <View style={styles.metaGrid}>
                        <Text style={[styles.metaItem, { color: textSecondary }]}>
                          IRR:{' '}
                          <Text style={{ color: textPrimary, fontWeight: '600' }}>
                            {irrRes.ok && irrRes.irrPct !== null ? formatPercent(irrRes.irrPct, 3) : 'Không đổi dấu / N/A'}
                          </Text>
                        </Text>
                        <Text style={[styles.metaItem, { color: textSecondary }]}>
                          PI:{' '}
                          <Text style={{ color: textPrimary, fontWeight: '600' }}>
                            {npvRes.profitabilityIndex !== null ? npvRes.profitabilityIndex.toFixed(2) : 'N/A'}
                          </Text>
                        </Text>
                        <Text style={[styles.metaItem, { color: textSecondary }]}>
                          Hoàn vốn thường:{' '}
                          <Text style={{ color: textPrimary, fontWeight: '600' }}>
                            {npvRes.simplePaybackYears !== null ? `${npvRes.simplePaybackYears} năm` : 'Chưa hoàn vốn'}
                          </Text>
                        </Text>
                        <Text style={[styles.metaItem, { color: textSecondary }]}>
                          Hoàn vốn chiết khấu:{' '}
                          <Text style={{ color: textPrimary, fontWeight: '600' }}>
                            {npvRes.discountedPaybackYears !== null ? `${npvRes.discountedPaybackYears} năm` : 'Chưa hoàn vốn'}
                          </Text>
                        </Text>
                      </View>
                    </>
                  ) : (
                    <Text style={[styles.errorText, { color: warnText }]}>{npvRes.summaryLines[0]}</Text>
                  )}
                </View>
              </View>
            )}

            {/* TAB 5: DCF */}
            {activeTab === 'dcf' && (
              <View>
                <View style={styles.row}>
                  {renderField('FCF nền (VD: 100 tỷ)', dcfBaseFcf, setDcfBaseFcf, '100 tỷ', true)}
                  {renderField('Tăng trưởng FCF (%/năm)', dcfGrowth, setDcfGrowth, '12', true)}
                </View>
                <View style={styles.row}>
                  {renderField('Số năm dự phóng', dcfYears, setDcfYears, '5', true)}
                  {renderField('WACC (%)', dcfWacc, setDcfWacc, '10', true)}
                </View>
                <View style={styles.row}>
                  {renderField('Terminal Growth (%)', dcfTerminal, setDcfTerminal, '3', true)}
                  {renderField('Nợ ròng (Net Debt)', dcfNetDebt, setDcfNetDebt, '0', true)}
                </View>
                {renderField('Số cổ phiếu lưu hành (tùy chọn)', dcfShares, setDcfShares, 'VD: 100tr')}

                <View style={[styles.resultBox, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
                  {dcfRes.ok ? (
                    <>
                      <Text style={[styles.resultLabel, { color: textSecondary }]}>
                        ENTERPRISE VALUE (EV)
                      </Text>
                      <Text style={[styles.resultHero, { color: textPrimary }]}>
                        {formatCurrency(dcfRes.enterpriseValue, dcfRes.currency)}
                      </Text>
                      <View style={styles.metaGrid}>
                        <Text style={[styles.metaItem, { color: textSecondary }]}>
                          Equity Value: <Text style={{ color: textPrimary, fontWeight: '600' }}>{formatCurrency(dcfRes.equityValue, dcfRes.currency)}</Text>
                        </Text>
                        <Text style={[styles.metaItem, { color: textSecondary }]}>
                          Tỷ trọng Terminal Value: <Text style={{ color: textPrimary, fontWeight: '600' }}>{formatPercent(dcfRes.terminalValueSharePct)}</Text>
                        </Text>
                        {dcfRes.intrinsicValuePerShare !== undefined && (
                          <Text style={[styles.metaItem, { color: textSecondary }]}>
                            Giá trị nội tại / CP: <Text style={{ color: textPrimary, fontWeight: '600' }}>{formatCurrency(dcfRes.intrinsicValuePerShare, dcfRes.currency)}</Text>
                          </Text>
                        )}
                      </View>

                      {/* 3x3 Sensitivity Matrix */}
                      {dcfRes.sensitivityMatrix.length === 3 && (
                        <View style={[styles.miniTable, { borderTopColor: subtleBorder }]}>
                          <Text style={[styles.matrixCaption, { color: textMuted }]}>
                            Ma trận Độ nhạy EV (WACC ±1% × g∞ ±0.5%)
                          </Text>
                          <View style={styles.miniTableRow}>
                            <Text style={[styles.miniTh, { color: textMuted }]}>WACC \ g</Text>
                            {dcfRes.sensitivityMatrix[0].map((c, idx) => (
                              <Text key={idx} style={[styles.miniTh, { color: textMuted, textAlign: 'right' }]}>
                                {c.terminalGrowthPct}%
                              </Text>
                            ))}
                          </View>
                          {dcfRes.sensitivityMatrix.map((row, rIdx) => (
                            <View key={rIdx} style={styles.miniTableRow}>
                              <Text style={[styles.miniTd, { color: textSecondary }]}>{row[0].waccPct}%</Text>
                              {row.map((cell, cIdx) => (
                                <Text
                                  key={cIdx}
                                  style={[
                                    styles.miniTd,
                                    {
                                      color: rIdx === 1 && cIdx === 1 ? textPrimary : textSecondary,
                                      fontWeight: rIdx === 1 && cIdx === 1 ? '700' : '400',
                                      textAlign: 'right',
                                    },
                                  ]}
                                  numberOfLines={1}
                                >
                                  {cell.valid && cell.enterpriseValue !== null
                                    ? formatCurrency(cell.enterpriseValue, dcfRes.currency)
                                    : '—'}
                                </Text>
                              ))}
                            </View>
                          ))}
                        </View>
                      )}
                    </>
                  ) : (
                    <Text style={[styles.errorText, { color: warnText }]}>{dcfRes.summaryLines[0]}</Text>
                  )}
                </View>
              </View>
            )}

            {/* TAB 6: TIỀN TỆ */}
            {activeTab === 'currency' && (
              <View>
                {renderField('Số tiền cần quy đổi', fxAmount, setFxAmount, '250')}
                <View style={styles.fxSelectRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: textSecondary }]}>Từ đồng</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRow}>
                      {FX_CURRENCIES.map((code) => {
                        const active = fxFrom === code;
                        return (
                          <Pressable
                            key={code}
                            onPress={() => setFxFrom(code)}
                            style={[
                              styles.pillBtn,
                              {
                                backgroundColor: active ? activePillBg : subSurfaceBg,
                                borderColor: active ? activePillBg : borderCol,
                              },
                            ]}
                          >
                            <Text style={[styles.pillText, { color: active ? activePillText : textSecondary }]}>
                              {code}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </View>
                  <Pressable
                    onPress={() => {
                      const prevFrom = fxFrom;
                      setFxFrom(fxTo);
                      setFxTo(prevFrom);
                    }}
                    style={[styles.swapBtn, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}
                    accessibilityLabel="Đảo chiều tiền tệ"
                  >
                    <ArrowLeftRight size={15} color={textPrimary} />
                  </Pressable>
                </View>

                <View style={styles.fieldWrap}>
                  <Text style={[styles.fieldLabel, { color: textSecondary }]}>Sang đồng</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRow}>
                    {FX_CURRENCIES.map((code) => {
                      const active = fxTo === code;
                      return (
                        <Pressable
                          key={code}
                          onPress={() => setFxTo(code)}
                          style={[
                            styles.pillBtn,
                            {
                              backgroundColor: active ? activePillBg : subSurfaceBg,
                              borderColor: active ? activePillBg : borderCol,
                            },
                          ]}
                        >
                          <Text style={[styles.pillText, { color: active ? activePillText : textSecondary }]}>
                            {code}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>

                <View style={[styles.resultBox, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
                  {fxLoading ? (
                    <View style={styles.loadingRow}>
                      <ActivityIndicator size="small" color={textSecondary} />
                      <Text style={[styles.metaItem, { color: textSecondary }]}>Đang kéo tỷ giá thực...</Text>
                    </View>
                  ) : fxRes && fxRes.ok && fxRes.convertedAmount !== null ? (
                    <>
                      <View style={styles.fxHeaderRow}>
                        <Text style={[styles.resultLabel, { color: textSecondary }]}>
                          KẾT QUẢ QUY ĐỔI THỰC
                        </Text>
                        <Pressable onPress={loadLiveFxRates} hitSlop={8}>
                          <RefreshCw size={13} color={textMuted} />
                        </Pressable>
                      </View>
                      <Text style={[styles.resultHero, { color: textPrimary }]}>
                        {formatCurrency(fxRes.convertedAmount, fxRes.toCurrency)}
                      </Text>
                      <View style={styles.metaGrid}>
                        <Text style={[styles.metaItem, { color: textSecondary }]}>
                          1 {fxRes.fromCurrency} = {fxRes.crossRate} {fxRes.toCurrency}
                        </Text>
                        <Text style={[styles.metaItem, { color: textMuted }]}>
                          Nguồn: open.er-api.com{fxFetchedAt ? ` • ${fxFetchedAt}` : ''}
                        </Text>
                      </View>
                    </>
                  ) : (
                    <View style={styles.fxErrorWrap}>
                      <Text style={[styles.errorText, { color: warnText }]}>
                        {fxError || 'Chưa có dữ liệu tỷ giá thực.'}
                      </Text>
                      <Pressable
                        onPress={loadLiveFxRates}
                        style={[styles.pillBtn, { backgroundColor: inputBg, borderColor: borderCol, marginTop: 8 }]}
                      >
                        <Text style={[styles.pillText, { color: textPrimary }]}>Thử tải lại tỷ giá</Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              </View>
            )}
          </ScrollView>

          {/* Footer Handoff Actions */}
          <View style={[styles.footer, { borderTopColor: subtleBorder }]}>
            <Pressable
              onPress={handleCopy}
              style={[styles.footerBtnSecondary, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}
            >
              {copied ? <Check size={14} color={textPrimary} /> : <Copy size={14} color={textSecondary} />}
              <Text style={[styles.footerBtnSecondaryText, { color: textPrimary }]}>
                {copied ? 'Đã sao chép' : 'Sao chép kết quả'}
              </Text>
            </Pressable>

            <Pressable
              onPress={handleHandoffToJarvis}
              style={[styles.footerBtnPrimary, { backgroundColor: activePillBg }]}
            >
              <Sparkles size={14} color={activePillText} />
              <Text style={[styles.footerBtnPrimaryText, { color: activePillText }]}>
                Hỏi J.A.R.V.I.S. phân tích ↗
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.58)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 660,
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
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '600',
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
    fontWeight: '500',
  },
  closeBtn: {
    padding: 4,
    borderRadius: 8,
  },
  tabBar: {
    borderBottomWidth: 1,
    paddingVertical: 8,
  },
  tabBarInner: {
    paddingHorizontal: 16,
    gap: 6,
    flexDirection: 'row',
  },
  tabItem: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  tabText: {
    fontSize: 13,
  },
  body: {
    flexGrow: 0,
  },
  bodyContent: {
    padding: 18,
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  fieldWrap: {
    marginBottom: 10,
  },
  fieldHalf: {
    flex: 1,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 5,
  },
  input: {
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  pillRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  pillBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 12,
  },
  resultBox: {
    marginTop: 6,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  resultLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  resultHero: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
    marginBottom: 8,
  },
  metaGrid: {
    gap: 4,
  },
  metaItem: {
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
  },
  warnBox: {
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },
  warnText: {
    fontSize: 12,
    fontWeight: '500',
  },
  errorText: {
    fontSize: 13,
    fontWeight: '500',
  },
  miniTable: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    gap: 5,
  },
  matrixCaption: {
    fontSize: 11,
    fontWeight: '500',
    marginBottom: 4,
  },
  miniTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  miniTh: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
  },
  miniTd: {
    flex: 1,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  fxSelectRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    marginBottom: 10,
  },
  swapBtn: {
    width: 34,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fxHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
  },
  fxErrorWrap: {
    alignItems: 'flex-start',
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
  footerBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  footerBtnSecondaryText: {
    fontSize: 13,
    fontWeight: '500',
  },
  footerBtnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  footerBtnPrimaryText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
