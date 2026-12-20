"use client";

import { useEffect, useRef, type PointerEvent } from "react";

type Vec3 = [number, number, number];

interface Face3D {
  pts: Vec3[];
  color: [number, number, number];
  alpha?: number;
  emissive?: number;
}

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
  faces.push({ pts: [...ring1].reverse(), color, emissive });
  faces.push({ pts: ring2, color, emissive });
}

export default function Meteora3DStation() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    yaw: 0.42,
    pitch: 0.14,
    velYaw: 0.0045,
    velPitch: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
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
      viewW = Math.max(280, Math.floor(rect.width || 460));
      viewH = Math.max(340, Math.floor(rect.height || 450));
      canvas.width = Math.floor(viewW * dpr);
      canvas.height = Math.floor(viewH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize, { passive: true });

    const lightDir: Vec3 = [0.48, -0.62, 0.62];
    const lLen = Math.hypot(lightDir[0], lightDir[1], lightDir[2]);
    lightDir[0] /= lLen;
    lightDir[1] /= lLen;
    lightDir[2] /= lLen;

    const render = (now: number) => {
      if (!isVisible) {
        raf = 0;
        return;
      }
      // Delta-time normalized to 60Hz baseline so 60Hz, 120Hz, 144Hz & 240Hz run at native FPS with identical physics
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

      // 1. Tripod 3 Angled Aluminum Legs
      const legCol: [number, number, number] = [100, 122, 148];
      const footCol: [number, number, number] = [38, 52, 70];
      for (let i = 0; i < 3; i++) {
        const ang = (i * Math.PI * 2) / 3 + Math.PI / 6;
        const foot: Vec3 = [Math.cos(ang) * 86, 144, Math.sin(ang) * 86];
        addCylinder(faces, [0, 72, 0], foot, 5.0, 8, legCol);
        addCylinder(faces, foot, [foot[0], foot[1] + 6, foot[2]], 7.2, 8, footCol);
      }
      addCylinder(faces, [0, 60, 0], [0, 84, 0], 13.5, 12, [45, 62, 82]);

      // 2. Main Vertical Mast
      addCylinder(faces, [0, -96, 0], [0, 80, 0], 7.2, 12, [76, 98, 122]);

      // 3. Horizontal Crossbar Arm
      addCylinder(faces, [-90, -86, 0], [90, -86, 0], 5.5, 10, [118, 140, 165]);
      addBox(faces, 0, -86, 0, 20, 16, 20, [44, 62, 84]);

      // 4. Waterproof ESP32 Enclosure (GPS internal inside box, NO green OLED screen!)
      // Main body + slightly recessed front lid
      addBox(faces, 0, 6, 16, 50, 68, 28, [38, 54, 74]);
      addBox(faces, 0, 6, 30.5, 44, 62, 2.5, [48, 66, 88]);

      // 3 Circular Panel LEDs positioned slightly lower on the front lid (Power, Wi-Fi, Status)
      // LED 1 (Power): Solid bright emerald green
      const ledY = 23;
      addCylinder(faces, [-12, ledY, 31.8], [-12, ledY, 34.4], 3.4, 10, [34, 197, 94], 0.95);
      // LED 2 (Wi-Fi): Smooth breathing/blinking cyan-blue
      const wifiBlink = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * 2.6));
      addCylinder(
        faces,
        [0, ledY, 31.8],
        [0, ledY, 34.4],
        3.4,
        10,
        [Math.round(35 + 25 * wifiBlink), Math.round(135 + 80 * wifiBlink), Math.round(190 + 65 * wifiBlink)],
        wifiBlink * 0.95
      );
      // LED 3 (Activity/Error): Subtle periodic pulse amber/green
      const actBlink = Math.sin(t * 1.4) > 0.65 ? 1.0 : 0.22;
      addCylinder(
        faces,
        [12, ledY, 31.8],
        [12, ledY, 34.4],
        3.4,
        10,
        [Math.round(180 * actBlink + 45), Math.round(145 * actBlink + 40), Math.round(30 * actBlink + 25)],
        actBlink * 0.85
      );

      // 5. Integrated SHT31 + GUVA UV Sensor inside White Stevenson Radiation Shield (Left Arm)
      addCylinder(faces, [-74, -86, 0], [-74, -124, 0], 4, 8, [148, 163, 184]);
      for (let p = 0; p < 5; p++) {
        const py = -96 - p * 7.5;
        addCylinder(
          faces,
          [-74, py, 0],
          [-74, py - 3.4, 0],
          20 - (p === 4 ? 2.5 : 0),
          14,
          [235, 242, 249],
          0.1
        );
      }
      // Integrated UV quartz window dome right on top of the white Stevenson cover
      addCylinder(faces, [-74, -130, 0], [-74, -135, 0], 7.5, 12, [196, 181, 253], 0.35);

      // 6. Spinning 3-Cup 3D Anemometer (Top Center Mast — fully visible inside frame!)
      addCylinder(faces, [0, -96, 0], [0, -132, 0], 4.6, 10, [148, 163, 184]);
      addCylinder(faces, [0, -129, 0], [0, -139, 0], 9.5, 12, [56, 189, 248], 0.28);
      const spinAng = t * 1.9;
      for (let c = 0; c < 3; c++) {
        const a = spinAng + (c * Math.PI * 2) / 3;
        const tipX = Math.cos(a) * 35;
        const tipZ = Math.sin(a) * 35;
        addCylinder(faces, [0, -134, 0], [tipX, -134, tipZ], 2.1, 6, [186, 204, 224]);
        const tx = -Math.sin(a) * 5.5;
        const tz = Math.cos(a) * 5.5;
        addCylinder(
          faces,
          [tipX - tx, -134, tipZ - tz],
          [tipX + tx, -134, tipZ + tz],
          9.0,
          10,
          [42, 60, 82]
        );
      }

      // 7. Hanging 3D Wind Vane (Right Arm)
      addCylinder(faces, [74, -86, 0], [74, -58, 0], 3.8, 8, [148, 163, 184]);
      addCylinder(faces, [74, -58, 0], [74, -44, 0], 10.5, 12, [45, 64, 86]);
      const vaneAng = Math.sin(t * 0.55) * 0.65 + 0.4;
      const vx = Math.cos(vaneAng);
      const vz = Math.sin(vaneAng);
      addCylinder(
        faces,
        [74 - vx * 22, -40, -vz * 22],
        [74 + vx * 32, -40, vz * 32],
        2.2,
        6,
        [203, 213, 225]
      );
      addCylinder(
        faces,
        [74 - vx * 20, -40, -vz * 20],
        [74 - vx * 28, -40, -vz * 28],
        5.2,
        8,
        [52, 211, 153],
        0.25
      );
      const tailA: Vec3 = [74 + vx * 14, -40, vz * 14];
      const tailB: Vec3 = [74 + vx * 35, -46, vz * 35];
      const tailC: Vec3 = [74 + vx * 33, -16, vz * 33];
      const tailD: Vec3 = [74 + vx * 16, -28, vz * 16];
      faces.push({ pts: [tailA, tailB, tailC, tailD], color: [34, 197, 94], emissive: 0.15 });
      faces.push({ pts: [tailD, tailC, tailB, tailA], color: [22, 163, 74], emissive: 0.12 });

      // Soft ground shadow
      const shadowGrad = ctx.createRadialGradient(w / 2, h * 0.87, 6, w / 2, h * 0.87, 110);
      shadowGrad.addColorStop(0, "rgba(2, 12, 24, 0.52)");
      shadowGrad.addColorStop(1, "rgba(2, 12, 24, 0)");
      ctx.fillStyle = shadowGrad;
      ctx.beginPath();
      ctx.ellipse(w / 2, h * 0.87, 110, 24, 0, 0, Math.PI * 2);
      ctx.fill();

      // Perspective projection centered cleanly so top anemometer never clips
      const fov = 560;
      const camZ = 455;
      const scale = Math.min(w, h) / 415;
      const cx = w / 2;
      const cy = h * 0.53;

      const projected = faces.map((f) => {
        const rPts = f.pts.map((p) => rotatePoint(p, st.yaw, st.pitch));
        let avgZ = 0;
        for (const rp of rPts) avgZ += rp[2];
        avgZ /= rPts.length;

        const a = rPts[0];
        const b = rPts[1];
        const c = rPts[2];
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        const vx2 = c[0] - a[0], vy2 = c[1] - a[1], vz2 = c[2] - a[2];
        let nx = uy * vz2 - uz * vy2;
        let ny = uz * vx2 - ux * vz2;
        let nz = ux * vy2 - uy * vx2;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        nx /= nLen;
        ny /= nLen;
        nz /= nLen;

        const diff = Math.abs(nx * lightDir[0] + ny * lightDir[1] + nz * lightDir[2]);
        const shade = Math.min(1.22, 0.34 + diff * 0.78 + (f.emissive ?? 0));

        const screenPts = rPts.map((rp) => {
          const persp = (fov / (camZ - rp[2])) * scale;
          return [cx + rp[0] * persp, cy + rp[1] * persp] as [number, number];
        });

        return {
          z: avgZ,
          screenPts,
          r: Math.min(255, Math.round(f.color[0] * shade)),
          g: Math.min(255, Math.round(f.color[1] * shade)),
          b: Math.min(255, Math.round(f.color[2] * shade)),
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
        ctx.strokeStyle = `rgba(${Math.min(255, pf.r + 18)}, ${Math.min(255, pf.g + 18)}, ${Math.min(255, pf.b + 18)}, 0.2)`;
        ctx.lineWidth = 0.55;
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

  function onPointerDown(e: PointerEvent<HTMLCanvasElement>) {
    const st = stateRef.current;
    st.dragging = true;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.velYaw = 0;
    st.velPitch = 0;
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: PointerEvent<HTMLCanvasElement>) {
    const st = stateRef.current;
    if (!st.dragging) return;
    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.yaw += dx * 0.012;
    st.pitch = Math.max(-0.52, Math.min(0.52, st.pitch + dy * 0.01));
    st.velYaw = dx * 0.008;
    st.velPitch = dy * 0.006;
  }

  function onPointerUp(e: PointerEvent<HTMLCanvasElement>) {
    stateRef.current.dragging = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }

  return (
    <div className="m3d-pure-wrap">
      <canvas
        ref={canvasRef}
        className="m3d-true-canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        aria-label="Model 3D Interaktif Stasiun Cuaca Portabel METEORA"
      />
    </div>
  );
}
