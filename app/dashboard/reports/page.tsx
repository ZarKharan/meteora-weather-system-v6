"use client";

import { useMemo, useState } from "react";
import {
  CalendarDays,
  FileSpreadsheet,
  FileText,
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

function safeFileStamp(val: string): string {
  return (val || "report").replace(/[:T]/g, "-").replace(/[^a-zA-Z0-9_-]/g, "");
}

function escapeCsvCell(v: string | number | null | undefined): string {
  const s = v === null || v === undefined ? "" : String(v);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export default function ReportsPage() {
  const initial = useMemo(() => defaultRangeHours(24), []);
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const [activePreset, setActivePreset] = useState<string>("24 Jam");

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

  function applyQuickHours(label: string, hours: number) {
    const next = defaultRangeHours(hours);
    setActivePreset(label);
    setStart(next.start);
    setEnd(next.end);
  }

  const stats = useMemo(() => {
    const temps = rows
      .map((r) => r.temperature)
      .filter((v): v is number => isFiniteNumber(v));
    const hums = rows
      .map((r) => r.humidity)
      .filter((v): v is number => isFiniteNumber(v));
    const winds = rows
      .map((r) => r.wind_speed)
      .filter((v): v is number => isFiniteNumber(v));
    const uvs = rows
      .filter((r) => isFiniteNumber(r.uv_index) && r.uv_calibrated !== false)
      .map((r) => r.uv_index as number);
    const bats = rows
      .map((r) => r.battery_voltage)
      .filter((v): v is number => isFiniteNumber(v));

    const meanWindDirDeg = circularMeanDegrees(rows.map((r) => r.wind_direction));
    const meanWindDir = degreesToCompass16(meanWindDirDeg);

    return {
      count: rows.length,
      avgTemp: safeMean(temps),
      minTemp: temps.length ? Math.min(...temps) : null,
      maxTemp: temps.length ? Math.max(...temps) : null,
      avgHum: safeMean(hums),
      minHum: hums.length ? Math.min(...hums) : null,
      maxHum: hums.length ? Math.max(...hums) : null,
      avgWind: safeMean(winds),
      maxWind: winds.length ? Math.max(...winds) : null,
      meanWindDir,
      avgUv: safeMean(uvs),
      maxUv: uvs.length ? Math.max(...uvs) : null,
      avgBat: safeMean(bats),
    };
  }, [rows]);

  function formatExcelTimestamp(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function buildCleanCsv(): string {
    const header = [
      "No",
      "Timestamp",
      "Device ID",
      "Temperature (C)",
      "Humidity (%RH)",
      "Wind Speed (m/s)",
      "Wind Direction (deg)",
      "Compass",
      "UV Index",
      "Battery (V)",
      "GPS Latitude",
      "GPS Longitude",
    ];
    // "sep=," on line 1 (without BOM) instructs Microsoft Excel on ALL locales (including Indonesia ;)
    // to automatically split columns by comma and hide the directive row.
    const lines = ["sep=,", header.join(",")];
    rows.forEach((r, idx) => {
      const dir = degreesToCompass16(r.wind_direction);
      const hasGps =
        isFiniteNumber(r.latitude) &&
        isFiniteNumber(r.longitude) &&
        r.gps_fix !== false;
      lines.push(
        [
          idx + 1,
          formatExcelTimestamp(r.created_at),
          r.device_id,
          isFiniteNumber(r.temperature) ? r.temperature.toFixed(2) : "-",
          isFiniteNumber(r.humidity) ? r.humidity.toFixed(1) : "-",
          isFiniteNumber(r.wind_speed) ? r.wind_speed.toFixed(2) : "-",
          isFiniteNumber(r.wind_direction) ? r.wind_direction.toFixed(0) : "-",
          dir ? dir.code : "-",
          isFiniteNumber(r.uv_index) && r.uv_calibrated !== false
            ? r.uv_index.toFixed(2)
            : "-",
          isFiniteNumber(r.battery_voltage) ? r.battery_voltage.toFixed(2) : "-",
          hasGps ? (r.latitude as number).toFixed(6) : "-",
          hasGps ? (r.longitude as number).toFixed(6) : "-",
        ]
          .map(escapeCsvCell)
          .join(",")
      );
    });
    return lines.join("\r\n");
  }

  function buildReportText(): string {
    const padR = (s: string, n: number) =>
      s.length >= n ? s.slice(0, n) : s + " ".repeat(n - s.length);
    const dirText = stats.meanWindDir
      ? `${stats.meanWindDir.normalizedDegrees.toFixed(0)} deg (${stats.meanWindDir.code} - ${stats.meanWindDir.labelId})`
      : "N/A";
    const tempRange =
      stats.minTemp !== null && stats.maxTemp !== null
        ? ` (Min ${stats.minTemp.toFixed(1)} C / Max ${stats.maxTemp.toFixed(1)} C)`
        : "";
    const humRange =
      stats.minHum !== null && stats.maxHum !== null
        ? ` (Min ${stats.minHum.toFixed(1)}% / Max ${stats.maxHum.toFixed(1)}%)`
        : "";
    const windRange =
      stats.maxWind !== null ? ` (Peak ${stats.maxWind.toFixed(2)} m/s)` : "";
    const uvRange =
      stats.maxUv !== null ? ` (Peak ${stats.maxUv.toFixed(1)})` : "";

    const lines: string[] = [
      "====================================================================================",
      "                     METEORA AIoT WEATHER STATION — TELEMETRY REPORT                ",
      "====================================================================================",
      `  Device ID   : ${deviceStatus.deviceId}`,
      `  Period      : ${formatRangeLabel(start)}  ->  ${formatRangeLabel(end)}`,
      `  Generated   : ${new Date().toLocaleString("id-ID")}`,
      `  Data Source : Supabase (public.meteora_telemetry) · ${stats.count} records`,
      "------------------------------------------------------------------------------------",
      "  EXECUTIVE SUMMARY",
      "------------------------------------------------------------------------------------",
      `  Air Temperature  : ${stats.avgTemp !== null ? `${stats.avgTemp.toFixed(2)} C` : "N/A"}${tempRange}`,
      `  Rel. Humidity    : ${stats.avgHum !== null ? `${stats.avgHum.toFixed(1)} %RH` : "N/A"}${humRange}`,
      `  Wind Speed       : ${stats.avgWind !== null ? `${stats.avgWind.toFixed(2)} m/s` : "N/A"}${windRange}`,
      `  Wind Direction   : ${dirText}`,
      `  UV Index         : ${stats.avgUv !== null ? stats.avgUv.toFixed(2) : "N/A"}${uvRange}`,
      `  Avg Battery      : ${stats.avgBat !== null ? `${stats.avgBat.toFixed(2)} V` : "N/A"}`,
      "====================================================================================",
      "  MEASUREMENT LOG (NEWEST FIRST)",
      "------------------------------------------------------------------------------------",
      `  ${padR("Timestamp", 22)} | ${padR("Temp", 8)} | ${padR("RH", 7)} | ${padR("Wind", 9)} | ${padR("Dir", 10)} | ${padR("UV", 5)} | GPS`,
      "  -----------------------+----------+---------+-----------+------------+-------+------------------",
    ];

    const recent = [...rows].reverse().slice(0, 500);
    recent.forEach((r) => {
      const dir = degreesToCompass16(r.wind_direction);
      const tStr = isFiniteNumber(r.temperature) ? `${r.temperature.toFixed(1)} C` : "—";
      const hStr = isFiniteNumber(r.humidity) ? `${r.humidity.toFixed(1)}%` : "—";
      const wStr = isFiniteNumber(r.wind_speed) ? `${r.wind_speed.toFixed(2)} m/s` : "—";
      const dStr = dir ? `${dir.normalizedDegrees.toFixed(0)}d ${dir.code}` : "—";
      const uStr =
        isFiniteNumber(r.uv_index) && r.uv_calibrated !== false
          ? r.uv_index.toFixed(1)
          : "—";
      const gStr =
        isFiniteNumber(r.latitude) &&
        isFiniteNumber(r.longitude) &&
        r.gps_fix !== false
          ? `${r.latitude.toFixed(4)}, ${r.longitude.toFixed(4)}`
          : "—";
      lines.push(
        `  ${padR(formatTimestamp(r.created_at), 22)} | ${padR(tStr, 8)} | ${padR(hStr, 7)} | ${padR(wStr, 9)} | ${padR(dStr, 10)} | ${padR(uStr, 5)} | ${gStr}`
      );
    });

    lines.push(
      "====================================================================================",
      "  METEORA Portable AIoT Weather Station · Verified Telemetry Export",
      "===================================================================================="
    );
    return lines.join("\r\n");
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

  function exportPdfReport() {
    if (rows.length === 0) return;

    // Build inline SVG sparkline for Temperature & Humidity
    const sampleStep = Math.max(1, Math.floor(rows.length / 80));
    const sampled = rows.filter((_, i) => i % sampleStep === 0);
    const chartW = 700;
    const chartH = 140;
    const padX = 36;
    const padY = 16;

    const tempPts = sampled
      .map((r, i) => ({ x: i, v: r.temperature }))
      .filter((p): p is { x: number; v: number } => isFiniteNumber(p.v));
    const humPts = sampled
      .map((r, i) => ({ x: i, v: r.humidity }))
      .filter((p): p is { x: number; v: number } => isFiniteNumber(p.v));

    const tMin = tempPts.length ? Math.floor(Math.min(...tempPts.map((p) => p.v)) - 1) : 20;
    const tMax = tempPts.length ? Math.ceil(Math.max(...tempPts.map((p) => p.v)) + 1) : 35;
    const tSpan = Math.max(1, tMax - tMin);
    const denomX = Math.max(1, sampled.length - 1);

    const tempPath = tempPts
      .map((p, idx) => {
        const px = padX + (p.x / denomX) * (chartW - padX * 2);
        const py = padY + (1 - (p.v - tMin) / tSpan) * (chartH - padY * 2);
        return `${idx === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`;
      })
      .join(" ");

    const humPath = humPts
      .map((p, idx) => {
        const px = padX + (p.x / denomX) * (chartW - padX * 2);
        const py = padY + (1 - p.v / 100) * (chartH - padY * 2);
        return `${idx === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`;
      })
      .join(" ");

    const tableRowsHtml = [...rows]
      .reverse()
      .slice(0, 150)
      .map((r, idx) => {
        const dir = degreesToCompass16(r.wind_direction);
        return `<tr>
          <td>${idx + 1}</td>
          <td>${formatTimestamp(r.created_at)}</td>
          <td>${isFiniteNumber(r.temperature) ? r.temperature.toFixed(1) : "—"}</td>
          <td>${isFiniteNumber(r.humidity) ? r.humidity.toFixed(1) : "—"}</td>
          <td>${isFiniteNumber(r.wind_speed) ? r.wind_speed.toFixed(2) : "—"}</td>
          <td>${dir ? `${dir.normalizedDegrees.toFixed(0)}° ${dir.code}` : "—"}</td>
          <td>${
            isFiniteNumber(r.uv_index) && r.uv_calibrated !== false
              ? r.uv_index.toFixed(1)
              : "—"
          }</td>
          <td>${
            isFiniteNumber(r.latitude) && isFiniteNumber(r.longitude) && r.gps_fix !== false
              ? `${r.latitude.toFixed(4)}, ${r.longitude.toFixed(4)}`
              : "—"
          }</td>
        </tr>`;
      })
      .join("");

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>METEORA Weather Report · ${deviceStatus.deviceId}</title>
<style>
  @page { size: A4 portrait; margin: 12mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, sans-serif;
    color: #0f172a; background: #ffffff; font-size: 11px; line-height: 1.45;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .hero {
    background: linear-gradient(135deg, #071527 0%, #0d2744 100%);
    color: #f8fafc; border-radius: 12px; padding: 18px 22px;
    display: flex; justify-content: space-between; align-items: center;
    margin-bottom: 14px;
  }
  .hero-left h1 { font-size: 18px; letter-spacing: 0.06em; font-weight: 800; }
  .hero-left p { font-size: 11px; color: #bae6fd; margin-top: 3px; }
  .hero-meta { text-align: right; font-size: 10px; color: #cbd5e1; }
  .hero-meta strong { color: #38bdf8; font-size: 12px; display: block; margin-bottom: 2px; }
  .kpi-grid {
    display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px;
    margin-bottom: 14px;
  }
  .kpi {
    border: 1px solid #e2e8f0; border-top: 3px solid #0284c7;
    border-radius: 8px; padding: 10px 12px; background: #f8fafc;
  }
  .kpi.emerald { border-top-color: #059669; }
  .kpi.amber { border-top-color: #d97706; }
  .kpi-label { font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.06em; color: #64748b; font-weight: 700; }
  .kpi-val { font-size: 19px; font-weight: 800; color: #0f172a; margin-top: 3px; }
  .kpi-val span { font-size: 11px; font-weight: 600; color: #475569; margin-left: 3px; }
  .kpi-sub { font-size: 9.5px; color: #64748b; margin-top: 2px; }
  .chart-box {
    border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px;
    margin-bottom: 14px; background: #ffffff;
  }
  .chart-head {
    display: flex; justify-content: space-between; align-items: center;
    margin-bottom: 8px;
  }
  .chart-head h2 { font-size: 12px; font-weight: 700; color: #0f172a; }
  .legend { display: flex; gap: 14px; font-size: 10px; color: #475569; }
  .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 4px; vertical-align: middle; }
  .section-title { font-size: 12px; font-weight: 700; color: #0f172a; margin: 10px 0 6px; }
  table { width: 100%; border-collapse: collapse; font-size: 10px; }
  thead { display: table-header-group; }
  th {
    background: #0b1e36; color: #f8fafc; text-align: left;
    padding: 6px 8px; font-weight: 600; letter-spacing: 0.03em;
  }
  td { padding: 5px 8px; border-bottom: 1px solid #e2e8f0; color: #1e293b; }
  tbody tr:nth-child(even) { background: #f8fafc; }
  .footer {
    margin-top: 14px; padding-top: 8px; border-top: 1px solid #cbd5e1;
    display: flex; justify-content: space-between; font-size: 9.5px; color: #64748b;
  }
</style>
</head>
<body>
  <div class="hero">
    <div class="hero-left">
      <h1>METEORA · TELEMETRY REPORT</h1>
      <p>Portable AIoT Weather Station · Verified Supabase Measurement Summary</p>
    </div>
    <div class="hero-meta">
      <strong>${deviceStatus.deviceId}</strong>
      Period: ${formatRangeLabel(start)} – ${formatRangeLabel(end)}<br />
      Generated: ${new Date().toLocaleString("id-ID")} · ${stats.count} records
    </div>
  </div>

  <div class="kpi-grid">
    <div class="kpi">
      <div class="kpi-label">Avg Air Temperature</div>
      <div class="kpi-val">${stats.avgTemp !== null ? stats.avgTemp.toFixed(1) : "—"}<span>°C</span></div>
      <div class="kpi-sub">${stats.minTemp !== null && stats.maxTemp !== null ? `Min ${stats.minTemp.toFixed(1)}°C · Max ${stats.maxTemp.toFixed(1)}°C` : "No range data"}</div>
    </div>
    <div class="kpi emerald">
      <div class="kpi-label">Avg Relative Humidity</div>
      <div class="kpi-val">${stats.avgHum !== null ? stats.avgHum.toFixed(1) : "—"}<span>%RH</span></div>
      <div class="kpi-sub">${stats.minHum !== null && stats.maxHum !== null ? `Min ${stats.minHum.toFixed(1)}% · Max ${stats.maxHum.toFixed(1)}%` : "No range data"}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Avg Wind Speed</div>
      <div class="kpi-val">${stats.avgWind !== null ? stats.avgWind.toFixed(2) : "—"}<span>m/s</span></div>
      <div class="kpi-sub">${stats.maxWind !== null ? `Peak gust ${stats.maxWind.toFixed(2)} m/s` : "No wind data"}</div>
    </div>
    <div class="kpi emerald">
      <div class="kpi-label">Wind Direction (Mean)</div>
      <div class="kpi-val">${stats.meanWindDir ? stats.meanWindDir.code : "—"}<span>${stats.meanWindDir ? `${stats.meanWindDir.normalizedDegrees.toFixed(0)}°` : ""}</span></div>
      <div class="kpi-sub">${stats.meanWindDir ? stats.meanWindDir.labelEn : "No direction data"}</div>
    </div>
    <div class="kpi amber">
      <div class="kpi-label">Calibrated UV Index</div>
      <div class="kpi-val">${stats.avgUv !== null ? stats.avgUv.toFixed(1) : "—"}<span>UVI</span></div>
      <div class="kpi-sub">${stats.maxUv !== null ? `Peak ${stats.maxUv.toFixed(1)} UVI` : "Uncalibrated / dark"}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Total Records</div>
      <div class="kpi-val">${stats.count}<span>pts</span></div>
      <div class="kpi-sub">${stats.avgBat !== null ? `Avg power ${stats.avgBat.toFixed(2)} V` : "Supabase telemetry"}</div>
    </div>
  </div>

  <div class="chart-box">
    <div class="chart-head">
      <h2>Temperature &amp; Humidity Trend</h2>
      <div class="legend">
        <span><i class="dot" style="background:#0284c7"></i>Temp (${tMin}°–${tMax}°C)</span>
        <span><i class="dot" style="background:#059669"></i>Humidity (0–100%)</span>
      </div>
    </div>
    <svg viewBox="0 0 ${chartW} ${chartH}" width="100%" height="128">
      <line x1="${padX}" y1="${padY}" x2="${chartW - padX}" y2="${padY}" stroke="#e2e8f0" stroke-dasharray="3 3" />
      <line x1="${padX}" y1="${chartH / 2}" x2="${chartW - padX}" y2="${chartH / 2}" stroke="#e2e8f0" stroke-dasharray="3 3" />
      <line x1="${padX}" y1="${chartH - padY}" x2="${chartW - padX}" y2="${chartH - padY}" stroke="#cbd5e1" />
      ${humPath ? `<path d="${humPath}" fill="none" stroke="#059669" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="0.85" />` : ""}
      ${tempPath ? `<path d="${tempPath}" fill="none" stroke="#0284c7" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />` : ""}
      <text x="4" y="${padY + 4}" font-size="9" fill="#64748b">${tMax}°</text>
      <text x="4" y="${chartH - padY + 3}" font-size="9" fill="#64748b">${tMin}°</text>
    </svg>
  </div>

  <div class="section-title">Measurement Log (Latest ${Math.min(150, rows.length)} of ${rows.length} Records)</div>
  <table>
    <thead>
      <tr>
        <th>#</th><th>Timestamp</th><th>Temp (°C)</th><th>RH (%)</th><th>Wind (m/s)</th><th>Direction</th><th>UV</th><th>GPS</th>
      </tr>
    </thead>
    <tbody>${tableRowsHtml}</tbody>
  </table>

  <div class="footer">
    <span>METEORA Portable AIoT Weather Station · Source: public.meteora_telemetry</span>
    <span>Device: ${deviceStatus.deviceId}</span>
  </div>
</body>
</html>`;

    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      document.body.removeChild(iframe);
      window.print();
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();
    iframe.contentWindow.focus();
    window.setTimeout(() => {
      iframe.contentWindow?.print();
      window.setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }, 220);
  }

  function downloadPngCard() {
    if (rows.length === 0) return;
    const W = 1800;
    const H = 1140;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // 1. Deep Slate-Navy Background with subtle Sky-Cyan ambient glow
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, "#06101e");
    bgGrad.addColorStop(0.55, "#0b1a2e");
    bgGrad.addColorStop(1, "#061120");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(1420, 140, 40, 1420, 140, 620);
    glow.addColorStop(0, "rgba(56, 189, 248, 0.16)");
    glow.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Outer subtle card frame
    roundRectPath(ctx, 36, 36, W - 72, H - 72, 28);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.22)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // 2. Top Brand Header
    const headGrad = ctx.createLinearGradient(72, 72, W - 72, 72);
    headGrad.addColorStop(0, "rgba(15, 37, 66, 0.92)");
    headGrad.addColorStop(1, "rgba(9, 25, 46, 0.85)");
    roundRectPath(ctx, 72, 72, W - 144, 142, 20);
    ctx.fillStyle = headGrad;
    ctx.fill();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Mini Brand Icon Badge
    roundRectPath(ctx, 102, 102, 82, 82, 20);
    const iconGrad = ctx.createLinearGradient(102, 102, 184, 184);
    iconGrad.addColorStop(0, "#0ea5e9");
    iconGrad.addColorStop(1, "#0284c7");
    ctx.fillStyle = iconGrad;
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 42px 'Segoe UI', Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("M", 143, 158);
    ctx.textAlign = "left";

    ctx.fillStyle = "#f8fafc";
    ctx.font = "800 42px 'Segoe UI', Arial, sans-serif";
    ctx.fillText("METEORA · TELEMETRY REPORT", 208, 136);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "500 22px 'Segoe UI', Arial, sans-serif";
    ctx.fillText(
      `Period: ${formatRangeLabel(start)}  →  ${formatRangeLabel(end)}`,
      208,
      174
    );

    // Right status pill
    roundRectPath(ctx, W - 380, 108, 276, 70, 16);
    ctx.fillStyle = "rgba(56, 189, 248, 0.12)";
    ctx.fill();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#38bdf8";
    ctx.font = "700 24px 'Segoe UI', Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(deviceStatus.deviceId, W - 242, 140);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "500 17px 'Segoe UI', Arial, sans-serif";
    ctx.fillText(`${stats.count} Verified Records`, W - 242, 166);
    ctx.textAlign = "left";

    // 3. 6 KPI Cards (2 rows × 3 cols)
    const cards = [
      {
        label: "AVG TEMPERATURE",
        value: stats.avgTemp !== null ? stats.avgTemp.toFixed(1) : "—",
        unit: "°C",
        sub:
          stats.minTemp !== null && stats.maxTemp !== null
            ? `Min ${stats.minTemp.toFixed(1)}°C  ·  Max ${stats.maxTemp.toFixed(1)}°C`
            : "SHT31 Precision Sensor",
        accent: "#38bdf8",
      },
      {
        label: "AVG HUMIDITY",
        value: stats.avgHum !== null ? stats.avgHum.toFixed(1) : "—",
        unit: "%RH",
        sub:
          stats.minHum !== null && stats.maxHum !== null
            ? `Min ${stats.minHum.toFixed(1)}%  ·  Max ${stats.maxHum.toFixed(1)}%`
            : "Relative Humidity",
        accent: "#10b981",
      },
      {
        label: "AVG WIND SPEED",
        value: stats.avgWind !== null ? stats.avgWind.toFixed(2) : "—",
        unit: "m/s",
        sub:
          stats.maxWind !== null
            ? `Peak Gust ${stats.maxWind.toFixed(2)} m/s`
            : "Cup Anemometer",
        accent: "#38bdf8",
      },
      {
        label: "WIND DIRECTION (MEAN)",
        value: stats.meanWindDir ? stats.meanWindDir.code : "—",
        unit: stats.meanWindDir
          ? `${stats.meanWindDir.normalizedDegrees.toFixed(0)}°`
          : "",
        sub: stats.meanWindDir ? stats.meanWindDir.labelEn : "Circular Mean",
        accent: "#22c55e",
      },
      {
        label: "CALIBRATED UV INDEX",
        value: stats.avgUv !== null ? stats.avgUv.toFixed(1) : "—",
        unit: "UVI",
        sub:
          stats.maxUv !== null
            ? `Peak ${stats.maxUv.toFixed(1)} UVI · GUVA-S12SD`
            : "GUVA-S12SD Radiometer",
        accent: "#f59e0b",
      },
      {
        label: "POWER / SAMPLES",
        value: stats.avgBat !== null ? stats.avgBat.toFixed(2) : String(stats.count),
        unit: stats.avgBat !== null ? "V" : "pts",
        sub: `Total ${stats.count} samples · Supabase Live`,
        accent: "#818cf8",
      },
    ];

    const colGap = 26;
    const rowGap = 24;
    const cardW = (W - 144 - colGap * 2) / 3;
    const cardH = 178;
    const gridTop = 246;

    cards.forEach((c, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const cx = 72 + col * (cardW + colGap);
      const cy = gridTop + row * (cardH + rowGap);

      roundRectPath(ctx, cx, cy, cardW, cardH, 18);
      ctx.fillStyle = "rgba(13, 30, 52, 0.86)";
      ctx.fill();
      ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Top accent strip
      roundRectPath(ctx, cx + 22, cy + 16, 46, 5, 3);
      ctx.fillStyle = c.accent;
      ctx.fill();

      ctx.fillStyle = "#94a3b8";
      ctx.font = "700 17px 'Segoe UI', Arial, sans-serif";
      ctx.fillText(c.label, cx + 22, cy + 52);

      ctx.fillStyle = "#f8fafc";
      ctx.font = "800 54px 'Segoe UI', Arial, sans-serif";
      ctx.fillText(c.value, cx + 22, cy + 114);
      const valW = ctx.measureText(c.value).width;

      if (c.unit) {
        ctx.fillStyle = c.accent;
        ctx.font = "700 24px 'Segoe UI', Arial, sans-serif";
        ctx.fillText(c.unit, cx + 32 + valW, cy + 112);
      }

      ctx.fillStyle = "#64748b";
      ctx.font = "500 17px 'Segoe UI', Arial, sans-serif";
      ctx.fillText(c.sub, cx + 22, cy + 152);
    });

    // 4. Dual-Line Trend Chart Panel (Temp & Humidity)
    const chartBoxX = 72;
    const chartBoxY = 656;
    const chartBoxW = W - 144;
    const chartBoxH = 344;

    roundRectPath(ctx, chartBoxX, chartBoxY, chartBoxW, chartBoxH, 20);
    ctx.fillStyle = "rgba(10, 24, 44, 0.9)";
    ctx.fill();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.2)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#f8fafc";
    ctx.font = "700 22px 'Segoe UI', Arial, sans-serif";
    ctx.fillText("TEMPERATURE & HUMIDITY TREND", chartBoxX + 28, chartBoxY + 42);

    // Legend
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(W - 440, chartBoxY + 34, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 17px 'Segoe UI', Arial, sans-serif";
    ctx.fillText("Temperature (°C)", W - 424, chartBoxY + 40);

    ctx.fillStyle = "#10b981";
    ctx.beginPath();
    ctx.arc(W - 245, chartBoxY + 34, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText("Humidity (%RH)", W - 229, chartBoxY + 40);

    const plotX = chartBoxX + 76;
    const plotY = chartBoxY + 72;
    const plotW = chartBoxW - 116;
    const plotH = chartBoxH - 122;

    // Gridlines
    for (let g = 0; g <= 4; g++) {
      const gy = plotY + (plotH * g) / 4;
      ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(plotX, gy);
      ctx.lineTo(plotX + plotW, gy);
      ctx.stroke();
    }

    const step = Math.max(1, Math.floor(rows.length / 100));
    const sampled = rows.filter((_, i) => i % step === 0);
    const tVals = sampled.map((r) => r.temperature).filter(isFiniteNumber);
    const tMin = tVals.length ? Math.floor(Math.min(...tVals) - 1) : 20;
    const tMax = tVals.length ? Math.ceil(Math.max(...tVals) + 1) : 36;
    const tSpan = Math.max(1, tMax - tMin);
    const xDenom = Math.max(1, sampled.length - 1);

    // Y-axis labels
    ctx.fillStyle = "#64748b";
    ctx.font = "600 15px 'Segoe UI', Arial, sans-serif";
    ctx.fillText(`${tMax}°C`, chartBoxX + 20, plotY + 6);
    ctx.fillText(`${((tMax + tMin) / 2).toFixed(0)}°C`, chartBoxX + 20, plotY + plotH / 2 + 5);
    ctx.fillText(`${tMin}°C`, chartBoxX + 20, plotY + plotH + 4);

    // Draw Humidity Line (Emerald)
    ctx.beginPath();
    let startedH = false;
    sampled.forEach((r, idx) => {
      if (!isFiniteNumber(r.humidity)) return;
      const px = plotX + (idx / xDenom) * plotW;
      const py = plotY + (1 - r.humidity / 100) * plotH;
      if (!startedH) {
        ctx.moveTo(px, py);
        startedH = true;
      } else {
        ctx.lineTo(px, py);
      }
    });
    ctx.strokeStyle = "#10b981";
    ctx.lineWidth = 3;
    ctx.lineJoin = "round";
    ctx.stroke();

    // Draw Temperature Line + Soft Area Fill (Sky-Cyan)
    ctx.beginPath();
    let startedT = false;
    let firstTx = plotX;
    let lastTx = plotX;
    sampled.forEach((r, idx) => {
      if (!isFiniteNumber(r.temperature)) return;
      const px = plotX + (idx / xDenom) * plotW;
      const py = plotY + (1 - (r.temperature - tMin) / tSpan) * plotH;
      if (!startedT) {
        ctx.moveTo(px, py);
        firstTx = px;
        startedT = true;
      } else {
        ctx.lineTo(px, py);
      }
      lastTx = px;
    });
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 3.5;
    ctx.lineJoin = "round";
    ctx.stroke();

    if (startedT) {
      ctx.lineTo(lastTx, plotY + plotH);
      ctx.lineTo(firstTx, plotY + plotH);
      ctx.closePath();
      const areaGrad = ctx.createLinearGradient(0, plotY, 0, plotY + plotH);
      areaGrad.addColorStop(0, "rgba(56, 189, 248, 0.22)");
      areaGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctx.fillStyle = areaGrad;
      ctx.fill();
    }

    // X-axis start / end labels
    ctx.fillStyle = "#64748b";
    ctx.font = "500 15px 'Segoe UI', Arial, sans-serif";
    ctx.fillText(formatTimestamp(rows[0].created_at), plotX, plotY + plotH + 28);
    ctx.textAlign = "right";
    ctx.fillText(
      formatTimestamp(rows[rows.length - 1].created_at),
      plotX + plotW,
      plotY + plotH + 28
    );
    ctx.textAlign = "left";

    // 5. Footer
    ctx.fillStyle = "#64748b";
    ctx.font = "500 18px 'Segoe UI', Arial, sans-serif";
    ctx.fillText(
      "METEORA Portable AIoT Weather Station  ·  Verified Supabase Telemetry",
      72,
      H - 66
    );
    ctx.textAlign = "right";
    ctx.fillText(
      `Generated ${new Date().toLocaleString("id-ID")}`,
      W - 72,
      H - 66
    );
    ctx.textAlign = "left";

    const a = document.createElement("a");
    a.download = `meteora-report-${deviceStatus.deviceId.toLowerCase()}-${safeFileStamp(start)}.png`;
    a.href = canvas.toDataURL("image/png");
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
              PDF, atau PNG.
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
              className={`m-btn ${
                activePreset === preset.label ? "m-btn-primary" : "m-btn-secondary"
              }`}
              onClick={() => applyQuickHours(preset.label, preset.hours)}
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
              onChange={(e) => {
                setActivePreset("");
                setStart(e.target.value);
              }}
            />
          </label>
          <label>
            Waktu akhir (Tanggal &amp; Jam)
            <input
              type="datetime-local"
              value={end}
              onChange={(e) => {
                setActivePreset("");
                setEnd(e.target.value);
              }}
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
                buildCleanCsv(),
                `meteora-${deviceStatus.deviceId.toLowerCase()}-${safeFileStamp(start)}-to-${safeFileStamp(end)}.csv`,
                "text/csv;charset=utf-8"
              )
            }
          >
            <FileSpreadsheet size={15} /> Export CSV
          </button>
          <button
            type="button"
            className="m-btn m-btn-secondary"
            disabled={rows.length === 0}
            onClick={() =>
              downloadFile(
                buildReportText(),
                `meteora-report-${deviceStatus.deviceId.toLowerCase()}-${safeFileStamp(start)}.txt`,
                "text/plain;charset=utf-8"
              )
            }
          >
            <FileText size={15} /> Export TXT
          </button>
          <button
            type="button"
            className="m-btn m-btn-secondary"
            disabled={rows.length === 0}
            onClick={exportPdfReport}
          >
            <Printer size={15} /> Export PDF
          </button>
          <button
            type="button"
            className="m-btn m-btn-secondary"
            disabled={rows.length === 0}
            onClick={downloadPngCard}
          >
            <ImageIcon size={15} /> Export PNG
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
              Periode {formatRangeLabel(start)} s.d. {formatRangeLabel(end)} ·
              Sumber: Supabase (<code>public.meteora_telemetry</code>)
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
                {stats.minTemp !== null && stats.maxTemp !== null && (
                  <span className="m-metric-sub">
                    Min {stats.minTemp.toFixed(1)}° · Max {stats.maxTemp.toFixed(1)}°
                  </span>
                )}
              </article>
              <article className="m-metric-card">
                <span className="m-metric-label">Rata-rata Kelembapan</span>
                <div className="m-metric-val">
                  <strong>
                    {stats.avgHum !== null ? stats.avgHum.toFixed(1) : "—"}
                  </strong>
                  {stats.avgHum !== null && <small>%RH</small>}
                </div>
                {stats.minHum !== null && stats.maxHum !== null && (
                  <span className="m-metric-sub">
                    Min {stats.minHum.toFixed(1)}% · Max {stats.maxHum.toFixed(1)}%
                  </span>
                )}
              </article>
              <article className="m-metric-card">
                <span className="m-metric-label">Rata-rata Angin</span>
                <div className="m-metric-val">
                  <strong>
                    {stats.avgWind !== null ? stats.avgWind.toFixed(2) : "—"}
                  </strong>
                  {stats.avgWind !== null && <small>m/s</small>}
                </div>
                {stats.maxWind !== null && (
                  <span className="m-metric-sub">
                    Peak {stats.maxWind.toFixed(2)} m/s
                  </span>
                )}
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
                {stats.maxUv !== null && (
                  <span className="m-metric-sub">
                    Peak {stats.maxUv.toFixed(1)} UVI
                  </span>
                )}
              </article>
              <article className="m-metric-card">
                <span className="m-metric-label">Total Rekaman</span>
                <div className="m-metric-val">
                  <strong>{stats.count}</strong>
                </div>
                {stats.avgBat !== null && (
                  <span className="m-metric-sub">
                    Rata-rata daya {stats.avgBat.toFixed(2)} V
                  </span>
                )}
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
    </DashboardShell>
  );
}
