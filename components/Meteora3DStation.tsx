"use client";

import { useState } from "react";

/**
 * Interactive 3D-perspective animated METEORA Tripod Weather Station
 * modeled on the physical hardware (tripod stand, mast, ESP32 box,
 * white SHT31 Stevenson shield, purple GUVA-S12SD, spinning 3-cup anemometer,
 * upside-down hanging wind vane, and lower GPS module).
 */
export default function Meteora3DStation() {
  const [tilt, setTilt] = useState({ rx: 4, ry: -10 });

  function handlePointerMove(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Math.max(-14, Math.min(14, -ny * 20)),
      ry: Math.max(-22, Math.min(22, nx * 30)),
    });
  }

  function handlePointerLeave() {
    setTilt({ rx: 4, ry: -10 });
  }

  return (
    <div
      className="m3d-stage"
      onMouseMove={handlePointerMove}
      onMouseLeave={handlePointerLeave}
      aria-label="Animasi 3D Stasiun Cuaca METEORA"
    >
      <div className="m3d-halo" aria-hidden="true" />
      <div
        className="m3d-rig"
        style={{
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
        }}
      >
        <svg
          viewBox="0 0 320 380"
          className="m3d-svg"
          role="img"
          aria-label="Model 3D Stasiun Cuaca METEORA"
        >
          <defs>
            <linearGradient id="m3dMetal" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#1e293b" />
              <stop offset="45%" stopColor="#475569" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <linearGradient id="m3dShield" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#cbd5e1" />
              <stop offset="45%" stopColor="#f8fafc" />
              <stop offset="100%" stopColor="#94a3b8" />
            </linearGradient>
            <linearGradient id="m3dPcb" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#15803d" />
              <stop offset="100%" stopColor="#065f46" />
            </linearGradient>
            <radialGradient id="m3dShadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(0,0,0,0.45)" />
              <stop offset="100%" stopColor="rgba(0,0,0,0)" />
            </radialGradient>
          </defs>

          {/* Ground shadow */}
          <ellipse cx="160" cy="356" rx="88" ry="14" fill="url(#m3dShadow)" />

          {/* Tripod Legs */}
          <g stroke="url(#m3dMetal)" strokeLinecap="round">
            <line x1="160" y1="262" x2="88" y2="352" strokeWidth="10" />
            <line x1="160" y1="262" x2="232" y2="352" strokeWidth="10" />
            <line x1="160" y1="266" x2="160" y2="344" strokeWidth="8.5" opacity="0.72" />
            {/* Support struts */}
            <line x1="160" y1="308" x2="120" y2="314" strokeWidth="4.5" />
            <line x1="160" y1="308" x2="200" y2="314" strokeWidth="4.5" />
          </g>
          {/* Tripod Hub & Feet */}
          <rect x="148" y="254" width="24" height="18" rx="4" fill="#0f172a" stroke="#475569" strokeWidth="1.2" />
          <circle cx="88" cy="352" r="6" fill="#0f172a" />
          <circle cx="232" cy="352" r="6" fill="#0f172a" />
          <circle cx="160" cy="344" r="5" fill="#0f172a" />

          {/* Main Vertical Mast */}
          <rect x="153" y="76" width="14" height="236" rx="5" fill="url(#m3dMetal)" />

          {/* Harness Wires (Red & Black along mast) */}
          <path d="M148 104 L148 192 Q148 202 153 206" fill="none" stroke="#ef4444" strokeWidth="2.2" opacity="0.85" />
          <path d="M144 104 L144 195 Q144 206 153 210" fill="none" stroke="#0f172a" strokeWidth="2.2" />

          {/* Lower GPS Module on Mast */}
          <g transform="translate(131, 240)">
            <rect x="0" y="0" width="22" height="14" rx="3" fill="#e2e8f0" stroke="#64748b" strokeWidth="1.2" />
            <rect x="3" y="2" width="16" height="4" rx="1" fill="#94a3b8" />
            <circle cx="18" cy="10" r="2.2" fill="#38bdf8" className="m3d-led-blink" />
          </g>

          {/* Electronics Box (ESP32 + Green PCB) */}
          <g transform="translate(142, 166)">
            <rect x="0" y="0" width="44" height="62" rx="6" fill="#0f172a" stroke="#475569" strokeWidth="1.8" />
            <rect x="5" y="5" width="34" height="52" rx="4" fill="#1e293b" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
            {/* PCB Board inside */}
            <rect x="10" y="10" width="24" height="36" rx="2.5" fill="url(#m3dPcb)" />
            {/* ESP32 Metal Shield */}
            <rect x="14" y="14" width="16" height="14" rx="1.5" fill="#cbd5e1" stroke="#64748b" strokeWidth="0.8" />
            {/* Status LEDs */}
            <circle cx="14" cy="36" r="2" fill="#22c55e" className="m3d-led-blink" />
            <circle cx="20" cy="36" r="2" fill="#38bdf8" className="m3d-led-pulse" />
            <circle cx="26" cy="36" r="2" fill="#f59e0b" />
          </g>

          {/* Horizontal Sensor Crossbar */}
          <rect x="66" y="96" width="188" height="10" rx="4" fill="url(#m3dMetal)" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />

          {/* Left: White Stevenson Radiation Shield (SHT31) */}
          <g transform="translate(72, 72)">
            <rect x="2" y="0" width="32" height="5" rx="2.5" fill="url(#m3dShield)" />
            <rect x="0" y="6" width="36" height="5" rx="2.5" fill="url(#m3dShield)" />
            <rect x="0" y="12" width="36" height="5" rx="2.5" fill="url(#m3dShield)" />
            <rect x="2" y="18" width="32" height="5" rx="2.5" fill="url(#m3dShield)" />
          </g>

          {/* Mid-Left: GUVA-S12SD UV Sensor (Purple module) */}
          <g transform="translate(114, 86)">
            <rect x="0" y="0" width="22" height="10" rx="2.5" fill="#6d28d9" stroke="#a78bfa" strokeWidth="1" />
            <circle cx="11" cy="4" r="3.2" fill="#c4b5fd" className="m3d-uv-glow" />
          </g>

          {/* Top-Center: 3-Cup Anemometer (Animated Spinning!) */}
          <g transform="translate(160, 62)">
            <rect x="-7" y="4" width="14" height="14" rx="3" fill="#1e293b" stroke="#475569" strokeWidth="1" />
            <g className="m3d-anem-spin">
              <line x1="-34" y1="4" x2="34" y2="4" stroke="#64748b" strokeWidth="3" />
              <circle cx="-34" cy="4" r="11" fill="#0f172a" stroke="#64748b" strokeWidth="1.5" />
              <circle cx="34" cy="4" r="11" fill="#0f172a" stroke="#64748b" strokeWidth="1.5" />
              <circle cx="0" cy="-12" r="9.5" fill="#1e293b" stroke="#64748b" strokeWidth="1.5" />
            </g>
            <circle cx="0" cy="4" r="5" fill="#38bdf8" opacity="0.85" />
          </g>

          {/* Right: Hanging Upside-Down Wind Vane (Animated Sway!) */}
          <g transform="translate(232, 104)">
            <rect x="-10" y="-2" width="20" height="8" rx="2" fill="#1e293b" />
            <rect x="-11" y="6" width="22" height="24" rx="5" fill="url(#m3dMetal)" stroke="#475569" strokeWidth="1.2" />
            <g className="m3d-vane-sway" style={{ transformOrigin: "0px 32px" }}>
              <line x1="-18" y1="36" x2="18" y2="36" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" />
              <rect x="-24" y="31" width="10" height="10" rx="2" fill="#0f172a" stroke="#64748b" strokeWidth="1" />
              <path d="M12 34 L26 34 L22 68 Q18 72 12 64 Z" fill="#0f172a" stroke="#64748b" strokeWidth="1.2" />
            </g>
          </g>

          {/* Floating Telemetry Callout Chips */}
          <g className="m3d-float-chip">
            <rect x="18" y="36" width="84" height="24" rx="12" fill="rgba(15,23,42,0.72)" stroke="rgba(148,163,184,0.3)" />
            <text x="60" y="52" textAnchor="middle" fill="#e2e8f0" fontSize="10" fontWeight="600">SHT31 · UV</text>
          </g>
          <g className="m3d-float-chip" style={{ animationDelay: "1.1s" }}>
            <rect x="214" y="30" width="90" height="24" rx="12" fill="rgba(15,23,42,0.72)" stroke="rgba(56,189,248,0.35)" />
            <text x="259" y="46" textAnchor="middle" fill="#7dd3fc" fontSize="10" fontWeight="600">Anemometer</text>
          </g>
          <g className="m3d-float-chip" style={{ animationDelay: "0.6s" }}>
            <rect x="212" y="182" width="92" height="24" rx="12" fill="rgba(15,23,42,0.72)" stroke="rgba(52,211,153,0.35)" />
            <text x="258" y="198" textAnchor="middle" fill="#6ee7b7" fontSize="10" fontWeight="600">ESP32 · GPS</text>
          </g>
        </svg>
      </div>
    </div>
  );
}
