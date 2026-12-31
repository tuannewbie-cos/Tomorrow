// components/FaceMeshOverlayCanvas.tsx — Tomorrow v4.46 (Day 50 — Phase 4 Vision Lab)
// Ember Monochrome 60fps Retina <canvas> HUD for MediaPipe 478-Point Face Mesh.
// - Zero external drawing dependency (self-contained anatomical MediaPipe polylines & tesselation)
// - Strictly Ember Monochrome DESIGN.md aesthetic (no neon greens/purples):
//   + CONTOURS_IRIS (default): silver-muted face oval, crisp white eyes & lips, subtle amber iris rings
//   + FULL_TESSELATION: delicate 0.6px wireframe mesh + subtle anatomical contours
//   + LANDMARKS_DOTS: 478 micro-dots (1.1px) + fine iris crosshairs
//   + OFF: clears canvas cleanly while allowing background RAM telemetry
// - Mirror-synced (1 - pt.x) when preview is horizontally mirrored
// - Compact bottom-left monospace HUD pill inside preview viewport only
// - Clears canvas immediately on PAUSED_SHUTTER / IDLE / OFF

import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Platform, type ViewStyle } from 'react-native';
import {
  faceMeshController,
  type FaceLandmark3D,
  type FaceMeshOverlayMode,
  type FaceMeshRamSnapshot,
  type FaceMeshTelemetry,
} from '../services/faceMeshService';

export interface FaceMeshOverlayCanvasProps {
  active: boolean;
  mirrored: boolean;
  overlayMode: FaceMeshOverlayMode;
  telemetry: FaceMeshTelemetry;
}

// ==================== ANATOMICAL MEDIAPIPE 478-LANDMARK POLYLINES ====================

const FACE_OVAL_LOOP: readonly number[] = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
  397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
  172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109, 10,
];

const LEFT_EYEBROW_PATH: readonly number[] = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46];
const RIGHT_EYEBROW_PATH: readonly number[] = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];

const LEFT_EYE_LOOP: readonly number[] = [
  33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246, 33,
];
const RIGHT_EYE_LOOP: readonly number[] = [
  362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398, 362,
];

// MediaPipe Iris landmarks: Left (#468 center, #469..#472 ring), Right (#473 center, #474..#477 ring)
const LEFT_IRIS_LOOP: readonly number[] = [469, 470, 471, 472, 469];
const RIGHT_IRIS_LOOP: readonly number[] = [474, 475, 476, 477, 474];

const NOSE_BRIDGE_PATH: readonly number[] = [168, 6, 197, 195, 5, 4, 1, 19, 94, 2];
const NOSE_WINGS_PATH: readonly number[] = [98, 97, 2, 326, 327];

const OUTER_LIPS_LOOP: readonly number[] = [
  61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291,
  409, 270, 269, 267, 0, 37, 39, 40, 185, 61,
];
const INNER_LIPS_LOOP: readonly number[] = [
  78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308,
  415, 310, 311, 312, 13, 82, 81, 80, 191, 78,
];

// Structural triangulation web for FULL_TESSELATION (crisp, fast, lightweight)
const TESSELATION_WEB_PATHS: readonly (readonly number[])[] = [
  [10, 151, 9, 8, 168, 6, 197, 195, 5, 4, 1, 19, 94, 2, 164, 0, 11, 12, 13, 14, 15, 16, 17, 18, 200, 199, 175, 152],
  [234, 116, 117, 118, 100, 47, 114, 188, 122, 6, 351, 412, 343, 277, 329, 347, 346, 345, 454],
  [127, 34, 143, 111, 117, 118, 119, 120, 121, 128, 245, 193, 168, 417, 465, 357, 350, 349, 348, 347, 340, 372, 264, 356],
  [54, 104, 69, 108, 151, 337, 299, 333, 284],
  [21, 71, 68, 104, 69, 108, 151, 337, 299, 333, 298, 301, 251],
  [132, 215, 138, 135, 169, 170, 140, 171, 175, 396, 369, 395, 394, 364, 367, 435, 361],
  [93, 137, 123, 50, 101, 36, 203, 98, 2, 327, 423, 266, 330, 280, 352, 366, 323],
  [58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288],
  [172, 138, 192, 214, 212, 57, 61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 287, 432, 434, 416, 367, 397],
  [234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152],
  [454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152],
  [33, 130, 226, 110, 24, 23, 22, 26, 112, 243, 190, 56, 28, 27, 29, 30, 247, 33],
  [263, 359, 446, 339, 254, 253, 252, 256, 341, 463, 414, 286, 258, 257, 259, 260, 467, 263],
  [33, 50, 205, 206, 216, 57, 146, 91, 181, 84, 17, 18, 200, 199, 175],
  [263, 280, 425, 426, 436, 287, 375, 321, 405, 314, 17, 18, 200, 199, 175],
  [10, 67, 109, 108, 107, 66, 105, 63, 70, 156, 35, 31, 228, 229, 230, 231, 232, 233, 244, 189, 193],
  [10, 297, 338, 337, 336, 296, 334, 293, 300, 383, 265, 261, 448, 449, 450, 451, 452, 453, 464, 413, 417],
];

function mapPoint(
  landmarks: readonly FaceLandmark3D[],
  idx: number,
  width: number,
  height: number,
  mirrored: boolean
): { x: number; y: number } | null {
  if (idx < 0 || idx >= landmarks.length) return null;
  const pt = landmarks[idx];
  if (!pt) return null;
  const nx = mirrored ? 1 - pt.x : pt.x;
  return { x: nx * width, y: pt.y * height };
}

function drawPolyline(
  ctx: CanvasRenderingContext2D,
  landmarks: readonly FaceLandmark3D[],
  indices: readonly number[],
  width: number,
  height: number,
  mirrored: boolean
): void {
  let started = false;
  ctx.beginPath();
  for (let i = 0; i < indices.length; i++) {
    const p = mapPoint(landmarks, indices[i], width, height, mirrored);
    if (!p) continue;
    if (!started) {
      ctx.moveTo(p.x, p.y);
      started = true;
    } else {
      ctx.lineTo(p.x, p.y);
    }
  }
  if (started) {
    ctx.stroke();
  }
}

function drawCrosshair(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  arm: number
): void {
  ctx.beginPath();
  ctx.moveTo(x - arm, y);
  ctx.lineTo(x + arm, y);
  ctx.moveTo(x, y - arm);
  ctx.lineTo(x, y + arm);
  ctx.stroke();
}

function renderFaceMeshCanvas(
  canvas: HTMLCanvasElement,
  snapshot: FaceMeshRamSnapshot | null,
  overlayMode: FaceMeshOverlayMode,
  mirrored: boolean
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  const cssW = canvas.clientWidth || 640;
  const cssH = canvas.clientHeight || 360;
  const pixelW = Math.max(1, Math.round(cssW * dpr));
  const pixelH = Math.max(1, Math.round(cssH * dpr));

  if (canvas.width !== pixelW || canvas.height !== pixelH) {
    canvas.width = pixelW;
    canvas.height = pixelH;
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  if (
    overlayMode === 'OFF' ||
    !snapshot ||
    !snapshot.summary.faceDetected ||
    snapshot.landmarks.length === 0
  ) {
    return;
  }

  const pts = snapshot.landmarks;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (overlayMode === 'CONTOURS_IRIS') {
    // 1. Face Oval & Eyebrows — silver-muted Ember Monochrome
    ctx.strokeStyle = 'rgba(244, 244, 245, 0.35)';
    ctx.lineWidth = 1;
    drawPolyline(ctx, pts, FACE_OVAL_LOOP, cssW, cssH, mirrored);
    drawPolyline(ctx, pts, LEFT_EYEBROW_PATH, cssW, cssH, mirrored);
    drawPolyline(ctx, pts, RIGHT_EYEBROW_PATH, cssW, cssH, mirrored);
    drawPolyline(ctx, pts, NOSE_BRIDGE_PATH, cssW, cssH, mirrored);
    drawPolyline(ctx, pts, NOSE_WINGS_PATH, cssW, cssH, mirrored);

    // 2. Eyes & Lips — crisp monochrome highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 1.25;
    drawPolyline(ctx, pts, LEFT_EYE_LOOP, cssW, cssH, mirrored);
    drawPolyline(ctx, pts, RIGHT_EYE_LOOP, cssW, cssH, mirrored);
    drawPolyline(ctx, pts, OUTER_LIPS_LOOP, cssW, cssH, mirrored);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.50)';
    ctx.lineWidth = 1;
    drawPolyline(ctx, pts, INNER_LIPS_LOOP, cssW, cssH, mirrored);

    // 3. Iris rings — subtle Ember amber accent (#D97706)
    if (pts.length >= 478) {
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.85)';
      ctx.lineWidth = 1.2;
      drawPolyline(ctx, pts, LEFT_IRIS_LOOP, cssW, cssH, mirrored);
      drawPolyline(ctx, pts, RIGHT_IRIS_LOOP, cssW, cssH, mirrored);

      const leftCenter = mapPoint(pts, 468, cssW, cssH, mirrored);
      const rightCenter = mapPoint(pts, 473, cssW, cssH, mirrored);
      ctx.fillStyle = 'rgba(217, 119, 6, 0.9)';
      if (leftCenter) {
        ctx.beginPath();
        ctx.arc(leftCenter.x, leftCenter.y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (rightCenter) {
        ctx.beginPath();
        ctx.arc(rightCenter.x, rightCenter.y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return;
  }

  if (overlayMode === 'FULL_TESSELATION') {
    // Ultra-fine 478 wireframe grid (0.6px, opacity 0.22)
    ctx.strokeStyle = 'rgba(244, 244, 245, 0.22)';
    ctx.lineWidth = 0.6;
    for (let i = 0; i < TESSELATION_WEB_PATHS.length; i++) {
      drawPolyline(ctx, pts, TESSELATION_WEB_PATHS[i], cssW, cssH, mirrored);
    }

    // Fine point vertices
    ctx.fillStyle = 'rgba(244, 244, 245, 0.32)';
    for (let i = 0; i < pts.length; i++) {
      const p = mapPoint(pts, i, cssW, cssH, mirrored);
      if (!p) continue;
      ctx.fillRect(p.x - 0.5, p.y - 0.5, 1, 1);
    }

    // Subtle anatomical contours on top
    ctx.strokeStyle = 'rgba(244, 244, 245, 0.42)';
    ctx.lineWidth = 0.9;
    drawPolyline(ctx, pts, FACE_OVAL_LOOP, cssW, cssH, mirrored);
    drawPolyline(ctx, pts, LEFT_EYE_LOOP, cssW, cssH, mirrored);
    drawPolyline(ctx, pts, RIGHT_EYE_LOOP, cssW, cssH, mirrored);
    drawPolyline(ctx, pts, OUTER_LIPS_LOOP, cssW, cssH, mirrored);

    if (pts.length >= 478) {
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.8)';
      ctx.lineWidth = 1;
      drawPolyline(ctx, pts, LEFT_IRIS_LOOP, cssW, cssH, mirrored);
      drawPolyline(ctx, pts, RIGHT_IRIS_LOOP, cssW, cssH, mirrored);
    }
    return;
  }

  if (overlayMode === 'LANDMARKS_DOTS') {
    // 478 micro-dots (1.1px radius)
    ctx.fillStyle = 'rgba(244, 244, 245, 0.65)';
    for (let i = 0; i < pts.length; i++) {
      const p = mapPoint(pts, i, cssW, cssH, mirrored);
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine iris crosshairs in Ember accent
    if (pts.length >= 478) {
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.9)';
      ctx.lineWidth = 1.1;
      const leftCenter = mapPoint(pts, 468, cssW, cssH, mirrored);
      const rightCenter = mapPoint(pts, 473, cssW, cssH, mirrored);
      if (leftCenter) drawCrosshair(ctx, leftCenter.x, leftCenter.y, 6);
      if (rightCenter) drawCrosshair(ctx, rightCenter.x, rightCenter.y, 6);
    }
  }
}

function formatSignedDeg(val: number): string {
  const rounded = Math.round(val);
  return rounded >= 0 ? `+${rounded}°` : `${rounded}°`;
}

export const FaceMeshOverlayCanvas: React.FC<FaceMeshOverlayCanvasProps> = ({
  active,
  mirrored,
  overlayMode,
  telemetry,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const latestSnapshotRef = useRef<FaceMeshRamSnapshot | null>(null);
  const rafRef = useRef<number | null>(null);

  const isTracking =
    active &&
    (telemetry.state === 'TRACKING_GPU' || telemetry.state === 'TRACKING_CPU');

  // Subscribe directly to RAM snapshots and schedule 60fps canvas redraws
  useEffect(() => {
    if (Platform.OS !== 'web') return;

    const scheduleDraw = () => {
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        if (!canvasRef.current) return;
        const canRender =
          active &&
          (telemetry.state === 'TRACKING_GPU' || telemetry.state === 'TRACKING_CPU');
        renderFaceMeshCanvas(
          canvasRef.current,
          canRender ? latestSnapshotRef.current : null,
          overlayMode,
          mirrored
        );
      });
    };

    if (!active || telemetry.state === 'PAUSED_SHUTTER' || telemetry.state === 'IDLE') {
      latestSnapshotRef.current = null;
      if (canvasRef.current) {
        renderFaceMeshCanvas(canvasRef.current, null, 'OFF', mirrored);
      }
      return;
    }

    latestSnapshotRef.current = faceMeshController.getLatestRamSnapshot();
    scheduleDraw();

    const unsub = faceMeshController.subscribeFaceMeshSnapshot(
      'day50-overlay-canvas-hud',
      (snap) => {
        latestSnapshotRef.current = snap;
        scheduleDraw();
      }
    );

    return () => {
      unsub();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (canvasRef.current) {
        const ctx = canvasRef.current.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
        }
      }
    };
  }, [active, mirrored, overlayMode, telemetry.state]);

  const summary = telemetry.latestSummary;
  const hudLine =
    isTracking && summary?.faceDetected
      ? `${summary.landmarkCount} PTS • ${telemetry.delegate} • ${telemetry.effectiveFps} FPS • YAW ${formatSignedDeg(
          summary.headPose.yawDeg
        )} PITCH ${formatSignedDeg(summary.headPose.pitchDeg)}`
      : null;

  return (
    <View style={styles.overlayRoot} pointerEvents="none">
      {Platform.OS === 'web' && (
        <canvas
          ref={canvasRef}
          style={{
            width: '100%',
            height: '100%',
            display: 'block',
            pointerEvents: 'none',
          }}
        />
      )}

      {hudLine && (
        <View style={styles.bottomLeftHud}>
          <Text
            style={[
              styles.bottomLeftHudText,
              Platform.OS === 'web'
                ? ({
                    fontFamily:
                      "'JetBrains Mono', 'SF Mono', Menlo, Monaco, Consolas, monospace",
                  } as unknown as ViewStyle)
                : undefined,
            ]}
            numberOfLines={1}
          >
            {hudLine}
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  overlayRoot: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 8,
  },
  bottomLeftHud: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    backgroundColor: 'rgba(12, 12, 14, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  bottomLeftHudText: {
    color: 'rgba(244, 244, 245, 0.90)',
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.35,
  },
});
