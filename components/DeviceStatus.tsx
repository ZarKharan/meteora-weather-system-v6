"use client";

import {
  Battery,
  CheckCircle2,
  Clock,
  Cpu,
  Radio,
  Wifi,
  WifiOff,
  XCircle,
} from "lucide-react";
import { BatteryTileContent } from "@/components/BatteryIndicator";
import {
  DEVICE_ONLINE_TIMEOUT_SEC,
  EMPTY_MESSAGES,
} from "@/lib/telemetry/constants";
import type { DeviceStatusInfo } from "@/lib/telemetry/types";
import { formatRelativeAge, formatTimestamp } from "@/lib/telemetry/utils";

interface DeviceStatusProps {
  status: DeviceStatusInfo;
  loading?: boolean;
  error?: string | null;
  lastFetchAt?: string | null;
}

export default function DeviceStatus({
  status,
  loading = false,
  error = null,
  lastFetchAt = null,
}: DeviceStatusProps) {
  const sensorItems = [
    { key: "SHT31", label: "Suhu & RH", ok: status.sensors.sht31 },
    { key: "Anemometer", label: "Kecepatan Angin", ok: status.sensors.anemometer },
    { key: "Wind Vane", label: "Arah Angin", ok: status.sensors.windVane },
    { key: "GUVA-S12SD", label: "Radiasi UV", ok: status.sensors.uv },
    { key: "GPS NEO", label: "Koordinat GNSS", ok: status.sensors.gps },
  ];

  const deviceBadgeClass = !status.hasAnyTelemetry
    ? "neutral"
    : status.online
    ? "online"
    : "offline";

  const deviceStateLabel = !status.hasAnyTelemetry
    ? "Belum Ada Telemetry"
    : status.online
    ? "Online"
    : "Offline";

  return (
    <section className="m-panel m-device-status" id="status-perangkat">
      <div className="m-panel-head">
        <div>
          <h2>Status Perangkat · {status.deviceId}</h2>
          <p>Koneksi & kesehatan sensor real-time</p>
        </div>
        <span className={`m-badge ${deviceBadgeClass}`}>
          <i className="m-badge-dot" />
          {loading ? "Memeriksa…" : deviceStateLabel}
        </span>
      </div>

      {error && (
        <div className="m-alert m-alert-error" role="alert">
          {error}
        </div>
      )}

      {!error && !loading && !status.hasAnyTelemetry && (
        <div className="m-alert m-alert-info">
          {EMPTY_MESSAGES.noTelemetry} Hubungkan ESP32 ke endpoint{" "}
          <code>/api/device/telemetry</code> untuk mulai menerima data sensor.
        </div>
      )}

      {!error && !loading && status.hasAnyTelemetry && !status.online && (
        <div className="m-alert m-alert-warn">
          {EMPTY_MESSAGES.deviceOffline} Tidak ada heartbeat atau telemetry baru
          dalam {DEVICE_ONLINE_TIMEOUT_SEC} detik terakhir. Nilai pembacaan live
          dikembalikan ke <strong>0</strong>; riwayat data terakhir lengkap
          dengan waktu tampil pada masing-masing kartu sensor.
        </div>
      )}

      <div className="m-status-grid">
        <article className="m-status-tile">
          <div className="m-status-tile-top">
            <span>Controller</span>
            <Cpu size={16} />
          </div>
          <strong className={status.online ? "text-ok" : "text-muted"}>
            {status.online ? "Online" : "Offline"}
          </strong>
          <small>{formatRelativeAge(status.heartbeatAgeSec)}</small>
        </article>

        <article className="m-status-tile">
          <div className="m-status-tile-top">
            <span>Wi-Fi</span>
            {status.wifiConnected ? <Wifi size={16} /> : <WifiOff size={16} />}
          </div>
          <strong className={status.wifiConnected ? "text-ok" : "text-muted"}>
            {status.wifiConnected ? "Terhubung" : "Terputus"}
          </strong>
          <small>
            {status.online
              ? status.wifiConnected
                ? status.wifiSsid
                  ? `${status.wifiSsid}${
                      status.wifiRssi !== null ? ` · ${status.wifiRssi} dBm` : ""
                    }`
                  : "Wi-Fi aktif"
                : "Wi-Fi terputus"
              : "Offline"}
          </small>
        </article>

        <article className="m-status-tile">
          <div className="m-status-tile-top">
            <span>Telemetry</span>
            <Radio size={16} />
          </div>
          <strong className={status.receivingData ? "text-ok" : "text-muted"}>
            {status.receivingData ? "Aktif" : "Menunggu"}
          </strong>
          <small>
            {status.lastDataAt
              ? formatTimestamp(status.lastDataAt, false)
              : "Belum ada data"}
          </small>
        </article>

        <article className="m-status-tile m-status-tile-battery">
          <div className="m-status-tile-top">
            <span>Baterai</span>
            <Battery size={16} />
          </div>
          <BatteryTileContent
            online={status.online}
            batteryAvailable={status.batteryAvailable}
            voltage={status.batteryVoltage}
            lastTimestamp={status.lastEventAt}
          />
        </article>
      </div>

      <div className="m-sensor-health-bar">
        <span className="m-sensor-health-label">
          {status.online ? "Sensor:" : "Sensor (Offline):"}
        </span>
        <div className="m-sensor-pills">
          {sensorItems.map((item) => {
            const activeNow = status.online && item.ok;
            return (
              <span
                key={item.key}
                className={`m-sensor-pill ${activeNow ? "ok" : "missing"}`}
                title={
                  !status.online
                    ? `${item.label} — perangkat sedang offline`
                    : item.label
                }
              >
                {activeNow ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                {item.key}
              </span>
            );
          })}
        </div>
        <span className="m-fetch-meta">
          <Clock size={12} /> Sinkronisasi:{" "}
          {lastFetchAt ? formatTimestamp(lastFetchAt) : "—"}
        </span>
      </div>
    </section>
  );
}
