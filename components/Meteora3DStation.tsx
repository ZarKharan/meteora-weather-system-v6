"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { AppLang } from "@/lib/i18n/useLang";

type Vec3 = [number, number, number];

interface Face3D {
  pts: Vec3[];
  color: [number, number, number];
  alpha?: number;
  emissive?: number;
  zBias?: number;
}

type PartId = "anemometer" | "sht_uv" | "wind_vane" | "enclosure" | "tripod";

interface ProjectedHotspot {
  id: PartId;
  sx: number;
  sy: number;
  radius: number;
}

const PART_INFO: Record<
  PartId,
  { id: { title: string; desc: string }; en: { title: string; desc: string } }
> = {
  anemometer: {
    id: {
      title: "3-Cup Anemometer",
      desc: "Mengukur kecepatan angin real-time via pulsa optik/Hall (GPIO 27).",
    },
    en: {
      title: "3-Cup Anemometer",
      desc: "Measures real-time wind speed via high-precision pulse interrupts (GPIO 27).",
    },
  },
  sht_uv: {
    id: {
      title: "SHT31 & GUVA-S12SD (Terintegrasi)",
      desc: "Pelindung radiasi terpadu untuk suhu udara, kelembapan (I²C), dan indeks UV.",
    },
    en: {
      title: "Integrated SHT31 & UV Shield",
      desc: "Unified Stevenson radiation shield housing temperature, humidity & UV index.",
    },
  },
  wind_vane: {
    id: {
      title: "Wind Vane 360°",
      desc: "Mendeteksi 16 arah mata angin presisi secara digital melalui UART1.",
    },
    en: {
      title: "360° Wind Vane",
      desc: "Tracks 16-point compass wind direction digitally over UART1.",
    },
  },
  enclosure: {
    id: {
      title: "Box ESP32 · GPS Internal · 3 LED",
      desc: "Kontroler ESP32, baterai 2S Li-Ion, GPS NEO-M8N internal & 3 LED status (Power, Wi-Fi, Status).",
    },
    en: {
      title: "ESP32 Core · Internal GPS · 3 LEDs",
      desc: "ESP32 MCU, 2S Li-Ion battery, internal NEO-M8N GPS & 3 status LEDs (Power, Wi-Fi, Status).",
    },
  },
  tripod: {
    id: {
      title: "Tripod Portabel Full-Black",
      desc: "Rangka aluminium hitam matte kokoh & lipat, mudah dipasang di berbagai lokasi.",
    },
    en: {
      title: "Matte-Black Portable Tripod",
      desc: "Rigid anodized matte-black aluminum frame designed for rapid field deployment.",
    },
  },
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

export default function Meteora3DStation({ lang = "id" }: { lang?: AppLang }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hotspotsRef = useRef<ProjectedHotspot[]>([]);
  const [hovered, setHovered] = useState<{
    id: PartId;
    x: number;
    y: number;
  } | null>(null);
  const [boxOpen, setBoxOpen] = useState(false);
  const boxOpenRef = useRef(false);
  boxOpenRef.current = boxOpen;

  const stateRef = useRef({
    yaw: -0.42,
    pitch: 0.14,
    dragging: false,
    dragMoved: false,
    lastX: 0,
    lastY: 0,
    velYaw: 0.0038,
    velPitch: 0,
    lidAngle: 0,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let t = 0;
    let viewW = 460;
    let viewH = 450;
    let isVisible = true;
    let lastNow = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      viewW = Math.max(300, Math.floor(rect.width || 560));
      viewH = Math.max(380, Math.floor(rect.height || 540));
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

    // Full Matte-Black / Obsidian Anodized Palette with studio readability
    const matteBlack: [number, number, number] = [34, 40, 48];
    const satinCharcoal: [number, number, number] = [50, 58, 70];
    const obsidianDark: [number, number, number] = [24, 29, 36];
    const anodizedTrim: [number, number, number] = [74, 86, 102];
    const shieldBlack: [number, number, number] = [44, 52, 64];

    const render = (now: number) => {
      if (!isVisible) {
        raf = 0;
        return;
      }
      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      const dt60 = dtSec * 60;

      t += 0.032 * dt60;
      const st = stateRef.current;
      if (!st.dragging) {
        st.yaw += st.velYaw * dt60;
        st.pitch += st.velPitch * dt60;
        const yawBlend = 1 - Math.pow(1 - 0.04, dt60);
        const pitchDamp = Math.pow(0.9, dt60);
        st.velYaw += (0.0045 - st.velYaw) * yawBlend;
        st.velPitch *= pitchDamp;
        st.pitch = Math.max(-0.52, Math.min(0.52, st.pitch));
      }

      const w = viewW;
      const h = viewH;
      ctx.clearRect(0, 0, w, h);

      const targetLid = boxOpenRef.current ? 2.08 : 0;
      st.lidAngle += (targetLid - st.lidAngle) * (1 - Math.pow(0.86, dt60));

      const faces: Face3D[] = [];

      // 1. Central vertical mast (segmented cleanly behind box)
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
        addCylinder(faces, [footX * 0.96, 173, footZ * 0.96], [footX, 181, footZ], 6.5, 10, anodizedTrim);
        addCylinder(faces, [0, 128, 0], [footX * 0.56, 136, footZ * 0.56], 2.6, 8, satinCharcoal);
      }

      // 3. Openable Weatherproof Enclosure Box mounted cleanly in front of mast
      const boxZBack = 9.5;
      const boxZMid = 22.5;
      const boxZFront = 35.5;
      addBox(faces, 0, 26, boxZBack, 58, 86, 3, obsidianDark);
      addBox(faces, -27.5, 26, boxZMid, 3, 86, 27, obsidianDark);
      addBox(faces, 27.5, 26, boxZMid, 3, 86, 27, obsidianDark);
      addBox(faces, 0, -15.5, boxZMid, 58, 3, 27, obsidianDark);
      addBox(faces, 0, 67.5, boxZMid, 58, 3, 27, obsidianDark);

      const viewingFrontOfBox = Math.cos(st.yaw) > -0.18;
      if (st.lidAngle > 0.04 && viewingFrontOfBox) {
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

        addCylinder(faces, [-14, -7, 15], [-14, 4, 15], 5.4, 10, cellRed, 0, 2);
        addCylinder(faces, [0, -7, 15], [0, 4, 15], 5.4, 10, cellRed, 0, 2);
        addBox(faces, 0, 29, 16.5, 48, 60, 2.2, pcbBlue, 0, 5);
        addCylinder(faces, [-21, 2, 17.8], [-21, 2, 19.2], 1.7, 8, capSilver, 0, 9);
        addCylinder(faces, [21, 2, 17.8], [21, 2, 19.2], 1.7, 8, capSilver, 0, 9);
        addCylinder(faces, [-21, 56, 17.8], [-21, 56, 19.2], 1.7, 8, capSilver, 0, 9);
        addCylinder(faces, [21, 56, 17.8], [21, 56, 19.2], 1.7, 8, capSilver, 0, 9);
        addBox(faces, 14, -6, 19, 16, 6, 11, [48, 56, 66], 0, 10);
        addBox(faces, 14, -9.5, 19, 13, 3, 9, gpsCeramic, 0, 14);
        addCylinder(faces, [10, -4, 23.5], [10, -4, 25.2], 1.5, 8, [239, 68, 68], 0.9, 16);
        addBox(faces, -15, 2, 20, 9, 4.5, 5, jstWhite, 0, 11);
        addBox(faces, -5, 2, 20, 7, 4.5, 5, jstWhite, 0, 11);
        addBox(faces, 6, 2, 20, 7, 4.5, 5, jstWhite, 0, 11);
        addBox(faces, 15, 2, 20, 7, 4.5, 5, jstWhite, 0, 11);
        addCylinder(faces, [0, -14, 20], [0, 1, 22], 3.2, 8, [26, 28, 32], 0, 12);
        addBox(faces, -7, 21, 21.0, 30, 17, 3.2, espDark, 0, 12);
        addBox(faces, -15, 21, 23.8, 11, 12, 2.4, rfSilver, 0, 18);
        addBox(faces, 7, 21, 23.0, 4.5, 5.5, 2.2, capSilver, 0, 18);
        addCylinder(faces, [-4, 21, 22.8], [-4, 21, 24.4], 1.6, 8, [239, 68, 68], 1.0, 20);
        addCylinder(faces, [-6, 36, 18], [-6, 36, 24], 3.8, 10, capSilver, 0, 12);
        addCylinder(faces, [-7, 46, 18], [-7, 46, 22.5], 5.2, 12, copperCoil, 0, 12);
        addCylinder(faces, [-7, 46, 18.2], [-7, 46, 23.2], 2.2, 8, espDark, 0, 16);
        addBox(faces, -1, 46, 21, 3.5, 7, 5, termBlue, 0, 13);
        addCylinder(faces, [-6, 55, 18], [-6, 55, 24], 3.8, 10, capSilver, 0, 12);
        addBox(faces, -16, 54, 20.5, 7, 5.5, 5.5, termBlue, 0, 12);
        addBox(faces, 7, 47, 20.2, 11, 18, 2.6, bmsGreen, 0, 12);
        addBox(faces, 7, 57, 21, 8, 5, 5.5, termBlue, 0, 14);
        addBox(faces, 17.5, 45, 21.5, 7.5, 16, 7.5, [24, 26, 30], 0, 12);
        addBox(faces, 23, 33, 20.5, 4.5, 13, 5, jstWhite, 0, 13);
      }

      const hingeX = 28;
      const hingeZ = boxZFront;
      addHingedBox(faces, 0, 26, boxZFront + 0.5, 56, 84, 3, hingeX, hingeZ, st.lidAngle, matteBlack);

      // 3 Status LEDs on front lid: Left = Power Green, Center = Fault RGB, Right = Wi-Fi Cyan pulse
      const wifiPulseOn = now % 3500 < 500;
      const ledWifiCol: [number, number, number] = wifiPulseOn ? [56, 189, 248] : [28, 48, 62];
      addHingedCylinder(faces, [-14, 52, boxZFront + 1.8], [-14, 52, boxZFront + 4.4], 3.3, 12, hingeX, hingeZ, st.lidAngle, [34, 197, 94], 1);
      addHingedCylinder(faces, [0, 52, boxZFront + 1.8], [0, 52, boxZFront + 4.4], 3.5, 12, hingeX, hingeZ, st.lidAngle, [42, 46, 56], 0);
      addHingedCylinder(faces, [14, 52, boxZFront + 1.8], [14, 52, boxZFront + 4.4], 3.3, 12, hingeX, hingeZ, st.lidAngle, ledWifiCol, wifiPulseOn ? 1 : 0);

      // 4. Flat Matte-Black Crossbar Arm
      addBox(faces, 0, -104, 0, 152, 5.2, 13, satinCharcoal);
      addBox(faces, 0, -104, 0, 22, 8.5, 16, matteBlack);

      // 5. CENTER TOP: 3-Cup Anemometer (spinning smoothly)
      addCylinder(faces, [0, -104, 0], [0, -118, 0], 8.5, 14, matteBlack);
      addCylinder(faces, [0, -118, 0], [0, -142, 0], 11.5, 16, satinCharcoal);
      addCylinder(faces, [0, -142, 0], [0, -146, 0], 9.5, 14, anodizedTrim);
      const spin = t * 1.4;
      for (let i = 0; i < 3; i++) {
        const a = spin + (i * Math.PI * 2) / 3;
        const dx = Math.cos(a) * 34;
        const dz = Math.sin(a) * 34;
        addCylinder(faces, [0, -134, 0], [dx, -134, dz], 2.0, 8, anodizedTrim);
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
      addCylinder(faces, [shtX, -104, 0], [shtX, -111, 0], 16, 16, matteBlack);
      for (let i = 0; i < 5; i++) {
        const y = -111 - i * 6.8;
        addCylinder(faces, [shtX, y, 0], [shtX, y - 3.2, 0], 18.5, 16, shieldBlack);
        addCylinder(faces, [shtX, y - 3.2, 0], [shtX, y - 6.5, 0], 12, 12, obsidianDark);
      }
      addCylinder(faces, [shtX, -145, 0], [shtX, -149, 0], 19, 16, anodizedTrim);
      addCylinder(faces, [shtX, -149, 0], [shtX, -151, 0], 6.5, 12, [56, 189, 248], 0.55);

      // 7. RIGHT ARM (hanging UPSIDE DOWN underneath crossbar): 360° Wind Vane
      const wvX = 68;
      addCylinder(faces, [wvX, -102, 0], [wvX, -88, 0], 8.8, 14, matteBlack);
      addCylinder(faces, [wvX, -88, 0], [wvX, -70, 0], 11.2, 16, satinCharcoal);
      const va = Math.sin(t * 0.42) * 0.65;
      const vx = Math.cos(va);
      const vz = Math.sin(va);
      const wvY = -77;
      addCylinder(faces, [wvX - vx * 28, wvY, -vz * 28], [wvX + vx * 28, wvY, vz * 28], 2.0, 8, anodizedTrim);
      addBox(faces, wvX + vx * 22, wvY, vz * 22, 10, 11, 8, matteBlack);
      addCylinder(faces, [wvX + vx * 27, wvY, vz * 27], [wvX + vx * 34, wvY, vz * 34], 1.8, 8, [56, 189, 248], 0.55);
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

      // Perspective projection & Painter's Z-sort (larger commanding hero scale)
      const fov = 560;
      const camZ = 445;
      const cx = w / 2;
      const cy = h * 0.48;

      const projectPt = (pt: Vec3): [number, number] => {
        const rp = rotatePoint(pt, st.yaw, st.pitch);
        const scale = fov / Math.max(80, camZ - rp[2]);
        return [cx + rp[0] * scale, cy + rp[1] * scale];
      };

      // Update projected interactive hotspots for hover tooltips (matching exact hardware!)
      const hotspotCenters: Array<{ id: PartId; pos: Vec3; r: number }> = [
        { id: "anemometer", pos: [0, -134, 0], r: 44 },
        { id: "sht_uv", pos: [-68, -128, 0], r: 38 },
        { id: "wind_vane", pos: [68, -78, 0], r: 42 },
        { id: "enclosure", pos: [0, 26, 36], r: 46 },
        { id: "tripod", pos: [0, 126, 0], r: 54 },
      ];
      hotspotsRef.current = hotspotCenters.map((hc) => {
        const [sx, sy] = projectPt(hc.pos);
        return { id: hc.id, sx, sy, radius: hc.r };
      });

      const projected = faces.map((f) => {
        const rPts = f.pts.map((pt) => rotatePoint(pt, st.yaw, st.pitch));
        let avgZ = 0;
        for (const p of rPts) avgZ += p[2];
        avgZ /= rPts.length;

        const e1x = rPts[1][0] - rPts[0][0];
        const e1y = rPts[1][1] - rPts[0][1];
        const e1z = rPts[1][2] - rPts[0][2];
        const e2x = rPts[2][0] - rPts[0][0];
        const e2y = rPts[2][1] - rPts[0][1];
        const e2z = rPts[2][2] - rPts[0][2];
        let nx = e1y * e2z - e1z * e2y;
        let ny = e1z * e2x - e1x * e2z;
        let nz = e1x * e2y - e1y * e2x;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        nx /= nLen;
        ny /= nLen;
        nz /= nLen;

        const diff = Math.abs(
          nx * lightDir[0] + ny * lightDir[1] + nz * lightDir[2]
        );
        // Subtle sky-cyan rim sheen on matte-black faces so 3D form pops cleanly
        const shade = f.emissive
          ? Math.min(1.25, 0.52 + diff * 0.48 + f.emissive * 0.55)
          : 0.45 + diff * 0.85;

        const screenPts: Array<[number, number]> = rPts.map((p) => {
          const scale = fov / Math.max(80, camZ - p[2]);
          return [cx + p[0] * scale, cy + p[1] * scale];
        });

        const rimBoost = f.emissive ? 0 : Math.max(0, diff - 0.42) * 52;

        return {
          z: avgZ + (f.zBias ?? 0),
          screenPts,
          r: Math.min(255, Math.round(f.color[0] * shade + rimBoost * 0.65)),
          g: Math.min(255, Math.round(f.color[1] * shade + rimBoost * 0.85)),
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
        ctx.strokeStyle = `rgba(${Math.min(255, pf.r + 52)}, ${Math.min(255, pf.g + 66)}, ${Math.min(255, pf.b + 84)}, 0.44)`;
        ctx.lineWidth = 0.75;
        ctx.stroke();
      }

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

  function detectHover(clientX: number, clientY: number, el: HTMLCanvasElement) {
    const rect = el.getBoundingClientRect();
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    let best: { id: PartId; dist: number } | null = null;
    for (const hs of hotspotsRef.current) {
      const dist = Math.hypot(lx - hs.sx, ly - hs.sy);
      if (dist <= hs.radius && (!best || dist < best.dist)) {
        best = { id: hs.id, dist };
      }
    }
    if (best) {
      setHovered({ id: best.id, x: lx, y: ly });
    } else if (hovered) {
      setHovered(null);
    }
  }

  function onPointerDown(e: PointerEvent<HTMLCanvasElement>) {
    const st = stateRef.current;
    st.dragging = true;
    st.dragMoved = false;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.velYaw = 0;
    st.velPitch = 0;
    setHovered(null);
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: PointerEvent<HTMLCanvasElement>) {
    const st = stateRef.current;
    if (!st.dragging) {
      detectHover(e.clientX, e.clientY, e.currentTarget);
      return;
    }
    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) st.dragMoved = true;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.yaw += dx * 0.011;
    st.pitch = Math.max(-0.52, Math.min(0.52, st.pitch + dy * 0.008));
    st.velYaw = dx * 0.003;
    st.velPitch = dy * 0.002;
  }

  function onPointerUp(e: PointerEvent<HTMLCanvasElement>) {
    const st = stateRef.current;
    const wasClick = !st.dragMoved;
    st.dragging = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
    if (wasClick) {
      const rect = e.currentTarget.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;
      const encPin = hotspotsRef.current.find((h) => h.id === "enclosure");
      if (encPin && Math.hypot(lx - encPin.sx, ly - encPin.sy) <= encPin.radius) {
        setBoxOpen((v) => !v);
      }
    }
  }

  const activeTip = hovered ? PART_INFO[hovered.id][lang] : null;

  return (
    <div className="m3d-pure-wrap">
      <canvas
        ref={canvasRef}
        className="m3d-true-canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => setHovered(null)}
        aria-label={
          lang === "en"
            ? "Interactive 3D Model of METEORA Portable Weather Station (drag to rotate, hover sensors for details)"
            : "Model 3D Interaktif Stasiun Cuaca Portabel METEORA (geser untuk memutar, arahkan kursor ke sensor untuk detail)"
        }
      />
      {hovered && activeTip && (
        <div
          className="m3d-hover-tooltip"
          style={{
            left: `${Math.min(280, Math.max(16, hovered.x + 16))}px`,
            top: `${Math.max(12, hovered.y - 18)}px`,
          }}
          role="status"
        >
          <strong>{activeTip.title}</strong>
          <span>{activeTip.desc}</span>
        </div>
      )}
    </div>
  );
}
