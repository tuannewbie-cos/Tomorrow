// components/ElectronicsLabModal.tsx — Tomorrow v4.34 (Day 38 — Phase 3 STEM Lab)
// Ember Monochrome 0-Token Electronics & Circuit Calculator Modal (Cmd + K).
// 6 real-time local tabs: Ohm, Voltage Divider, RC/RLC Filter, LED Resistor, 2-way Resistor Color Code, Capacitor Code.

import React, { useEffect, useMemo, useState, useCallback } from 'react';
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
import { X, Zap, ArrowUpRight } from 'lucide-react-native';
import { ThemeColors, ThemeMode } from '../constants/theme';
import {
  LED_VF_PRESETS,
  RESISTOR_COLOR_TABLE,
  decodeCapacitorCode,
  decodeResistorColorCode,
  encodeResistorColorCode,
  solveFilterAndResonance,
  solveLedResistor,
  solveOhmLaw,
  solveVoltageDivider,
  type ElectronicsCalcResult,
  type FilterMode,
  type ResistorColorId,
} from '../services/electronicsCalculatorService';
import { ElectronicsCalcCard } from './ElectronicsCalcCard';

export type ElectronicsModalTab =
  | 'ohm'
  | 'divider'
  | 'filter'
  | 'led'
  | 'resistor'
  | 'capacitor';

export interface ElectronicsLabModalProps {
  visible: boolean;
  onClose: () => void;
  theme: ThemeColors;
  themeMode: ThemeMode;
  initialTab?: ElectronicsModalTab;
  onSendToChat?: (promptText: string) => void;
}

const MONO_FONT = Platform.select({
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

const TABS: ReadonlyArray<{ id: ElectronicsModalTab; label: string }> = [
  { id: 'ohm', label: 'Ohm' },
  { id: 'divider', label: 'Phân áp' },
  { id: 'filter', label: 'Lọc RC/RLC' },
  { id: 'led', label: 'LED' },
  { id: 'resistor', label: 'Vạch màu R' },
  { id: 'capacitor', label: 'Mã tụ' },
];

const DIGIT_COLORS: ResistorColorId[] = [
  'black', 'brown', 'red', 'orange', 'yellow',
  'green', 'blue', 'violet', 'gray', 'white',
];
const MULT_COLORS: ResistorColorId[] = [
  'black', 'brown', 'red', 'orange', 'yellow',
  'green', 'blue', 'violet', 'gold', 'silver',
];
const TOL_COLORS: ResistorColorId[] = ['brown', 'red', 'green', 'blue', 'violet', 'gold', 'silver'];

export const ElectronicsLabModal: React.FC<ElectronicsLabModalProps> = ({
  visible,
  onClose,
  theme,
  themeMode,
  initialTab = 'ohm',
  onSendToChat,
}) => {
  const isDark = themeMode === 'dark';
  const modalBg = isDark ? '#141416' : '#FFFFFF';
  const surfaceBg = isDark ? '#1C1C1F' : '#F7F7F8';
  const innerBg = isDark ? '#111113' : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.10)' : '#E4E4E7';
  const subtleBorder = isDark ? 'rgba(255, 255, 255, 0.06)' : '#ECECEF';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = '#71717A';
  const activePillBg = isDark ? '#F4F4F5' : '#111113';
  const activePillText = isDark ? '#111113' : '#FFFFFF';

  const [activeTab, setActiveTab] = useState<ElectronicsModalTab>(initialTab);

  // Tab 1: Ohm
  const [ohmV, setOhmV] = useState('12V');
  const [ohmI, setOhmI] = useState('0.5A');
  const [ohmR, setOhmR] = useState('');
  const [ohmP, setOhmP] = useState('');

  // Tab 2: Divider
  const [divMode, setDivMode] = useState<'forward' | 'reverse'>('forward');
  const [divVin, setDivVin] = useState('12V');
  const [divR1, setDivR1] = useState('10k');
  const [divR2, setDivR2] = useState('10k');
  const [divVout, setDivVout] = useState('3.3V');
  const [divRload, setDivRload] = useState('');

  // Tab 3: RC/RLC Filter
  const [filterMode, setFilterMode] = useState<FilterMode>('RC_LPF');
  const [fltR, setFltR] = useState('1k');
  const [fltL, setFltL] = useState('10mH');
  const [fltC, setFltC] = useState('100nF');
  const [fltTestF, setFltTestF] = useState('');

  // Tab 4: LED Resistor
  const [ledVs, setLedVs] = useState('5V');
  const [ledColor, setLedColor] = useState('red');
  const [ledVf, setLedVf] = useState('2.0V');
  const [ledIf, setLedIf] = useState('20mA');
  const [ledSeries, setLedSeries] = useState('1');
  const [ledParallel, setLedParallel] = useState('1');

  // Tab 5: Resistor Color Code (2-way)
  const [resDirection, setResDirection] = useState<'decode' | 'encode'>('decode');
  const [resBandCount, setResBandCount] = useState<4 | 5>(4);
  const [resBands, setResBands] = useState<ResistorColorId[]>([
    'yellow', 'violet', 'red', 'gold',
  ]);
  const [resEncodeVal, setResEncodeVal] = useState('4k7');
  const [resEncodeTol, setResEncodeTol] = useState<number>(5);

  // Tab 6: Capacitor Code
  const [capCode, setCapCode] = useState('104K');

  useEffect(() => {
    if (!visible) return;
    setActiveTab(initialTab);
  }, [visible, initialTab]);

  // Esc key handler (Web / macOS)
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, onClose]);

  const handleToggleBandCount = useCallback((next: 4 | 5) => {
    setResBandCount(next);
    setResBands((cur) => {
      if (next === 5 && cur.length === 4) {
        return [cur[0], cur[1], 'black', 'brown', 'brown'];
      }
      if (next === 4 && cur.length === 5) {
        return [cur[0], cur[1], cur[3], cur[4]];
      }
      return cur;
    });
    if (next === 5) setResEncodeTol(1);
    else setResEncodeTol(5);
  }, []);

  const updateBandColor = useCallback((idx: number, color: ResistorColorId) => {
    setResBands((cur) => {
      const next = [...cur];
      next[idx] = color;
      return next;
    });
  }, []);

  // Real-time (< 2ms) local result computation
  const activeResult: ElectronicsCalcResult = useMemo(() => {
    switch (activeTab) {
      case 'ohm':
        return solveOhmLaw({
          V: ohmV.trim() || undefined,
          I: ohmI.trim() || undefined,
          R: ohmR.trim() || undefined,
          P: ohmP.trim() || undefined,
        });
      case 'divider':
        if (divMode === 'forward') {
          return solveVoltageDivider({
            Vin: divVin,
            R1: divR1,
            R2: divR2,
            Rload: divRload.trim() || undefined,
          });
        }
        return solveVoltageDivider({
          Vin: divVin,
          Vout: divVout,
          R1: divR1.trim() || undefined,
          R2: divR1.trim() ? undefined : divR2.trim() || undefined,
        });
      case 'filter':
        return solveFilterAndResonance({
          mode: filterMode,
          R: fltR.trim() || undefined,
          L: fltL.trim() || undefined,
          C: fltC.trim() || undefined,
          testFreqHz: fltTestF.trim() || undefined,
        });
      case 'led':
        return solveLedResistor({
          Vs: ledVs,
          Vf: ledVf.trim() || undefined,
          ledColor,
          If: ledIf,
          seriesCount: Number(ledSeries) || 1,
          parallelBranches: Number(ledParallel) || 1,
        });
      case 'resistor':
        if (resDirection === 'decode') {
          return decodeResistorColorCode(resBands.slice(0, resBandCount));
        }
        return encodeResistorColorCode(resEncodeVal, resEncodeTol, resBandCount);
      case 'capacitor':
        return decodeCapacitorCode(capCode);
    }
  }, [
    activeTab,
    ohmV, ohmI, ohmR, ohmP,
    divMode, divVin, divR1, divR2, divVout, divRload,
    filterMode, fltR, fltL, fltC, fltTestF,
    ledVs, ledColor, ledVf, ledIf, ledSeries, ledParallel,
    resDirection, resBandCount, resBands, resEncodeVal, resEncodeTol,
    capCode,
  ]);

  const handleSendToJarvis = useCallback(() => {
    if (!onSendToChat) return;
    let prompt = '';
    if (activeTab === 'ohm') {
      const parts = [
        ohmV.trim() ? `V=${ohmV.trim()}` : '',
        ohmI.trim() ? `I=${ohmI.trim()}` : '',
        ohmR.trim() ? `R=${ohmR.trim()}` : '',
        ohmP.trim() ? `P=${ohmP.trim()}` : '',
      ].filter(Boolean);
      prompt = `Phân tích mạch theo định luật Ohm (${parts.join(', ')}) và gợi ý chọn linh kiện an toàn.`;
    } else if (activeTab === 'divider') {
      prompt =
        divMode === 'forward'
          ? `Phân tích mạch phân áp Vin=${divVin}, R1=${divR1}, R2=${divR2}${divRload.trim() ? `, Rload=${divRload.trim()}` : ''} và lưu ý thực hành.`
          : `Thiết kế mạch chia áp từ ${divVin} xuống ${divVout} với R1=${divR1} và phân tích sai số E24.`;
    } else if (activeTab === 'filter') {
      prompt =
        filterMode === 'RC_LPF' || filterMode === 'RC_HPF'
          ? `Phân tích mạch lọc ${filterMode === 'RC_LPF' ? 'thông thấp' : 'thông cao'} RC với R=${fltR}, C=${fltC}${fltTestF.trim() ? ` tại f=${fltTestF.trim()}` : ''}.`
          : `Phân tích cộng hưởng mạch RLC ${filterMode === 'RLC_SERIES' ? 'nối tiếp' : 'song song'} với L=${fltL}, C=${fltC}${fltR.trim() ? `, R=${fltR.trim()}` : ''}.`;
    } else if (activeTab === 'led') {
      prompt = `Tính và phân tích điện trở hạn dòng cho ${ledSeries} LED ${LED_VF_PRESETS[ledColor]?.label || ''} (Vf=${ledVf}, If=${ledIf}) dùng nguồn ${ledVs}.`;
    } else if (activeTab === 'resistor') {
      prompt =
        resDirection === 'decode'
          ? `Giải mã điện trở ${resBandCount} vạch màu ${resBands.slice(0, resBandCount).map((c) => RESISTOR_COLOR_TABLE[c].viName).join(' ')} và ứng dụng thực tế.`
          : `Tra vạch màu điện trở ${resEncodeVal} ohm loại ${resBandCount} vạch (±${resEncodeTol}%) và giải thích cách đọc.`;
    } else {
      prompt = `Giải mã tụ điện ${capCode} và giải thích ứng dụng lọc nhiễu / ghép tầng thường gặp.`;
    }
    onClose();
    onSendToChat(prompt);
  }, [
    activeTab,
    ohmV, ohmI, ohmR, ohmP,
    divMode, divVin, divR1, divR2, divVout, divRload,
    filterMode, fltR, fltL, fltC, fltTestF,
    ledVs, ledColor, ledVf, ledIf, ledSeries,
    resDirection, resBandCount, resBands, resEncodeVal, resEncodeTol,
    capCode,
    onClose,
    onSendToChat,
  ]);

  const renderField = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    placeholder: string
  ) => (
    <View style={styles.fieldWrap}>
      <Text style={[styles.fieldLabel, { color: textMuted }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={textMuted}
        style={[
          styles.input,
          {
            backgroundColor: innerBg,
            borderColor: borderCol,
            color: textPrimary,
            fontFamily: MONO_FONT,
          },
        ]}
      />
    </View>
  );

  const renderPresetRow = (presets: Array<{ label: string; onPress: () => void }>) => (
    <View style={styles.presetRow}>
      {presets.map((p) => (
        <Pressable
          key={p.label}
          onPress={p.onPress}
          style={({ pressed }) => [
            styles.presetChip,
            { backgroundColor: surfaceBg, borderColor: subtleBorder },
            pressed && { opacity: 0.72 },
            Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
          ]}
        >
          <Text style={[styles.presetChipText, { color: textSecondary }]}>{p.label}</Text>
        </Pressable>
      ))}
    </View>
  );

  const renderTabControls = () => {
    if (activeTab === 'ohm') {
      return (
        <View style={styles.controlSection}>
          {renderPresetRow([
            { label: '12V • 0.5A', onPress: () => { setOhmV('12V'); setOhmI('0.5A'); setOhmR(''); setOhmP(''); } },
            { label: '5V • 220Ω', onPress: () => { setOhmV('5V'); setOhmI(''); setOhmR('220'); setOhmP(''); } },
            { label: '24V • 12W', onPress: () => { setOhmV('24V'); setOhmI(''); setOhmR(''); setOhmP('12W'); } },
            { label: '3.3V • 15mA', onPress: () => { setOhmV('3V3'); setOhmI('15mA'); setOhmR(''); setOhmP(''); } },
          ])}
          <View style={styles.fieldGrid}>
            {renderField('Điện áp (V)', ohmV, setOhmV, 'VD: 12V, 3V3')}
            {renderField('Dòng điện (I)', ohmI, setOhmI, 'VD: 0.5A, 20mA')}
            {renderField('Điện trở (R)', ohmR, setOhmR, 'VD: 4k7, 220')}
            {renderField('Công suất (P)', ohmP, setOhmP, 'VD: 0.25W, 6W')}
          </View>
          <Text style={[styles.helperHint, { color: textMuted }]}>
            Nhập bất kỳ 2 đại lượng dương (để trống 2 ô còn lại). Hỗ trợ 4k7, 2R2, 20mA, 3V3.
          </Text>
        </View>
      );
    }

    if (activeTab === 'divider') {
      return (
        <View style={styles.controlSection}>
          <View style={styles.segRow}>
            {([
              { id: 'forward', label: 'Tính xuôi (Tìm Vout)' },
              { id: 'reverse', label: 'Thiết kế (Tìm R2)' },
            ] as const).map((m) => {
              const active = divMode === m.id;
              return (
                <Pressable
                  key={m.id}
                  onPress={() => setDivMode(m.id)}
                  style={[
                    styles.segBtn,
                    {
                      backgroundColor: active ? activePillBg : surfaceBg,
                      borderColor: active ? activePillBg : subtleBorder,
                    },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Text style={[styles.segBtnText, { color: active ? activePillText : textSecondary }]}>
                    {m.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {renderPresetRow([
            { label: '12V • 10k / 10k', onPress: () => { setDivMode('forward'); setDivVin('12V'); setDivR1('10k'); setDivR2('10k'); setDivRload(''); } },
            { label: 'Có tải RL=10k', onPress: () => { setDivMode('forward'); setDivVin('12V'); setDivR1('10k'); setDivR2('10k'); setDivRload('10k'); } },
            { label: 'Chia 12V → 3.3V', onPress: () => { setDivMode('reverse'); setDivVin('12V'); setDivVout('3.3V'); setDivR1('10k'); } },
            { label: 'Chia 5V → 3.3V', onPress: () => { setDivMode('reverse'); setDivVin('5V'); setDivVout('3.3V'); setDivR1('1k'); } },
          ])}
          <View style={styles.fieldGrid}>
            {renderField('Nguồn Vin', divVin, setDivVin, '12V')}
            {divMode === 'forward' ? (
              <>
                {renderField('Điện trở R1', divR1, setDivR1, '10k')}
                {renderField('Điện trở R2', divR2, setDivR2, '4k7')}
                {renderField('Tải Rload (tùy chọn)', divRload, setDivRload, '10k')}
              </>
            ) : (
              <>
                {renderField('Vout mong muốn', divVout, setDivVout, '3.3V')}
                {renderField('R1 cố định', divR1, setDivR1, '10k')}
              </>
            )}
          </View>
        </View>
      );
    }

    if (activeTab === 'filter') {
      const isRc = filterMode === 'RC_LPF' || filterMode === 'RC_HPF';
      return (
        <View style={styles.controlSection}>
          <View style={styles.segRow}>
            {([
              { id: 'RC_LPF', label: 'RC LPF' },
              { id: 'RC_HPF', label: 'RC HPF' },
              { id: 'RLC_SERIES', label: 'RLC Nối tiếp' },
              { id: 'RLC_PARALLEL', label: 'RLC Song song' },
            ] as const).map((m) => {
              const active = filterMode === m.id;
              return (
                <Pressable
                  key={m.id}
                  onPress={() => setFilterMode(m.id)}
                  style={[
                    styles.segBtn,
                    {
                      backgroundColor: active ? activePillBg : surfaceBg,
                      borderColor: active ? activePillBg : subtleBorder,
                    },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Text style={[styles.segBtnText, { color: active ? activePillText : textSecondary }]}>
                    {m.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {renderPresetRow([
            { label: 'RC 1kΩ + 100nF', onPress: () => { setFilterMode('RC_LPF'); setFltR('1k'); setFltC('100nF'); setFltTestF(''); } },
            { label: 'RC HPF + f=2kHz', onPress: () => { setFilterMode('RC_HPF'); setFltR('1k'); setFltC('100nF'); setFltTestF('2kHz'); } },
            { label: 'RLC 10mH + 100nF', onPress: () => { setFilterMode('RLC_SERIES'); setFltL('10mH'); setFltC('100nF'); setFltR('10'); } },
            { label: 'RLC Song song', onPress: () => { setFilterMode('RLC_PARALLEL'); setFltL('1mH'); setFltC('10nF'); setFltR('1k'); } },
          ])}
          <View style={styles.fieldGrid}>
            {isRc ? (
              <>
                {renderField('Điện trở R', fltR, setFltR, '1k')}
                {renderField('Tụ điện C', fltC, setFltC, '100nF')}
                {renderField('Tần số thử f (tùy chọn)', fltTestF, setFltTestF, '2kHz')}
              </>
            ) : (
              <>
                {renderField('Cuộn cảm L', fltL, setFltL, '10mH')}
                {renderField('Tụ điện C', fltC, setFltC, '100nF')}
                {renderField('Điện trở R (tính Q/BW)', fltR, setFltR, '10')}
              </>
            )}
          </View>
        </View>
      );
    }

    if (activeTab === 'led') {
      return (
        <View style={styles.controlSection}>
          {renderPresetRow([
            { label: 'LED Đỏ 5V', onPress: () => { setLedVs('5V'); setLedColor('red'); setLedVf('2.0V'); setLedIf('20mA'); setLedSeries('1'); setLedParallel('1'); } },
            { label: 'LED Trắng 12V', onPress: () => { setLedVs('12V'); setLedColor('white'); setLedVf('3.2V'); setLedIf('20mA'); setLedSeries('1'); setLedParallel('1'); } },
            { label: '3 LED Đỏ 12V', onPress: () => { setLedVs('12V'); setLedColor('red'); setLedVf('2.0V'); setLedIf('20mA'); setLedSeries('3'); setLedParallel('1'); } },
            { label: 'LED Xanh lá 3.3V', onPress: () => { setLedVs('3V3'); setLedColor('green'); setLedVf('2.2V'); setLedIf('15mA'); setLedSeries('1'); setLedParallel('1'); } },
          ])}
          <View style={styles.presetRow}>
            {Object.entries(LED_VF_PRESETS).map(([key, item]) => {
              const active = ledColor === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => {
                    setLedColor(key);
                    setLedVf(`${item.vf}V`);
                  }}
                  style={[
                    styles.presetChip,
                    {
                      backgroundColor: active ? activePillBg : surfaceBg,
                      borderColor: active ? activePillBg : subtleBorder,
                    },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Text style={[styles.presetChipText, { color: active ? activePillText : textSecondary }]}>
                    {item.label.replace('LED ', '')} ({item.vf}V)
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.fieldGrid}>
            {renderField('Nguồn Vs', ledVs, setLedVs, '5V')}
            {renderField('Áp thuận Vf', ledVf, setLedVf, '2.0V')}
            {renderField('Dòng If', ledIf, setLedIf, '20mA')}
            {renderField('Số LED nối tiếp', ledSeries, setLedSeries, '1')}
            {renderField('Số nhánh song song', ledParallel, setLedParallel, '1')}
          </View>
        </View>
      );
    }

    if (activeTab === 'resistor') {
      const bandSpecs: Array<{ label: string; palette: ResistorColorId[] }> =
        resBandCount === 4
          ? [
              { label: 'Vạch 1 (Chữ số 1)', palette: DIGIT_COLORS },
              { label: 'Vạch 2 (Chữ số 2)', palette: DIGIT_COLORS },
              { label: 'Vạch 3 (Hệ số nhân)', palette: MULT_COLORS },
              { label: 'Vạch 4 (Dung sai)', palette: TOL_COLORS },
            ]
          : [
              { label: 'Vạch 1 (Chữ số 1)', palette: DIGIT_COLORS },
              { label: 'Vạch 2 (Chữ số 2)', palette: DIGIT_COLORS },
              { label: 'Vạch 3 (Chữ số 3)', palette: DIGIT_COLORS },
              { label: 'Vạch 4 (Hệ số nhân)', palette: MULT_COLORS },
              { label: 'Vạch 5 (Dung sai)', palette: TOL_COLORS },
            ];

      return (
        <View style={styles.controlSection}>
          <View style={styles.segRow}>
            {([
              { id: 'decode', label: 'Chọn màu → Đọc Ω' },
              { id: 'encode', label: 'Nhập Ω → Tra vạch màu' },
            ] as const).map((d) => {
              const active = resDirection === d.id;
              return (
                <Pressable
                  key={d.id}
                  onPress={() => setResDirection(d.id)}
                  style={[
                    styles.segBtn,
                    {
                      backgroundColor: active ? activePillBg : surfaceBg,
                      borderColor: active ? activePillBg : subtleBorder,
                    },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Text style={[styles.segBtnText, { color: active ? activePillText : textSecondary }]}>
                    {d.label}
                  </Text>
                </Pressable>
              );
            })}
            {([4, 5] as const).map((cnt) => {
              const active = resBandCount === cnt;
              return (
                <Pressable
                  key={`cnt-${cnt}`}
                  onPress={() => handleToggleBandCount(cnt)}
                  style={[
                    styles.segBtn,
                    {
                      backgroundColor: active ? activePillBg : surfaceBg,
                      borderColor: active ? activePillBg : subtleBorder,
                    },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Text style={[styles.segBtnText, { color: active ? activePillText : textSecondary }]}>
                    {cnt} vạch
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {renderPresetRow([
            { label: '4.7kΩ (4 vạch)', onPress: () => { setResBandCount(4); setResBands(['yellow', 'violet', 'red', 'gold']); setResEncodeVal('4k7'); setResEncodeTol(5); } },
            { label: '1kΩ (4 vạch)', onPress: () => { setResBandCount(4); setResBands(['brown', 'black', 'red', 'gold']); setResEncodeVal('1k'); setResEncodeTol(5); } },
            { label: '220Ω (4 vạch)', onPress: () => { setResBandCount(4); setResBands(['red', 'red', 'brown', 'gold']); setResEncodeVal('220'); setResEncodeTol(5); } },
            { label: '2.2kΩ ±1% (5 vạch)', onPress: () => { setResBandCount(5); setResBands(['red', 'red', 'black', 'brown', 'brown']); setResEncodeVal('2k2'); setResEncodeTol(1); } },
          ])}

          {resDirection === 'decode' ? (
            <View style={{ gap: 8 }}>
              {bandSpecs.map((spec, idx) => (
                <View key={spec.label} style={{ gap: 4 }}>
                  <Text style={[styles.fieldLabel, { color: textMuted }]}>
                    {spec.label}:{' '}
                    <Text style={{ color: textPrimary }}>
                      {RESISTOR_COLOR_TABLE[resBands[idx] || 'black'].viName}
                    </Text>
                  </Text>
                  <View style={styles.swatchRow}>
                    {spec.palette.map((cid) => {
                      const def = RESISTOR_COLOR_TABLE[cid];
                      const selected = resBands[idx] === cid;
                      return (
                        <Pressable
                          key={`${idx}-${cid}`}
                          onPress={() => updateBandColor(idx, cid)}
                          style={[
                            styles.swatchPill,
                            {
                              backgroundColor: selected ? activePillBg : innerBg,
                              borderColor: selected ? activePillBg : subtleBorder,
                            },
                            Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                          ]}
                        >
                          <View
                            style={[
                              styles.swatchDot,
                              { backgroundColor: def.hex, borderColor: borderCol },
                            ]}
                          />
                          <Text
                            style={[
                              styles.swatchText,
                              { color: selected ? activePillText : textSecondary },
                            ]}
                          >
                            {def.viName}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.fieldGrid}>
              {renderField('Giá trị điện trở (Ω)', resEncodeVal, setResEncodeVal, 'VD: 4k7, 220, 10k')}
              <View style={styles.fieldWrap}>
                <Text style={[styles.fieldLabel, { color: textMuted }]}>Dung sai</Text>
                <View style={styles.presetRow}>
                  {[1, 2, 5, 10].map((t) => {
                    const active = resEncodeTol === t;
                    return (
                      <Pressable
                        key={`tol-${t}`}
                        onPress={() => setResEncodeTol(t)}
                        style={[
                          styles.presetChip,
                          {
                            backgroundColor: active ? activePillBg : surfaceBg,
                            borderColor: active ? activePillBg : subtleBorder,
                          },
                          Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                        ]}
                      >
                        <Text style={[styles.presetChipText, { color: active ? activePillText : textSecondary }]}>
                          ±{t}%
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          )}
        </View>
      );
    }

    // Tab 6: Capacitor Code
    return (
      <View style={styles.controlSection}>
        {renderPresetRow([
          { label: '104K (100nF)', onPress: () => setCapCode('104K') },
          { label: '2A473J (47nF 100V)', onPress: () => setCapCode('2A473J') },
          { label: '4R7 (4.7pF)', onPress: () => setCapCode('4R7') },
          { label: '222J (2.2nF)', onPress: () => setCapCode('222J') },
        ])}
        <View style={styles.fieldGrid}>
          {renderField('Mã tụ EIA', capCode, setCapCode, 'VD: 104K, 2A473J, 4R7')}
        </View>
      </View>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[styles.modalContainer, { backgroundColor: modalBg, borderColor: borderCol }]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: subtleBorder }]}>
            <View style={styles.headerTitleGroup}>
              <View style={[styles.iconBadge, { backgroundColor: surfaceBg, borderColor: subtleBorder }]}>
                <Zap size={15} color={textPrimary} />
              </View>
              <View>
                <Text style={[styles.title, { color: textPrimary }]}>
                  Phòng Lab Điện tử & Tính Mạch
                </Text>
                <Text style={[styles.subtitle, { color: textMuted }]}>
                  0-token • Ohm • Phân áp • Lọc RC/RLC • LED E24 • Vạch màu R • Mã tụ EIA
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeBtn,
                { backgroundColor: surfaceBg, borderColor: subtleBorder },
                pressed && { opacity: 0.7 },
                Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              ]}
            >
              <X size={15} color={textSecondary} />
            </Pressable>
          </View>

          {/* 6 Tabs */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabBarContent}
            style={[styles.tabBar, { borderBottomColor: subtleBorder }]}
          >
            {TABS.map((t) => {
              const active = activeTab === t.id;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => setActiveTab(t.id)}
                  style={({ pressed }) => [
                    styles.tabBtn,
                    {
                      backgroundColor: active ? activePillBg : 'transparent',
                      borderColor: active ? activePillBg : subtleBorder,
                    },
                    pressed && { opacity: 0.78 },
                    Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                  ]}
                >
                  <Text
                    style={[
                      styles.tabBtnText,
                      { color: active ? activePillText : textSecondary },
                    ]}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Scrollable Body */}
          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
          >
            {renderTabControls()}
            <ElectronicsCalcCard result={activeResult} theme={theme} inModal />
          </ScrollView>

          {/* Action Bar */}
          {onSendToChat ? (
            <View style={[styles.footerBar, { borderTopColor: subtleBorder }]}>
              <Text style={[styles.footerHint, { color: textMuted }]}>
                Tính toán 100% cục bộ (&lt; 2ms, offline)
              </Text>
              <Pressable
                onPress={handleSendToJarvis}
                style={({ pressed }) => [
                  styles.sendBtn,
                  { backgroundColor: activePillBg },
                  pressed && { opacity: 0.8 },
                  Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
                ]}
              >
                <Text style={[styles.sendBtnText, { color: activePillText }]}>
                  Gửi sang J.A.R.V.I.S. phân tích
                </Text>
                <ArrowUpRight size={14} color={activePillText} />
              </Pressable>
            </View>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.56)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalContainer: {
    width: '100%',
    maxWidth: 700,
    maxHeight: '88%',
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  iconBadge: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  subtitle: {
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
  tabBar: {
    borderBottomWidth: 1,
    flexGrow: 0,
  },
  tabBarContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    gap: 6,
  },
  tabBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  bodyScroll: {
    flexShrink: 1,
  },
  bodyContent: {
    padding: 16,
    gap: 12,
  },
  controlSection: {
    gap: 10,
  },
  segRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  segBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  segBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  presetChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  presetChipText: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  fieldGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  fieldWrap: {
    flexGrow: 1,
    flexBasis: '44%',
    minWidth: 130,
    gap: 4,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  input: {
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  helperHint: {
    fontSize: 11,
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  swatchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
  },
  swatchDot: {
    width: 10,
    height: 10,
    borderRadius: 3,
    borderWidth: 0.6,
  },
  swatchText: {
    fontSize: 11,
    fontWeight: '500',
  },
  footerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    gap: 10,
  },
  footerHint: {
    fontSize: 11.5,
  },
  sendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
  },
  sendBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
});
