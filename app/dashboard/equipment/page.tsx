"use client";

import { useState } from "react";
import {
  Activity,
  BatteryCharging,
  Compass,
  Cpu,
  Info,
  RadioTower,
  RefreshCw,
  Satellite,
  Thermometer,
  Wind,
} from "lucide-react";
import DashboardShell from "@/components/DashboardShell";
import DeviceStatus from "@/components/DeviceStatus";
import SerialMonitor from "@/components/SerialMonitor";
import { useTelemetry } from "@/lib/telemetry/useTelemetry";

const SENSORS = [
  {
    name: "SHT31",
    title: "Suhu Udara & Kelembapan Relatif",
    icon: Thermometer,
    color: "#c2410c",
    desc: "Sensor digital presisi untuk pengukuran suhu udara (°C) dan kelembapan relatif (%RH). Antarmuka I²C menggunakan jalur SDA dan SCL. Verifikasi tegangan modul dan resistor pull-up sesuai breakout aktual.",
    range: "Suhu & RH mengikuti datasheet Sensirion SHT31",
    output: "I²C · SDA / SCL",
  },
  {
    name: "Wind Vane",
    title: "Arah Angin (16-Point Compass)",
    icon: Compass,
    color: "#0f766e",
    desc: "Sensor arah angin mekanis. Keluaran analog/resistor ladder bergantung pada model fisik dan dibaca melalui ADC ESP32. Kalibrasi orientasi panah ke Utara sejati (0°) dan tabel tegangan model aktual.",
    range: "0°–360° (dikonversi ke 16 arah mata angin)",
    output: "Analog ADC · model-specific",
  },
  {
    name: "Cup Anemometer",
    title: "Kecepatan Angin",
    icon: Wind,
    color: "#146c43",
    desc: "Mengukur kecepatan angin melalui putaran cup dengan keluaran pulsa / reed switch. Firmware menghitung jumlah pulsa dan frekuensi untuk dikonversi ke m/s menggunakan faktor kalibrasi datasheet atau pengujian lapangan.",
    range: "m/s · bergantung faktor kalibrasi model",
    output: "Pulse / Reed Switch / Interrupt",
  },
  {
    name: "GUVA-S12SD",
    title: "Intensitas Radiasi Ultraviolet (UV)",
    icon: Activity,
    color: "#7e22ce",
    desc: "Sensor radiasi UV berbasis photodiode (240–370 nm). Pastikan apakah menggunakan modul breakout dengan penguat op-amp atau photodiode bare. Konversi tegangan ke UV Index memerlukan kurva kalibrasi terverifikasi.",
    range: "Raw ADC, tegangan (V), dan UV Index terkalibrasi",
    output: "Analog ADC · 0–3.3V (ESP32)",
  },
  {
    name: "u-blox NEO-M8N / NEO-M10",
    title: "Posisi & Waktu GPS/GNSS",
    icon: Satellite,
    color: "#1d4ed8",
    desc: "Modul GNSS untuk memperoleh koordinat lintang (latitude), bujur (longitude), status fix, dan jumlah satelit. Berkomunikasi dengan ESP32 melalui antarmuka UART (TX/RX).",
    range: "Akurasi bergantung antena dan visibilitas langit",
    output: "UART · TX / RX (NMEA)",
  },
];

export default function EquipmentPage() {
  const [selected, setSelected] = useState(0);
  const { loading, refreshing, error, lastFetchAt, deviceStatus, refresh } =
    useTelemetry({
      range: "24h",
      limit: 20,
      autoRefresh: true,
      redirectOnUnauth: true,
    });

  const activeSensor = SENSORS[selected];
  const ActiveIcon = activeSensor.icon;

  return (
    <DashboardShell
      title="Perangkat & Hardware"
      subtitle="Status aktual ESP32, ketersediaan sensor, spesifikasi komponen, dan Web Serial Debug."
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
          <span>{loading || refreshing ? "Memuat…" : "Segarkan"}</span>
        </button>
      }
    >
      <DeviceStatus
        status={deviceStatus}
        loading={loading}
        error={error}
        lastFetchAt={lastFetchAt}
      />

      <section className="equipment-spec-grid">
        <article>
          <Cpu />
          <span>Mikrokontroler Utama</span>
          <b>ESP32 Dev Module</b>
          <small>Akuisisi multi-sensor, pemrosesan, dan transmisi Wi-Fi</small>
        </article>
        <article>
          <RadioTower />
          <span>Konektivitas</span>
          <b>Wi-Fi 2.4 GHz → HTTPS REST API</b>
          <small>Mengirim JSON telemetry ke Next.js API & Supabase</small>
        </article>
        <article>
          <BatteryCharging />
          <span>Sistem Daya</span>
          <b>Baterai Isi Ulang + Regulator</b>
          <small>
            {deviceStatus.batteryAvailable &&
            deviceStatus.batteryVoltage !== null
              ? `Tegangan terukur: ${deviceStatus.batteryVoltage.toFixed(2)} V`
              : "Monitoring baterai belum tersedia pada firmware"}
          </small>
        </article>
      </section>

      <section className="m-panel sensor-detail-panel">
        <div className="m-panel-head">
          <div>
            <h2>Spesifikasi Sensor METEORA</h2>
            <p>
              Pilih modul sensor untuk melihat fungsi, rentang pengukuran, dan
              antarmuka hardware.
            </p>
          </div>
          <Info size={18} />
        </div>

        <div className="sensor-selector">
          {SENSORS.map((item, i) => {
            const SensorIcon = item.icon;
            return (
              <button
                type="button"
                key={item.name}
                onClick={() => setSelected(i)}
                className={`sensor-select-card ${selected === i ? "active" : ""}`}
                style={{ "--sensor-color": item.color } as React.CSSProperties}
              >
                <SensorIcon size={20} />
                <b>{item.name}</b>
                <small>{item.title}</small>
              </button>
            );
          })}
        </div>

        <div
          className="sensor-description"
          style={
            { "--sensor-color": activeSensor.color } as React.CSSProperties
          }
        >
          <div className="sensor-description-icon">
            <ActiveIcon size={24} />
          </div>
          <div>
            <span>DETAIL SENSOR · {activeSensor.name}</span>
            <h3>{activeSensor.title}</h3>
            <p>{activeSensor.desc}</p>
            <div className="sensor-specs">
              <div>
                <small>Rentang & Catatan</small>
                <b>{activeSensor.range}</b>
              </div>
              <div>
                <small>Antarmuka</small>
                <b>{activeSensor.output}</b>
              </div>
            </div>
          </div>
        </div>
      </section>

      <SerialMonitor />
    </DashboardShell>
  );
}
