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
      subtitle="Visualisasi 3D interaktif penuh — buka box ESP32 & arahkan ke sensor untuk nilai real-time."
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
      <div className="twin-fullscreen-wrap">
        <Meteora3DLiveTwin
          deviceStatus={deviceStatus}
          latestData={latestData}
          gpsPosition={gpsPosition}
          realtimeConnected={realtimeConnected}
        />
      </div>
    </DashboardShell>
  );
}
