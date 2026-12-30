// components/CameraSandboxModal.tsx — Tomorrow v4.45 (Day 49 — Phase 4 Vision Lab)
// Ember Monochrome Zero-Trust Camera Sandbox Studio (strictly DESIGN.md Dark/Light).
// 2 Tabs:
// - Tab 1: Camera Cục bộ (RAM) — 16:9 local <video> preview, horizontal mirror, electronic shutter curtain,
//   toggleable lightweight HUD (resolution, FPS, local lighting, ~2.3 KB RAM buffer, Cloud: 0 B),
//   1-tap Hardware Kill Switch (⌘⇧X), MacBook battery-saving FPS cap (5/10/15 FPS),
//   device selector, and Day 50 MediaPipe infrastructure readiness (WebGL2 / WASM).
// - Tab 2: Kiểm toán Bảo mật (0% Cloud) — 4 real-time stat tiles (Cloud: 0 B, Disk: 0 B,
//   Local RAM frames, Blocked leak attempts), 1-tap Zero-Cloud Firewall Self-Test ([ĐÃ CHẶN 100%]),
//   and RAM-only Session Audit Log (latest 20 entries newest-first) + Clear RAM Log.

import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Platform,
  type PressableStateCallbackType,
  type ViewStyle,
} from 'react-native';
import {
  X,
  Camera,
  CameraOff,
  ShieldCheck,
  ShieldAlert,
  Square,
  Eye,
  EyeOff,
  FlipHorizontal2,
  RefreshCw,
  Trash2,
  Lock,
  Cpu,
} from 'lucide-react-native';
import { ThemeColors, ThemeMode, DARK_THEME } from '../constants/theme';
import {
  CAMERA_ZERO_TRUST_POLICY,
  cameraSandboxController,
  detectCameraCapability,
  type CameraPrivacyTelemetry,
  type LightingQuality,
  type ZeroCloudSelfTestResult,
} from '../services/cameraSandboxService';

export interface CameraSandboxModalProps {
  visible: boolean;
  onClose: () => void;
  theme?: ThemeColors;
  themeMode?: ThemeMode;
}

type StudioTab = 'LOCAL_CAMERA' | 'PRIVACY_AUDIT';

type WebPressableState = PressableStateCallbackType & { hovered?: boolean };
const isHovered = (state: PressableStateCallbackType): boolean =>
  Boolean((state as WebPressableState).hovered);
const webCursor = (kind: 'pointer' | 'not-allowed' = 'pointer'): ViewStyle | false =>
  Platform.OS === 'web' && ({ cursor: kind } as unknown as ViewStyle);

const BATTERY_FPS_OPTIONS = [5, 10, 15] as const;

function formatLightingLabelVi(quality?: LightingQuality): string {
  switch (quality) {
    case 'DARK':
      return 'Hơi tối';
    case 'OK':
      return 'Đủ sáng';
    case 'BRIGHT':
      return 'Sáng mạnh';
    case 'OVEREXPOSED':
      return 'Chói gắt';
    default:
      return 'Đang đo...';
  }
}

function formatAuditTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export const CameraSandboxModal: React.FC<CameraSandboxModalProps> = ({
  visible,
  onClose,
  theme = DARK_THEME,
}) => {
  const isDark = theme.mode === 'dark';

  const [activeTab, setActiveTab] = useState<StudioTab>('LOCAL_CAMERA');
  const [telemetry, setTelemetry] = useState<CameraPrivacyTelemetry>(() =>
    cameraSandboxController.getTelemetry()
  );
  const [capability, setCapability] = useState(() => detectCameraCapability());
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | undefined>(undefined);
  const [showHud, setShowHud] = useState<boolean>(true);
  const [selfTestResult, setSelfTestResult] = useState<ZeroCloudSelfTestResult | null>(null);
  const [isStarting, setIsStarting] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Subscribe to singleton controller telemetry
  useEffect(() => {
    const unsub = cameraSandboxController.subscribeTelemetry((next) => {
      setTelemetry(next);
    });
    return unsub;
  }, []);

  // Re-probe environment capability and available devices when modal opens
  useEffect(() => {
    if (!visible) return;
    setCapability(detectCameraCapability());
    cameraSandboxController.refreshDevices().catch(() => {});
  }, [visible]);

  // Close modal on Escape key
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

  // Bind live local MediaStream directly to HTML <video> element on Web
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const videoEl = videoRef.current;
    if (!videoEl) return;

    if (visible && telemetry.state === 'LIVE_LOCAL') {
      const stream = cameraSandboxController.getActiveMediaStream();
      if (stream) {
        if ((videoEl as unknown as { srcObject: unknown }).srcObject !== stream) {
          (videoEl as unknown as { srcObject: unknown }).srcObject = stream;
        }
        videoEl.play().catch(() => {});
      }
    } else {
      try {
        videoEl.pause();
        (videoEl as unknown as { srcObject: unknown }).srcObject = null;
      } catch {
        // ignore
      }
    }
  }, [visible, telemetry.state, telemetry.activeDeviceId, activeTab]);

  const isCameraActive =
    telemetry.state === 'LIVE_LOCAL' ||
    telemetry.state === 'PAUSED_SHUTTER' ||
    telemetry.state === 'REQUESTING_PERMISSION';

  const handleStartCamera = useCallback(async () => {
    if (isStarting) return;
    setIsStarting(true);
    try {
      await cameraSandboxController.startCamera({
        userInitiated: true,
        deviceId: selectedDeviceId,
        targetFps: telemetry.targetFps,
        mirrored: telemetry.mirrored,
      });
    } finally {
      setIsStarting(false);
    }
  }, [isStarting, selectedDeviceId, telemetry.targetFps, telemetry.mirrored]);

  const handleToggleShutter = useCallback(() => {
    if (telemetry.state === 'LIVE_LOCAL') {
      cameraSandboxController.pauseShutter();
    } else if (telemetry.state === 'PAUSED_SHUTTER') {
      cameraSandboxController.resumeShutter();
    }
  }, [telemetry.state]);

  const handleKillHardware = useCallback(() => {
    cameraSandboxController.killCamera('hardware_kill_switch');
  }, []);

  const handleCloseAndStop = useCallback(() => {
    cameraSandboxController.killCamera('modal_close_stop');
    onClose();
  }, [onClose]);

  const handleRecheckCapability = useCallback(() => {
    setCapability(detectCameraCapability());
    cameraSandboxController.refreshDevices().catch(() => {});
    if (telemetry.state === 'ERROR') {
      cameraSandboxController.killCamera('device_error');
    }
  }, [telemetry.state]);

  const handleRunSelfTest = useCallback(() => {
    const res = cameraSandboxController.runZeroCloudSelfTest();
    setSelfTestResult(res);
  }, []);

  const handleSelectDevice = useCallback(
    async (deviceId: string) => {
      setSelectedDeviceId(deviceId);
      if (telemetry.state === 'LIVE_LOCAL' || telemetry.state === 'PAUSED_SHUTTER') {
        await cameraSandboxController.switchDevice(deviceId);
      }
    },
    [telemetry.state]
  );

  const recentAuditEntries = useMemo(() => {
    return [...telemetry.auditLog].reverse().slice(0, 20);
  }, [telemetry.auditLog]);

  // Ember Monochrome surface tokens
  const surfaceBg = isDark ? '#171717' : '#FFFFFF';
  const cardBg = isDark ? '#1C1C1F' : '#F7F7F8';
  const subtleBg = isDark ? '#242429' : '#EFEFF1';
  const borderCol = isDark ? 'rgba(255, 255, 255, 0.09)' : '#E5E5EA';
  const strongBorder = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(9, 9, 11, 0.16)';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const textSecondary = isDark ? '#A1A1AA' : '#52525B';
  const textMuted = isDark ? '#71717A' : '#71717A';
  const primaryBtnBg = isDark ? '#F4F4F5' : '#111113';
  const primaryBtnText = isDark ? '#111113' : '#FFFFFF';

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.backdrop,
          Platform.OS === 'web'
            ? ({ backdropFilter: 'blur(6px)' } as unknown as ViewStyle)
            : undefined,
        ]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View
          style={[
            styles.modalCard,
            {
              backgroundColor: surfaceBg,
              borderColor: strongBorder,
            },
            Platform.OS === 'web'
              ? ({
                  boxShadow: isDark
                    ? '0 24px 64px rgba(0,0,0,0.65)'
                    : '0 24px 64px rgba(0,0,0,0.16)',
                } as unknown as ViewStyle)
              : undefined,
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: borderCol }]}>
            <View style={styles.headerTitleGroup}>
              <View style={[styles.headerIconBox, { backgroundColor: subtleBg, borderColor: borderCol }]}>
                <Camera size={16} color={textPrimary} strokeWidth={1.9} />
              </View>
              <View>
                <Text style={[styles.headerTitle, { color: textPrimary }]}>
                  Camera Sandbox Cục bộ
                </Text>
                <Text style={[styles.headerSub, { color: textSecondary }]}>
                  Zero-Trust RAM-Only • 0% Cloud • Sẵn sàng hạ tầng MediaPipe
                </Text>
              </View>
            </View>

            <View style={styles.headerRight}>
              {isCameraActive && (
                <Pressable
                  onPress={handleCloseAndStop}
                  style={(state) => [
                    styles.headerStopCloseBtn,
                    {
                      backgroundColor:
                        state.pressed || isHovered(state) ? subtleBg : cardBg,
                      borderColor: strongBorder,
                    },
                    webCursor(),
                  ]}
                >
                  <Square size={9} color={textPrimary} fill={textPrimary} />
                  <Text style={[styles.headerStopCloseText, { color: textPrimary }]}>
                    Đóng & Ngắt Camera
                  </Text>
                </Pressable>
              )}

              <Pressable
                onPress={onClose}
                accessibilityLabel="Đóng Camera Sandbox"
                style={(state) => [
                  styles.closeBtn,
                  {
                    backgroundColor:
                      state.pressed || isHovered(state) ? subtleBg : 'transparent',
                  },
                  webCursor(),
                ]}
              >
                <X size={18} color={textSecondary} />
              </Pressable>
            </View>
          </View>

          {/* 2 Tabs */}
          <View style={[styles.tabBar, { borderBottomColor: borderCol, backgroundColor: cardBg }]}>
            <Pressable
              onPress={() => setActiveTab('LOCAL_CAMERA')}
              style={(state) => [
                styles.tabBtn,
                activeTab === 'LOCAL_CAMERA' && {
                  backgroundColor: surfaceBg,
                  borderColor: strongBorder,
                },
                activeTab !== 'LOCAL_CAMERA' &&
                  isHovered(state) && { backgroundColor: subtleBg },
                webCursor(),
              ]}
            >
              <Camera size={14} color={activeTab === 'LOCAL_CAMERA' ? textPrimary : textSecondary} />
              <Text
                style={[
                  styles.tabText,
                  {
                    color: activeTab === 'LOCAL_CAMERA' ? textPrimary : textSecondary,
                    fontWeight: activeTab === 'LOCAL_CAMERA' ? '700' : '500',
                  },
                ]}
              >
                Camera Cục bộ (RAM)
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setActiveTab('PRIVACY_AUDIT')}
              style={(state) => [
                styles.tabBtn,
                activeTab === 'PRIVACY_AUDIT' && {
                  backgroundColor: surfaceBg,
                  borderColor: strongBorder,
                },
                activeTab !== 'PRIVACY_AUDIT' &&
                  isHovered(state) && { backgroundColor: subtleBg },
                webCursor(),
              ]}
            >
              <ShieldCheck
                size={14}
                color={activeTab === 'PRIVACY_AUDIT' ? textPrimary : textSecondary}
              />
              <Text
                style={[
                  styles.tabText,
                  {
                    color: activeTab === 'PRIVACY_AUDIT' ? textPrimary : textSecondary,
                    fontWeight: activeTab === 'PRIVACY_AUDIT' ? '700' : '500',
                  },
                ]}
              >
                Kiểm toán Bảo mật (0% Cloud)
              </Text>
            </Pressable>
          </View>

          {/* Body */}
          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
          >
            {activeTab === 'LOCAL_CAMERA' ? (
              <View style={styles.tabSection}>
                {/* Commitment Strip */}
                <View style={[styles.commitmentBar, { backgroundColor: cardBg, borderColor: borderCol }]}>
                  <Lock size={13} color={textPrimary} />
                  <Text style={[styles.commitmentText, { color: textPrimary }]}>
                    RAM-ONLY SANDBOX • 0% tải video lên mây • 0 byte lưu ổ đĩa • Audio: TẮT
                  </Text>
                </View>

                {/* 16:9 Preview Stage */}
                <View
                  style={[
                    styles.viewport,
                    {
                      backgroundColor: isDark ? '#0D0D0F' : '#141416',
                      borderColor: strongBorder,
                    },
                  ]}
                >
                  {telemetry.state === 'LIVE_LOCAL' ? (
                    <View style={styles.liveVideoContainer}>
                      {Platform.OS === 'web' ? (
                        <video
                          ref={videoRef}
                          autoPlay
                          playsInline
                          muted
                          style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            transform: telemetry.mirrored ? 'scaleX(-1)' : 'none',
                            display: 'block',
                          }}
                        />
                      ) : (
                        <View style={styles.stageCenter}>
                          <Camera size={28} color="#E4E4E7" />
                          <Text style={styles.stageHintLight}>
                            Luồng Camera cục bộ đang hoạt động trên RAM
                          </Text>
                        </View>
                      )}

                      {/* Compact Monochrome HUD Overlay */}
                      {showHud && (
                        <View style={styles.hudOverlay} pointerEvents="none">
                          <View style={styles.hudRow}>
                            <View style={styles.hudPill}>
                              <Text style={styles.hudText}>
                                {telemetry.resolutionLabel} •{' '}
                                {telemetry.latestMetrics
                                  ? `${telemetry.latestMetrics.measuredFps} FPS`
                                  : `${telemetry.targetFps} FPS`}
                              </Text>
                            </View>
                            <View style={styles.hudPill}>
                              <Text style={styles.hudText}>
                                Ánh sáng: {formatLightingLabelVi(telemetry.latestMetrics?.lightingQuality)}
                              </Text>
                            </View>
                          </View>
                          <View style={styles.hudRow}>
                            <View style={styles.hudPill}>
                              <Text style={styles.hudText}>
                                RAM mẫu: {telemetry.latestMetrics ? `${telemetry.latestMetrics.ramBufferKb} KB` : '~2.3 KB'}
                              </Text>
                            </View>
                            <View style={styles.hudPill}>
                              <Text style={styles.hudText}>Cloud: 0 B • Disk: 0 B</Text>
                            </View>
                          </View>
                        </View>
                      )}
                    </View>
                  ) : telemetry.state === 'PAUSED_SHUTTER' ? (
                    <View style={[styles.shutterCurtain, { backgroundColor: isDark ? '#141416' : '#18181B' }]}>
                      <CameraOff size={32} color="#E4E4E7" strokeWidth={1.6} />
                      <Text style={styles.shutterTitle}>Màn trập riêng tư đang đóng</Text>
                      <Text style={styles.shutterSub}>
                        Tạm dừng đọc khung hình (track.enabled = false) • Vùng đệm RAM đã xóa về 0
                      </Text>
                    </View>
                  ) : telemetry.state === 'REQUESTING_PERMISSION' ? (
                    <View style={styles.stageCenter}>
                      <Camera size={28} color="#E4E4E7" strokeWidth={1.6} />
                      <Text style={styles.shutterTitle}>Đang xin quyền Camera cục bộ...</Text>
                      <Text style={styles.shutterSub}>
                        Chỉ yêu cầu luồng video (Audio đã khóa TẮT). Bạn có thể ngắt bất cứ lúc nào.
                      </Text>
                    </View>
                  ) : telemetry.state === 'ERROR' || !capability.supported ? (
                    <View style={styles.stageCenter}>
                      <ShieldAlert size={28} color="#F4F4F5" strokeWidth={1.7} />
                      <Text style={styles.shutterTitle}>
                        {telemetry.state === 'ERROR'
                          ? `Không thể bật Camera (${telemetry.lastErrorCode || 'ERROR'})`
                          : 'Môi trường chưa sẵn sàng WebRTC Camera'}
                      </Text>
                      <Text style={styles.shutterSub}>
                        {telemetry.lastErrorMessageVi || capability.guidanceVi}
                      </Text>
                      <Pressable
                        onPress={handleRecheckCapability}
                        style={(state) => [
                          styles.stageSecondaryBtn,
                          (state.pressed || isHovered(state)) && { opacity: 0.85 },
                          webCursor(),
                        ]}
                      >
                        <RefreshCw size={13} color="#111113" />
                        <Text style={styles.stageSecondaryBtnText}>Thử kiểm tra lại</Text>
                      </Pressable>
                    </View>
                  ) : (
                    /* OFF State */
                    <View style={styles.stageCenter}>
                      <View style={styles.offIconBadge}>
                        <Camera size={24} color="#F4F4F5" strokeWidth={1.7} />
                      </View>
                      <Text style={styles.shutterTitle}>Camera đang TẮT hoàn toàn</Text>
                      <Text style={styles.shutterSub}>
                        Kiến trúc Zero-Trust: Camera không bao giờ tự bật ngầm. Mọi khung hình chỉ nằm
                        trên vùng đệm RAM cục bộ (~2.3 KB), 0% tải lên máy chủ, 0 byte lưu ổ đĩa.
                      </Text>

                      {/* Device Picker when multiple webcams exist */}
                      {telemetry.availableDevices.length > 1 && (
                        <View style={styles.devicePickerWrap}>
                          {telemetry.availableDevices.map((dev) => {
                            const active = (selectedDeviceId || telemetry.availableDevices[0]?.deviceId) === dev.deviceId;
                            return (
                              <Pressable
                                key={dev.deviceId}
                                onPress={() => handleSelectDevice(dev.deviceId)}
                                style={[
                                  styles.deviceChip,
                                  {
                                    backgroundColor: active ? '#F4F4F5' : 'rgba(255,255,255,0.08)',
                                    borderColor: active ? '#F4F4F5' : 'rgba(255,255,255,0.18)',
                                  },
                                  webCursor(),
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.deviceChipText,
                                    { color: active ? '#111113' : '#E4E4E7' },
                                  ]}
                                  numberOfLines={1}
                                >
                                  {dev.label}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      )}

                      <Pressable
                        onPress={handleStartCamera}
                        disabled={isStarting}
                        style={(state) => [
                          styles.stagePrimaryBtn,
                          (state.pressed || isHovered(state)) && { opacity: 0.9 },
                          webCursor(isStarting ? 'not-allowed' : 'pointer'),
                        ]}
                      >
                        <Camera size={15} color="#111113" strokeWidth={2.1} />
                        <Text style={styles.stagePrimaryBtnText}>
                          {isStarting ? 'Đang khởi động...' : 'Bật Camera Cục bộ (RAM)'}
                        </Text>
                      </Pressable>

                      {/* Day 50 MediaPipe Readiness Badges */}
                      <View style={styles.readinessRow}>
                        <View style={styles.readinessChip}>
                          <Cpu size={11} color="#D4D4D8" />
                          <Text style={styles.readinessText}>
                            WebGL2: {capability.webgl2Ready ? 'Sẵn sàng' : 'Chưa hỗ trợ'}
                          </Text>
                        </View>
                        <View style={styles.readinessChip}>
                          <Cpu size={11} color="#D4D4D8" />
                          <Text style={styles.readinessText}>
                            WASM: {capability.wasmReady ? 'Sẵn sàng' : 'Chưa hỗ trợ'}
                          </Text>
                        </View>
                      </View>
                    </View>
                  )}
                </View>

                {/* Hardware Controls Row */}
                <View style={[styles.controlsBox, { backgroundColor: cardBg, borderColor: borderCol }]}>
                  <View style={styles.controlsMainRow}>
                    {telemetry.state === 'OFF' || telemetry.state === 'ERROR' ? (
                      <Pressable
                        onPress={handleStartCamera}
                        disabled={!capability.supported || isStarting}
                        style={(state) => [
                          styles.actionBtn,
                          {
                            backgroundColor: primaryBtnBg,
                            opacity: !capability.supported || isStarting ? 0.45 : state.pressed || isHovered(state) ? 0.88 : 1,
                          },
                          webCursor(!capability.supported || isStarting ? 'not-allowed' : 'pointer'),
                        ]}
                      >
                        <Camera size={14} color={primaryBtnText} />
                        <Text style={[styles.actionBtnText, { color: primaryBtnText }]}>
                          Bật Camera
                        </Text>
                      </Pressable>
                    ) : (
                      <Pressable
                        onPress={handleToggleShutter}
                        disabled={telemetry.state === 'REQUESTING_PERMISSION'}
                        style={(state) => [
                          styles.actionBtn,
                          {
                            backgroundColor:
                              state.pressed || isHovered(state) ? subtleBg : surfaceBg,
                            borderWidth: 1,
                            borderColor: strongBorder,
                          },
                          webCursor(),
                        ]}
                      >
                        {telemetry.state === 'PAUSED_SHUTTER' ? (
                          <Eye size={14} color={textPrimary} />
                        ) : (
                          <EyeOff size={14} color={textPrimary} />
                        )}
                        <Text style={[styles.actionBtnText, { color: textPrimary }]}>
                          {telemetry.state === 'PAUSED_SHUTTER' ? 'Mở màn trập' : 'Che màn trập'}
                        </Text>
                      </Pressable>
                    )}

                    {/* Prominent 1-Tap Hardware Kill Switch */}
                    <Pressable
                      onPress={handleKillHardware}
                      disabled={!isCameraActive}
                      style={(state) => [
                        styles.killActionBtn,
                        {
                          backgroundColor: isCameraActive ? primaryBtnBg : subtleBg,
                          opacity: !isCameraActive ? 0.45 : state.pressed || isHovered(state) ? 0.88 : 1,
                        },
                        webCursor(isCameraActive ? 'pointer' : 'not-allowed'),
                      ]}
                    >
                      <Square
                        size={11}
                        color={isCameraActive ? primaryBtnText : textMuted}
                        fill={isCameraActive ? primaryBtnText : textMuted}
                      />
                      <Text
                        style={[
                          styles.actionBtnText,
                          { color: isCameraActive ? primaryBtnText : textMuted },
                        ]}
                      >
                        Ngắt Vật lý Ngay (⌘⇧X)
                      </Text>
                    </Pressable>
                  </View>

                  {/* Secondary Controls: FPS Cap + Mirror + HUD */}
                  <View style={[styles.controlsSubRow, { borderTopColor: borderCol }]}>
                    <View style={styles.fpsGroup}>
                      <Text style={[styles.controlLabel, { color: textSecondary }]}>
                        Giới hạn FPS:
                      </Text>
                      {BATTERY_FPS_OPTIONS.map((fpsVal) => {
                        const selected = telemetry.targetFps === fpsVal;
                        return (
                          <Pressable
                            key={fpsVal}
                            onPress={() => cameraSandboxController.setTargetFps(fpsVal)}
                            style={[
                              styles.miniToggle,
                              {
                                backgroundColor: selected ? primaryBtnBg : surfaceBg,
                                borderColor: selected ? primaryBtnBg : borderCol,
                              },
                              webCursor(),
                            ]}
                          >
                            <Text
                              style={[
                                styles.miniToggleText,
                                { color: selected ? primaryBtnText : textPrimary },
                              ]}
                            >
                              {fpsVal}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <View style={styles.rightToggles}>
                      <Pressable
                        onPress={() => cameraSandboxController.setMirrored(!telemetry.mirrored)}
                        style={[
                          styles.miniToggle,
                          {
                            backgroundColor: telemetry.mirrored ? subtleBg : surfaceBg,
                            borderColor: telemetry.mirrored ? strongBorder : borderCol,
                          },
                          webCursor(),
                        ]}
                      >
                        <FlipHorizontal2 size={12} color={textPrimary} />
                        <Text style={[styles.miniToggleText, { color: textPrimary }]}>
                          Lật gương
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => setShowHud((prev) => !prev)}
                        style={[
                          styles.miniToggle,
                          {
                            backgroundColor: showHud ? subtleBg : surfaceBg,
                            borderColor: showHud ? strongBorder : borderCol,
                          },
                          webCursor(),
                        ]}
                      >
                        <Text style={[styles.miniToggleText, { color: textPrimary }]}>
                          HUD: {showHud ? 'Hiện' : 'Ẩn'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                </View>

                <Text style={[styles.footnote, { color: textMuted }]}>
                  Tự ngắt sau {Math.round(CAMERA_ZERO_TRUST_POLICY.hiddenTabAutoKillMs / 1000)}s khi rời tab • Tự ngắt sau{' '}
                  {Math.round(CAMERA_ZERO_TRUST_POLICY.idleAutoKillMs / 60_000)} phút nhàn rỗi • Đóng modal khi camera đang bật sẽ giữ đèn báo góc trên phải để bạn ngắt 1 chạm bất cứ lúc nào.
                </Text>
              </View>
            ) : (
              /* TAB 2: PRIVACY AUDIT */
              <View style={styles.tabSection}>
                {/* 4 Real-time Verification Tiles */}
                <View style={styles.statsGrid}>
                  <View style={[styles.statTile, { backgroundColor: cardBg, borderColor: borderCol }]}>
                    <Text style={[styles.statLabel, { color: textSecondary }]}>Video gửi lên mây</Text>
                    <Text style={[styles.statValue, { color: textPrimary }]}>
                      {telemetry.bytesSentToCloud} B
                    </Text>
                  </View>
                  <View style={[styles.statTile, { backgroundColor: cardBg, borderColor: borderCol }]}>
                    <Text style={[styles.statLabel, { color: textSecondary }]}>Khung hình lưu ổ đĩa</Text>
                    <Text style={[styles.statValue, { color: textPrimary }]}>
                      {telemetry.bytesPersistedToDisk} B
                    </Text>
                  </View>
                  <View style={[styles.statTile, { backgroundColor: cardBg, borderColor: borderCol }]}>
                    <Text style={[styles.statLabel, { color: textSecondary }]}>
                      Khung hình xử lý trên RAM
                    </Text>
                    <Text style={[styles.statValue, { color: textPrimary }]}>
                      {telemetry.totalFramesProcessedLocally}
                    </Text>
                  </View>
                  <View style={[styles.statTile, { backgroundColor: cardBg, borderColor: borderCol }]}>
                    <Text style={[styles.statLabel, { color: textSecondary }]}>Lượt chặn rò rỉ</Text>
                    <Text style={[styles.statValue, { color: textPrimary }]}>
                      {telemetry.blockedUploadAttempts}
                    </Text>
                  </View>
                </View>

                {/* Zero-Cloud Firewall Self-Test */}
                <View style={[styles.selfTestCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
                  <View style={styles.selfTestHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.sectionTitle, { color: textPrimary }]}>
                        Tường lửa Chống Rò rỉ 0% Cloud
                      </Text>
                      <Text style={[styles.sectionDesc, { color: textSecondary }]}>
                        Thử đẩy 1 gói tin chứa chuỗi data:image/jpeg & Uint8ClampedArray giả lập qua
                        assertZeroCloudCameraPayload để kiểm chứng tại chỗ.
                      </Text>
                    </View>
                    <Pressable
                      onPress={handleRunSelfTest}
                      style={(state) => [
                        styles.selfTestBtn,
                        {
                          backgroundColor: primaryBtnBg,
                          opacity: state.pressed || isHovered(state) ? 0.88 : 1,
                        },
                        webCursor(),
                      ]}
                    >
                      <ShieldCheck size={14} color={primaryBtnText} />
                      <Text style={[styles.selfTestBtnText, { color: primaryBtnText }]}>
                        🛡️ Tự kiểm tra Tường lửa 0% Cloud
                      </Text>
                    </Pressable>
                  </View>

                  {selfTestResult && (
                    <View
                      style={[
                        styles.selfTestResultBox,
                        { backgroundColor: surfaceBg, borderColor: strongBorder },
                      ]}
                    >
                      <Text style={[styles.selfTestBadge, { color: textPrimary }]}>
                        {selfTestResult.passed ? '[ĐÃ CHẶN 100%]' : '[CẢNH BÁO]'} •{' '}
                        {formatAuditTime(selfTestResult.testedAt)}
                      </Text>
                      <Text style={[styles.selfTestDetail, { color: textSecondary }]}>
                        Trường bị chặn: {selfTestResult.blockedFields.join(', ')} • Cloud: 0 B
                      </Text>
                    </View>
                  )}
                </View>

                {/* Session RAM Audit Log */}
                <View style={[styles.auditLogCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
                  <View style={[styles.auditLogHeader, { borderBottomColor: borderCol }]}>
                    <Text style={[styles.sectionTitle, { color: textPrimary }]}>
                      Nhật ký phiên trên RAM ({recentAuditEntries.length}/20 gần nhất)
                    </Text>
                    <Pressable
                      onPress={() => cameraSandboxController.clearAuditLog()}
                      style={(state) => [
                        styles.clearLogBtn,
                        {
                          backgroundColor:
                            state.pressed || isHovered(state) ? subtleBg : surfaceBg,
                          borderColor: borderCol,
                        },
                        webCursor(),
                      ]}
                    >
                      <Trash2 size={12} color={textSecondary} />
                      <Text style={[styles.clearLogText, { color: textSecondary }]}>
                        Xóa nhật ký RAM
                      </Text>
                    </Pressable>
                  </View>

                  {recentAuditEntries.length === 0 ? (
                    <Text style={[styles.emptyAuditText, { color: textMuted }]}>
                      Chưa có sự kiện nào trong phiên RAM hiện tại. Toàn bộ nhật ký chỉ lưu tạm
                      trên bộ nhớ RAM và không ghi vào AsyncStorage.
                    </Text>
                  ) : (
                    <View style={styles.auditList}>
                      {recentAuditEntries.map((entry) => (
                        <View
                          key={entry.id}
                          style={[styles.auditRow, { borderBottomColor: borderCol }]}
                        >
                          <Text style={[styles.auditTime, { color: textMuted }]}>
                            {formatAuditTime(entry.timestampMs)}
                          </Text>
                          <View style={[styles.auditEventPill, { backgroundColor: subtleBg }]}>
                            <Text style={[styles.auditEventText, { color: textPrimary }]}>
                              {entry.event}
                            </Text>
                          </View>
                          <Text style={[styles.auditDetailText, { color: textSecondary }]}>
                            {entry.detail}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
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
  modalCard: {
    width: '100%',
    maxWidth: 720,
    maxHeight: '90%',
    borderRadius: 18,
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
    gap: 12,
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    flex: 1,
  },
  headerIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  headerSub: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerStopCloseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  headerStopCloseText: {
    fontSize: 12,
    fontWeight: '600',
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
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 8,
    borderBottomWidth: 1,
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tabText: {
    fontSize: 13,
  },
  bodyScroll: {
    flexGrow: 0,
  },
  bodyContent: {
    padding: 16,
  },
  tabSection: {
    gap: 12,
  },
  commitmentBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  commitmentText: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.15,
    flex: 1,
  },
  viewport: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  liveVideoContainer: {
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  hudOverlay: {
    position: 'absolute',
    left: 10,
    right: 10,
    top: 10,
    bottom: 10,
    justifyContent: 'space-between',
  },
  hudRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  hudPill: {
    backgroundColor: 'rgba(17, 17, 19, 0.76)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  hudText: {
    color: '#F4F4F5',
    fontSize: 11.5,
    fontWeight: '600',
  },
  shutterCurtain: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 8,
  },
  stageCenter: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
    gap: 10,
  },
  offIconBadge: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterTitle: {
    color: '#F4F4F5',
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  shutterSub: {
    color: '#A1A1AA',
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center',
    maxWidth: 460,
  },
  stageHintLight: {
    color: '#E4E4E7',
    fontSize: 13,
    fontWeight: '500',
  },
  devicePickerWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    maxWidth: 480,
  },
  deviceChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: 220,
  },
  deviceChipText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  stagePrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F4F4F5',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 2,
  },
  stagePrimaryBtnText: {
    color: '#111113',
    fontSize: 13.5,
    fontWeight: '700',
  },
  stageSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F4F4F5',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
    marginTop: 4,
  },
  stageSecondaryBtnText: {
    color: '#111113',
    fontSize: 12.5,
    fontWeight: '700',
  },
  readinessRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  readinessChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  readinessText: {
    color: '#D4D4D8',
    fontSize: 11,
    fontWeight: '600',
  },
  controlsBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  controlsMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 9,
    flex: 1,
    minWidth: 140,
  },
  killActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 9,
    flex: 1.2,
    minWidth: 185,
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  controlsSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    gap: 8,
    flexWrap: 'wrap',
  },
  fpsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rightToggles: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  controlLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginRight: 2,
  },
  miniToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  miniToggleText: {
    fontSize: 12,
    fontWeight: '600',
  },
  footnote: {
    fontSize: 11.5,
    lineHeight: 16,
    textAlign: 'center',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statTile: {
    flex: 1,
    minWidth: 140,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
  statLabel: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  selfTestCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  selfTestHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  sectionTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  sectionDesc: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  selfTestBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 9,
  },
  selfTestBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  selfTestResultBox: {
    borderRadius: 9,
    borderWidth: 1,
    padding: 10,
    gap: 3,
  },
  selfTestBadge: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  selfTestDetail: {
    fontSize: 11.5,
  },
  auditLogCard: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  auditLogHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  clearLogBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
  },
  clearLogText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  emptyAuditText: {
    fontSize: 12,
    padding: 14,
    lineHeight: 18,
  },
  auditList: {
    paddingHorizontal: 14,
  },
  auditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    flexWrap: 'wrap',
  },
  auditTime: {
    fontSize: 11.5,
    fontWeight: '600',
    minWidth: 58,
  },
  auditEventPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  auditEventText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  auditDetailText: {
    fontSize: 12,
    flex: 1,
    minWidth: 180,
  },
});
