"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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

function uvBarColor(uv: number | null): string {
  if (uv === null) return "#64748b";
  if (uv < 3) return "#22c55e";
  if (uv < 6) return "#eab308";
  if (uv < 8) return "#f97316";
  if (uv < 11) return "#ef4444";
  return "#a855f7";
}

interface WindDotProps {
  cx?: number | string;
  cy?: number | string;
  index?: number;
  payload?: { wind_direction?: number | null };
  total: number;
}

function WindArrowDot({ cx, cy, index = 0, payload, total }: WindDotProps) {
  const nx = typeof cx === "number" ? cx : Number(cx);
  const ny = typeof cy === "number" ? cy : Number(cy);
  if (!Number.isFinite(nx) || !Number.isFinite(ny)) return null;
  const step = Math.max(1, Math.floor(total / 14));
  if (index % step !== 0) return null;
  const deg = payload?.wind_direction;
  if (!isFiniteNumber(deg)) return null;
  // Wind blows FROM deg -> arrow points TOWARD (deg + 180)
  const rot = (deg + 180) % 360;
  return (
    <g transform={`translate(${nx}, ${ny}) rotate(${rot})`}>
      <polygon
        points="0,-6 4.5,5 0,2.5 -4.5,5"
        fill="#e0f2fe"
        stroke="#0284c7"
        strokeWidth="0.8"
      />
    </g>
  );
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

  const chartData = useMemo(() => {
    // Sample down to at most ~48 smooth points when 400 rows exist so bars & wind arrows stay crisp
    const maxPts = activeTab === "uv" ? 28 : 48;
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

    return sampled.map((r) => {
      const dir = degreesToCompass16(r.wind_direction);
      return {
        label: formatChartTime(r.created_at, range),
        fullTime: formatTimestamp(r.created_at),
        temperature: isFiniteNumber(r.temperature) ? r.temperature : null,
        humidity: isFiniteNumber(r.humidity) ? r.humidity : null,
        wind_speed: isFiniteNumber(r.wind_speed) ? r.wind_speed : null,
        wind_direction: isFiniteNumber(r.wind_direction) ? r.wind_direction : null,
        wind_code: dir ? `${dir.normalizedDegrees.toFixed(0)}° ${dir.code}` : "—",
        uv_index:
          isFiniteNumber(r.uv_index) && r.uv_calibrated !== false
            ? r.uv_index
            : isFiniteNumber(r.uv_voltage)
            ? Number((r.uv_voltage * 3.35).toFixed(2))
            : null,
      };
    });
  }, [rows, range, activeTab, uvCalibratedGlobal]);

  const latest = chartData[chartData.length - 1] ?? null;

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
      const cat = u < 3 ? "Rendah" : u < 6 ? "Sedang" : u < 8 ? "Tinggi" : "Sangat Tinggi";
      return `Indeks UV saat ini ${u.toFixed(1)} (${cat}).`;
    }
    return `Kecepatan angin saat ini ${latest.wind_speed?.toFixed(2) ?? "0.00"} m/s · Arah ${latest.wind_code}.`;
  }, [activeTab, chartData, latest]);

  return (
    <section className="m-panel msn-chart-panel" id="historis">
      {/* Top MSN/Apple Weather Tab Bar + Range Controls */}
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
                  formatter={(v) => [typeof v === "number" ? `${v.toFixed(1)} °C` : "—", "Suhu"]}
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
            ) : activeTab === "hum" ? (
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
                  formatter={(v) => [typeof v === "number" ? `${v.toFixed(1)} %` : "—", "Kelembapan"]}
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
            ) : activeTab === "uv" ? (
              <BarChart data={chartData} margin={{ top: 14, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 4" stroke="var(--m-chart-grid)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "var(--m-text-muted)", fontSize: 11 }} minTickGap={22} />
                <YAxis
                  tick={{ fill: "var(--m-text-muted)", fontSize: 11 }}
                  domain={[0, 12]}
                  width={36}
                />
                <Tooltip
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTime || ""}
                  formatter={(v) => [typeof v === "number" ? `UV ${v.toFixed(1)}` : "—", "Indeks UV"]}
                />
                <Bar
                  dataKey="uv_index"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={26}
                  animationDuration={650}
                  animationEasing="ease-out"
                >
                  {chartData.map((entry, idx) => (
                    <Cell key={`uv-cell-${idx}`} fill={uvBarColor(entry.uv_index)} />
                  ))}
                </Bar>
              </BarChart>
            ) : (
              <AreaChart data={chartData} margin={{ top: 16, right: 16, left: 0, bottom: 4 }}>
                <defs>
                  <linearGradient id="msnWindGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#7dd3fc" stopOpacity={0.62} />
                    <stop offset="65%" stopColor="#38bdf8" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 4" stroke="var(--m-chart-grid)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "var(--m-text-muted)", fontSize: 11 }} minTickGap={26} />
                <YAxis
                  tick={{ fill: "var(--m-text-muted)", fontSize: 11 }}
                  unit=" m/s"
                  width={54}
                />
                <Tooltip
                  labelFormatter={(_, payload) => {
                    const p = payload?.[0]?.payload;
                    return p ? `${p.fullTime} · Arah ${p.wind_code}` : "";
                  }}
                  formatter={(v) => [
                    typeof v === "number" ? `${v.toFixed(2)} m/s` : "—",
                    "Kecepatan Angin",
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="wind_speed"
                  stroke="#93c5fd"
                  strokeWidth={2.6}
                  fill="url(#msnWindGrad)"
                  dot={(props) => (
                    <WindArrowDot
                      key={`wd-${props.index}`}
                      cx={props.cx}
                      cy={props.cy}
                      index={props.index}
                      payload={props.payload}
                      total={chartData.length}
                    />
                  )}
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
