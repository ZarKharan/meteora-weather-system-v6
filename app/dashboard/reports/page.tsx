"use client";

import { useMemo, useState } from "react";
import {
  CalendarDays,
  Download,
  Image as ImageIcon,
  Printer,
  RefreshCw,
} from "lucide-react";
import DashboardShell from "@/components/DashboardShell";
import { EMPTY_MESSAGES } from "@/lib/telemetry/constants";
import { useTelemetry } from "@/lib/telemetry/useTelemetry";
import {
  circularMeanDegrees,
  degreesToCompass16,
  formatTimestamp,
  isFiniteNumber,
  rowsToCsv,
  safeMean,
} from "@/lib/telemetry/utils";

function toLocalDateTimeInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function defaultRangeHours(hoursBack: number) {
  const end = new Date();
  const start = new Date(end.getTime() - hoursBack * 3_600_000);
  return {
    start: toLocalDateTimeInput(start),
    end: toLocalDateTimeInput(end),
  };
}

function formatRangeLabel(val: string): string {
  if (!val) return "—";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return val;
  return d.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ReportsPage() {
  const initial = useMemo(() => defaultRangeHours(24), []);
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);

  const fromIso = useMemo(() => {
    if (!start) return undefined;
    const d = new Date(start);
    return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
  }, [start]);

  const toIso = useMemo(() => {
    if (!end) return undefined;
    const d = new Date(end);
    return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
  }, [end]);

  const {
    loading,
    refreshing,
    error,
    rows: rawRows,
    deviceStatus,
    refresh,
  } = useTelemetry({
    range: "custom",
    fromIso,
    toIso,
    limit: 2000,
    autoRefresh: false,
    redirectOnUnauth: true,
  });

  // Strict client-side guard so rows always match the exact selected date-time window
  const rows = useMemo(() => {
    const fromMs = fromIso ? new Date(fromIso).getTime() : null;
    const toMs = toIso ? new Date(toIso).getTime() : null;
    return rawRows.filter((r) => {
      const ts = new Date(r.created_at).getTime();
      if (!Number.isFinite(ts)) return false;
      if (fromMs !== null && ts < fromMs) return false;
      if (toMs !== null && ts > toMs) return false;
      return true;
    });
  }, [rawRows, fromIso, toIso]);

  function applyQuickHours(hours: number) {
    const next = defaultRangeHours(hours);
    setStart(next.start);
    setEnd(next.end);
  }

  const stats = useMemo(() => {
    const avgTemp = safeMean(rows.map((r) => r.temperature));
    const avgHum = safeMean(rows.map((r) => r.humidity));
    const avgWind = safeMean(rows.map((r) => r.wind_speed));
    const meanWindDirDeg = circularMeanDegrees(
      rows.map((r) => r.wind_direction)
    );
    const meanWindDir = degreesToCompass16(meanWindDirDeg);

    const calibratedUvValues = rows
      .filter((r) => isFiniteNumber(r.uv_index) && r.uv_calibrated !== false)
      .map((r) => r.uv_index);
    const avgUv = safeMean(calibratedUvValues);

    return {
      count: rows.length,
      avgTemp,
      avgHum,
      avgWind,
      meanWindDir,
      avgUv,
    };
  }, [rows]);

  function buildReportText(): string {
    const dirText = stats.meanWindDir
      ? `${stats.meanWindDir.normalizedDegrees.toFixed(0)}° (${stats.meanWindDir.code} · ${stats.meanWindDir.labelId})`
      : "Tidak tersedia";

    return [
      "LAPORAN PENGUKURAN METEORA AIoT WEATHER STATION",
      `Perangkat: ${deviceStatus.deviceId}`,
      `Dibuat: ${new Date().toLocaleString("id-ID")}`,
      `Periode: ${start || "—"} s.d. ${end || "—"}`,
      "Sumber Data: Supabase (public.meteora_telemetry)",
      "",
      "RINGKASAN STATISTIK AKTUAL",
      `Jumlah rekaman: ${stats.count}`,
      `Rata-rata suhu: ${stats.avgTemp !== null ? `${stats.avgTemp.toFixed(2)} °C` : "Tidak tersedia"}`,
      `Rata-rata kelembapan: ${stats.avgHum !== null ? `${stats.avgHum.toFixed(2)} %RH` : "Tidak tersedia"}`,
      `Rata-rata kecepatan angin: ${stats.avgWind !== null ? `${stats.avgWind.toFixed(2)} m/s` : "Tidak tersedia"}`,
      `Rata-rata melingkar arah angin: ${dirText}`,
      `Rata-rata UV Index (terkalibrasi): ${stats.avgUv !== null ? stats.avgUv.toFixed(2) : EMPTY_MESSAGES.uvUncalibrated}`,
      "",
      rowsToCsv(rows),
    ].join("\n");
  }

  function downloadFile(content: string, filename: string, mime: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadImage(format: "png" | "jpeg") {
    if (rows.length === 0) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1400;
    canvas.height = 880;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#f8faf9";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "#0f3d2e";
    ctx.fillRect(0, 0, canvas.width, 140);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 40px Arial, sans-serif";
    ctx.fillText(`METEORA · Laporan Telemetry (${deviceStatus.deviceId})`, 55, 68);
    ctx.font = "22px Arial, sans-serif";
    ctx.fillText(`Periode: ${start || "—"} s.d. ${end || "—"} · Sumber: Supabase`, 55, 108);

    ctx.fillStyle = "#162d3c";
    ctx.font = "bold 26px Arial, sans-serif";
    ctx.fillText("Ringkasan Parameter Aktual", 55, 210);

    const lines = [
      `Jumlah rekaman           : ${stats.count}`,
      `Rata-rata suhu           : ${stats.avgTemp !== null ? `${stats.avgTemp.toFixed(2)} °C` : "Tidak tersedia"}`,
      `Rata-rata kelembapan     : ${stats.avgHum !== null ? `${stats.avgHum.toFixed(2)} %RH` : "Tidak tersedia"}`,
      `Rata-rata angin          : ${stats.avgWind !== null ? `${stats.avgWind.toFixed(2)} m/s` : "Tidak tersedia"}`,
      `Arah angin (circular)    : ${stats.meanWindDir ? `${stats.meanWindDir.normalizedDegrees.toFixed(0)}° ${stats.meanWindDir.code} (${stats.meanWindDir.labelId})` : "Tidak tersedia"}`,
      `Rata-rata UV terkalibrasi: ${stats.avgUv !== null ? stats.avgUv.toFixed(2) : EMPTY_MESSAGES.uvUncalibrated}`,
    ];

    ctx.font = "23px Consolas, monospace";
    lines.forEach((line, idx) => {
      ctx.fillText(line, 65, 275 + idx * 54);
    });

    ctx.fillStyle = "#4b6370";
    ctx.font = "18px Arial, sans-serif";
    ctx.fillText(
      `Dibuat: ${new Date().toLocaleString("id-ID")} · METEORA Portable AIoT Weather Station`,
      55,
      820
    );

    const a = document.createElement("a");
    a.download = `laporan-meteora-${deviceStatus.deviceId.toLowerCase()}-${start || "report"}.${format === "jpeg" ? "jpg" : "png"}`;
    a.href = canvas.toDataURL(`image/${format}`, 0.92);
    a.click();
  }

  return (
    <DashboardShell
      title="Laporan Pengukuran"
      subtitle="Ringkasan dan ekspor laporan berdasarkan rekaman telemetry aktual dari Supabase."
      deviceStatus={deviceStatus}
      actions={
        <button
          type="button"
          className="m-btn m-btn-secondary"
          onClick={() => void refresh()}
          disabled={loading || refreshing}
        >
          <RefreshCw
            size={14}
            className={loading || refreshing ? "spin" : ""}
          />
          <span>{loading || refreshing ? "Memuat…" : "Muat Ulang"}</span>
        </button>
      }
    >
      <section className="m-panel report-controls">
        <div className="m-panel-head">
          <div>
            <h2>Filter Rentang Laporan</h2>
            <p>
              Pilih periode data aktual untuk disusun menjadi laporan CSV, TXT,
              gambar, atau cetak PDF.
            </p>
          </div>
          <CalendarDays size={18} />
        </div>

        <div className="m-quick-days">
          {[
            { label: "1 Jam", hours: 1 },
            { label: "6 Jam", hours: 6 },
            { label: "24 Jam", hours: 24 },
            { label: "7 Hari", hours: 24 * 7 },
            { label: "30 Hari", hours: 24 * 30 },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              className="m-btn m-btn-secondary"
              onClick={() => applyQuickHours(preset.hours)}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="report-filter-grid">
          <label>
            Waktu mulai (Tanggal &amp; Jam)
            <input
              type="datetime-local"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </label>
          <label>
            Waktu akhir (Tanggal &amp; Jam)
            <input
              type="datetime-local"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </label>
        </div>

        <div className="m-export-bar">
          <button
            type="button"
            className="m-btn m-btn-primary"
            disabled={rows.length === 0}
            onClick={() =>
              downloadFile(
                rowsToCsv(rows),
                `meteora-${deviceStatus.deviceId.toLowerCase()}-${start}-to-${end}.csv`,
                "text/csv;charset=utf-8"
              )
            }
          >
            <Download size={15} /> Unduh CSV
          </button>
          <button
            type="button"
            className="m-btn m-btn-secondary"
            disabled={rows.length === 0}
            onClick={() =>
              downloadFile(
                buildReportText(),
                `laporan-meteora-${deviceStatus.deviceId.toLowerCase()}-${start}.txt`,
                "text/plain;charset=utf-8"
              )
            }
          >
            <Download size={15} /> Unduh TXT
          </button>
          <button
            type="button"
            className="m-btn m-btn-secondary"
            disabled={rows.length === 0}
            onClick={() => window.print()}
          >
            <Printer size={15} /> Cetak / PDF
          </button>
          <button
            type="button"
            className="m-btn m-btn-secondary"
            disabled={rows.length === 0}
            onClick={() => downloadImage("png")}
          >
            <ImageIcon size={15} /> Unduh PNG
          </button>
          <button
            type="button"
            className="m-btn m-btn-secondary"
            disabled={rows.length === 0}
            onClick={() => downloadImage("jpeg")}
          >
            <ImageIcon size={15} /> Unduh JPG
          </button>
        </div>
      </section>

      {error && (
        <div className="m-alert m-alert-error" role="alert">
          {error}
        </div>
      )}

      <section id="report-print" className="m-panel report-preview">
        <div className="m-panel-head">
          <div>
            <h2>Ringkasan Laporan · {deviceStatus.deviceId}</h2>
            <p>
              Periode {formatRangeLabel(start)} s.d. {formatRangeLabel(end)} · Sumber: Supabase (
              <code>public.meteora_telemetry</code>)
            </p>
          </div>
          <span className="m-badge neutral">{stats.count} rekaman</span>
        </div>

        {loading ? (
          <div className="m-empty-box">
            <strong>Memuat rekaman telemetry…</strong>
          </div>
        ) : rows.length === 0 ? (
          <div className="m-empty-box">
            <strong>{EMPTY_MESSAGES.noTelemetry}</strong>
            <p>
              Tidak ada data sensor aktual pada rentang tanggal yang dipilih.
              Laporan tidak menyertakan nilai buatan.
            </p>
          </div>
        ) : (
          <>
            <div className="m-metrics-grid">
              <article className="m-metric-card">
                <span className="m-metric-label">Rata-rata Suhu</span>
                <div className="m-metric-val">
                  <strong>
                    {stats.avgTemp !== null ? stats.avgTemp.toFixed(1) : "—"}
                  </strong>
                  {stats.avgTemp !== null && <small>°C</small>}
                </div>
              </article>
              <article className="m-metric-card">
                <span className="m-metric-label">Rata-rata Kelembapan</span>
                <div className="m-metric-val">
                  <strong>
                    {stats.avgHum !== null ? stats.avgHum.toFixed(1) : "—"}
                  </strong>
                  {stats.avgHum !== null && <small>%RH</small>}
                </div>
              </article>
              <article className="m-metric-card">
                <span className="m-metric-label">Rata-rata Angin</span>
                <div className="m-metric-val">
                  <strong>
                    {stats.avgWind !== null ? stats.avgWind.toFixed(2) : "—"}
                  </strong>
                  {stats.avgWind !== null && <small>m/s</small>}
                </div>
              </article>
              <article className="m-metric-card">
                <span className="m-metric-label">
                  Arah Angin (Circular Mean)
                </span>
                <div className="m-metric-val">
                  <strong>
                    {stats.meanWindDir ? stats.meanWindDir.code : "—"}
                  </strong>
                  {stats.meanWindDir && (
                    <small>
                      {stats.meanWindDir.normalizedDegrees.toFixed(0)}°
                    </small>
                  )}
                </div>
              </article>
              <article className="m-metric-card">
                <span className="m-metric-label">UV Index Terkalibrasi</span>
                <div className="m-metric-val">
                  <strong>
                    {stats.avgUv !== null ? stats.avgUv.toFixed(1) : "—"}
                  </strong>
                </div>
              </article>
              <article className="m-metric-card">
                <span className="m-metric-label">Total Rekaman</span>
                <div className="m-metric-val">
                  <strong>{stats.count}</strong>
                </div>
              </article>
            </div>

            <div className="history-table-wrap" style={{ marginTop: 18 }}>
              <table>
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>Suhu (°C)</th>
                    <th>RH (%)</th>
                    <th>Angin (m/s)</th>
                    <th>Arah Angin</th>
                    <th>UV Index</th>
                    <th>GPS</th>
                  </tr>
                </thead>
                <tbody>
                  {[...rows]
                    .reverse()
                    .slice(0, 100)
                    .map((r) => {
                      const dir = degreesToCompass16(r.wind_direction);
                      return (
                        <tr key={r.id}>
                          <td>{formatTimestamp(r.created_at)}</td>
                          <td>
                            {isFiniteNumber(r.temperature)
                              ? r.temperature.toFixed(1)
                              : "—"}
                          </td>
                          <td>
                            {isFiniteNumber(r.humidity)
                              ? r.humidity.toFixed(1)
                              : "—"}
                          </td>
                          <td>
                            {isFiniteNumber(r.wind_speed)
                              ? r.wind_speed.toFixed(2)
                              : "—"}
                          </td>
                          <td>
                            {dir
                              ? `${dir.normalizedDegrees.toFixed(0)}° ${dir.code}`
                              : "—"}
                          </td>
                          <td>
                            {isFiniteNumber(r.uv_index) &&
                            r.uv_calibrated !== false
                              ? r.uv_index.toFixed(1)
                              : isFiniteNumber(r.uv_voltage)
                              ? `${r.uv_voltage.toFixed(3)} V`
                              : "—"}
                          </td>
                          <td>
                            {isFiniteNumber(r.latitude) &&
                            isFiniteNumber(r.longitude) &&
                            r.gps_fix !== false
                              ? `${r.latitude.toFixed(4)}, ${r.longitude.toFixed(4)}`
                              : "—"}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #report-print,
          #report-print * {
            visibility: visible !important;
          }
          #report-print {
            position: absolute;
            inset: 0;
            width: 100%;
            box-shadow: none !important;
            border: 0 !important;
          }
          .report-controls {
            display: none !important;
          }
        }
      `}</style>
    </DashboardShell>
  );
}
