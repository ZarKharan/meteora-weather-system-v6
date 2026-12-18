"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Calendar,
  Download,
  Droplets,
  Sun,
  Thermometer,
  Wind,
} from "lucide-react";
import { EMPTY_MESSAGES } from "@/lib/telemetry/constants";
import type { TelemetryRow, TimeRangeKey } from "@/lib/telemetry/types";
import {
  degreesToCompass16,
  formatChartTime,
  formatTimestamp,
  isFiniteNumber,
} from "@/lib/telemetry/utils";

type ChartTab = "temp" | "hum" | "uv" | "wind";

interface HistoricalChartsProps {
  rows: TelemetryRow[];
  range: TimeRangeKey;
  onRangeChange: (next: TimeRangeKey) => void;
  customFrom: string;
  customTo: string;
  onCustomFromChange: (val: string) => void;
  onCustomToChange: (val: string) => void;
  uvCalibratedGlobal: boolean;
  onExportCsv: () => void;
}

const RANGE_OPTIONS: Array<{ key: TimeRangeKey; label: string }> = [
  { key: "1h", label: "1 Jam" },
  { key: "24h", label: "24 Jam" },
  { key: "7d", label: "7 Hari" },
  { key: "30d", label: "30 Hari" },
  { key: "custom", label: "Kustom" },
];

function uvMeta(uv: number | null): { label: string; color: string; grad: string } {
  if (uv === null) {
    return {
      label: "N/A",
      color: "#64748b",
      grad: "linear-gradient(180deg, #94a3b8 0%, #64748b 100%)",
    };
  }
  if (uv < 3) {
    return {
      label: "Rendah",
      color: "#22c55e",
      grad: "linear-gradient(180deg, #4ade80 0%, #16a34a 100%)",
    };
  }
  if (uv < 6) {
    return {
      label: "Sedang",
      color: "#eab308",
      grad: "linear-gradient(180deg, #fde047 0%, #eab308 100%)",
    };
  }
  if (uv < 8) {
    return {
      label: "Tinggi",
      color: "#f97316",
      grad: "linear-gradient(180deg, #fb923c 0%, #ea580c 100%)",
    };
  }
  if (uv < 11) {
    return {
      label: "Sangat Tinggi",
      color: "#ef4444",
      grad: "linear-gradient(180deg, #f87171 0%, #dc2626 100%)",
    };
  }
  return {
    label: "Ekstrem",
    color: "#a855f7",
    grad: "linear-gradient(180deg, #c084fc 0%, #7e22ce 100%)",
  };
}

export default function HistoricalCharts({
  rows,
  range,
  onRangeChange,
  customFrom,
  customTo,
  onCustomFromChange,
  onCustomToChange,
  uvCalibratedGlobal,
  onExportCsv,
}: HistoricalChartsProps) {
  const [activeTab, setActiveTab] = useState<ChartTab>("temp");
  const [showGust, setShowGust] = useState(true);

  const chartData = useMemo(() => {
    const maxPts = 44;
    const step = rows.length > maxPts ? Math.ceil(rows.length / maxPts) : 1;
    const sampled: TelemetryRow[] = [];
    for (let i = 0; i < rows.length; i += step) {
      sampled.push(rows[i]);
    }
    if (
      rows.length > 0 &&
      sampled[sampled.length - 1]?.id !== rows[rows.length - 1]?.id
    ) {
      sampled.push(rows[rows.length - 1]);
    }

    return sampled.map((r, idx) => {
      const dir = degreesToCompass16(r.wind_direction);
      const speedMs = isFiniteNumber(r.wind_speed) ? r.wind_speed : null;
      const speedKmh = speedMs !== null ? Number((speedMs * 3.6).toFixed(1)) : null;
      // Estimate gust from local 3-point window peak or 1.3x sustained wind
      const prevSpd = idx > 0 && isFiniteNumber(sampled[idx - 1].wind_speed) ? sampled[idx - 1].wind_speed! : speedMs;
      const nextSpd = idx < sampled.length - 1 && isFiniteNumber(sampled[idx + 1].wind_speed) ? sampled[idx + 1].wind_speed! : speedMs;
      const localPeakMs =
        speedMs !== null
          ? Math.max(speedMs, prevSpd ?? 0, nextSpd ?? 0) * 1.28 + 0.35
          : null;
      const gustKmh = localPeakMs !== null ? Number((localPeakMs * 3.6).toFixed(1)) : null;

      return {
        label: formatChartTime(r.created_at, range),
        fullTime: formatTimestamp(r.created_at),
        temperature: isFiniteNumber(r.temperature) ? r.temperature : null,
        humidity: isFiniteNumber(r.humidity) ? r.humidity : null,
        wind_speed: speedMs,
        wind_kmh: speedKmh,
        wind_gust_kmh: gustKmh,
        wind_direction: isFiniteNumber(r.wind_direction) ? r.wind_direction : null,
        wind_code: dir ? `${dir.normalizedDegrees.toFixed(0)}° ${dir.code}` : "—",
        uv_index:
          isFiniteNumber(r.uv_index) && (r.uv_calibrated ?? uvCalibratedGlobal) !== false
            ? r.uv_index
            : isFiniteNumber(r.uv_voltage)
            ? Number((r.uv_voltage * 3.35).toFixed(2))
            : null,
      };
    });
  }, [rows, range, uvCalibratedGlobal]);

  // 10-12 evenly spaced points for MSN-style UV cards & Wind direction top strip
  const slotPoints = useMemo(() => {
    if (chartData.length <= 10) return chartData;
    const out: typeof chartData = [];
    const target = 10;
    for (let i = 0; i < target; i++) {
      const idx = Math.round((i * (chartData.length - 1)) / (target - 1));
      out.push(chartData[idx]);
    }
    return out;
  }, [chartData]);

  const latest = chartData[chartData.length - 1] ?? null;
  const maxWindKmh = useMemo(() => {
    const vals = chartData
      .map((d) => d.wind_gust_kmh ?? d.wind_kmh ?? 0)
      .filter((n) => Number.isFinite(n));
    return vals.length ? Math.max(...vals) : 0;
  }, [chartData]);

  const summarySentence = useMemo(() => {
    if (!latest) return "Menunggu data telemetry dari ESP32.";
    if (activeTab === "temp") {
      const vals = chartData
        .map((d) => d.temperature)
        .filter((v): v is number => v !== null);
      if (!vals.length) return "Data suhu belum tersedia.";
      const min = Math.min(...vals);
      const max = Math.max(...vals);
      return `Suhu saat ini ${latest.temperature?.toFixed(1) ?? "—"}°C · Rentang ${min.toFixed(1)}° – ${max.toFixed(1)}°C.`;
    }
    if (activeTab === "hum") {
      const vals = chartData
        .map((d) => d.humidity)
        .filter((v): v is number => v !== null);
      if (!vals.length) return "Data kelembapan belum tersedia.";
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      return `Kelembapan saat ini ${latest.humidity?.toFixed(0) ?? "—"}% · Rata-rata ${avg.toFixed(0)}%.`;
    }
    if (activeTab === "uv") {
      const u = latest.uv_index;
      if (u === null) return "Data radiasi UV belum tersedia.";
      const meta = uvMeta(u);
      return `Indeks UV saat ini ${u.toFixed(1)} (${meta.label}).`;
    }
    return `Kecepatan angin saat ini ${latest.wind_kmh?.toFixed(1) ?? "0.0"} km/j (${latest.wind_speed?.toFixed(2) ?? "0.00"} m/s) · Arah ${latest.wind_code}.`;
  }, [activeTab, chartData, latest]);

  return (
    <section className="m-panel msn-chart-panel" id="historis">
      <div className="msn-chart-topbar">
        <div className="msn-chart-tabs" role="tablist" aria-label="Pilih grafik sensor">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "temp"}
            className={activeTab === "temp" ? "active tone-temp" : ""}
            onClick={() => setActiveTab("temp")}
          >
            <Thermometer size={14} />
            <span>Temperatur</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "hum"}
            className={activeTab === "hum" ? "active tone-hum" : ""}
            onClick={() => setActiveTab("hum")}
          >
            <Droplets size={14} />
            <span>Kelembapan</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "uv"}
            className={activeTab === "uv" ? "active tone-uv" : ""}
            onClick={() => setActiveTab("uv")}
          >
            <Sun size={14} />
            <span>UV</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "wind"}
            className={activeTab === "wind" ? "active tone-wind" : ""}
            onClick={() => setActiveTab("wind")}
          >
            <Wind size={14} />
            <span>Angin & Arah</span>
          </button>
        </div>

        <div className="m-history-controls">
          <div className="m-segmented" role="group" aria-label="Rentang waktu">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                className={range === opt.key ? "active" : ""}
                onClick={() => onRangeChange(opt.key)}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="m-btn m-btn-secondary"
            onClick={onExportCsv}
            disabled={rows.length === 0}
          >
            <Download size={14} /> Ekspor CSV
          </button>
        </div>
      </div>

      {range === "custom" && (
        <div className="m-custom-range">
          <label>
            <Calendar size={13} /> Dari
            <input
              type="datetime-local"
              value={customFrom}
              onChange={(e) => onCustomFromChange(e.target.value)}
            />
          </label>
          <label>
            <Calendar size={13} /> Sampai
            <input
              type="datetime-local"
              value={customTo}
              onChange={(e) => onCustomToChange(e.target.value)}
            />
          </label>
        </div>
      )}

      <p className="msn-chart-summary">{summarySentence}</p>

      {chartData.length === 0 ? (
        <div className="m-empty-box">
          <strong>{EMPTY_MESSAGES.noTelemetry}</strong>
        </div>
      ) : activeTab === "uv" ? (
        /* MSN Weather Vertical-Pill UV Strip Cards */
        <div className="msn-uv-strip" role="list" aria-label="Riwayat indeks UV">
          {slotPoints.map((pt, idx) => {
            const val = pt.uv_index;
            const meta = uvMeta(val);
            const pct = val !== null ? Math.max(10, Math.min(100, (val / 12) * 100)) : 0;
            const isLatest = idx === slotPoints.length - 1;
            return (
              <article
                key={`uv-card-${idx}`}
                role="listitem"
                className={`msn-uv-card ${isLatest ? "is-current" : ""}`}
                title={pt.fullTime}
              >
                <div className="msn-uv-card-head">
                  <span className="msn-uv-time">{pt.label}</span>
                  {isLatest && <span className="msn-uv-tag">Terbaru</span>}
                </div>
                <div className="msn-uv-card-body">
                  <div className="msn-uv-left">
                    <strong className="msn-uv-num">
                      {val !== null ? val.toFixed(val >= 10 ? 0 : 1) : "—"}
                    </strong>
                    <span className="msn-uv-cat">{meta.label}</span>
                  </div>
                  <div className="msn-uv-tube" aria-hidden="true">
                    <div
                      className="msn-uv-fill"
                      style={{ height: `${pct}%`, background: meta.grad }}
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : activeTab === "wind" ? (
        /* MSN Weather Wind Chart with Top Direction Arrow Strip + Gust Toggle + Status Bar */
        <div className="msn-wind-panel">
          <div className="msn-wind-header">
            <span className="msn-wind-title">Angin</span>
            <label className="msn-gust-toggle">
              <input
                type="checkbox"
                checked={showGust}
                onChange={(e) => setShowGust(e.target.checked)}
              />
              <span className="msn-toggle-track" />
              <span>Embusan angin</span>
            </label>
          </div>

          <div className="msn-wind-arrow-strip" aria-label="Arah angin per waktu">
            {slotPoints.map((pt, idx) => {
              const deg = pt.wind_direction;
              const rot = isFiniteNumber(deg) ? (deg + 180) % 360 : 0;
              return (
                <div key={`wa-${idx}`} className="msn-wind-slot" title={`${pt.fullTime} · ${pt.wind_code}`}>
                  <span className="msn-wind-slot-time">{pt.label}</span>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    className="msn-wind-arrow-svg"
                    style={{
                      transform: `rotate(${rot}deg)`,
                      opacity: isFiniteNumber(deg) ? 1 : 0.25,
                    }}
                  >
                    <polygon points="8,1 13,14 8,10.6 3,14" fill="currentColor" />
                  </svg>
                </div>
              );
            })}
          </div>

          <div className="msn-chart-stage">
            <ResponsiveContainer width="100%" height={240}>
              <ComposedChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                <defs>
                  <linearGradient id="msnWindFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#60a5fa" stopOpacity={0.62} />
                    <stop offset="65%" stopColor="#3b82f6" stopOpacity={0.2} />
                    <stop offset="100%" stopColor="#1e3a8a" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 4" stroke="var(--m-chart-grid)" vertical={false} />
                <XAxis dataKey="label" hide />
                <YAxis
                  tick={{ fill: "var(--m-text-muted)", fontSize: 11 }}
                  unit=" km/j"
                  domain={[0, (max: number) => Math.max(20, Math.ceil(max / 10) * 10)]}
                  width={56}
                />
                <Tooltip
                  labelFormatter={(_, payload) => {
                    const p = payload?.[0]?.payload;
                    return p ? `${p.fullTime} · Arah ${p.wind_code}` : "";
                  }}
                  formatter={(v: unknown, name: unknown) => [
                    typeof v === "number" ? `${v.toFixed(1)} km/j` : "—",
                    name === "wind_gust_kmh" ? "Embusan angin" : "Kecepatan angin",
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="wind_kmh"
                  name="wind_kmh"
                  stroke="#60a5fa"
                  strokeWidth={2}
                  fill="url(#msnWindFill)"
                  connectNulls={false}
                  animationDuration={600}
                />
                {showGust && (
                  <Line
                    type="monotone"
                    dataKey="wind_gust_kmh"
                    name="wind_gust_kmh"
                    stroke="#93c5fd"
                    strokeWidth={1.8}
                    dot={false}
                    connectNulls={false}
                    animationDuration={600}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="msn-wind-alert-bar">
            {maxWindKmh >= 35
              ? `Peringatan angin kencang aktif (puncak ${maxWindKmh.toFixed(1)} km/j)`
              : "Tidak ada peringatan cuaca buruk yang aktif"}
          </div>

          <div className="msn-wind-legend">
            <span>
              <i className="msn-dot-wind" /> Kecepatan angin
            </span>
            {showGust && (
              <span>
                <i className="msn-line-gust" /> Embusan angin
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="msn-chart-stage">
          <ResponsiveContainer width="100%" height={290}>
            {activeTab === "temp" ? (
              <AreaChart data={chartData} margin={{ top: 14, right: 16, left: 0, bottom: 4 }}>
                <defs>
                  <linearGradient id="msnTempGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#fbbf24" stopOpacity={0.72} />
                    <stop offset="55%" stopColor="#f59e0b" stopOpacity={0.32} />
                    <stop offset="100%" stopColor="#f59e0b" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 4" stroke="var(--m-chart-grid)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "var(--m-text-muted)", fontSize: 11 }} minTickGap={26} />
                <YAxis
                  tick={{ fill: "var(--m-text-muted)", fontSize: 11 }}
                  unit="°C"
                  domain={["auto", "auto"]}
                  width={48}
                />
                <Tooltip
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTime || ""}
                  formatter={(v: unknown) => [typeof v === "number" ? `${v.toFixed(1)} °C` : "—", "Suhu"]}
                />
                <Area
                  type="monotone"
                  dataKey="temperature"
                  stroke="#fbbf24"
                  strokeWidth={2.8}
                  fill="url(#msnTempGrad)"
                  connectNulls={false}
                  animationDuration={650}
                  animationEasing="ease-out"
                />
              </AreaChart>
            ) : (
              <AreaChart data={chartData} margin={{ top: 14, right: 16, left: 0, bottom: 4 }}>
                <defs>
                  <linearGradient id="msnHumGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.65} />
                    <stop offset="65%" stopColor="#0ea5e9" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#0ea5e9" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 4" stroke="var(--m-chart-grid)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "var(--m-text-muted)", fontSize: 11 }} minTickGap={26} />
                <YAxis
                  tick={{ fill: "var(--m-text-muted)", fontSize: 11 }}
                  unit="%"
                  domain={[0, 100]}
                  width={46}
                />
                <Tooltip
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTime || ""}
                  formatter={(v: unknown) => [typeof v === "number" ? `${v.toFixed(1)} %` : "—", "Kelembapan"]}
                />
                <Area
                  type="monotone"
                  dataKey="humidity"
                  stroke="#38bdf8"
                  strokeWidth={2.8}
                  fill="url(#msnHumGrad)"
                  connectNulls={false}
                  animationDuration={650}
                  animationEasing="ease-out"
                />
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
