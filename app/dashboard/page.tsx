"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSun,
  Download,
  Droplets,
  Gauge,
  MapPin,
  Moon,
  Sun,
  Wind,
} from "lucide-react";
import DashboardShell from "@/components/DashboardShell";
import DeviceStatus from "@/components/DeviceStatus";
import SensorInstrumentDeck from "@/components/SensorInstrumentDeck";
import WeatherForecast from "@/components/WeatherForecast";
import WindCompass from "@/components/WindCompass";
import HistoricalCharts from "@/components/HistoricalCharts";
import BMKGReference from "@/components/BMKGReference";
import { EMPTY_MESSAGES } from "@/lib/telemetry/constants";
import type { TimeRangeKey } from "@/lib/telemetry/types";
import { useTelemetry } from "@/lib/telemetry/useTelemetry";
import {
  circularMeanDegrees,
  classifyWeatherRuleBased,
  degreesToCompass16,
  findLastValidReading,
  formatTimestamp,
  getUvCategory,
  isFiniteNumber,
  rowsToCsv,
} from "@/lib/telemetry/utils";

const WeatherMap = dynamic(() => import("@/components/WeatherMap"), {
  ssr: false,
  loading: () => <div className="map-loading">Memuat peta GPS…</div>,
});

function ConditionWeatherBadge({ label }: { label: string }) {
  const l = label.toLowerCase();
  const wibHour = (new Date().getUTCHours() + 7) % 24;
  const isNight = wibHour < 6 || wibHour >= 18;

  if (l.includes("kencang") || l.includes("badai") || l.includes("petir")) {
    return (
      <span className="m-cond-icon tone-storm" aria-hidden="true">
        <CloudLightning size={34} />
      </span>
    );
  }
  if (l.includes("hujan") || l.includes("lembap") || l.includes("tebal")) {
    return (
      <span className="m-cond-icon tone-rain" aria-hidden="true">
        <CloudRain size={34} />
      </span>
    );
  }
  if (l.includes("mendung") || l.includes("redup")) {
    return (
      <span className="m-cond-icon tone-cloud" aria-hidden="true">
        {isNight ? <CloudMoon size={34} /> : <Cloud size={34} />}
      </span>
    );
  }
  if (l.includes("cerah") && !l.includes("berawan")) {
    return (
      <span className="m-cond-icon tone-sun" aria-hidden="true">
        {isNight ? <Moon size={34} /> : <Sun size={34} />}
      </span>
    );
  }
  if (l.includes("panas")) {
    return (
      <span className="m-cond-icon tone-sun" aria-hidden="true">
        <Sun size={34} />
      </span>
    );
  }
  return (
    <span className="m-cond-icon tone-partly" aria-hidden="true">
      {isNight ? <CloudMoon size={34} /> : <CloudSun size={34} />}
    </span>
  );
}

export default function DashboardPage() {
  const [range, setRange] = useState<TimeRangeKey>("24h");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [historyView, setHistoryView] = useState<"cards" | "table">("cards");
  const historyStripRef = useRef<HTMLDivElement | null>(null);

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

  const {
    settings,
    loading,
    error,
    lastFetchAt,
    latestData,
    rows,
    deviceStatus,
    gpsPosition,
    realtimeConnected,
  } = useTelemetry({
    range,
    fromIso,
    toIso,
    limit: 400,
    autoRefresh: true,
    redirectOnUnauth: true,
  });

  const isOnline = deviceStatus.online;

  // Most recent real readings per sensor (with exact timestamp) for honest offline history
  const lastTemp = useMemo(
    () =>
      findLastValidReading(latestData, rows, (r) =>
        isFiniteNumber(r.temperature) ? r.temperature : null
      ),
    [latestData, rows]
  );

  const lastHumidity = useMemo(
    () =>
      findLastValidReading(latestData, rows, (r) =>
        isFiniteNumber(r.humidity) ? r.humidity : null
      ),
    [latestData, rows]
  );

  const lastWind = useMemo(
    () =>
      findLastValidReading(latestData, rows, (r) => {
        if (isFiniteNumber(r.wind_speed)) {
          return {
            calibrated: true,
            speed: r.wind_speed,
            freq: isFiniteNumber(r.anemometer_frequency)
              ? r.anemometer_frequency
              : null,
            pulses: isFiniteNumber(r.anemometer_pulses)
              ? r.anemometer_pulses
              : null,
          };
        }
        if (
          isFiniteNumber(r.anemometer_frequency) ||
          isFiniteNumber(r.anemometer_pulses)
        ) {
          return {
            calibrated: false,
            speed: null,
            freq: isFiniteNumber(r.anemometer_frequency)
              ? r.anemometer_frequency
              : null,
            pulses: isFiniteNumber(r.anemometer_pulses)
              ? r.anemometer_pulses
              : null,
          };
        }
        return null;
      }),
    [latestData, rows]
  );

  const lastWindDir = useMemo(
    () =>
      findLastValidReading(latestData, rows, (r) =>
        isFiniteNumber(r.wind_direction) ? r.wind_direction : null
      ),
    [latestData, rows]
  );

  const lastWindVaneRaw = useMemo(
    () =>
      findLastValidReading(latestData, rows, (r) =>
        isFiniteNumber(r.wind_vane_raw) ? r.wind_vane_raw : null
      ),
    [latestData, rows]
  );

  const lastUv = useMemo(
    () =>
      findLastValidReading(latestData, rows, (r) => {
        const cal = r.uv_calibrated !== false && isFiniteNumber(r.uv_index);
        const cat = getUvCategory(r.uv_index, cal);
        if (cat) {
          return {
            category: cat,
            raw: isFiniteNumber(r.uv_raw) ? r.uv_raw : null,
            voltage: isFiniteNumber(r.uv_voltage) ? r.uv_voltage : null,
          };
        }
        if (isFiniteNumber(r.uv_voltage) || isFiniteNumber(r.uv_raw)) {
          return {
            category: null,
            raw: isFiniteNumber(r.uv_raw) ? r.uv_raw : null,
            voltage: isFiniteNumber(r.uv_voltage) ? r.uv_voltage : null,
          };
        }
        return null;
      }),
    [latestData, rows, settings.uvCalibrated]
  );

  const windInfo = useMemo(
    () => degreesToCompass16(latestData?.wind_direction),
    [latestData]
  );

  const lastWindDirInfo = useMemo(
    () => degreesToCompass16(lastWindDir?.value),
    [lastWindDir]
  );

  const windCircularMean = useMemo(
    () => circularMeanDegrees(rows.map((r) => r.wind_direction)),
    [rows]
  );

  const uvEffectiveCalibrated = useMemo(() => {
    if (!latestData) return false;
    if (latestData.uv_calibrated === false) return false;
    return isFiniteNumber(latestData.uv_index) || settings.uvCalibrated;
  }, [latestData, settings.uvCalibrated]);

  const uvCategory = useMemo(
    () =>
      getUvCategory(
        latestData?.uv_index,
        uvEffectiveCalibrated ? true : false
      ),
    [latestData, uvEffectiveCalibrated]
  );

  const classification = useMemo(
    () => classifyWeatherRuleBased(latestData),
    [latestData]
  );

  const lastWindSummaryText = useMemo(() => {
    if (!lastWind) return null;
    if (lastWind.value.calibrated && lastWind.value.speed !== null) {
      return `${lastWind.value.speed.toFixed(2)} m/s`;
    }
    if (lastWind.value.freq !== null) {
      return lastWind.value.pulses !== null
        ? `${lastWind.value.freq.toFixed(2)} Hz (${lastWind.value.pulses} pulsa)`
        : `${lastWind.value.freq.toFixed(2)} Hz`;
    }
    if (lastWind.value.pulses !== null) {
      return `${lastWind.value.pulses} pulsa`;
    }
    return null;
  }, [lastWind]);

  const lastUvSummaryText = useMemo(() => {
    if (!lastUv) return null;
    if (lastUv.value.category) {
      return `UVI ${lastUv.value.category.index.toFixed(1)} (${lastUv.value.category.category})`;
    }
    if (lastUv.value.voltage !== null) {
      return lastUv.value.raw !== null
        ? `${lastUv.value.voltage.toFixed(3)} V (raw ${lastUv.value.raw})`
        : `${lastUv.value.voltage.toFixed(3)} V`;
    }
    if (lastUv.value.raw !== null) {
      return `Raw ADC ${lastUv.value.raw}`;
    }
    return null;
  }, [lastUv]);

  const aiTelemetryContext = useMemo(() => {
    if (!deviceStatus.hasAnyTelemetry) {
      return `Perangkat: ${deviceStatus.deviceId}. Status: Belum ada data telemetry di Supabase.`;
    }
    const parts = [
      `Perangkat: ${deviceStatus.deviceId}`,
      `Status koneksi: ${isOnline ? "Online" : "Offline (tampilan live direset ke 0)"}`,
      `Wi-Fi: ${deviceStatus.wifiConnected ? "Terhubung" : "Tidak terhubung"}`,
      `Waktu data terakhir: ${latestData?.created_at ? formatTimestamp(latestData.created_at) : "Belum ada"}`,
      `Suhu terakhir (SHT31): ${lastTemp ? `${lastTemp.value.toFixed(1)} °C (${formatTimestamp(lastTemp.createdAt)})` : "Tidak tersedia"}`,
      `Kelembapan terakhir (SHT31): ${lastHumidity ? `${lastHumidity.value.toFixed(1)} %RH (${formatTimestamp(lastHumidity.createdAt)})` : "Tidak tersedia"}`,
      `Angin terakhir (Anemometer): ${lastWindSummaryText && lastWind ? `${lastWindSummaryText} (${formatTimestamp(lastWind.createdAt)})` : "Tidak tersedia"}`,
      `Arah angin terakhir (Wind Vane): ${lastWindDirInfo && lastWindDir ? `${lastWindDirInfo.normalizedDegrees.toFixed(0)}° ${lastWindDirInfo.code} (${formatTimestamp(lastWindDir.createdAt)})` : "Tidak tersedia"}`,
      `UV terakhir (GUVA-S12SD): ${lastUvSummaryText && lastUv ? `${lastUvSummaryText} (${formatTimestamp(lastUv.createdAt)})` : EMPTY_MESSAGES.uvUncalibrated}`,
      `GPS terakhir: ${gpsPosition ? `${gpsPosition.latitude.toFixed(6)}, ${gpsPosition.longitude.toFixed(6)} (${formatTimestamp(gpsPosition.updatedAt)})` : EMPTY_MESSAGES.gpsWaiting}`,
      `Baterai: ${deviceStatus.batteryAvailable && deviceStatus.batteryVoltage !== null ? `${deviceStatus.batteryVoltage.toFixed(2)} V` : EMPTY_MESSAGES.batteryUnavailable}`,
    ];
    return parts.join("\n");
  }, [
    deviceStatus,
    isOnline,
    latestData,
    lastTemp,
    lastHumidity,
    lastWind,
    lastWindSummaryText,
    lastWindDir,
    lastWindDirInfo,
    lastUv,
    lastUvSummaryText,
    gpsPosition,
  ]);

  function handleExportCsv() {
    if (rows.length === 0) return;
    const csv = rowsToCsv(rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `meteora-${deviceStatus.deviceId.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <DashboardShell
      title="Dashboard"
      subtitle={`Stasiun Cuaca AIoT · ${deviceStatus.deviceId}`}
      deviceStatus={deviceStatus}
      aiTelemetryContext={aiTelemetryContext}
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
      {/* 1. Device Status & Sensor Health */}
      <DeviceStatus
        status={deviceStatus}
        loading={loading}
        error={error}
        lastFetchAt={lastFetchAt}
      />

      {/* 2. Interactive Environmental Instrument Deck */}
      <SensorInstrumentDeck
        isOnline={isOnline}
        realtimeConnected={realtimeConnected}
        latestData={latestData}
        rows={rows}
        lastTemp={lastTemp}
        lastHumidity={lastHumidity}
        lastWind={lastWind}
        lastWindSummaryText={lastWindSummaryText}
        lastWindDir={lastWindDir}
        lastWindDirInfo={lastWindDirInfo}
        lastWindVaneRaw={lastWindVaneRaw}
        windInfo={windInfo}
        uvCategory={uvCategory}
        uvEffectiveCalibrated={uvEffectiveCalibrated}
        lastUv={lastUv}
        lastUvSummaryText={lastUvSummaryText}
        gpsPosition={gpsPosition}
        batteryAvailable={deviceStatus.batteryAvailable}
        batteryVoltage={deviceStatus.batteryVoltage}
        lastBatteryAt={deviceStatus.lastEventAt}
      />

      {/* 2.5 METEORA Local Weather Forecast (Today, Tomorrow, Day+2 + Hourly) */}
      <WeatherForecast deviceId={deviceStatus.deviceId} />

      {/* 3. Wind Analysis & UV Technical Monitoring */}
      <div className="m-two-col">
        <section className="m-panel" id="angin">
          <div className="m-panel-head">
            <div>
              <h2>Angin</h2>
              <p>Wind Vane & Cup Anemometer</p>
            </div>
            <Wind size={18} />
          </div>

          <WindCompass
            online={isOnline}
            degrees={latestData?.wind_direction}
            windSpeed={latestData?.wind_speed}
            windVaneRaw={latestData?.wind_vane_raw}
            updatedAt={latestData?.created_at}
            lastDegrees={lastWindDir?.value}
            lastDegreesAt={lastWindDir?.createdAt}
            lastWindSpeedText={lastWindSummaryText}
            lastWindSpeedAt={lastWind?.createdAt}
            circularMeanDeg={windCircularMean}
          />

          <div className="m-sub-tech-row">
            <div>
              <span>Pulsa Anemometer</span>
              <strong>
                {!isOnline
                  ? "0 pulsa (Offline)"
                  : isFiniteNumber(latestData?.anemometer_pulses)
                  ? `${latestData.anemometer_pulses} pulsa`
                  : "—"}
              </strong>
            </div>
            <div>
              <span>Frekuensi Pulsa</span>
              <strong>
                {!isOnline
                  ? "0.00 Hz (Offline)"
                  : isFiniteNumber(latestData?.anemometer_frequency)
                  ? `${latestData.anemometer_frequency.toFixed(2)} Hz`
                  : "—"}
              </strong>
            </div>
            <div>
              <span>Status Kalibrasi</span>
              <strong>{settings.windCalibrationNote}</strong>
            </div>
          </div>
        </section>

        <section className="m-panel" id="uv">
          <div className="m-panel-head">
            <div>
              <h2>Radiasi UV</h2>
              <p>GUVA-S12SD · Indeks WHO</p>
            </div>
            <Sun size={18} />
          </div>

          {!isOnline ? (
            <div className="m-alert m-alert-warn">
              <strong>0.0 (Perangkat Offline)</strong>
              <p>
                {lastUv && lastUvSummaryText
                  ? `Riwayat terakhir: ${lastUvSummaryText} · ${formatTimestamp(lastUv.createdAt)}`
                  : "Riwayat terakhir: Belum ada data radiasi UV."}
              </p>
            </div>
          ) : uvCategory ? (
            <div className="m-uv-hero">
              <div className="m-uv-score">
                <span>UV INDEX (GUVA-S12SD)</span>
                <strong>{uvCategory.index.toFixed(1)}</strong>
              </div>
              <span
                className="m-uv-pill"
                style={{
                  color: uvCategory.color,
                  backgroundColor: uvCategory.bgColor,
                }}
              >
                {uvCategory.category} · {uvCategory.labelId}
              </span>
            </div>
          ) : isFiniteNumber(latestData?.uv_voltage) ||
            isFiniteNumber(latestData?.uv_raw) ? (
            <div className="m-uv-hero">
              <div className="m-uv-score">
                <span>PEMBACAAN LANGSUNG GUVA-S12SD</span>
                <strong>
                  {isFiniteNumber(latestData?.uv_voltage)
                    ? `${latestData.uv_voltage.toFixed(3)} V`
                    : `ADC ${latestData?.uv_raw}`}
                </strong>
              </div>
              <span className="m-badge neutral">
                Raw ADC: {isFiniteNumber(latestData?.uv_raw) ? latestData.uv_raw : "—"}
              </span>
            </div>
          ) : (
            <div className="m-alert m-alert-info">
              <strong>{EMPTY_MESSAGES.uvUncalibrated}</strong>
              <p>
                Sistem tidak mengonversi tegangan mentah ke UV Index tanpa kurva
                kalibrasi terverifikasi. Data teknis ADC/tegangan tetap
                ditampilkan di bawah bila tersedia dari ESP32.
              </p>
            </div>
          )}

          <dl className="m-tech-list m-tech-list-spaced">
            <div>
              <dt>Nilai ADC Mentah (uv_raw)</dt>
              <dd>
                {!isOnline
                  ? "0 (Offline)"
                  : isFiniteNumber(latestData?.uv_raw)
                  ? latestData.uv_raw
                  : "—"}
              </dd>
            </div>
            <div>
              <dt>Tegangan Analog (uv_voltage)</dt>
              <dd>
                {!isOnline
                  ? "0.000 V (Offline)"
                  : isFiniteNumber(latestData?.uv_voltage)
                  ? `${latestData.uv_voltage.toFixed(3)} V`
                  : "—"}
              </dd>
            </div>
            <div>
              <dt>Status Kalibrasi</dt>
              <dd>
                {uvEffectiveCalibrated
                  ? "Terkalibrasi (dikonfirmasi)"
                  : "Belum terkalibrasi"}
              </dd>
            </div>
            <div>
              <dt>Riwayat Terakhir UV</dt>
              <dd>
                {lastUv && lastUvSummaryText
                  ? `${lastUvSummaryText} · ${formatTimestamp(lastUv.createdAt)}`
                  : "Belum ada data"}
              </dd>
            </div>
          </dl>

          <div className="m-uv-scale" aria-label="Skala kategori UV WHO">
            <span className="uv-s1">0–2 Low</span>
            <span className="uv-s2">3–5 Mod</span>
            <span className="uv-s3">6–7 High</span>
            <span className="uv-s4">8–10 V.High</span>
            <span className="uv-s5">11+ Ext</span>
          </div>
        </section>
      </div>

      {/* 4. Geospatial Monitoring (Real GPS) */}
      <section className="m-panel" id="gps">
        <div className="m-panel-head m-panel-head-wrap">
          <div>
              <h2>Lokasi GPS</h2>
              <p>u-blox NEO-M8N</p>
          </div>
          <Link href="/dashboard/maps" className="m-btn m-btn-secondary">
            <MapPin size={14} /> Buka Pemetaan Manual
          </Link>
        </div>

        <WeatherMap
          deviceId={deviceStatus.deviceId}
          gpsPosition={gpsPosition}
          latestData={latestData}
          online={isOnline}
        />
      </section>

      {/* 5. Historical Analytics (Displayed directly on Dashboard) */}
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

      {/* 6. Rule-Based Classification & BMKG Reference */}
      <div className="m-two-col">
        <section className="m-panel" id="klasifikasi">
          <div className="m-panel-head">
            <div>
              <h2>Kondisi Cuaca</h2>
              <p>Klasifikasi berbasis data sensor aktual</p>
            </div>
            <Gauge size={18} />
          </div>

          {!isOnline ? (
            <div className="m-empty-box">
              <strong>Perangkat Offline — Klasifikasi Live Nonaktif</strong>
              <p>
                {classification && latestData?.created_at
                  ? `Riwayat klasifikasi terakhir: ${classification.label} · ${formatTimestamp(latestData.created_at)}`
                  : "Riwayat klasifikasi terakhir: Belum tersedia."}
              </p>
            </div>
          ) : classification ? (
            <div className="m-class-box">
              <div className="m-cond-hero-row">
                <ConditionWeatherBadge label={classification.label} />
                <div>
                  <span className="m-class-method">{classification.method}</span>
                  <strong>{classification.label}</strong>
                </div>
              </div>
              <p>{classification.detail}</p>
              <div className="m-class-params">
                {classification.parametersUsed.map((p) => (
                  <div key={p.name}>
                    <span>{p.name}</span>
                    <b>{p.value}</b>
                  </div>
                ))}
              </div>
              <small className="m-class-note">
                Catatan: Ini adalah klasifikasi heuristik berbasis aturan dari
                data sensor lokal saat ini, bukan prakiraan cuaca resmi atau
                model Machine Learning terlatih.
              </small>
            </div>
          ) : (
            <div className="m-empty-box">
              <strong>Klasifikasi tidak tersedia</strong>
              <p>
                Diperlukan pembacaan aktual suhu (SHT31), kelembapan (SHT31),
                dan kecepatan angin (Cup Anemometer) yang valid untuk
                menghasilkan klasifikasi berbasis aturan.
              </p>
            </div>
          )}
        </section>

        <BMKGReference />
      </div>

      {/* 7. Telemetry History (MSN Weather-style Scrollable Cards + Table Toggle) */}
      <section className="m-panel">
        <div className="m-panel-head m-panel-head-wrap">
          <div>
            <h2>Riwayat Telemetry</h2>
            <p>50 data terbaru · {rows.length} total</p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div className="m-segmented" role="group" aria-label="Mode riwayat telemetry">
              <button
                type="button"
                className={historyView === "cards" ? "active" : ""}
                onClick={() => setHistoryView("cards")}
              >
                Kartu
              </button>
              <button
                type="button"
                className={historyView === "table" ? "active" : ""}
                onClick={() => setHistoryView("table")}
              >
                Tabel
              </button>
            </div>
            <button
              type="button"
              className="m-btn m-btn-secondary"
              onClick={handleExportCsv}
              disabled={rows.length === 0}
            >
              <Download size={14} /> Ekspor CSV
            </button>
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="m-empty-box">
            <strong>{EMPTY_MESSAGES.noTelemetry}</strong>
          </div>
        ) : historyView === "cards" ? (
          <div className="msn-strip-wrap">
            <button
              type="button"
              className="msn-nav-btn left"
              aria-label="Geser kiri"
              onClick={() =>
                historyStripRef.current?.scrollBy({ left: -280, behavior: "smooth" })
              }
            >
              <ChevronLeft size={18} />
            </button>

            <div className="msn-strip" ref={historyStripRef}>
              {[...rows]
                .reverse()
                .slice(0, 30)
                .map((r) => {
                  const dir = degreesToCompass16(r.wind_direction);
                  const d = new Date(r.created_at);
                  const wibH = Number.isFinite(d.getTime())
                    ? (d.getUTCHours() + 7) % 24
                    : 12;
                  const isNight = wibH < 6 || wibH >= 18;
                  const hum = isFiniteNumber(r.humidity) ? r.humidity : null;
                  const ws = isFiniteNumber(r.wind_speed) ? r.wind_speed : null;
                  const uv =
                    isFiniteNumber(r.uv_index) && r.uv_calibrated !== false
                      ? r.uv_index
                      : null;

                  let condLabel = "Berawan";
                  let iconNode = isNight ? (
                    <CloudMoon size={28} className="msn-ico-partly" />
                  ) : (
                    <CloudSun size={28} className="msn-ico-partly" />
                  );
                  if (ws !== null && ws >= 8) {
                    condLabel = "Berangin";
                    iconNode = <CloudLightning size={28} className="msn-ico-storm" />;
                  } else if (hum !== null && hum >= 85) {
                    condLabel = "Lembap / Hujan";
                    iconNode = <CloudRain size={28} className="msn-ico-rain" />;
                  } else if (!isNight && uv !== null && uv >= 5) {
                    condLabel = "Cerah";
                    iconNode = <Sun size={28} className="msn-ico-sun" />;
                  } else if (hum !== null && hum >= 75) {
                    condLabel = "Berawan";
                    iconNode = <Cloud size={28} className="msn-ico-cloud" />;
                  } else if (isNight) {
                    condLabel = "Malam Cerah";
                    iconNode = <Moon size={28} className="msn-ico-partly" />;
                  }

                  return (
                    <article key={r.id} className="msn-card">
                      <span className="msn-time">
                        {formatTimestamp(r.created_at, false)}
                      </span>
                      <div className="msn-ico-wrap">{iconNode}</div>
                      <strong className="msn-temp">
                        {isFiniteNumber(r.temperature)
                          ? `${r.temperature.toFixed(1)}°`
                          : "—"}
                      </strong>
                      <span className="msn-cond">{condLabel}</span>

                      <div className="msn-meta-rows">
                        <div>
                          <Droplets size={12} />
                          <span>{hum !== null ? `${hum.toFixed(0)}%` : "—"}</span>
                        </div>
                        <div>
                          <Wind size={12} />
                          <span>
                            {ws !== null ? `${ws.toFixed(1)} m/s` : "—"}
                            {dir ? ` ${dir.code}` : ""}
                          </span>
                        </div>
                        <div>
                          <Sun size={12} />
                          <span>{uv !== null ? `UV ${uv.toFixed(1)}` : "UV —"}</span>
                        </div>
                      </div>
                    </article>
                  );
                })}
            </div>

            <button
              type="button"
              className="msn-nav-btn right"
              aria-label="Geser kanan"
              onClick={() =>
                historyStripRef.current?.scrollBy({ left: 280, behavior: "smooth" })
              }
            >
              <ChevronRight size={18} />
            </button>
          </div>
        ) : (
          <div className="history-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Waktu</th>
                  <th>Suhu (°C)</th>
                  <th>RH (%)</th>
                  <th>Angin</th>
                  <th>Arah Angin</th>
                  <th>UV Index</th>
                  <th>GPS</th>
                </tr>
              </thead>
              <tbody>
                {[...rows]
                  .reverse()
                  .slice(0, 50)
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
                            ? `${r.wind_speed.toFixed(2)} m/s`
                            : isFiniteNumber(r.anemometer_frequency)
                            ? `${r.anemometer_frequency.toFixed(2)} Hz`
                            : "—"}
                        </td>
                        <td>
                          {dir
                            ? `${dir.normalizedDegrees.toFixed(0)}° ${dir.code}`
                            : "—"}
                        </td>
                        <td>
                          {isFiniteNumber(r.uv_index) && r.uv_calibrated !== false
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
        )}
      </section>

      <footer className="dash-footer">
        METEORA AIoT Weather Station · Data telemetry bersumber dari Supabase
        (tabel <code>public.meteora_telemetry</code>).
      </footer>
    </DashboardShell>
  );
}
