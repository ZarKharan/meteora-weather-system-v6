"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { AppLang } from "@/lib/i18n/useLang";

type Vec3 = [number, number, number];

interface Face3D {
  pts: Vec3[];
  color: [number, number, number];
  alpha?: number;
  emissive?: number;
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
  emissive = 0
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
  emissive = 0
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
    });
  }
  faces.push({ pts: ring1, color, emissive });
  faces.push({ pts: [...ring2].reverse(), color, emissive });
}

export default function Meteora3DStation({ lang = "id" }: { lang?: AppLang }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hotspotsRef = useRef<ProjectedHotspot[]>([]);
  const [hovered, setHovered] = useState<{
    id: PartId;
    x: number;
    y: number;
  } | null>(null);

  const stateRef = useRef({
    yaw: -0.45,
    pitch: 0.14,
    dragging: false,
    lastX: 0,
    lastY: 0,
    velYaw: 0.0045,
    velPitch: 0,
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

      const faces: Face3D[] = [];

      // 1. Tripod 3 Angled Matte-Black Aluminum Legs
      for (let i = 0; i < 3; i++) {
        const ang = (i * Math.PI * 2) / 3 + Math.PI / 6;
        const foot: Vec3 = [Math.cos(ang) * 86, 144, Math.sin(ang) * 86];
        addCylinder(faces, [0, 72, 0], foot, 5.0, 8, satinCharcoal);
        addCylinder(faces, foot, [foot[0], foot[1] + 6, foot[2]], 7.2, 8, obsidianDark);
      }
      addCylinder(faces, [0, 60, 0], [0, 84, 0], 13.5, 12, matteBlack);

      // 2. Main Vertical Mast (Anodized Black)
      addCylinder(faces, [0, -96, 0], [0, 80, 0], 7.2, 12, satinCharcoal);

      // 3. Horizontal Crossbar Arm (Anodized Black)
      addCylinder(faces, [-90, -86, 0], [90, -86, 0], 5.5, 10, anodizedTrim);
      addBox(faces, 0, -86, 0, 20, 16, 20, matteBlack);

      // 4. SHT31 + Integrated UV Sensor in Matte-Black Radiation Shield (Left)
      addCylinder(faces, [-74, -138, 0], [-74, -84, 0], 4.8, 8, satinCharcoal);
      for (let plate = 0; plate < 5; plate++) {
        const py = -133 + plate * 9.5;
        addCylinder(faces, [-74, py, 0], [-74, py + 4.4, 0], 22, 12, shieldBlack);
      }
      // Top cap + integrated dark-smoked UV optical dome on top of shield
      addCylinder(faces, [-74, -141, 0], [-74, -136, 0], 16, 12, anodizedTrim);
      addCylinder(faces, [-74, -146, 0], [-74, -141, 0], 8.5, 10, [48, 64, 84], 0.14);

      // 5. 3-Cup Anemometer (Top Center, spinning smoothly)
      addCylinder(faces, [0, -146, 0], [0, -94, 0], 4.4, 8, satinCharcoal);
      addCylinder(faces, [0, -152, 0], [0, -142, 0], 10, 10, matteBlack);
      const spin = t * 1.45;
      for (let i = 0; i < 3; i++) {
        const a = spin + (i * Math.PI * 2) / 3;
        const tipX = Math.cos(a) * 35;
        const tipZ = Math.sin(a) * 35;
        addCylinder(faces, [0, -147, 0], [tipX, -147, tipZ], 2.1, 6, anodizedTrim);
        addCylinder(
          faces,
          [tipX, -154, tipZ],
          [tipX, -140, tipZ],
          8.5,
          8,
          matteBlack
        );
      }

      // 6. Wind Vane Assembly (Right, gently oscillating)
      addCylinder(faces, [72, -84, 0], [72, -46, 0], 3.8, 8, satinCharcoal);
      addCylinder(faces, [72, -48, 0], [72, -32, 0], 11.5, 10, matteBlack);
      const vaneAng = Math.sin(t * 0.45) * 0.65;
      const vx = Math.cos(vaneAng);
      const vz = Math.sin(vaneAng);
      const vStart: Vec3 = [72 - vx * 24, -27, -vz * 24];
      const vEnd: Vec3 = [72 + vx * 34, -27, vz * 34];
      addCylinder(faces, vStart, vEnd, 2.3, 6, anodizedTrim);
      // Matte-black aerodynamic tail fin
      const finBase: Vec3 = [72 + vx * 16, -27, vz * 16];
      const finTip: Vec3 = [72 + vx * 36, -27, vz * 36];
      faces.push({
        pts: [
          [finBase[0], finBase[1] - 4, finBase[2]],
          [finTip[0], finTip[1] - 11, finTip[2]],
          [finTip[0], finTip[1] + 15, finTip[2]],
          [finBase[0], finBase[1] + 5, finBase[2]],
        ],
        color: satinCharcoal,
      });
      // Matte-black nose counterweight
      addCylinder(
        faces,
        [vStart[0] - vx * 6, -27, vStart[2] - vz * 6],
        vStart,
        5.5,
        8,
        anodizedTrim
      );

      // 7. Full-Black Weatherproof Enclosure Box (ESP32 + Internal GPS + 2S Battery)
      addBox(faces, 0, 12, 8, 52, 74, 34, obsidianDark);
      addBox(faces, 0, 12, 25.5, 46, 68, 2.5, matteBlack);
      // Subtle recessed front lid accent line
      addBox(faces, 0, -4, 27.0, 32, 1.5, 1.0, anodizedTrim);

      // 3 Circular Status LEDs positioned lower on the front lid (animated)
      const wifiGlow = 0.55 + 0.45 * Math.sin(t * 2.6);
      const statPulse = Math.sin(t * 1.65) > 0.25 ? 1.0 : 0.28;
      // LED 1 (Left): Power — Solid bright green
      addCylinder(faces, [-13, 30, 26.8], [-13, 30, 29.0], 4.2, 10, [16, 18, 22]);
      addCylinder(faces, [-13, 30, 28.4], [-13, 30, 30.0], 3.1, 10, [34, 211, 102], 0.92);
      // LED 2 (Center): Wi-Fi — Smooth cyan breathing
      addCylinder(faces, [0, 30, 26.8], [0, 30, 29.0], 4.2, 10, [16, 18, 22]);
      addCylinder(
        faces,
        [0, 30, 28.4],
        [0, 30, 30.0],
        3.1,
        10,
        [
          Math.round(28 + 28 * wifiGlow),
          Math.round(130 + 75 * wifiGlow),
          Math.round(205 + 50 * wifiGlow),
        ],
        0.38 + 0.58 * wifiGlow
      );
      // LED 3 (Right): Activity / Status — Amber pulse
      addCylinder(faces, [13, 30, 26.8], [13, 30, 29.0], 4.2, 10, [16, 18, 22]);
      addCylinder(
        faces,
        [13, 30, 28.4],
        [13, 30, 30.0],
        3.1,
        10,
        [
          Math.round(160 + 95 * statPulse),
          Math.round(115 + 85 * statPulse),
          Math.round(20 + 28 * statPulse),
        ],
        0.22 + 0.72 * statPulse
      );

      // Perspective projection & Painter's Z-sort (larger commanding hero scale)
      const fov = 560;
      const camZ = 425;
      const cx = w / 2;
      const cy = h * 0.52;

      const projectPt = (pt: Vec3): [number, number] => {
        const rp = rotatePoint(pt, st.yaw, st.pitch);
        const scale = fov / Math.max(80, camZ - rp[2]);
        return [cx + rp[0] * scale, cy + rp[1] * scale];
      };

      // Update projected interactive hotspots for hover tooltips
      const hotspotCenters: Array<{ id: PartId; pos: Vec3; r: number }> = [
        { id: "anemometer", pos: [0, -145, 0], r: 44 },
        { id: "sht_uv", pos: [-74, -116, 0], r: 38 },
        { id: "wind_vane", pos: [72, -36, 0], r: 42 },
        { id: "enclosure", pos: [0, 12, 16], r: 44 },
        { id: "tripod", pos: [0, 110, 0], r: 54 },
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
          z: avgZ,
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
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.yaw += dx * 0.011;
    st.pitch = Math.max(-0.52, Math.min(0.52, st.pitch + dy * 0.008));
    st.velYaw = dx * 0.003;
    st.velPitch = dy * 0.002;
  }

  function onPointerUp(e: PointerEvent<HTMLCanvasElement>) {
    stateRef.current.dragging = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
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
