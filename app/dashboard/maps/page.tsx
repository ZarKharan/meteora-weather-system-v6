"use client";

import dynamic from "next/dynamic";
import { MapPinned, Satellite } from "lucide-react";
import DashboardShell from "@/components/DashboardShell";
import { useTelemetry } from "@/lib/telemetry/useTelemetry";

const WeatherMap = dynamic(() => import("@/components/WeatherMap"), {
  ssr: false,
  loading: () => <div className="map-loading">Memuat peta GPS perangkat…</div>,
});

const ManualMap = dynamic(() => import("@/components/ManualMap"), {
  ssr: false,
  loading: () => <div className="map-loading">Memuat peta lapangan…</div>,
});

export default function MapsPage() {
  const { latestData, deviceStatus, gpsPosition } =
    useTelemetry({
      range: "24h",
      limit: 50,
      autoRefresh: true,
      redirectOnUnauth: true,
    });

  return (
    <DashboardShell
      title="Pemetaan Geospasial & Lapangan"
      subtitle="Koordinat GPS aktual perangkat METEORA (terpisah dari penandaan titik manual)."
      deviceStatus={deviceStatus}
    >
      {/* Section 1: Real Device GPS Telemetry */}
      <section className="m-panel">
        <div className="m-panel-head">
          <div>
            <h2>Lokasi GPS Perangkat ({deviceStatus.deviceId})</h2>
            <p>
              Sumber: Modul u-blox NEO-M8N / NEO-M10 melalui telemetry Supabase.
            </p>
          </div>
          <Satellite size={18} />
        </div>
        <WeatherMap
          deviceId={deviceStatus.deviceId}
          gpsPosition={gpsPosition}
          latestData={latestData}
          online={deviceStatus.online}
        />
      </section>

      {/* Section 2: Separate Manual Field Pin Placement */}
      <section className="m-panel">
        <div className="m-panel-head">
          <div>
            <h2>Penandaan Titik Pengamatan Manual</h2>
            <p>
              Fitur terpisah untuk menandai titik survei lapangan secara manual
              di browser (bukan koordinat GPS perangkat).
            </p>
          </div>
          <MapPinned size={18} />
        </div>
        <ManualMap />
      </section>
    </DashboardShell>
  );
}
