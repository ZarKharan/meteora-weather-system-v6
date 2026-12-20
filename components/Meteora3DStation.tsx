"use client";

import { useEffect, useRef, type PointerEvent } from "react";

type Vec3 = [number, number, number];

interface Face3D {
  pts: Vec3[];
  color: [number, number, number];
  alpha?: number;
  emissive?: number;
  stroke?: string;
}

function rotatePoint(p: Vec3, yaw: number, pitch: number): Vec3 {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);

  // Rotate around Y (yaw)
  const x1 = p[0] * cy + p[2] * sy;
  const y1 = p[1];
  const z1 = -p[0] * sy + p[2] * cy;

  // Rotate around X (pitch)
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
    [4, 5, 6, 7], // front
    [1, 0, 3, 2], // back
    [0, 4, 7, 3], // left
    [5, 1, 2, 6], // right
    [3, 2, 6, 7], // top (y down -> bottom visually)
    [0, 1, 5, 4], // top visually (smaller y)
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

  // Orthonormal basis perpendicular to axis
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
  // End caps
  faces.push({ pts: [...ring1].reverse(), color, emissive });
  faces.push({ pts: ring2, color, emissive });
}

export default function Meteora3DStation() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    yaw: 0.45,
    pitch: 0.16,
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

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(280, Math.floor(rect.width || 440));
      const h = Math.max(320, Math.floor(rect.height || 440));
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const lightDir: Vec3 = [0.48, -0.62, 0.62];
    const lLen = Math.hypot(lightDir[0], lightDir[1], lightDir[2]);
    lightDir[0] /= lLen;
    lightDir[1] /= lLen;
    lightDir[2] /= lLen;

    const render = () => {
      t += 0.032;
      const st = stateRef.current;
      if (!st.dragging) {
        st.yaw += st.velYaw;
        st.pitch += st.velPitch;
        // Smoothly damp velocity back to gentle auto-orbit
        st.velYaw += (0.0045 - st.velYaw) * 0.04;
        st.velPitch *= 0.9;
        st.pitch = Math.max(-0.55, Math.min(0.55, st.pitch));
      }

      const rect = canvas.getBoundingClientRect();
      const w = rect.width || 440;
      const h = rect.height || 440;
      ctx.clearRect(0, 0, w, h);

      const faces: Face3D[] = [];

      // 1. Tripod 3 Angled Aluminum Legs (y=0 center, y=+155 ground)
      const legCol: [number, number, number] = [100, 122, 148];
      const footCol: [number, number, number] = [38, 52, 70];
      for (let i = 0; i < 3; i++) {
        const ang = (i * Math.PI * 2) / 3 + Math.PI / 6;
        const foot: Vec3 = [Math.cos(ang) * 92, 152, Math.sin(ang) * 92];
        addCylinder(faces, [0, 74, 0], foot, 5.2, 8, legCol);
        addCylinder(faces, foot, [foot[0], foot[1] + 6, foot[2]], 7.5, 8, footCol);
      }
      // Tripod collar hub
      addCylinder(faces, [0, 62, 0], [0, 86, 0], 14, 12, [45, 62, 82]);

      // 2. Main Vertical Mast (Anodized Dark Slate Aluminum)
      addCylinder(faces, [0, -108, 0], [0, 82, 0], 7.5, 12, [76, 98, 122]);

      // 3. Horizontal Crossbar Arm
      addCylinder(faces, [-96, -98, 0], [96, -98, 0], 5.8, 10, [118, 140, 165]);
      // Crossbar center clamp
      addBox(faces, 0, -98, 0, 22, 18, 22, [44, 62, 84]);

      // 4. Waterproof ESP32 Electronics Enclosure (3D Box on Mast)
      addBox(faces, 0, 6, 18, 48, 66, 28, [40, 56, 76]);
      // Front bezel + glowing OLED telemetry screen + green/cyan status LEDs
      addBox(faces, 0, -4, 33, 34, 24, 2, [22, 163, 74], 0.55);
      addBox(faces, -8, 18, 33, 5, 5, 2, [56, 189, 248], 0.85);
      addBox(faces, 6, 18, 33, 5, 5, 2, [52, 211, 153], 0.85);

      // 5. u-blox NEO-M8N GPS Ceramic Puck Module (side bracket)
      addCylinder(faces, [0, 48, 0], [-30, 48, 6], 3.2, 6, [85, 105, 125]);
      addBox(faces, -36, 44, 6, 22, 10, 22, [226, 232, 240], 0.08);
      addBox(faces, -36, 38, 6, 14, 3, 14, [180, 142, 92], 0.1);

      // 6. SHT31 Stevenson Radiation Shield (Left Arm — 5 Stacked 3D Plates)
      addCylinder(faces, [-78, -98, 0], [-78, -138, 0], 4, 8, [148, 163, 184]);
      for (let p = 0; p < 5; p++) {
        const py = -108 - p * 8;
        addCylinder(faces, [-78, py, 0], [-78, py - 3.5, 0], 20 - (p === 4 ? 3 : 0), 12, [232, 240, 248], 0.08);
      }

      // 7. GUVA-S12SD UV Radiometer Sensor (Violet Dome on Arm)
      addBox(faces, -38, -106, 0, 18, 10, 18, [56, 48, 92]);
      addCylinder(faces, [-38, -111, 0], [-38, -117, 0], 6.5, 10, [167, 139, 250], 0.5);

      // 8. Spinning 3-Cup 3D Anemometer (Top Center Mast)
      addCylinder(faces, [0, -108, 0], [0, -148, 0], 4.8, 10, [148, 163, 184]);
      addCylinder(faces, [0, -144, 0], [0, -154, 0], 10, 12, [56, 189, 248], 0.25);
      const spinAng = t * 1.9;
      for (let c = 0; c < 3; c++) {
        const a = spinAng + (c * Math.PI * 2) / 3;
        const tipX = Math.cos(a) * 38;
        const tipZ = Math.sin(a) * 38;
        addCylinder(faces, [0, -149, 0], [tipX, -149, tipZ], 2.2, 6, [186, 204, 224]);
        // 3D Cup bowl oriented tangentially
        const tx = -Math.sin(a) * 6;
        const tz = Math.cos(a) * 6;
        addCylinder(
          faces,
          [tipX - tx, -149, tipZ - tz],
          [tipX + tx, -149, tipZ + tz],
          9.5,
          10,
          [42, 60, 82]
        );
      }

      // 9. Hanging 3D Wind Vane (Right Arm — Gently Oscillating in Wind)
      addCylinder(faces, [76, -98, 0], [76, -70, 0], 4, 8, [148, 163, 184]);
      addCylinder(faces, [76, -70, 0], [76, -54, 0], 11, 12, [45, 64, 86]);
      const vaneAng = Math.sin(t * 0.55) * 0.65 + 0.4;
      const vx = Math.cos(vaneAng);
      const vz = Math.sin(vaneAng);
      // Vane rod
      addCylinder(
        faces,
        [76 - vx * 24, -50, -vz * 24],
        [76 + vx * 34, -50, vz * 34],
        2.3,
        6,
        [203, 213, 225]
      );
      // Counterweight nose bullet
      addCylinder(
        faces,
        [76 - vx * 22, -50, -vz * 22],
        [76 - vx * 30, -50, -vz * 30],
        5.5,
        8,
        [52, 211, 153],
        0.25
      );
      // Tail fin (vertical 3D blade)
      const tailA: Vec3 = [76 + vx * 16, -50, vz * 16];
      const tailB: Vec3 = [76 + vx * 38, -56, vz * 38];
      const tailC: Vec3 = [76 + vx * 36, -24, vz * 36];
      const tailD: Vec3 = [76 + vx * 18, -36, vz * 18];
      faces.push({ pts: [tailA, tailB, tailC, tailD], color: [34, 197, 94], emissive: 0.15 });
      faces.push({ pts: [tailD, tailC, tailB, tailA], color: [22, 163, 74], emissive: 0.12 });

      // Soft ambient ground shadow ellipse
      const shadowGrad = ctx.createRadialGradient(w / 2, h * 0.85, 6, w / 2, h * 0.85, 118);
      shadowGrad.addColorStop(0, "rgba(2, 12, 24, 0.52)");
      shadowGrad.addColorStop(1, "rgba(2, 12, 24, 0)");
      ctx.fillStyle = shadowGrad;
      ctx.beginPath();
      ctx.ellipse(w / 2, h * 0.85, 118, 28, 0, 0, Math.PI * 2);
      ctx.fill();

      // Project & Z-sort all 3D faces
      const fov = 540;
      const camZ = 420;
      const scale = Math.min(w, h) / 390;
      const cx = w / 2;
      const cy = h * 0.5;

      const projected = faces.map((f) => {
        const rPts = f.pts.map((p) => rotatePoint(p, st.yaw, st.pitch));
        let avgZ = 0;
        for (const rp of rPts) avgZ += rp[2];
        avgZ /= rPts.length;

        // Compute face normal for 3D directional lighting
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
        ctx.strokeStyle = `rgba(${Math.min(255, pf.r + 18)}, ${Math.min(255, pf.g + 18)}, ${Math.min(255, pf.b + 18)}, 0.22)`;
        ctx.lineWidth = 0.6;
        ctx.stroke();
      }

      raf = window.requestAnimationFrame(render);
    };

    raf = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(raf);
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
    st.pitch = Math.max(-0.55, Math.min(0.55, st.pitch + dy * 0.01));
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
