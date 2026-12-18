"use client";

import { useMemo } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Calendar, Download } from "lucide-react";
import { EMPTY_MESSAGES } from "@/lib/telemetry/constants";
import type { TelemetryRow, TimeRangeKey } from "@/lib/telemetry/types";
import {
  circularMeanDegrees,
  degreesToCompass16,
  formatChartTime,
  formatTimestamp,
  isFiniteNumber,
} from "@/lib/telemetry/utils";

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
  const chartData = useMemo(
    () =>
      rows.map((r, idx) => ({
        idx,
        label: formatChartTime(r.created_at, range),
        fullTime: formatTimestamp(r.created_at),
        temperature: isFiniteNumber(r.temperature) ? r.temperature : null,
        humidity: isFiniteNumber(r.humidity) ? r.humidity : null,
        wind_speed: isFiniteNumber(r.wind_speed) ? r.wind_speed : null,
        anemometer_frequency: isFiniteNumber(r.anemometer_frequency)
          ? r.anemometer_frequency
          : null,
        wind_direction: isFiniteNumber(r.wind_direction) ? r.wind_direction : null,
        uv_index:
          isFiniteNumber(r.uv_index) && r.uv_calibrated !== false
            ? r.uv_index
            : null,
        uv_voltage: isFiniteNumber(r.uv_voltage) ? r.uv_voltage : null,
        uv_raw: isFiniteNumber(r.uv_raw) ? r.uv_raw : null,
      })),
    [rows, range, uvCalibratedGlobal]
  );

  const hasTempOrHum = useMemo(
    () =>
      chartData.some((d) => d.temperature !== null || d.humidity !== null),
    [chartData]
  );

  const hasWindSpeed = useMemo(
    () => chartData.some((d) => d.wind_speed !== null),
    [chartData]
  );

  const hasAnemFreq = useMemo(
    () => chartData.some((d) => d.anemometer_frequency !== null),
    [chartData]
  );

  const windDirPoints = useMemo(
    () =>
      chartData
        .filter((d) => d.wind_direction !== null)
        .map((d) => ({
          idx: d.idx,
          label: d.label,
          fullTime: d.fullTime,
          deg: d.wind_direction as number,
        })),
    [chartData]
  );

  const windDirMean = useMemo(
    () => circularMeanDegrees(rows.map((r) => r.wind_direction)),
    [rows]
  );
  const windDirMeanInfo = degreesToCompass16(windDirMean);

  const hasCalibratedUv = useMemo(
    () => chartData.some((d) => d.uv_index !== null),
    [chartData]
  );

  const hasRawUv = useMemo(
    () => chartData.some((d) => d.uv_voltage !== null || d.uv_raw !== null),
    [chartData]
  );

  return (
    <section className="m-panel" id="historis">
      <div className="m-panel-head m-panel-head-wrap">
        <div>
          <h2>Grafik & Tren Sensor</h2>
          <p>{rows.length} rekaman telemetry aktual dari Supabase</p>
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
          <Calendar size={15} />
          <label>
            Mulai
            <input
              type="datetime-local"
              value={customFrom}
              onChange={(e) => onCustomFromChange(e.target.value)}
            />
          </label>
          <label>
            Akhir
            <input
              type="datetime-local"
              value={customTo}
              onChange={(e) => onCustomToChange(e.target.value)}
            />
          </label>
        </div>
      )}

      {rows.length === 0 ? (
        <div className="m-empty-box">
          <strong>{EMPTY_MESSAGES.noTelemetry}</strong>
          <p>
            Tidak ditemukan rekaman telemetry pada rentang waktu yang dipilih.
          </p>
        </div>
      ) : (
        <div className="m-charts-grid">
          {/* Chart 1: Temperature & Humidity */}
          <div className="m-chart-card">
            <div className="m-chart-head">
              <h3>Suhu Udara (°C) & Kelembapan Relatif (%RH)</h3>
              <span>Sensor SHT31</span>
            </div>
            {hasTempOrHum ? (
              <div className="m-chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--m-chart-grid)"
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: "var(--m-text-muted)", fontSize: 11 }}
                      minTickGap={24}
                    />
                    <YAxis
                      yAxisId="temp"
                      tick={{ fill: "var(--m-text-muted)", fontSize: 11 }}
                      unit="°C"
                      width={46}
                    />
                    <YAxis
                      yAxisId="hum"
                      orientation="right"
                      domain={[0, 100]}
                      tick={{ fill: "var(--m-text-muted)", fontSize: 11 }}
                      unit="%"
                      width={44}
                    />
                    <Tooltip
                      labelFormatter={(_, payload) =>
                        payload?.[0]?.payload?.fullTime || ""
                      }
                    />
                    <Legend />
                    <Line
                      yAxisId="temp"
                      type="monotone"
                      dataKey="temperature"
                      name="Suhu (°C)"
                      stroke="#ea580c"
                      strokeWidth={2.2}
                      dot={chartData.length <= 30}
                      connectNulls={false}
                      isAnimationActive={true}
                      animationDuration={650}
                      animationEasing="ease-out"
                    />
                    <Line
                      yAxisId="hum"
                      type="monotone"
                      dataKey="humidity"
                      name="Kelembapan (%RH)"
                      stroke="#2563eb"
                      strokeWidth={2.2}
                      dot={chartData.length <= 30}
                      connectNulls={false}
                      isAnimationActive={true}
                      animationDuration={650}
                      animationEasing="ease-out"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="m-chart-empty">
                {EMPTY_MESSAGES.sensorUnavailable}
              </div>
            )}
          </div>

          {/* Chart 2: Wind Speed (or Raw Anemometer Frequency before calibration) */}
          <div className="m-chart-card">
            <div className="m-chart-head">
              <h3>
                {hasWindSpeed
                  ? "Kecepatan Angin (m/s)"
                  : "Frekuensi Anemometer (Hz · Belum Terkalibrasi)"}
              </h3>
              <span>Cup Anemometer</span>
            </div>
            {hasWindSpeed || hasAnemFreq ? (
              <div className="m-chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--m-chart-grid)"
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: "var(--m-text-muted)", fontSize: 11 }}
                      minTickGap={24}
                    />
                    <YAxis
                      tick={{ fill: "var(--m-text-muted)", fontSize: 11 }}
                      unit={hasWindSpeed ? " m/s" : " Hz"}
                      width={52}
                    />
                    <Tooltip
                      labelFormatter={(_, payload) =>
                        payload?.[0]?.payload?.fullTime || ""
                      }
                    />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey={
                        hasWindSpeed ? "wind_speed" : "anemometer_frequency"
                      }
                      name={
                        hasWindSpeed
                          ? "Kecepatan Angin (m/s)"
                          : "Frekuensi Pulsa (Hz)"
                      }
                      stroke="#10b981"
                      strokeWidth={2.2}
                      dot={chartData.length <= 30}
                      connectNulls={false}
                      isAnimationActive={true}
                      animationDuration={650}
                      animationEasing="ease-out"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="m-chart-empty">
                {EMPTY_MESSAGES.sensorUnavailable}
              </div>
            )}
          </div>

          {/* Chart 3: Wind Direction (Circular scatter plot) */}
          <div className="m-chart-card">
            <div className="m-chart-head">
              <h3>Arah Angin (0°–360°)</h3>
              <span>
                {windDirMeanInfo
                  ? `Rata-rata melingkar: ${windDirMeanInfo.normalizedDegrees.toFixed(0)}° (${windDirMeanInfo.code})`
                  : "Wind Vane"}
              </span>
            </div>
            {windDirPoints.length > 0 ? (
              <div className="m-chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--m-chart-grid)"
                    />
                    <XAxis
                      type="number"
                      dataKey="idx"
                      domain={[0, Math.max(1, chartData.length - 1)]}
                      tickFormatter={(v) => chartData[Number(v)]?.label || ""}
                      tick={{ fill: "var(--m-text-muted)", fontSize: 11 }}
                    />
                    <YAxis
                      type="number"
                      dataKey="deg"
                      domain={[0, 360]}
                      ticks={[0, 90, 180, 270, 360]}
                      tickFormatter={(v) =>
                        v === 0 || v === 360
                          ? "0° N"
                          : v === 90
                          ? "90° E"
                          : v === 180
                          ? "180° S"
                          : "270° W"
                      }
                      tick={{ fill: "var(--m-text-muted)", fontSize: 11 }}
                      width={52}
                    />
                    <Tooltip
                      cursor={{ strokeDasharray: "3 3" }}
                      formatter={(value: unknown) => {
                        const deg = Number(value);
                        const c = degreesToCompass16(deg);
                        return [
                          c
                            ? `${c.normalizedDegrees.toFixed(0)}° (${c.code} · ${c.labelId})`
                            : `${deg}°`,
                          "Arah Angin",
                        ];
                      }}
                      labelFormatter={(idx) =>
                        chartData[Number(idx)]?.fullTime || ""
                      }
                    />
                    <Scatter
                      name="Arah Angin (°)"
                      data={windDirPoints}
                      fill="#0f766e"
                    />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="m-chart-empty">
                {EMPTY_MESSAGES.sensorUnavailable}
              </div>
            )}
          </div>

          {/* Chart 4: UV Index (only when calibrated) or Raw ADC/Voltage */}
          <div className="m-chart-card">
            <div className="m-chart-head">
              <h3>
                {hasCalibratedUv
                  ? "Indeks UV Terkalibrasi"
                  : "Pembacaan Teknis UV (Belum Terkalibrasi)"}
              </h3>
              <span>GUVA-S12SD</span>
            </div>
            {hasCalibratedUv ? (
              <div className="m-chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--m-chart-grid)"
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: "var(--m-text-muted)", fontSize: 11 }}
                      minTickGap={24}
                    />
                    <YAxis
                      tick={{ fill: "var(--m-text-muted)", fontSize: 11 }}
                      width={38}
                    />
                    <Tooltip
                      labelFormatter={(_, payload) =>
                        payload?.[0]?.payload?.fullTime || ""
                      }
                    />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="uv_index"
                      name="Indeks UV"
                      stroke="#9333ea"
                      strokeWidth={2.2}
                      dot={chartData.length <= 30}
                      connectNulls={false}
                      isAnimationActive={true}
                      animationDuration={650}
                      animationEasing="ease-out"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : hasRawUv ? (
              <div className="m-chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--m-chart-grid)"
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: "var(--m-text-muted)", fontSize: 11 }}
                      minTickGap={24}
                    />
                    <YAxis
                      tick={{ fill: "var(--m-text-muted)", fontSize: 11 }}
                      width={46}
                    />
                    <Tooltip
                      labelFormatter={(_, payload) =>
                        payload?.[0]?.payload?.fullTime || ""
                      }
                    />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="uv_voltage"
                      name="Tegangan UV (V)"
                      stroke="#9333ea"
                      strokeWidth={2.2}
                      dot={chartData.length <= 30}
                      connectNulls={false}
                      isAnimationActive={true}
                      animationDuration={650}
                      animationEasing="ease-out"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="m-chart-empty">
                {EMPTY_MESSAGES.uvUncalibrated}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
