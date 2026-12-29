"use client";

import { RefreshCw } from "lucide-react";
import DashboardShell from "@/components/DashboardShell";
import Meteora3DLiveTwin from "@/components/Meteora3DLiveTwin";
import { useTelemetry } from "@/lib/telemetry/useTelemetry";

export default function LiveTwin3DPage() {
  const {
    loading,
    refreshing,
    latestData,
    deviceStatus,
    gpsPosition,
    realtimeConnected,
    refresh,
  } = useTelemetry({
    range: "24h",
    limit: 60,
    autoRefresh: true,
    redirectOnUnauth: true,
  });

  return (
    <DashboardShell
      title="3D Live Twin"
      subtitle="Visualisasi 3D interaktif METEORA dengan animasi & pembacaan nilai sensor real-time."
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
      <Meteora3DLiveTwin
        deviceStatus={deviceStatus}
        latestData={latestData}
        gpsPosition={gpsPosition}
        realtimeConnected={realtimeConnected}
      />
    </DashboardShell>
  );
}
