"use client";

import { useState, useRef } from "react";

type SensorKey = "sht31" | "uv" | "anem" | "vane" | "esp32" | "gps";

const SENSOR_SPECS: Record<
  SensorKey,
  { name: string; role: string; accent: string }
> = {
  anem: {
    name: "Cup Anemometer (3-Cup)",
    role: "Kecepatan angin real-time · Interrupt GPIO 27",
    accent: "#38bdf8",
  },
  sht31: {
    name: "SHT31 + Stevenson Shield",
    role: "Suhu & Kelembapan presisi tinggi · I²C 0x44",
    accent: "#f59e0b",
  },
  uv: {
    name: "GUVA-S12SD UV Radiometer",
    role: "Indeks UV 240–370nm · Auto-Ranging ADC",
    accent: "#a78bfa",
  },
  vane: {
    name: "Wind Vane (Hanging Mount)",
    role: "Arah angin 8–16 titik kompas · UART1 Serial",
    accent: "#34d399",
  },
  esp32: {
    name: "Box Elektronik · ESP32 + 2S2P",
    role: "Wi-Fi Auto-Failover, OTA, & LittleFS Offline Buffer",
    accent: "#22c55e",
  },
  gps: {
    name: "u-blox NEO-M8N GNSS",
    role: "Koordinat GPS & Geolocation · UART2",
    accent: "#38bdf8",
  },
};

export default function Meteora3DStation() {
  const [rot, setRot] = useState({ rx: 5, ry: -12 });
  const [dragging, setDragging] = useState(false);
  const [active, setActive] = useState<SensorKey>("anem");
  const lastPos = useRef<{ x: number; y: number } | null>(null);

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    setDragging(true);
    lastPos.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (dragging && lastPos.current) {
      const dx = e.clientX - lastPos.current.x;
      const dy = e.clientY - lastPos.current.y;
      lastPos.current = { x: e.clientX, y: e.clientY };
      setRot((prev) => ({
        rx: Math.max(-24, Math.min(24, prev.rx - dy * 0.35)),
        ry: Math.max(-50, Math.min(50, prev.ry + dx * 0.45)),
      }));
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setRot({
      rx: Math.max(-14, Math.min(14, -ny * 20)),
      ry: Math.max(-26, Math.min(26, nx * 36)),
    });
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    setDragging(false);
    lastPos.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }

  function onPointerLeave() {
    if (!dragging) setRot({ rx: 5, ry: -12 });
  }

  const spec = SENSOR_SPECS[active];

  return (
    <div className="m3d-wrap">
      <div
        className={`m3d-stage ${dragging ? "is-dragging" : ""}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerLeave}
        aria-label="Model 3D Interaktif Stasiun Cuaca METEORA"
      >
        <div className="m3d-halo" aria-hidden="true" />
        <div
          className={`m3d-rig ${dragging ? "no-idle" : ""}`}
          style={{
            transform: `rotateX(${rot.rx}deg) rotateY(${rot.ry}deg)`,
          }}
        >
          <svg
            viewBox="0 0 380 420"
            className="m3d-svg"
            role="img"
            aria-label="Model 3D Stasiun Cuaca METEORA"
          >
            <defs>
              <linearGradient id="m3dMetal" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#1e293b" />
                <stop offset="40%" stopColor="#64748b" />
                <stop offset="75%" stopColor="#1e293b" />
                <stop offset="100%" stopColor="#0f172a" />
              </linearGradient>
              <linearGradient id="m3dShield" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#94a3b8" />
                <stop offset="42%" stopColor="#ffffff" />
                <stop offset="100%" stopColor="#cbd5e1" />
              </linearGradient>
              <linearGradient id="m3dPcb" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#16a34a" />
                <stop offset="100%" stopColor="#065f46" />
              </linearGradient>
              <radialGradient id="m3dShadow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(0,0,0,0.52)" />
                <stop offset="100%" stopColor="rgba(0,0,0,0)" />
              </radialGradient>
            </defs>

            {/* Ambient wind streaks behind station */}
            <g className="m3d-bg-wind" fill="none" stroke="rgba(125,211,252,0.28)" strokeWidth="1.8" strokeLinecap="round">
              <path d="M24 92 Q70 84 115 92" strokeDasharray="36 26" />
              <path d="M250 66 Q305 58 356 66" strokeDasharray="40 24" />
              <path d="M36 226 Q84 218 122 226" strokeDasharray="30 24" />
            </g>

            {/* Ground shadow */}
            <ellipse cx="190" cy="394" rx="108" ry="16" fill="url(#m3dShadow)" />

            {/* Tripod Stand */}
            <g stroke="url(#m3dMetal)" strokeLinecap="round">
              <line x1="190" y1="286" x2="98" y2="390" strokeWidth="12" />
              <line x1="190" y1="286" x2="282" y2="390" strokeWidth="12" />
              <line x1="190" y1="290" x2="190" y2="380" strokeWidth="10" opacity="0.72" />
              <line x1="190" y1="338" x2="140" y2="345" strokeWidth="5.5" />
              <line x1="190" y1="338" x2="240" y2="345" strokeWidth="5.5" />
            </g>
            <rect x="175" y="276" width="30" height="22" rx="5" fill="#0f172a" stroke="#64748b" strokeWidth="1.4" />
            <circle cx="98" cy="390" r="7.5" fill="#0f172a" />
            <circle cx="282" cy="390" r="7.5" fill="#0f172a" />
            <circle cx="190" cy="380" r="6" fill="#0f172a" />

            {/* Main Vertical Mast */}
            <rect x="182" y="80" width="16" height="260" rx="6" fill="url(#m3dMetal)" />

            {/* Red & Black Sensor Harness */}
            <path d="M176 112 L176 208 Q176 220 182 224" fill="none" stroke="#ef4444" strokeWidth="2.6" opacity="0.88" />
            <path d="M171 112 L171 212 Q171 224 182 228" fill="none" stroke="#0f172a" strokeWidth="2.6" />

            {/* GPS Module (Clickable) */}
            <g
              transform="translate(154, 260)"
              className={`m3d-hotspot ${active === "gps" ? "is-active" : ""}`}
              onClick={(e) => { e.stopPropagation(); setActive("gps"); }}
              onMouseEnter={() => setActive("gps")}
            >
              <rect x="0" y="0" width="28" height="18" rx="4" fill="#f1f5f9" stroke="#64748b" strokeWidth="1.4" />
              <rect x="4" y="3" width="20" height="5" rx="1.2" fill="#94a3b8" />
              <circle cx="22" cy="13" r="2.6" fill="#38bdf8" className="m3d-led-blink" />
            </g>

            {/* Electronics Box ESP32 (Clickable) */}
            <g
              transform="translate(170, 176)"
              className={`m3d-hotspot ${active === "esp32" ? "is-active" : ""}`}
              onClick={(e) => { e.stopPropagation(); setActive("esp32"); }}
              onMouseEnter={() => setActive("esp32")}
            >
              <rect x="0" y="0" width="54" height="74" rx="8" fill="#0f172a" stroke="#64748b" strokeWidth="2" />
              <rect x="6" y="6" width="42" height="62" rx="5" fill="#1e293b" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
              <rect x="12" y="12" width="30" height="44" rx="3" fill="url(#m3dPcb)" />
              <rect x="17" y="17" width="20" height="17" rx="2" fill="#e2e8f0" stroke="#64748b" strokeWidth="0.9" />
              <circle cx="17" cy="44" r="2.5" fill="#22c55e" className="m3d-led-blink" />
              <circle cx="25" cy="44" r="2.5" fill="#38bdf8" className="m3d-led-pulse" />
              <circle cx="33" cy="44" r="2.5" fill="#f59e0b" />
            </g>

            {/* Horizontal Crossbar */}
            <rect x="76" y="104" width="228" height="12" rx="5" fill="url(#m3dMetal)" stroke="rgba(255,255,255,0.15)" strokeWidth="1" />

            {/* SHT31 White Stevenson Shield (Clickable) */}
            <g
              transform="translate(82, 74)"
              className={`m3d-hotspot ${active === "sht31" ? "is-active" : ""}`}
              onClick={(e) => { e.stopPropagation(); setActive("sht31"); }}
              onMouseEnter={() => setActive("sht31")}
            >
              <rect x="3" y="0" width="38" height="6" rx="3" fill="url(#m3dShield)" />
              <rect x="0" y="7" width="44" height="6" rx="3" fill="url(#m3dShield)" />
              <rect x="0" y="14" width="44" height="6" rx="3" fill="url(#m3dShield)" />
              <rect x="3" y="21" width="38" height="6" rx="3" fill="url(#m3dShield)" />
            </g>

            {/* GUVA-S12SD UV Sensor (Clickable) */}
            <g
              transform="translate(134, 92)"
              className={`m3d-hotspot ${active === "uv" ? "is-active" : ""}`}
              onClick={(e) => { e.stopPropagation(); setActive("uv"); }}
              onMouseEnter={() => setActive("uv")}
            >
              <rect x="0" y="0" width="28" height="12" rx="3" fill="#6d28d9" stroke="#c4b5fd" strokeWidth="1.2" />
              <circle cx="14" cy="5" r="4" fill="#ddd6fe" className="m3d-uv-glow" />
            </g>

            {/* 3-Cup Anemometer (Clickable + Spinning) */}
            <g
              transform="translate(190, 64)"
              className={`m3d-hotspot ${active === "anem" ? "is-active" : ""}`}
              onClick={(e) => { e.stopPropagation(); setActive("anem"); }}
              onMouseEnter={() => setActive("anem")}
            >
              <rect x="-8" y="6" width="16" height="16" rx="3" fill="#1e293b" stroke="#64748b" strokeWidth="1.2" />
              <g className="m3d-anem-spin">
                <line x1="-42" y1="6" x2="42" y2="6" stroke="#94a3b8" strokeWidth="3.5" />
                <circle cx="-42" cy="6" r="13" fill="#0f172a" stroke="#64748b" strokeWidth="1.8" />
                <circle cx="42" cy="6" r="13" fill="#0f172a" stroke="#64748b" strokeWidth="1.8" />
                <circle cx="0" cy="-14" r="11" fill="#1e293b" stroke="#64748b" strokeWidth="1.6" />
              </g>
              <circle cx="0" cy="6" r="6" fill="#38bdf8" opacity="0.9" />
            </g>

            {/* Hanging Upside-Down Wind Vane (Clickable + Swaying) */}
            <g
              transform="translate(278, 114)"
              className={`m3d-hotspot ${active === "vane" ? "is-active" : ""}`}
              onClick={(e) => { e.stopPropagation(); setActive("vane"); }}
              onMouseEnter={() => setActive("vane")}
            >
              <rect x="-12" y="-2" width="24" height="9" rx="2.5" fill="#1e293b" />
              <rect x="-13" y="7" width="26" height="28" rx="6" fill="url(#m3dMetal)" stroke="#64748b" strokeWidth="1.4" />
              <g className="m3d-vane-sway" style={{ transformOrigin: "0px 38px" }}>
                <line x1="-22" y1="44" x2="22" y2="44" stroke="#94a3b8" strokeWidth="3.5" strokeLinecap="round" />
                <rect x="-30" y="38" width="12" height="12" rx="2.5" fill="#0f172a" stroke="#64748b" strokeWidth="1.2" />
                <path d="M14 42 L32 42 L27 82 Q22 86 14 77 Z" fill="#0f172a" stroke="#64748b" strokeWidth="1.4" />
              </g>
            </g>
          </svg>
        </div>
      </div>

      {/* Interactive Sensor Spec Inspector Pill */}
      <div className="m3d-spec-card">
        <div className="m3d-spec-pills">
          {(Object.keys(SENSOR_SPECS) as SensorKey[]).map((key) => (
            <button
              key={key}
              type="button"
              className={active === key ? "active" : ""}
              onClick={() => setActive(key)}
            >
              {key.toUpperCase()}
            </button>
          ))}
        </div>
        <div className="m3d-spec-info">
          <i style={{ background: spec.accent }} />
          <div>
            <strong>{spec.name}</strong>
            <small>{spec.role}</small>
          </div>
        </div>
        <span className="m3d-drag-hint">Geser/tarik model untuk memutar 3D · Klik sensor untuk detail</span>
      </div>
    </div>
  );
}
