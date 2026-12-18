"use client";

import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import DashboardShell from "@/components/DashboardShell";
import HistoricalCharts from "@/components/HistoricalCharts";
import type { TimeRangeKey } from "@/lib/telemetry/types";
import { useTelemetry } from "@/lib/telemetry/useTelemetry";
import { rowsToCsv } from "@/lib/telemetry/utils";

export default function ChartsPage() {
  const [range, setRange] = useState<TimeRangeKey>("24h");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const fromIso = useMemo(() => {
    if (range !== "custom" || !customFrom) return undefined;
    const d = new Date(customFrom);
    return Number.isFinite(d.getTime()) ? d.toISOString() : undefined;
  }, [range, customFrom]);

  const toIso = useMemo(() => {
    if (range !== "custom" || !customTo) return undefined;
    const d = new Date(customTo);
    return Number.isFinite(d.getTime()) ? d.toISOString() : undefined;
  }, [range, customTo]);

  const { settings, rows, deviceStatus } = useTelemetry({
    range,
    fromIso,
    toIso,
    limit: 400,
    autoRefresh: true,
    redirectOnUnauth: true,
  });

  function handleExportCsv() {
    if (rows.length === 0) return;
    const csv = rowsToCsv(rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `meteora-charts-${deviceStatus.deviceId.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <DashboardShell
      title="Grafik & Tren"
      subtitle={`Visualisasi historis sensor · ${deviceStatus.deviceId}`}
      deviceStatus={deviceStatus}
      actions={
        <button
          type="button"
          className="m-btn m-btn-primary"
          onClick={handleExportCsv}
          disabled={rows.length === 0}
        >
          <Download size={14} />
          <span>Ekspor CSV</span>
        </button>
      }
    >
      <HistoricalCharts
        rows={rows}
        range={range}
        onRangeChange={setRange}
        customFrom={customFrom}
        customTo={customTo}
        onCustomFromChange={setCustomFrom}
        onCustomToChange={setCustomTo}
        uvCalibratedGlobal={settings.uvCalibrated}
        onExportCsv={handleExportCsv}
      />
    </DashboardShell>
  );
}
