"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type WheelEvent,
} from "react";
import {
  AlertTriangle,
  Box,
  Compass,
  Cpu,
  DoorOpen,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Sun,
  Thermometer,
  Wind,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type {
  DeviceStatusInfo,
  GpsPosition,
  TelemetryRow,
} from "@/lib/telemetry/types";
import { useReverseGeocode } from "@/lib/telemetry/useReverseGeocode";
import {
  degreesToCompass16,
  formatTimestamp,
  isFiniteNumber,
} from "@/lib/telemetry/utils";

type Vec3 = [number, number, number];

interface Face3D {
  pts: Vec3[];
  color: [number, number, number];
  alpha?: number;
  emissive?: number;
  zBias?: number;
}

type SensorPartId = "anemometer" | "sht_uv" | "wind_vane" | "enclosure" | "tripod";

interface ProjectedPin {
  id: SensorPartId;
  sx: number;
  sy: number;
  radius: number;
  depth: number;
}

interface Meteora3DLiveTwinProps {
  deviceStatus: DeviceStatusInfo;
  latestData: TelemetryRow | null;
  gpsPosition: GpsPosition | null;
  realtimeConnected: boolean;
}

const CAMERA_PRESETS: Record<
  SensorPartId,
  { yaw: number; pitch: number; zoom: number; label: string }
> = {
  anemometer: { yaw: -0.24, pitch: 0.22, zoom: 1.38, label: "Anemometer" },
  sht_uv: { yaw: 0.36, pitch: 0.14, zoom: 1.42, label: "SHT31 + UV" },
  wind_vane: { yaw: -0.52, pitch: 0.12, zoom: 1.42, label: "Wind Vane" },
  enclosure: { yaw: 0.04, pitch: 0.04, zoom: 1.48, label: "ESP32 & GPS" },
  tripod: { yaw: -0.38, pitch: 0.14, zoom: 1.0, label: "Full Station" },
};

function rotatePoint(p: Vec3, yaw: number, pitch: number): Vec3 {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);

  const x1 = p[0] * cy + p[2] * sy;
  const y1 = p[1];
  const z1 = -p[0] * sy + p[2] * cy;

  const x2 = x1;
  const y2 = y1 * cp - z1 * sp;
  const z2 = y1 * sp + z1 * cp;
  return [x2, y2, z2];
}

function addBox(
  faces: Face3D[],
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  color: [number, number, number],
  emissive = 0,
  zBias = 0
) {
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;
  const v: Vec3[] = [
    [cx - hx, cy - hy, cz - hz],
    [cx + hx, cy - hy, cz - hz],
    [cx + hx, cy + hy, cz - hz],
    [cx - hx, cy + hy, cz - hz],
    [cx - hx, cy - hy, cz + hz],
    [cx + hx, cy - hy, cz + hz],
    [cx + hx, cy + hy, cz + hz],
    [cx - hx, cy + hy, cz + hz],
  ];
  const quads = [
    [4, 5, 6, 7],
    [1, 0, 3, 2],
    [0, 4, 7, 3],
    [5, 1, 2, 6],
    [3, 2, 6, 7],
    [0, 1, 5, 4],
  ];
  for (const q of quads) {
    faces.push({
      pts: [v[q[0]], v[q[1]], v[q[2]], v[q[3]]],
      color,
      emissive,
      zBias,
    });
  }
}

function addCylinder(
  faces: Face3D[],
  p1: Vec3,
  p2: Vec3,
  radius: number,
  segments: number,
  color: [number, number, number],
  emissive = 0,
  zBias = 0
) {
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const dz = p2[2] - p1[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const uz = dz / len;

  const ref: Vec3 = Math.abs(uy) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let bx = uy * ref[2] - uz * ref[1];
  let by = uz * ref[0] - ux * ref[2];
  let bz = ux * ref[1] - uy * ref[0];
  const bLen = Math.hypot(bx, by, bz) || 1;
  bx /= bLen;
  by /= bLen;
  bz /= bLen;

  const cx = uy * bz - uz * by;
  const cy = uz * bx - ux * bz;
  const cz = ux * by - uy * bx;

  const ring1: Vec3[] = [];
  const ring2: Vec3[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const ca = Math.cos(a) * radius;
    const sa = Math.sin(a) * radius;
    const ox = bx * ca + cx * sa;
    const oy = by * ca + cy * sa;
    const oz = bz * ca + cz * sa;
    ring1.push([p1[0] + ox, p1[1] + oy, p1[2] + oz]);
    ring2.push([p2[0] + ox, p2[1] + oy, p2[2] + oz]);
  }

  for (let i = 0; i < segments; i++) {
    const ni = (i + 1) % segments;
    faces.push({
      pts: [ring1[i], ring1[ni], ring2[ni], ring2[i]],
      color,
      emissive,
      zBias,
    });
  }
  faces.push({ pts: ring1, color, emissive, zBias });
  faces.push({ pts: [...ring2].reverse(), color, emissive, zBias });
}

function rotateAroundHingeY(p: Vec3, hingeX: number, hingeZ: number, angle: number): Vec3 {
  const dx = p[0] - hingeX;
  const dz = p[2] - hingeZ;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [hingeX + dx * c - dz * s, p[1], hingeZ + dx * s + dz * c];
}

function addHingedBox(
  faces: Face3D[],
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  hingeX: number,
  hingeZ: number,
  hingeAngle: number,
  color: [number, number, number],
  emissive = 0
) {
  const startIdx = faces.length;
  addBox(faces, cx, cy, cz, sx, sy, sz, color, emissive);
  if (Math.abs(hingeAngle) > 0.001) {
    for (let i = startIdx; i < faces.length; i++) {
      faces[i].pts = faces[i].pts.map((pt) =>
        rotateAroundHingeY(pt, hingeX, hingeZ, hingeAngle)
      );
    }
  }
}

function addHingedCylinder(
  faces: Face3D[],
  p1: Vec3,
  p2: Vec3,
  radius: number,
  segments: number,
  hingeX: number,
  hingeZ: number,
  hingeAngle: number,
  color: [number, number, number],
  emissive = 0
) {
  const startIdx = faces.length;
  addCylinder(faces, p1, p2, radius, segments, color, emissive);
  if (Math.abs(hingeAngle) > 0.001) {
    for (let i = startIdx; i < faces.length; i++) {
      faces[i].pts = faces[i].pts.map((pt) =>
        rotateAroundHingeY(pt, hingeX, hingeZ, hingeAngle)
      );
    }
  }
}

export default function Meteora3DLiveTwin({
  deviceStatus,
  latestData,
  gpsPosition,
  realtimeConnected,
}: Meteora3DLiveTwinProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pinsRef = useRef<ProjectedPin[]>([]);
  const [hoveredPart, setHoveredPart] = useState<SensorPartId | null>(null);
  const [pinnedPart, setPinnedPart] = useState<SensorPartId | null>(null);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [autoRotate, setAutoRotate] = useState(true);
  const [boxOpen, setBoxOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoomPct, setZoomPct] = useState(100);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await stageRef.current?.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore fullscreen denial
    }
  }

  const geoPlace = useReverseGeocode(
    gpsPosition?.latitude,
    gpsPosition?.longitude
  );

  const online = deviceStatus.online;
  const liveTemp =
    online && isFiniteNumber(latestData?.temperature)
      ? latestData.temperature
      : null;
  const liveHum =
    online && isFiniteNumber(latestData?.humidity) ? latestData.humidity : null;
  const liveWindMs =
    online && isFiniteNumber(latestData?.wind_speed)
      ? latestData.wind_speed
      : null;
  const liveWindDeg =
    online && isFiniteNumber(latestData?.wind_direction)
      ? latestData.wind_direction
      : null;
  const liveWindInfo = useMemo(
    () => degreesToCompass16(liveWindDeg),
    [liveWindDeg]
  );
  const liveUv =
    online &&
    isFiniteNumber(latestData?.uv_index) &&
    latestData?.uv_calibrated !== false
      ? latestData.uv_index
      : null;
  const liveBat =
    online && isFiniteNumber(deviceStatus.batteryVoltage)
      ? deviceStatus.batteryVoltage
      : null;

  const faults = useMemo(() => {
    if (!online || !latestData) {
      return { sht31: false, windVane: false, gps: false, uv: false, any: false };
    }
    const sht31 = liveTemp === null || liveHum === null;
    const windVane = liveWindDeg === null;
    const gps =
      latestData.satellites === null || latestData.satellites === undefined;
    const uv = latestData.uv_calibrated !== false && liveUv === null;
    return { sht31, windVane, gps, uv, any: sht31 || windVane || gps || uv };
  }, [online, latestData, liveTemp, liveHum, liveWindDeg, liveUv]);

  // Keep live telemetry in a ref so the 120fps render loop never restarts on data updates
  const liveRef = useRef({
    online: false,
    wifiConnected: false,
    windSpeedMs: 0,
    windDirRad: 0,
    anyFault: false,
    shtFault: false,
    wvFault: false,
    gpsFault: false,
    activeHighlight: null as SensorPartId | null,
    autoRotate: true,
    boxOpen: false,
  });

  liveRef.current = {
    online,
    wifiConnected: deviceStatus.wifiConnected,
    windSpeedMs: liveWindMs ?? 0,
    windDirRad: ((liveWindDeg ?? 0) * Math.PI) / 180,
    anyFault: faults.any,
    shtFault: faults.sht31,
    wvFault: faults.windVane,
    gpsFault: faults.gps,
    activeHighlight: hoveredPart ?? pinnedPart,
    autoRotate,
    boxOpen,
  };

  const camRef = useRef({
    yaw: -0.42,
    pitch: 0.14,
    zoom: 1.0,
    targetYaw: null as number | null,
    targetPitch: null as number | null,
    targetZoom: null as number | null,
    dragging: false,
    dragMoved: false,
    lastX: 0,
    lastY: 0,
    velYaw: 0.0032,
    velPitch: 0,
    cupAngle: 0,
    vaneAngle: 0,
    lidAngle: 0,
  });

  function toggleBoxOpen() {
    setBoxOpen((prev) => {
      const next = !prev;
      const cam = camRef.current;
      if (next) {
        cam.targetYaw = 0.04;
        cam.targetPitch = 0.04;
        cam.targetZoom = 1.56;
        cam.velYaw = 0;
        cam.velPitch = 0;
        setAutoRotate(false);
        setPinnedPart("enclosure");
        setZoomPct(156);
      } else {
        cam.targetYaw = -0.42;
        cam.targetPitch = 0.14;
        cam.targetZoom = 1.0;
        setZoomPct(100);
      }
      return next;
    });
  }

  function focusPreset(id: SensorPartId) {
    const p = CAMERA_PRESETS[id];
    const cam = camRef.current;
    cam.targetYaw = p.yaw;
    cam.targetPitch = p.pitch;
    cam.targetZoom = p.zoom;
    cam.velYaw = 0;
    cam.velPitch = 0;
    setAutoRotate(id === "tripod");
    setPinnedPart(id === "tripod" ? null : id);
    setZoomPct(Math.round(p.zoom * 100));
  }

  function adjustZoom(delta: number) {
    const cam = camRef.current;
    const next = Math.max(0.75, Math.min(1.65, (cam.targetZoom ?? cam.zoom) + delta));
    cam.targetZoom = next;
    setZoomPct(Math.round(next * 100));
  }

  function resetCamera() {
    setBoxOpen(false);
    focusPreset("tripod");
    setAutoRotate(true);
    setPinnedPart(null);
    setHoveredPart(null);
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let viewW = 900;
    let viewH = 620;
    let isVisible = true;
    let lastNow = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      viewW = Math.max(320, Math.floor(rect.width || 900));
      viewH = Math.max(460, Math.floor(rect.height || 620));
      canvas.width = Math.floor(viewW * dpr);
      canvas.height = Math.floor(viewH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize, { passive: true });

    const lightDir: Vec3 = [0.46, -0.62, 0.64];
    const lLen = Math.hypot(lightDir[0], lightDir[1], lightDir[2]);
    lightDir[0] /= lLen;
    lightDir[1] /= lLen;
    lightDir[2] /= lLen;

    const matteBlack: [number, number, number] = [34, 41, 50];
    const satinCharcoal: [number, number, number] = [52, 62, 76];
    const obsidianDark: [number, number, number] = [23, 29, 37];
    const anodizedTrim: [number, number, number] = [82, 96, 114];
    const shieldBlack: [number, number, number] = [44, 54, 68];

    const render = (now: number) => {
      if (!isVisible) {
        raf = 0;
        return;
      }
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      const dtScale = rawDt * 60;

      const cam = camRef.current;
      const live = liveRef.current;

      // Smooth camera preset interpolation
      if (!cam.dragging && cam.targetYaw !== null && cam.targetPitch !== null) {
        const ease = 1 - Math.pow(0.86, dtScale);
        cam.yaw += (cam.targetYaw - cam.yaw) * ease;
        cam.pitch += (cam.targetPitch - cam.pitch) * ease;
        if (
          Math.abs(cam.targetYaw - cam.yaw) < 0.004 &&
          Math.abs(cam.targetPitch - cam.pitch) < 0.004
        ) {
          cam.targetYaw = null;
          cam.targetPitch = null;
        }
      } else if (!cam.dragging) {
        cam.yaw += cam.velYaw * dtScale;
        cam.pitch += cam.velPitch * dtScale;
        cam.pitch = Math.max(-0.52, Math.min(0.52, cam.pitch));
        const damping = Math.pow(0.95, dtScale);
        const idleTarget = live.autoRotate ? 0.0026 : 0;
        cam.velYaw = cam.velYaw * damping + idleTarget * (1 - damping);
        cam.velPitch *= damping;
      }

      if (cam.targetZoom !== null) {
        const ease = 1 - Math.pow(0.84, dtScale);
        cam.zoom += (cam.targetZoom - cam.zoom) * ease;
        if (Math.abs(cam.targetZoom - cam.zoom) < 0.003) {
          cam.zoom = cam.targetZoom;
          cam.targetZoom = null;
        }
      }

      // Live physics: anemometer spin proportional to real wind speed
      const spinSpeed = live.online
        ? 0.35 + Math.min(12, live.windSpeedMs * 2.2)
        : 0.0;
      cam.cupAngle += rawDt * spinSpeed;

      // Live physics: wind vane smoothly tracks actual compass angle
      const targetVane = live.online ? live.windDirRad : 0;
      let diffV = targetVane - cam.vaneAngle;
      while (diffV > Math.PI) diffV -= Math.PI * 2;
      while (diffV < -Math.PI) diffV += Math.PI * 2;
      cam.vaneAngle += diffV * (1 - Math.pow(0.88, dtScale));

      // Smooth enclosure lid swing (0 rad closed -> 2.08 rad open on right hinge)
      const targetLid = live.boxOpen ? 2.08 : 0;
      cam.lidAngle += (targetLid - cam.lidAngle) * (1 - Math.pow(0.86, dtScale));

      const faces: Face3D[] = [];

      // 1. Central vertical mast (segmented cleanly so it NEVER clips through the open box!)
      addCylinder(faces, [0, -104, 0], [0, -16, 0], 6.8, 14, matteBlack);
      addCylinder(faces, [0, -16, 0], [0, 68, 0], 6.8, 14, matteBlack);
      addCylinder(faces, [0, 68, 0], [0, 88, 0], 6.8, 14, matteBlack);

      // 2. Tripod collar & 3 splayed aluminum legs
      addCylinder(faces, [0, 74, 0], [0, 96, 0], 11.5, 14, satinCharcoal);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
        const footX = Math.cos(a) * 84;
        const footZ = Math.sin(a) * 84;
        addCylinder(faces, [0, 84, 0], [footX, 178, footZ], 4.8, 10, matteBlack);
        addCylinder(
          faces,
          [footX * 0.96, 173, footZ * 0.96],
          [footX, 181, footZ],
          6.5,
          10,
          anodizedTrim
        );
        addCylinder(
          faces,
          [0, 128, 0],
          [footX * 0.56, 136, footZ * 0.56],
          2.6,
          8,
          satinCharcoal
        );
      }

      // 3. ESP32 Weatherproof Enclosure mounted cleanly IN FRONT of the mast (z = 9..37)
      //    so opening the lid NEVER overlaps the vertical mast!
      const boxZBack = 9.5;
      const boxZMid = 22.5;
      const boxZFront = 35.5;
      addBox(faces, 0, 26, boxZBack, 58, 86, 3, obsidianDark); // Back wall
      addBox(faces, -27.5, 26, boxZMid, 3, 86, 27, obsidianDark); // Left wall
      addBox(faces, 27.5, 26, boxZMid, 3, 86, 27, obsidianDark); // Right wall
      addBox(faces, 0, -15.5, boxZMid, 58, 3, 27, obsidianDark); // Top wall
      addBox(faces, 0, 67.5, boxZMid, 58, 3, 27, obsidianDark); // Bottom wall

      // Interior components: ONLY render when lid is open AND camera is looking from the front
      // (prevents any bleed-through when orbiting behind the solid black back wall!)
      const viewingFrontOfBox = Math.cos(cam.yaw) > -0.18;
      if (cam.lidAngle > 0.04 && viewingFrontOfBox) {
        const pcbBlue: [number, number, number] = [14, 114, 184];
        const espDark: [number, number, number] = [28, 31, 38];
        const rfSilver: [number, number, number] = [176, 186, 198];
        const jstWhite: [number, number, number] = [232, 236, 240];
        const capSilver: [number, number, number] = [194, 202, 212];
        const copperCoil: [number, number, number] = [208, 128, 48];
        const bmsGreen: [number, number, number] = [22, 138, 68];
        const termBlue: [number, number, number] = [24, 118, 210];
        const cellRed: [number, number, number] = [206, 46, 46];
        const gpsCeramic: [number, number, number] = [212, 192, 138];

        // Layer +2: 2S Li-Ion 18650 Red Battery Cells tucked at top behind PCB
        addCylinder(faces, [-14, -7, 15], [-14, 4, 15], 5.4, 10, cellRed, 0, 2);
        addCylinder(faces, [0, -7, 15], [0, 4, 15], 5.4, 10, cellRed, 0, 2);

        // Layer +5: Blue METEORA_LITE Main PCB (strictly in front of back wall)
        addBox(faces, 0, 29, 16.5, 48, 60, 2.2, pcbBlue, 0, 5);
        addCylinder(faces, [-21, 2, 17.8], [-21, 2, 19.2], 1.7, 8, capSilver, 0, 9);
        addCylinder(faces, [21, 2, 17.8], [21, 2, 19.2], 1.7, 8, capSilver, 0, 9);
        addCylinder(faces, [-21, 56, 17.8], [-21, 56, 19.2], 1.7, 8, capSilver, 0, 9);
        addCylinder(faces, [21, 56, 17.8], [21, 56, 19.2], 1.7, 8, capSilver, 0, 9);

        // Layer +10: u-blox NEO GPS Module + Cream Ceramic Patch Antenna (top-right)
        addBox(faces, 14, -6, 19, 16, 6, 11, [48, 56, 66], 0, 10);
        addBox(faces, 14, -9.5, 19, 13, 3, 9, gpsCeramic, 0, 14);
        addCylinder(faces, [10, -4, 23.5], [10, -4, 25.2], 1.5, 8, [239, 68, 68], live.online ? 0.95 : 0, 16);

        // Layer +11: Top row of 4 white JST sensor connectors + wire bundle
        addBox(faces, -15, 2, 20, 9, 4.5, 5, jstWhite, 0, 11);
        addBox(faces, -5, 2, 20, 7, 4.5, 5, jstWhite, 0, 11);
        addBox(faces, 6, 2, 20, 7, 4.5, 5, jstWhite, 0, 11);
        addBox(faces, 15, 2, 20, 7, 4.5, 5, jstWhite, 0, 11);
        addCylinder(faces, [0, -14, 20], [0, 1, 22], 3.2, 8, [26, 28, 32], 0, 12);

        // Layer +12: ESP32-WROOM-32 DevKit (mid-left on blue PCB)
        addBox(faces, -7, 21, 21.0, 30, 17, 3.2, espDark, 0, 12);
        // Layer +18: Metallic RF Shield Can, USB Port & Red Power LED strictly ON TOP of ESP32
        addBox(faces, -15, 21, 23.8, 11, 12, 2.4, rfSilver, 0, 18);
        addBox(faces, 7, 21, 23.0, 4.5, 5.5, 2.2, capSilver, 0, 18);
        addCylinder(faces, [-4, 21, 22.8], [-4, 21, 24.4], 1.6, 8, [239, 68, 68], live.online ? 1.0 : 0, 20);

        // Layer +12..16: Bottom-left DC-DC Converter: Copper Toroid + Two 220uF Caps + Blue Trimpot
        addCylinder(faces, [-6, 36, 18], [-6, 36, 24], 3.8, 10, capSilver, 0, 12);
        addCylinder(faces, [-7, 46, 18], [-7, 46, 22.5], 5.2, 12, copperCoil, 0, 12);
        addCylinder(faces, [-7, 46, 18.2], [-7, 46, 23.2], 2.2, 8, espDark, 0, 16);
        addBox(faces, -1, 46, 21, 3.5, 7, 5, termBlue, 0, 13);
        addCylinder(faces, [-6, 55, 18], [-6, 55, 24], 3.8, 10, capSilver, 0, 12);
        addBox(faces, -16, 54, 20.5, 7, 5.5, 5.5, termBlue, 0, 12);

        // Layer +12: Bottom-center Green 2S Battery Charger / BMS Board
        addBox(faces, 7, 47, 20.2, 11, 18, 2.6, bmsGreen, 0, 12);
        addBox(faces, 7, 57, 21, 8, 5, 5.5, termBlue, 0, 14);

        // Layer +12: Bottom-right Black BLX-A Fuse/Relay Block + 3 White LED JST Headers
        addBox(faces, 17.5, 45, 21.5, 7.5, 16, 7.5, [24, 26, 30], 0, 12);
        addBox(faces, 23, 33, 20.5, 4.5, 13, 5, jstWhite, 0, 13);
      }

      // Hinged Front Lid + 3 Status LEDs (hinge on right edge x=28, z=boxZFront)
      const hingeX = 28;
      const hingeZ = boxZFront;
      addHingedBox(faces, 0, 26, boxZFront + 0.5, 56, 84, 3, hingeX, hingeZ, cam.lidAngle, matteBlack);

      // LED 1 (Left): Power (Green solid when online)
      const ledPowerCol: [number, number, number] = live.online
        ? [34, 197, 94]
        : [36, 52, 46];
      // LED 3 (CENTER): Sensor Fault RGB Red <-> Blue alternating glow!
      const faultRedPhase = Math.floor(now / 320) % 2 === 0;
      const ledFaultRgbCol: [number, number, number] = live.anyFault
        ? faultRedPhase
          ? [239, 68, 68]
          : [59, 130, 246]
        : [42, 46, 56];
      // LED 2 (Right): Wi-Fi (Sky-Cyan 0.5s ON / 3s OFF pulse when connected)
      const wifiPulseOn = live.wifiConnected
        ? now % 3500 < 500
        : live.online && Math.floor(now / 1000) % 2 === 0;
      const ledWifiCol: [number, number, number] = wifiPulseOn
        ? [56, 189, 248]
        : [28, 48, 62];

      addHingedCylinder(faces, [-14, 52, boxZFront + 1.8], [-14, 52, boxZFront + 4.4], 3.3, 12, hingeX, hingeZ, cam.lidAngle, ledPowerCol, live.online ? 1 : 0);
      addHingedCylinder(faces, [0, 52, boxZFront + 1.8], [0, 52, boxZFront + 4.6], 3.7, 12, hingeX, hingeZ, cam.lidAngle, ledFaultRgbCol, live.anyFault ? 1 : 0);
      addHingedCylinder(faces, [14, 52, boxZFront + 1.8], [14, 52, boxZFront + 4.4], 3.3, 12, hingeX, hingeZ, cam.lidAngle, ledWifiCol, wifiPulseOn ? 1 : 0);

      // 4. Flat Matte-Black Crossbar Arm (exact match to real METEORA station!)
      addBox(faces, 0, -104, 0, 152, 5.2, 13, satinCharcoal);
      addBox(faces, 0, -104, 0, 22, 8.5, 16, matteBlack);

      // 5. CENTER TOP: 3-Cup Anemometer mounted directly on top of the center pole!
      addCylinder(faces, [0, -104, 0], [0, -118, 0], 8.5, 14, matteBlack);
      addCylinder(faces, [0, -118, 0], [0, -142, 0], 11.5, 16, satinCharcoal);
      addCylinder(faces, [0, -142, 0], [0, -146, 0], 9.5, 14, anodizedTrim);
      for (let i = 0; i < 3; i++) {
        const a = cam.cupAngle + (i * Math.PI * 2) / 3;
        const dx = Math.cos(a) * 34;
        const dz = Math.sin(a) * 34;
        addCylinder(
          faces,
          [0, -134, 0],
          [dx, -134, dz],
          2.0,
          8,
          anodizedTrim
        );
        // Rounded hemispherical-style matte-black anemometer cup
        addCylinder(
          faces,
          [dx - Math.sin(a) * 3, -134, dz + Math.cos(a) * 3],
          [dx + Math.sin(a) * 6, -134, dz - Math.cos(a) * 6],
          10.5,
          12,
          matteBlack
        );
      }

      // 6. LEFT ARM (pointing UP): Integrated SHT31 + GUVA-S12SD Radiation Shield
      const shtX = -68;
      const shtTint: [number, number, number] = live.shtFault
        ? [145, 42, 48]
        : shieldBlack;
      addCylinder(faces, [shtX, -104, 0], [shtX, -111, 0], 16, 16, matteBlack);
      for (let i = 0; i < 5; i++) {
        const y = -111 - i * 6.8;
        addCylinder(faces, [shtX, y, 0], [shtX, y - 3.2, 0], 18.5, 16, shtTint);
        addCylinder(faces, [shtX, y - 3.2, 0], [shtX, y - 6.5, 0], 12, 12, obsidianDark);
      }
      addCylinder(faces, [shtX, -145, 0], [shtX, -149, 0], 19, 16, anodizedTrim);
      addCylinder(faces, [shtX, -149, 0], [shtX, -151, 0], 6.5, 12, [56, 189, 248], live.online ? 0.55 : 0);

      // 7. RIGHT ARM (hanging UPSIDE DOWN underneath crossbar!): 360° Wind Vane
      const wvX = 68;
      const wvTint: [number, number, number] = live.wvFault
        ? [155, 45, 50]
        : anodizedTrim;
      // Inverted cylindrical housing hanging below crossbar (y = -102 down to -72)
      addCylinder(faces, [wvX, -102, 0], [wvX, -88, 0], 8.8, 14, matteBlack);
      addCylinder(faces, [wvX, -88, 0], [wvX, -70, 0], 11.2, 16, satinCharcoal);
      const va = cam.vaneAngle;
      const vx = Math.cos(va);
      const vz = Math.sin(va);
      const wvY = -77;
      // Horizontal rotating vane rod
      addCylinder(
        faces,
        [wvX - vx * 28, wvY, -vz * 28],
        [wvX + vx * 28, wvY, vz * 28],
        2.0,
        8,
        wvTint
      );
      // Front pointer block + tip
      addBox(
        faces,
        wvX + vx * 22,
        wvY,
        vz * 22,
        10,
        11,
        8,
        live.wvFault ? [239, 68, 68] : matteBlack,
        live.wvFault ? 0.7 : 0
      );
      addCylinder(
        faces,
        [wvX + vx * 27, wvY, vz * 27],
        [wvX + vx * 34, wvY, vz * 34],
        1.8,
        8,
        live.wvFault ? [239, 68, 68] : [56, 189, 248],
        live.online ? 0.6 : 0
      );
      // Rear angled tail fin
      const tailX = wvX - vx * 26;
      const tailZ = -vz * 26;
      faces.push({
        pts: [
          [tailX - vx * 16, wvY + 14, tailZ - vz * 16],
          [tailX + vx * 4, wvY + 8, tailZ + vz * 4],
          [tailX + vx * 4, wvY - 7, tailZ + vz * 4],
          [tailX - vx * 16, wvY - 11, tailZ - vz * 16],
        ],
        color: matteBlack,
      });

      // Clear & paint subtle studio halo + floor compass ring
      ctx.clearRect(0, 0, viewW, viewH);

      const cx = viewW / 2;
      const cy = viewH * 0.47;
      const baseScale = Math.min(viewW, viewH) / 480;
      const fov = 560 * baseScale * cam.zoom;
      const camZ = 430;

      const halo = ctx.createRadialGradient(
        cx,
        cy - 10,
        18,
        cx,
        cy,
        Math.min(viewW, viewH) * 0.48
      );
      const faultHaloRed = Math.floor(now / 320) % 2 === 0;
      halo.addColorStop(
        0,
        live.anyFault
          ? faultHaloRed
            ? "rgba(239, 68, 68, 0.17)"
            : "rgba(59, 130, 246, 0.19)"
          : "rgba(56, 189, 248, 0.16)"
      );
      halo.addColorStop(0.55, "rgba(14, 165, 233, 0.05)");
      halo.addColorStop(1, "rgba(6, 15, 28, 0)");
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, viewW, viewH);

      // Project subtle 3D floor compass ring under the tripod
      const ringSegs = 48;
      ctx.beginPath();
      for (let i = 0; i <= ringSegs; i++) {
        const a = (i / ringSegs) * Math.PI * 2;
        const rp = rotatePoint([Math.cos(a) * 116, 181, Math.sin(a) * 116], cam.yaw, cam.pitch);
        const s = fov / (camZ - rp[2]);
        const px = cx + rp[0] * s;
        const py = cy + rp[1] * s;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = "rgba(56, 189, 248, 0.22)";
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Floor N / E / S / W cardinal markers
      const cardinals: Array<{ label: string; angle: number; color: string }> = [
        { label: "N", angle: 0, color: "#38bdf8" },
        { label: "E", angle: Math.PI / 2, color: "rgba(148,163,184,0.7)" },
        { label: "S", angle: Math.PI, color: "rgba(148,163,184,0.7)" },
        { label: "W", angle: (Math.PI * 3) / 2, color: "rgba(148,163,184,0.7)" },
      ];
      ctx.font = "700 12px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const c of cardinals) {
        const rp = rotatePoint([Math.sin(c.angle) * 130, 181, -Math.cos(c.angle) * 130], cam.yaw, cam.pitch);
        const s = fov / (camZ - rp[2]);
        ctx.fillStyle = c.color;
        ctx.fillText(c.label, cx + rp[0] * s, cy + rp[1] * s);
      }

      // Project & Painter-sort all 3D faces
      const projected = faces.map((f) => {
        const rPts = f.pts.map((p) => rotatePoint(p, cam.yaw, cam.pitch));
        const avgZ = rPts.reduce((acc, p) => acc + p[2], 0) / rPts.length;
        const u: Vec3 = [
          rPts[1][0] - rPts[0][0],
          rPts[1][1] - rPts[0][1],
          rPts[1][2] - rPts[0][2],
        ];
        const v: Vec3 = [
          rPts[2][0] - rPts[0][0],
          rPts[2][1] - rPts[0][1],
          rPts[2][2] - rPts[0][2],
        ];
        const nx = u[1] * v[2] - u[2] * v[1];
        const ny = u[2] * v[0] - u[0] * v[2];
        const nz = u[0] * v[1] - u[1] * v[0];
        const nLen = Math.hypot(nx, ny, nz) || 1;
        const diff = Math.abs(
          (nx * lightDir[0] + ny * lightDir[1] + nz * lightDir[2]) / nLen
        );
        const shade = f.emissive ? 1.0 : 0.44 + 0.66 * diff;

        const screenPts = rPts.map((p) => {
          const s = fov / (camZ - p[2]);
          return [cx + p[0] * s, cy + p[1] * s];
        });
        const rimBoost = f.emissive ? 0 : Math.max(0, diff - 0.42) * 56;
        return {
          z: avgZ + (f.zBias ?? 0),
          screenPts,
          r: Math.min(255, Math.round(f.color[0] * shade + rimBoost * 0.65)),
          g: Math.min(255, Math.round(f.color[1] * shade + rimBoost * 0.88)),
          b: Math.min(255, Math.round(f.color[2] * shade + rimBoost)),
          alpha: f.alpha ?? 1,
        };
      });

      projected.sort((a, b) => a.z - b.z);
      for (const pf of projected) {
        ctx.beginPath();
        ctx.moveTo(pf.screenPts[0][0], pf.screenPts[0][1]);
        for (let i = 1; i < pf.screenPts.length; i++) {
          ctx.lineTo(pf.screenPts[i][0], pf.screenPts[i][1]);
        }
        ctx.closePath();
        ctx.fillStyle = `rgba(${pf.r}, ${pf.g}, ${pf.b}, ${pf.alpha})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(${Math.min(255, pf.r + 54)}, ${Math.min(255, pf.g + 68)}, ${Math.min(255, pf.b + 86)}, 0.44)`;
        ctx.lineWidth = 0.75;
        ctx.stroke();
      }

      // Project interactive glowing sensor anchor pins (matching exact real hardware positions!)
      const rawAnchors: Array<{ id: SensorPartId; pos: Vec3; radius: number; fault: boolean }> = [
        { id: "anemometer", pos: [0, -134, 0], radius: 46, fault: false },
        { id: "sht_uv", pos: [-68, -128, 0], radius: 44, fault: live.shtFault },
        { id: "wind_vane", pos: [68, -78, 0], radius: 46, fault: live.wvFault },
        { id: "enclosure", pos: [0, 26, 36], radius: 52, fault: live.gpsFault },
        { id: "tripod", pos: [0, 126, 0], radius: 54, fault: false },
      ];

      const pulse = 0.5 + 0.5 * Math.sin(now * 0.0045);
      const nextPins: ProjectedPin[] = [];

      for (const a of rawAnchors) {
        const rp = rotatePoint(a.pos, cam.yaw, cam.pitch);
        const s = fov / (camZ - rp[2]);
        const sx = cx + rp[0] * s;
        const sy = cy + rp[1] * s;
        nextPins.push({ id: a.id, sx, sy, radius: a.radius * cam.zoom, depth: rp[2] });

        const isActive = live.activeHighlight === a.id;
        const ringColor = a.fault
          ? `rgba(239, 68, 68, ${isActive ? 0.95 : 0.65})`
          : `rgba(56, 189, 248, ${isActive ? 0.95 : 0.55})`;
        const dotColor = a.fault ? "#ef4444" : "#38bdf8";

        // Outer pulse halo
        ctx.beginPath();
        ctx.arc(sx, sy, (isActive ? 14 : 9) + pulse * 5, 0, Math.PI * 2);
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = isActive ? 2 : 1.2;
        ctx.stroke();

        // Inner core dot
        ctx.beginPath();
        ctx.arc(sx, sy, isActive ? 5.5 : 4, 0, Math.PI * 2);
        ctx.fillStyle = dotColor;
        ctx.fill();
        ctx.strokeStyle = "#06111f";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      pinsRef.current = nextPins;

      raf = window.requestAnimationFrame(render);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const visibleNow = entries[0]?.isIntersecting ?? true;
        isVisible = visibleNow;
        if (visibleNow && !raf) {
          lastNow = performance.now();
          raf = window.requestAnimationFrame(render);
        }
      },
      { threshold: 0.02 }
    );
    observer.observe(canvas);

    raf = window.requestAnimationFrame(render);
    return () => {
      observer.disconnect();
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  function hitTestPin(lx: number, ly: number): SensorPartId | null {
    let best: { id: SensorPartId; dist: number } | null = null;
    for (const p of pinsRef.current) {
      const dist = Math.hypot(lx - p.sx, ly - p.sy);
      if (dist <= p.radius && (!best || dist < best.dist)) {
        best = { id: p.id, dist };
      }
    }
    return best ? best.id : null;
  }

  function onPointerDown(e: PointerEvent<HTMLCanvasElement>) {
    const cam = camRef.current;
    cam.dragging = true;
    cam.dragMoved = false;
    cam.lastX = e.clientX;
    cam.lastY = e.clientY;
    cam.targetYaw = null;
    cam.targetPitch = null;
    cam.velYaw = 0;
    cam.velPitch = 0;
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;
    const cam = camRef.current;

    if (!cam.dragging) {
      const hit = hitTestPin(lx, ly);
      setHoveredPart(hit);
      if (hit) setPointerPos({ x: lx, y: ly });
      return;
    }

    const dx = e.clientX - cam.lastX;
    const dy = e.clientY - cam.lastY;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) cam.dragMoved = true;
    cam.lastX = e.clientX;
    cam.lastY = e.clientY;
    cam.yaw += dx * 0.0095;
    cam.pitch = Math.max(-0.52, Math.min(0.52, cam.pitch + dy * 0.007));
    cam.velYaw = dx * 0.0028;
    cam.velPitch = dy * 0.0018;
  }

  function onPointerUp(e: PointerEvent<HTMLCanvasElement>) {
    const cam = camRef.current;
    const wasClick = !cam.dragMoved;
    cam.dragging = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (wasClick) {
      const rect = e.currentTarget.getBoundingClientRect();
      const hit = hitTestPin(e.clientX - rect.left, e.clientY - rect.top);
      setPinnedPart(hit);
      if (hit) {
        setPointerPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      }
    }
  }

  function onWheel(e: WheelEvent<HTMLCanvasElement>) {
    e.preventDefault();
    adjustZoom(e.deltaY > 0 ? -0.1 : 0.1);
  }

  const activePart = hoveredPart ?? pinnedPart;

  const activeCard = useMemo(() => {
    if (!activePart) return null;
    if (activePart === "anemometer") {
      return {
        title: "3-Cup Anemometer",
        sub: "GPIO 27 · ISR Pulse Counter",
        fault: false,
        icon: <Wind size={15} />,
        metrics: [
          {
            label: "Kecepatan Angin",
            value: liveWindMs !== null ? `${liveWindMs.toFixed(2)} m/s` : online ? "0.00 m/s" : "Offline",
          },
          {
            label: "Dalam km/h",
            value: liveWindMs !== null ? `${(liveWindMs * 3.6).toFixed(1)} km/h` : "—",
          },
          {
            label: "Frekuensi Pulsa",
            value:
              online && isFiniteNumber(latestData?.anemometer_frequency)
                ? `${latestData.anemometer_frequency.toFixed(2)} Hz`
                : "0.00 Hz",
          },
        ],
      };
    }
    if (activePart === "sht_uv") {
      return {
        title: "SHT31 & GUVA-S12SD Shield",
        sub: "I²C (0x44) + ADC1 GPIO 35",
        fault: faults.sht31 || faults.uv,
        icon: <Thermometer size={15} />,
        metrics: [
          {
            label: "Suhu Udara",
            value: liveTemp !== null ? `${liveTemp.toFixed(1)} °C` : faults.sht31 ? "TERCABUT" : "Offline",
          },
          {
            label: "Kelembapan",
            value: liveHum !== null ? `${liveHum.toFixed(1)} %RH` : faults.sht31 ? "TERCABUT" : "Offline",
          },
          {
            label: "Indeks UV",
            value: liveUv !== null ? `${liveUv.toFixed(1)} UVI` : online ? "0.0 UVI" : "Offline",
          },
        ],
      };
    }
    if (activePart === "wind_vane") {
      return {
        title: "360° Wind Vane",
        sub: "UART1 (GPIO 34) · 8-Point Hall",
        fault: faults.windVane,
        icon: <Compass size={15} />,
        metrics: [
          {
            label: "Arah Angin",
            value: liveWindInfo
              ? `${liveWindInfo.code} · ${liveWindInfo.normalizedDegrees.toFixed(0)}°`
              : faults.windVane
              ? "TERCABUT"
              : "Offline",
          },
          {
            label: "Keterangan",
            value: liveWindInfo ? liveWindInfo.labelId : faults.windVane ? "Sensor Tidak Merespons" : "—",
          },
        ],
      };
    }
    if (activePart === "enclosure") {
      const batPct =
        liveBat !== null && liveBat >= 5.55
          ? Math.max(0, Math.min(100, Math.round(((liveBat - 6.2) / 2.2) * 100)))
          : null;
      return {
        title: "ESP32 Core · GPS · 3 LED",
        sub: `${deviceStatus.deviceId} · ${deviceStatus.wifiSsid || "Wi-Fi"}`,
        fault: faults.gps,
        icon: <Cpu size={15} />,
        metrics: [
          {
            label: "Daya / Baterai",
            value:
              liveBat !== null
                ? batPct !== null
                  ? `${batPct}% (${liveBat.toFixed(2)} V)`
                  : `USB ${liveBat.toFixed(2)} V`
                : "Offline",
          },
          {
            label: gpsPosition?.source === "wifi" ? "Lokasi Wi-Fi" : "Lokasi GPS",
            value: faults.gps
              ? "GPS TERCABUT"
              : geoPlace
              ? geoPlace.shortName
              : gpsPosition
              ? `${gpsPosition.latitude.toFixed(4)}, ${gpsPosition.longitude.toFixed(4)}`
              : "Menunggu Lokasi",
          },
          {
            label: "Status LED (Kiri/Tengah/Kanan)",
            value: online
              ? `PWR ON · FAULT ${faults.any ? "RGB R/B" : "OFF"} · WiFi ${deviceStatus.wifiConnected ? "PULSE" : "BLINK"}`
              : "OFF",
          },
        ],
      };
    }
    return {
      title: "METEORA Portable Station",
      sub: `${deviceStatus.deviceId} · ${realtimeConnected ? "Realtime Live" : online ? "Online" : "Offline"}`,
      fault: faults.any,
      icon: <Sun size={15} />,
      metrics: [
        {
          label: "FSM State",
          value: !online ? "OFFLINE" : faults.any ? "FAULT" : "NORMAL",
        },
        {
          label: "Wi-Fi RSSI",
          value:
            online && deviceStatus.wifiRssi !== null
              ? `${deviceStatus.wifiRssi} dBm`
              : "—",
        },
        {
          label: "Update Terakhir",
          value: latestData?.created_at ? formatTimestamp(latestData.created_at) : "—",
        },
      ],
    };
  }, [
    activePart,
    liveWindMs,
    online,
    latestData,
    liveTemp,
    liveHum,
    liveUv,
    liveWindInfo,
    liveBat,
    faults,
    deviceStatus,
    gpsPosition,
    geoPlace,
    realtimeConnected,
  ]);

  // Anchor tooltip smoothly near hovered pin (or top-right HUD when focused via pill)
  const pinnedCoords = useMemo(() => {
    if (!activePart) return null;
    const found = pinsRef.current.find((p) => p.id === activePart);
    if (hoveredPart && pointerPos.x > 0) return pointerPos;
    if (found) return { x: found.sx, y: found.sy };
    return null;
  }, [activePart, hoveredPart, pointerPos]);

  return (
    <div className="twin-stage" ref={stageRef}>
      {/* Top Floating Live Status Strip */}
      <div className="twin-hud-top">
        <div className="twin-hud-badge">
          <span
            className={`twin-dot ${
              !online ? "is-off" : faults.any ? "is-fault" : "is-live"
            }`}
          />
          <span>
            {!online
              ? "Perangkat Offline"
              : faults.any
              ? "SENSOR FAULT · LED 3 Aktif"
              : realtimeConnected
              ? "3D Digital Twin · Realtime Sync"
              : "3D Digital Twin · Live"}
          </span>
        </div>
        <div className="twin-hud-hint">
          Arahkan kursor ke titik sensor · Geser untuk putar 360° · Scroll untuk zoom
        </div>
      </div>

      {/* Main Full-Size Interactive 3D Canvas */}
      <canvas
        ref={canvasRef}
        className="twin-canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => setHoveredPart(null)}
        onWheel={onWheel}
        aria-label="Interactive 3D Live Digital Twin of METEORA Weather Station"
      />

      {/* Real-Time Floating Telemetry Callout Card */}
      {activePart && activeCard && (
        <div
          className={`twin-callout ${activeCard.fault ? "is-fault" : ""}`}
          style={
            pinnedCoords
              ? {
                  left: `clamp(16px, ${Math.round(pinnedCoords.x + 22)}px, calc(100% - 310px))`,
                  top: `clamp(64px, ${Math.round(pinnedCoords.y - 34)}px, calc(100% - 210px))`,
                }
              : { right: 20, top: 72 }
          }
          role="status"
        >
          <div className="twin-callout-head">
            <span className="twin-callout-ico">{activeCard.icon}</span>
            <div>
              <strong>{activeCard.title}</strong>
              <small>{activeCard.sub}</small>
            </div>
            {activeCard.fault && (
              <span className="twin-fault-tag">
                <AlertTriangle size={11} /> FAULT
              </span>
            )}
          </div>
          <div className="twin-callout-rows">
            {activeCard.metrics.map((m) => (
              <div key={m.label} className="twin-callout-row">
                <span>{m.label}</span>
                <b>{m.value}</b>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bottom Interactive Focus & Camera Controls */}
      <div className="twin-controls-bar">
        <div className="twin-focus-pills">
          <button
            type="button"
            className={`twin-pill twin-pill-box ${boxOpen ? "active" : ""}`}
            onClick={toggleBoxOpen}
          >
            {boxOpen ? <Box size={13} /> : <DoorOpen size={13} />}
            <span>{boxOpen ? "Tutup Box" : "Buka Box"}</span>
          </button>
          {(
            ["anemometer", "sht_uv", "wind_vane", "enclosure", "tripod"] as SensorPartId[]
          ).map((id) => {
            const isFault =
              (id === "sht_uv" && (faults.sht31 || faults.uv)) ||
              (id === "wind_vane" && faults.windVane) ||
              (id === "enclosure" && faults.gps);
            return (
              <button
                key={id}
                type="button"
                className={`twin-pill ${
                  activePart === id ? "active" : ""
                } ${isFault ? "is-fault" : ""}`}
                onClick={() => focusPreset(id)}
              >
                {CAMERA_PRESETS[id].label}
              </button>
            );
          })}
        </div>

        <div className="twin-cam-actions">
          <button
            type="button"
            className="twin-icon-btn"
            onClick={() => setAutoRotate((v) => !v)}
            title={autoRotate ? "Pause auto-rotate" : "Play auto-rotate"}
          >
            {autoRotate ? <Pause size={14} /> : <Play size={14} />}
          </button>
          <button
            type="button"
            className="twin-icon-btn"
            onClick={() => adjustZoom(-0.15)}
            title="Zoom out"
          >
            <ZoomOut size={14} />
          </button>
          <span className="twin-zoom-readout">{zoomPct}%</span>
          <button
            type="button"
            className="twin-icon-btn"
            onClick={() => adjustZoom(0.15)}
            title="Zoom in"
          >
            <ZoomIn size={14} />
          </button>
          <button
            type="button"
            className="twin-icon-btn"
            onClick={resetCamera}
            title="Reset 3D view"
          >
            <RotateCcw size={14} />
          </button>
          <button
            type="button"
            className="twin-icon-btn"
            onClick={() => void toggleFullscreen()}
            title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>
      </div>
    </div>
  );
}
