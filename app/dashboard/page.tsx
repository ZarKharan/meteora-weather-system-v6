"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  Activity,
  Bot,
  Compass,
  Download,
  Droplets,
  Gauge,
  MapPin,
  RefreshCw,
  Satellite,
  Sun,
  Thermometer,
  Wind,
} from "lucide-react";
import DashboardShell from "@/components/DashboardShell";
import DeviceStatus from "@/components/DeviceStatus";
import WindCompass from "@/components/WindCompass";
import HistoricalCharts from "@/components/HistoricalCharts";
import AIChat from "@/components/AIChat";
import BMKGReference from "@/components/BMKGReference";
import { EMPTY_MESSAGES } from "@/lib/telemetry/constants";
import type { TimeRangeKey } from "@/lib/telemetry/types";
import { useTelemetry } from "@/lib/telemetry/useTelemetry";
import {
  circularMeanDegrees,
  classifyWeatherRuleBased,
  degreesToCompass16,
  formatTimestamp,
  getUvCategory,
  isFiniteNumber,
  rowsToCsv,
} from "@/lib/telemetry/utils";

const WeatherMap = dynamic(() => import("@/components/WeatherMap"), {
  ssr: false,
  loading: () => <div className="map-loading">Memuat peta GPS…</div>,
});

export default function DashboardPage() {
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

  const {
    settings,
    loading,
    refreshing,
    error,
    lastFetchAt,
    latestData,
    rows,
    deviceStatus,
    gpsPosition,
    refresh,
  } = useTelemetry({
    range,
    fromIso,
    toIso,
    limit: 400,
    autoRefresh: true,
    redirectOnUnauth: true,
  });

  const windInfo = useMemo(
    () => degreesToCompass16(latestData?.wind_direction),
    [latestData]
  );

  const windCircularMean = useMemo(
    () => circularMeanDegrees(rows.map((r) => r.wind_direction)),
    [rows]
  );

  const uvEffectiveCalibrated = useMemo(() => {
    if (!latestData) return false;
    if (latestData.uv_calibrated === true) return true;
    if (latestData.uv_calibrated === false) return false;
    return settings.uvCalibrated;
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

  const aiTelemetryContext = useMemo(() => {
    if (!deviceStatus.hasAnyTelemetry) {
      return `Perangkat: ${deviceStatus.deviceId}. Status: Belum ada data telemetry di Supabase.`;
    }
    const parts = [
      `Perangkat: ${deviceStatus.deviceId}`,
      `Status koneksi: ${deviceStatus.online ? "Online" : "Offline"}`,
      `Wi-Fi: ${deviceStatus.wifiConnected ? "Terhubung" : "Tidak terhubung"}`,
      `Waktu data terakhir: ${latestData?.created_at ? formatTimestamp(latestData.created_at) : "Belum ada"}`,
      `Suhu (SHT31): ${isFiniteNumber(latestData?.temperature) ? `${latestData.temperature.toFixed(1)} °C` : "Tidak tersedia"}`,
      `Kelembapan (SHT31): ${isFiniteNumber(latestData?.humidity) ? `${latestData.humidity.toFixed(1)} %RH` : "Tidak tersedia"}`,
      `Kecepatan Angin (Anemometer): ${isFiniteNumber(latestData?.wind_speed) ? `${latestData.wind_speed.toFixed(2)} m/s` : "Tidak tersedia"}`,
      `Arah Angin (Wind Vane): ${windInfo ? `${windInfo.normalizedDegrees.toFixed(0)}° (${windInfo.code} - ${windInfo.labelId})` : "Tidak tersedia"}`,
      `UV Index (GUVA-S12SD): ${uvCategory ? `${uvCategory.index.toFixed(1)} (${uvCategory.category})` : EMPTY_MESSAGES.uvUncalibrated}`,
      `GPS: ${gpsPosition ? `${gpsPosition.latitude.toFixed(6)}, ${gpsPosition.longitude.toFixed(6)} (Fix aktif)` : EMPTY_MESSAGES.gpsWaiting}`,
      `Klasifikasi rule-based: ${classification ? classification.label : "Tidak tersedia (input belum lengkap)"}`,
    ];
    return parts.join("\n");
  }, [deviceStatus, latestData, windInfo, uvCategory, gpsPosition, classification]);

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
      title="Dashboard Pemantauan Lingkungan"
      subtitle={`Stasiun Cuaca Portabel AIoT · ${deviceStatus.deviceId} · Sumber: Supabase Telemetry`}
      deviceStatus={deviceStatus}
      actions={
        <>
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
          <button
            type="button"
            className="m-btn m-btn-primary"
            onClick={handleExportCsv}
            disabled={rows.length === 0}
          >
            <Download size={14} />
            <span>Ekspor CSV</span>
          </button>
        </>
      }
    >
      {/* 1. Device Status & Sensor Health */}
      <DeviceStatus
        status={deviceStatus}
        loading={loading}
        error={error}
        lastFetchAt={lastFetchAt}
      />

      {/* 2. Primary Sensor Parameter Cards */}
      <section className="m-section" id="sensor">
        <div className="m-section-head">
          <h2>Parameter Sensor Aktual</h2>
          <span>
            {latestData?.created_at
              ? `Pengukuran terakhir: ${formatTimestamp(latestData.created_at)}`
              : EMPTY_MESSAGES.noTelemetry}
          </span>
        </div>

        <div className="m-metrics-grid">
          {/* Temperature — SHT31 */}
          <article className="m-metric-card accent-temp">
            <div className="m-metric-top">
              <span className="m-metric-label">Suhu Udara</span>
              <span className="m-metric-icon icon-temp">
                <Thermometer size={17} />
              </span>
            </div>
            <div className="m-metric-val">
              {isFiniteNumber(latestData?.temperature) ? (
                <>
                  <strong>{latestData.temperature.toFixed(1)}</strong>
                  <small>°C</small>
                </>
              ) : (
                <strong className="m-na">—</strong>
              )}
            </div>
            <div className="m-metric-meta">
              <span>Sensor: SHT31 (I²C)</span>
              <span>
                {isFiniteNumber(latestData?.temperature)
                  ? formatTimestamp(latestData?.created_at, false)
                  : EMPTY_MESSAGES.sensorUnavailable}
              </span>
            </div>
          </article>

          {/* Relative Humidity — SHT31 */}
          <article className="m-metric-card accent-hum">
            <div className="m-metric-top">
              <span className="m-metric-label">Kelembapan Relatif</span>
              <span className="m-metric-icon icon-hum">
                <Droplets size={17} />
              </span>
            </div>
            <div className="m-metric-val">
              {isFiniteNumber(latestData?.humidity) ? (
                <>
                  <strong>{latestData.humidity.toFixed(1)}</strong>
                  <small>%RH</small>
                </>
              ) : (
                <strong className="m-na">—</strong>
              )}
            </div>
            <div className="m-metric-meta">
              <span>Sensor: SHT31 (I²C)</span>
              <span>
                {isFiniteNumber(latestData?.humidity)
                  ? formatTimestamp(latestData?.created_at, false)
                  : EMPTY_MESSAGES.sensorUnavailable}
              </span>
            </div>
          </article>

          {/* Wind Speed — Cup Anemometer */}
          <article className="m-metric-card accent-wind">
            <div className="m-metric-top">
              <span className="m-metric-label">Kecepatan Angin</span>
              <span className="m-metric-icon icon-wind">
                <Wind size={17} />
              </span>
            </div>
            <div className="m-metric-val">
              {isFiniteNumber(latestData?.wind_speed) ? (
                <>
                  <strong>{latestData.wind_speed.toFixed(2)}</strong>
                  <small>m/s</small>
                </>
              ) : isFiniteNumber(latestData?.anemometer_frequency) ? (
                <>
                  <strong>{latestData.anemometer_frequency.toFixed(2)}</strong>
                  <small>Hz (raw)</small>
                </>
              ) : (
                <strong className="m-na">—</strong>
              )}
            </div>
            <div className="m-metric-meta">
              <span>Cup Anemometer</span>
              <span>
                {isFiniteNumber(latestData?.wind_speed)
                  ? isFiniteNumber(latestData?.anemometer_frequency)
                    ? `${latestData.anemometer_frequency.toFixed(2)} Hz`
                    : "Faktor kalibrasi firmware"
                  : isFiniteNumber(latestData?.anemometer_pulses)
                  ? `${latestData.anemometer_pulses} pulsa · belum terkalibrasi m/s`
                  : EMPTY_MESSAGES.sensorUnavailable}
              </span>
            </div>
          </article>

          {/* Wind Direction — Wind Vane */}
          <article className="m-metric-card accent-wind">
            <div className="m-metric-top">
              <span className="m-metric-label">Arah Angin</span>
              <span className="m-metric-icon icon-wind">
                <Compass size={17} />
              </span>
            </div>
            <div className="m-metric-val">
              {windInfo ? (
                <>
                  <strong>{windInfo.code}</strong>
                  <small>{windInfo.normalizedDegrees.toFixed(0)}°</small>
                </>
              ) : (
                <strong className="m-na">—</strong>
              )}
            </div>
            <div className="m-metric-meta">
              <span>Wind Vane (16 arah)</span>
              <span>
                {windInfo ? windInfo.labelId : EMPTY_MESSAGES.sensorUnavailable}
              </span>
            </div>
          </article>

          {/* UV Radiation — GUVA-S12SD */}
          <article className="m-metric-card accent-uv">
            <div className="m-metric-top">
              <span className="m-metric-label">Radiasi Ultraviolet</span>
              <span className="m-metric-icon icon-uv">
                <Sun size={17} />
              </span>
            </div>
            <div className="m-metric-val">
              {uvCategory ? (
                <>
                  <strong>{uvCategory.index.toFixed(1)}</strong>
                  <small>{uvCategory.category}</small>
                </>
              ) : (
                <strong className="m-na">—</strong>
              )}
            </div>
            <div className="m-metric-meta">
              <span>GUVA-S12SD</span>
              <span>
                {uvCategory
                  ? uvCategory.labelId
                  : isFiniteNumber(latestData?.uv_voltage)
                  ? `${latestData.uv_voltage.toFixed(3)} V (belum terkalibrasi)`
                  : EMPTY_MESSAGES.uvUncalibrated}
              </span>
            </div>
          </article>

          {/* GPS Position — u-blox NEO-M8N / M10 */}
          <article className="m-metric-card accent-gps">
            <div className="m-metric-top">
              <span className="m-metric-label">Posisi GPS</span>
              <span className="m-metric-icon icon-gps">
                <Satellite size={17} />
              </span>
            </div>
            <div className="m-metric-val m-metric-val-sm">
              {gpsPosition ? (
                <strong>
                  {gpsPosition.latitude.toFixed(5)},{" "}
                  {gpsPosition.longitude.toFixed(5)}
                </strong>
              ) : (
                <strong className="m-na">—</strong>
              )}
            </div>
            <div className="m-metric-meta">
              <span>u-blox NEO-M8N / M10</span>
              <span>
                {gpsPosition
                  ? gpsPosition.satellites !== null
                    ? `Fix aktif · ${gpsPosition.satellites} satelit`
                    : "GPS Fix aktif"
                  : EMPTY_MESSAGES.gpsWaiting}
              </span>
            </div>
          </article>
        </div>
      </section>

      {/* 3. Wind Analysis & UV Technical Monitoring */}
      <div className="m-two-col">
        <section className="m-panel" id="angin">
          <div className="m-panel-head">
            <div>
              <h2>Analisis Arah & Kecepatan Angin</h2>
              <p>Wind Vane (kompas 16 arah) & Cup Anemometer</p>
            </div>
            <Wind size={18} />
          </div>

          <WindCompass
            degrees={latestData?.wind_direction}
            windSpeed={latestData?.wind_speed}
            windVaneRaw={latestData?.wind_vane_raw}
            updatedAt={latestData?.created_at}
            circularMeanDeg={windCircularMean}
          />

          <div className="m-sub-tech-row">
            <div>
              <span>Pulsa Anemometer</span>
              <strong>
                {isFiniteNumber(latestData?.anemometer_pulses)
                  ? `${latestData.anemometer_pulses} pulsa`
                  : "—"}
              </strong>
            </div>
            <div>
              <span>Frekuensi Pulsa</span>
              <strong>
                {isFiniteNumber(latestData?.anemometer_frequency)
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
              <h2>Monitoring Radiasi UV (GUVA-S12SD)</h2>
              <p>Pembacaan UV Index, kategori risiko, dan sinyal analog ADC</p>
            </div>
            <Sun size={18} />
          </div>

          {uvCategory ? (
            <div className="m-uv-hero">
              <div className="m-uv-score">
                <span>UV INDEX TERKALIBRASI</span>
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
                {isFiniteNumber(latestData?.uv_raw) ? latestData.uv_raw : "—"}
              </dd>
            </div>
            <div>
              <dt>Tegangan Analog (uv_voltage)</dt>
              <dd>
                {isFiniteNumber(latestData?.uv_voltage)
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
              <dt>Waktu Pembacaan</dt>
              <dd>{formatTimestamp(latestData?.created_at)}</dd>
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
            <h2>Pemetaan Geospasial (GPS Perangkat)</h2>
            <p>
              Koordinat aktual dari modul u-blox NEO-M8N / NEO-M10 pada stasiun
              METEORA.
            </p>
          </div>
          <Link href="/dashboard/maps" className="m-btn m-btn-secondary">
            <MapPin size={14} /> Buka Pemetaan Manual
          </Link>
        </div>

        <WeatherMap
          deviceId={deviceStatus.deviceId}
          gpsPosition={gpsPosition}
          latestData={latestData}
          online={deviceStatus.online}
        />
      </section>

      {/* 5. Historical Analytics */}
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
              <h2>Rule-based Weather Classification</h2>
              <p>
                Klasifikasi kondisi cuaca berbasis ambang parameter sensor
                aktual (bukan model ML terlatih).
              </p>
            </div>
            <Gauge size={18} />
          </div>

          {classification ? (
            <div className="m-class-box">
              <span className="m-class-method">{classification.method}</span>
              <strong>{classification.label}</strong>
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

      {/* 7. Telemetry Table */}
      <section className="m-panel">
        <div className="m-panel-head m-panel-head-wrap">
          <div>
            <h2>Tabel Rekaman Telemetry</h2>
            <p>
              Menampilkan maksimal 50 rekaman terbaru dari {rows.length} data
              pada rentang terpilih.
            </p>
          </div>
          <button
            type="button"
            className="m-btn m-btn-secondary"
            onClick={handleExportCsv}
            disabled={rows.length === 0}
          >
            <Download size={14} /> Ekspor CSV ({rows.length})
          </button>
        </div>

        {rows.length === 0 ? (
          <div className="m-empty-box">
            <strong>{EMPTY_MESSAGES.noTelemetry}</strong>
          </div>
        ) : (
          <div className="history-table-wrap">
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
                          {isFiniteNumber(r.uv_index) &&
                          (r.uv_calibrated === true ||
                            (r.uv_calibrated !== false &&
                              settings.uvCalibrated))
                            ? r.uv_index.toFixed(1)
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

      {/* 8. AI Technical Assistant */}
      <section className="m-panel" id="ai">
        <div className="m-panel-head">
          <div>
            <h2>Asisten Teknis METEORA</h2>
            <p>
              Interpretasi data sensor aktual, penjelasan perangkat keras, dan
              bantuan teknis.
            </p>
          </div>
          <Bot size={18} />
        </div>
        <AIChat telemetryContext={aiTelemetryContext} />
      </section>

      <footer className="dash-footer">
        METEORA AIoT Weather Station · Data telemetry bersumber dari Supabase
        (tabel <code>public.meteora_telemetry</code>).
      </footer>
    </DashboardShell>
  );
}
