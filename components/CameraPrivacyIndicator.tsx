// components/CameraPrivacyIndicator.tsx — Tomorrow v4.46 (Day 50 — Phase 4 Vision Lab)
// Conditional Zero-Trust Hardware Camera + Face Mesh 478 Status Pill & 1-Tap Physical Kill Switch.
// STRICT DESIGN.md GUARD:
// - Returns null (0px) when camera state is 'OFF' or 'ERROR' (100% clean default UI!).
// - ONLY renders when MediaStream is active ('LIVE_LOCAL' | 'PAUSED_SHUTTER' | 'REQUESTING_PERMISSION').
// - When Face Mesh 478 is tracking, shows compact label: "CAM CỤC BỘ • MESH 478 • 0% CLOUD" + "■ Ngắt".
// - Registers global Cmd+Shift+X (Ctrl+Shift+X) emergency kill switch ONLY while active,
//   synchronously disposing both Face Mesh RAM & Camera Sandbox hardware tracks.

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
  type PressableStateCallbackType,
  type ViewStyle,
} from 'react-native';
import { Square } from 'lucide-react-native';
import { ThemeColors, DARK_THEME } from '../constants/theme';
import {
  cameraSandboxController,
  type CameraPrivacyTelemetry,
} from '../services/cameraSandboxService';
import {
  faceMeshController,
  type FaceMeshTelemetry,
} from '../services/faceMeshService';
import {
  localFaceIdEngine,
  type FaceIdVerificationSnapshot,
  type LocalFaceIdProfile,
} from '../services/localFaceIdService';

export interface CameraPrivacyIndicatorProps {
  onOpenStudio: () => void;
  onOpenLocalFaceId?: () => void;
  theme?: ThemeColors;
}

type WebPressableState = PressableStateCallbackType & { hovered?: boolean };
const isHovered = (state: PressableStateCallbackType): boolean =>
  Boolean((state as WebPressableState).hovered);
const webCursor = (): ViewStyle | false =>
  Platform.OS === 'web' && ({ cursor: 'pointer' } as unknown as ViewStyle);

export const CameraPrivacyIndicator: React.FC<CameraPrivacyIndicatorProps> = ({
  onOpenStudio,
  onOpenLocalFaceId,
  theme = DARK_THEME,
}) => {
  const [telemetry, setTelemetry] = useState<CameraPrivacyTelemetry>(() =>
    cameraSandboxController.getTelemetry()
  );
  const [meshTelemetry, setMeshTelemetry] = useState<FaceMeshTelemetry>(() =>
    faceMeshController.getTelemetry()
  );
  const [faceIdSnap, setFaceIdSnap] = useState<FaceIdVerificationSnapshot>(() =>
    localFaceIdEngine.getSnapshot()
  );
  const [faceIdProfile, setFaceIdProfile] = useState<LocalFaceIdProfile | null>(() =>
    localFaceIdEngine.getProfile()
  );

  useEffect(() => {
    const unsubCam = cameraSandboxController.subscribeTelemetry((next) => {
      setTelemetry(next);
    });
    const unsubMesh = faceMeshController.subscribeTelemetry((next) => {
      setMeshTelemetry(next);
    });
    const unsubFace = localFaceIdEngine.subscribeSnapshot((next) => {
      setFaceIdSnap(next);
    });
    const unsubProfile = localFaceIdEngine.subscribeProfile((next) => {
      setFaceIdProfile(next);
    });
    return () => {
      unsubCam();
      unsubMesh();
      unsubFace();
      unsubProfile();
    };
  }, []);

  const isActive =
    telemetry.state === 'LIVE_LOCAL' ||
    telemetry.state === 'PAUSED_SHUTTER' ||
    telemetry.state === 'REQUESTING_PERMISSION';

  // Phím tắt ngắt cứng toàn cục Cmd + Shift + X (CHỈ lắng nghe khi camera đang hoạt động)
  useEffect(() => {
    if (!isActive || Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }
    const handleEmergencyKey = (e: KeyboardEvent) => {
      const hasModifier = e.metaKey || e.ctrlKey;
      if (hasModifier && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        e.stopPropagation();
        faceMeshController.disposeFaceMesh('hardware_kill_switch');
        cameraSandboxController.killCamera('hardware_kill_switch');
      }
    };
    window.addEventListener('keydown', handleEmergencyKey, true);
    return () => {
      window.removeEventListener('keydown', handleEmergencyKey, true);
    };
  }, [isActive]);

  // Inject minimal pulse keyframes once on web while active
  useEffect(() => {
    if (!isActive || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const styleId = 'tmr-camera-indicator-css';
    if (document.getElementById(styleId)) return;
    const styleEl = document.createElement('style');
    styleEl.id = styleId;
    styleEl.textContent = `
      @keyframes tmr-cam-dot-pulse {
        0%, 100% { opacity: 1; transform: scale(1); }
        50% { opacity: 0.45; transform: scale(0.86); }
      }
      .tmr-cam-dot-live {
        animation: tmr-cam-dot-pulse 1.8s ease-in-out infinite;
      }
    `;
    document.head.appendChild(styleEl);
  }, [isActive]);

  // Zero-clutter guarantee: return null when OFF or ERROR
  if (!isActive) {
    return null;
  }

  const isDark = theme.mode === 'dark';
  const isLive = telemetry.state === 'LIVE_LOCAL';
  const isPaused = telemetry.state === 'PAUSED_SHUTTER';

  const pillBg = isDark ? 'rgba(20, 20, 22, 0.94)' : 'rgba(255, 255, 255, 0.96)';
  const pillBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(9, 9, 11, 0.14)';
  const textPrimary = isDark ? '#F4F4F5' : '#111113';
  const dividerColor = isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(9, 9, 11, 0.12)';
  const killBg = isDark ? '#27272A' : '#F4F4F5';
  const killHoverBg = isDark ? '#3F3F46' : '#E4E4E7';

  const isMeshActive =
    meshTelemetry.state === 'TRACKING_GPU' ||
    meshTelemetry.state === 'TRACKING_CPU' ||
    meshTelemetry.state === 'NO_FACE' ||
    meshTelemetry.state === 'LOADING_MODEL';

  const statusText = isLive
    ? isMeshActive
      ? 'CAM CỤC BỘ • MESH 478 • 0% CLOUD'
      : 'CAM CỤC BỘ • 0% CLOUD'
    : isPaused
    ? 'MÀN TRẬP ĐÓNG • 0% CLOUD'
    : 'ĐANG XIN QUYỀN CAM...';

  const showFaceIdChip = Boolean(
    isLive && faceIdProfile && faceIdProfile.shieldConfig.enabled
  );

  const faceIdChipText =
    faceIdSnap.status === 'SHOULDER_SURFING'
      ? '⚠ 2 người'
      : faceIdSnap.status === 'STRANGER_DETECTED' || faceIdSnap.shieldActive
      ? '🔒 Đã che'
      : faceIdSnap.status === 'OWNER_AWAY'
      ? '○ Vắng mặt'
      : faceIdSnap.status === 'OWNER_VERIFIED'
      ? '✓ Chủ nhân'
      : '◌ Face ID';

  return (
    <View
      pointerEvents="box-none"
      style={styles.floatingWrap}
    >
      <View
        style={[
          styles.pillContainer,
          {
            backgroundColor: pillBg,
            borderColor: pillBorder,
          },
          Platform.OS === 'web'
            ? ({
                boxShadow: isDark
                  ? '0 8px 24px rgba(0, 0, 0, 0.45)'
                  : '0 8px 24px rgba(0, 0, 0, 0.10)',
              } as unknown as ViewStyle)
            : undefined,
        ]}
      >
        <Pressable
          onPress={onOpenStudio}
          accessibilityRole="button"
          accessibilityLabel="Mở Camera Sandbox Cục bộ"
          style={(state) => [
            styles.statusPart,
            (state.pressed || isHovered(state)) && {
              backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
            },
            webCursor(),
          ]}
        >
          {isLive ? (
            Platform.OS === 'web' ? (
              <View
                style={[
                  styles.liveDot,
                  {
                    backgroundColor: isDark ? '#F4F4F5' : '#111113',
                    boxShadow: isDark
                      ? '0 0 8px rgba(244, 244, 245, 0.7)'
                      : '0 0 6px rgba(17, 17, 19, 0.35)',
                  } as unknown as ViewStyle,
                ]}
                // @ts-ignore web className for subtle GPU pulse
                className="tmr-cam-dot-live"
              />
            ) : (
              <View
                style={[
                  styles.liveDot,
                  { backgroundColor: isDark ? '#F4F4F5' : '#111113' },
                ]}
              />
            )
          ) : (
            <View
              style={[
                styles.pausedDot,
                { borderColor: isDark ? '#A1A1AA' : '#52525B' },
              ]}
            />
          )}

          <Text style={[styles.statusLabel, { color: textPrimary }]} numberOfLines={1}>
            {statusText}
          </Text>
        </Pressable>

        {showFaceIdChip && (
          <>
            <View style={[styles.verticalDivider, { backgroundColor: dividerColor }]} />
            <Pressable
              onPress={onOpenLocalFaceId || onOpenStudio}
              accessibilityRole="button"
              accessibilityLabel="Mở Nhận diện Chủ nhân cục bộ (Local Face ID)"
              style={(state) => [
                styles.faceIdChip,
                (state.pressed || isHovered(state)) && {
                  backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)',
                },
                webCursor(),
              ]}
            >
              <Text style={[styles.faceIdChipText, { color: textPrimary }]} numberOfLines={1}>
                {faceIdChipText}
              </Text>
            </Pressable>
          </>
        )}

        <View style={[styles.verticalDivider, { backgroundColor: dividerColor }]} />

        <Pressable
          onPress={() => {
            faceMeshController.disposeFaceMesh('hardware_kill_switch');
            cameraSandboxController.killCamera('hardware_kill_switch');
          }}
          accessibilityRole="button"
          accessibilityLabel="Ngắt vật lý Camera ngay (Cmd+Shift+X)"
          style={(state) => [
            styles.killBtn,
            {
              backgroundColor:
                state.pressed || isHovered(state) ? killHoverBg : killBg,
            },
            webCursor(),
          ]}
        >
          <Square
            size={9}
            color={textPrimary}
            fill={textPrimary}
            strokeWidth={2}
          />
          <Text style={[styles.killBtnText, { color: textPrimary }]}>Ngắt</Text>
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  floatingWrap: {
    position: 'absolute',
    top: 68,
    right: 16,
    zIndex: 920,
    alignItems: 'flex-end',
  },
  pillContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 999,
    paddingLeft: 4,
    paddingRight: 4,
    paddingVertical: 3,
    gap: 4,
  },
  statusPart: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  pausedDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
    borderWidth: 1.6,
    backgroundColor: 'transparent',
  },
  statusLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  verticalDivider: {
    width: 1,
    height: 16,
  },
  killBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  killBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  faceIdChip: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
  },
  faceIdChipText: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.15,
  },
});
