"use client";

import { useMemo, useState } from "react";
import {
  ArrowDownRight,
  BatteryCharging,
  Check,
  Clock,
  Compass,
  Copy,
  Droplets,
  Radio,
  Satellite,
  Sun,
  Thermometer,
  Wind,
} from "lucide-react";
import {
  BatteryIconGraphic,
  computeBatteryDisplayState,
} from "@/components/BatteryIndicator";
import { EMPTY_MESSAGES } from "@/lib/telemetry/constants";
import type {
  GpsPosition,
  TelemetryRow,
  UvCategoryInfo,
  WindDirectionInfo,
} from "@/lib/telemetry/types";
import {
  formatTimestamp,
  isFiniteNumber,
  safeMean,
  type LastSensorRecord,
} from "@/lib/telemetry/utils";

interface LastWindValue {
  calibrated: boolean;
  speed: number | null;
  freq: number | null;
  pulses: number | null;
}

interface LastUvValue {
  category: UvCategoryInfo | null;
  raw: number | null;
  voltage: number | null;
}

interface SensorInstrumentDeckProps {
  isOnline: boolean;
  realtimeConnected: boolean;
  latestData: TelemetryRow | null;
  rows: TelemetryRow[];
  lastTemp: LastSensorRecord<number> | null;
  lastHumidity: LastSensorRecord<number> | null;
  lastWind: LastSensorRecord<LastWindValue> | null;
  lastWindSummaryText: string | null;
  lastWindDir: LastSensorRecord<number> | null;
  lastWindDirInfo: WindDirectionInfo | null;
  lastWindVaneRaw: LastSensorRecord<number> | null;
  windInfo: WindDirectionInfo | null;
  uvCategory: UvCategoryInfo | null;
  uvEffectiveCalibrated: boolean;
  lastUv: LastSensorRecord<LastUvValue> | null;
  lastUvSummaryText: string | null;
  gpsPosition: GpsPosition | null;
  batteryAvailable: boolean;
  batteryVoltage: number | null;
  lastBatteryAt: string | null;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function MiniSparkline({
  values,
  color,
  height = 28,
}: {
  values: number[];
  color: string;
  height?: number;
}) {
  if (values.length < 2) {
    return (
      <div className="inst-spark-empty">
        Menunggu tren ({values.length} titik)
      </div>
    );
  }
  const w = 140;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = height - 3 - ((v - min) / span) * (height - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg
      viewBox={`0 0 ${w} ${height}`}
      className="inst-spark-svg"
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
}

function SemiArcGauge({
  ratio,
  color,
  disabled,
}: {
  ratio: number;
  color: string;
  disabled: boolean;
}) {
  const r = 46;
  const cx = 60;
  const cy = 54;
  const circumference = Math.PI * r; // semicircle length
  const pct = disabled ? 0 : clamp(ratio, 0, 1);
  const dashOffset = circumference * (1 - pct);

  return (
    <svg viewBox="0 0 120 64" className="inst-arc-svg" aria-hidden="true">
      <path
        d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
        fill="none"
        stroke="var(--m-border)"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <path
        d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
        fill="none"
        stroke={disabled ? "var(--m-border-strong)" : color}
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        style={{ transition: "stroke-dashoffset 0.45s ease" }}
      />
    </svg>
  );
}

function RingGauge({
  ratio,
  color,
  disabled,
}: {
  ratio: number;
  color: string;
  disabled: boolean;
}) {
  const r = 36;
  const c = 2 * Math.PI * r;
  const pct = disabled ? 0 : clamp(ratio, 0, 1);
  const offset = c * (1 - pct);

  return (
    <svg viewBox="0 0 92 92" className="inst-ring-svg" aria-hidden="true">
      <circle
        cx="46"
        cy="46"
        r={r}
        fill="none"
        stroke="var(--m-border)"
        strokeWidth="7"
      />
      <circle
        cx="46"
        cy="46"
        r={r}
        fill="none"
        stroke={disabled ? "var(--m-border-strong)" : color}
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        transform="rotate(-90 46 46)"
        style={{ transition: "stroke-dashoffset 0.45s ease" }}
      />
    </svg>
  );
}

export default function SensorInstrumentDeck({
  isOnline,
  realtimeConnected,
  latestData,
  rows,
  lastTemp,
  lastHumidity,
  lastWind,
  lastWindSummaryText,
  lastWindDir,
  lastWindDirInfo,
  lastWindVaneRaw,
  windInfo,
  uvCategory,
  uvEffectiveCalibrated,
  lastUv,
  lastUvSummaryText,
  gpsPosition,
  batteryAvailable,
  batteryVoltage,
  lastBatteryAt,
}: SensorInstrumentDeckProps) {
  const [viewMode, setViewMode] = useState<"instrument" | "stats">("instrument");
  const [windUnit, setWindUnit] = useState<"ms" | "kmh">("ms");
  const [copiedGps, setCopiedGps] = useState(false);

  const recentRows = useMemo(() => rows.slice(-24), [rows]);

  const tempSpark = useMemo(
    () =>
      recentRows
        .map((r) => r.temperature)
        .filter((v): v is number => isFiniteNumber(v)),
    [recentRows]
  );

  const humSpark = useMemo(
    () =>
      recentRows
        .map((r) => r.humidity)
        .filter((v): v is number => isFiniteNumber(v)),
    [recentRows]
  );

  const windSpark = useMemo(() => {
    const calibrated = recentRows
      .map((r) => r.wind_speed)
      .filter((v): v is number => isFiniteNumber(v));
    if (calibrated.length > 0) return calibrated;
    return recentRows
      .map((r) => r.anemometer_frequency)
      .filter((v): v is number => isFiniteNumber(v));
  }, [recentRows]);

  const batterySpark = useMemo(
    () =>
      recentRows
        .map((r) => r.battery_voltage)
        .filter((v): v is number => isFiniteNumber(v)),
    [recentRows]
  );

  const batteryDisplay = useMemo(
    () =>
      computeBatteryDisplayState({
        online: isOnline,
        batteryAvailable,
        voltage: batteryVoltage,
        lastTimestamp: lastBatteryAt,
      }),
    [isOnline, batteryAvailable, batteryVoltage, lastBatteryAt]
  );

  const periodStats = useMemo(() => {
    const temps = rows
      .map((r) => r.temperature)
      .filter((v): v is number => isFiniteNumber(v));
    const hums = rows
      .map((r) => r.humidity)
      .filter((v): v is number => isFiniteNumber(v));
    const winds = rows
      .map((r) =>
        isFiniteNumber(r.wind_speed)
          ? r.wind_speed
          : isFiniteNumber(r.anemometer_frequency)
          ? r.anemometer_frequency
          : null
      )
      .filter((v): v is number => v !== null);
    const windIsCalibrated = rows.some((r) => isFiniteNumber(r.wind_speed));

    return {
      tempMin: temps.length ? Math.min(...temps) : null,
      tempMax: temps.length ? Math.max(...temps) : null,
      tempAvg: safeMean(temps),
      humMin: hums.length ? Math.min(...hums) : null,
      humMax: hums.length ? Math.max(...hums) : null,
      humAvg: safeMean(hums),
      windMax: winds.length ? Math.max(...winds) : null,
      windAvg: safeMean(winds),
      windUnitLabel: windIsCalibrated ? "m/s" : "Hz",
    };
  }, [rows]);

  // Live numeric ratios for gauges
  const liveTemp =
    isOnline && isFiniteNumber(latestData?.temperature)
      ? latestData.temperature
      : null;
  const liveHum =
    isOnline && isFiniteNumber(latestData?.humidity)
      ? latestData.humidity
      : null;
  const liveWindCalibrated =
    isOnline && isFiniteNumber(latestData?.wind_speed)
      ? latestData.wind_speed
      : null;
  const liveWindFreq =
    isOnline && isFiniteNumber(latestData?.anemometer_frequency)
      ? latestData.anemometer_frequency
      : null;

  const windDisplayVal = useMemo(() => {
    if (!isOnline) {
      return {
        text: "0.00",
        unit: lastWind?.value.calibrated
          ? windUnit === "kmh"
            ? "km/h"
            : "m/s"
          : "Hz",
        ratio: 0,
      };
    }
    if (liveWindCalibrated !== null) {
      const converted =
        windUnit === "kmh" ? liveWindCalibrated * 3.6 : liveWindCalibrated;
      return {
        text: converted.toFixed(2),
        unit: windUnit === "kmh" ? "km/h" : "m/s",
        ratio: clamp(liveWindCalibrated / 20, 0, 1),
      };
    }
    if (liveWindFreq !== null) {
      return {
        text: liveWindFreq.toFixed(2),
        unit: "Hz (raw)",
        ratio: clamp(liveWindFreq / 100, 0, 1),
      };
    }
    return { text: "—", unit: "", ratio: 0 };
  }, [isOnline, lastWind, windUnit, liveWindCalibrated, liveWindFreq]);

  const uvPercent = useMemo(() => {
    if (!isOnline || !uvCategory) return 0;
    return clamp((uvCategory.index / 12) * 100, 0, 100);
  }, [isOnline, uvCategory]);

  const satBars = useMemo(() => {
    if (!isOnline || !gpsPosition || gpsPosition.satellites === null) return 0;
    const s = gpsPosition.satellites;
    if (s >= 10) return 5;
    if (s >= 7) return 4;
    if (s >= 5) return 3;
    if (s >= 3) return 2;
    return s > 0 ? 1 : 0;
  }, [isOnline, gpsPosition]);

  async function copyCoordinates() {
    if (!gpsPosition) return;
    const coords = `${gpsPosition.latitude.toFixed(6)}, ${gpsPosition.longitude.toFixed(6)}`;
    try {
      await navigator.clipboard.writeText(coords);
      setCopiedGps(true);
      window.setTimeout(() => setCopiedGps(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  }

  return (
    <section className="m-section" id="sensor">
      <div className="inst-section-bar">
        <div>
          <div className="inst-title-row">
            <h2>Instrumen Sensor Aktual</h2>
            {!isOnline ? (
              <span className="m-offline-tag">OFFLINE · RESET KE 0</span>
            ) : (
              <span className="inst-live-chip">
                <Radio size={12} />
                {realtimeConnected ? "Realtime Push Aktif" : "Live Sync"}
              </span>
            )}
          </div>
          <p className="inst-subtitle">
            {latestData?.created_at
              ? `Pembaruan telemetry terakhir: ${formatTimestamp(latestData.created_at)}`
              : EMPTY_MESSAGES.noTelemetry}
          </p>
        </div>

        <div className="m-segmented" role="group" aria-label="Mode tampilan instrumen">
          <button
            type="button"
            className={viewMode === "instrument" ? "active" : ""}
            onClick={() => setViewMode("instrument")}
          >
            Instrumen Live
          </button>
          <button
            type="button"
            className={viewMode === "stats" ? "active" : ""}
            onClick={() => setViewMode("stats")}
          >
            Ringkasan Periode
          </button>
        </div>
      </div>

      {/* ROW 1: Atmospheric Console (SHT31) + Wind Dynamics (Anemometer & Wind Vane) */}
      <div className="inst-bento-top">
        {/* MODULE A: SHT31 Thermal + Hygrometer Dual Console */}
        <article className={`inst-module ${!isOnline ? "is-offline" : ""}`}>
          <div className="inst-module-head">
            <div className="inst-module-id">
              <span className="inst-badge-icon icon-temp">
                <Thermometer size={15} />
              </span>
              <div>
                <h3>Atmosfer Udara · SHT31</h3>
                <small>Sensor I²C Suhu & Kelembapan Relatif</small>
              </div>
            </div>
            <a href="#historis" className="inst-jump">
              Grafik <ArrowDownRight size={13} />
            </a>
          </div>

          <div className="inst-dual-split">
            {/* Temperature Sub-Instrument */}
            <div className="inst-sub-gauge">
              <div className="inst-sub-label">
                <Thermometer size={13} /> Suhu Udara
              </div>

              {viewMode === "instrument" ? (
                <div className="inst-arc-wrap">
                  <SemiArcGauge
                    ratio={liveTemp !== null ? (liveTemp - 0) / 50 : 0}
                    color="#c2410c"
                    disabled={!isOnline || liveTemp === null}
                  />
                  <div className="inst-arc-readout">
                    <strong className={!isOnline || liveTemp === null ? "m-na" : ""}>
                      {!isOnline
                        ? "0.0"
                        : liveTemp !== null
                        ? liveTemp.toFixed(1)
                        : "—"}
                    </strong>
                    <span>°C</span>
                  </div>
                </div>
              ) : (
                <div className="inst-stats-mini">
                  <div>
                    <span>Min</span>
                    <b>
                      {periodStats.tempMin !== null
                        ? `${periodStats.tempMin.toFixed(1)} °C`
                        : "—"}
                    </b>
                  </div>
                  <div>
                    <span>Rata-rata</span>
                    <b>
                      {periodStats.tempAvg !== null
                        ? `${periodStats.tempAvg.toFixed(1)} °C`
                        : "—"}
                    </b>
                  </div>
                  <div>
                    <span>Maks</span>
                    <b>
                      {periodStats.tempMax !== null
                        ? `${periodStats.tempMax.toFixed(1)} °C`
                        : "—"}
                    </b>
                  </div>
                </div>
              )}

              <MiniSparkline values={tempSpark} color="#c2410c" />

              <div className="m-last-history">
                <Clock size={12} />
                <span>
                  {lastTemp
                    ? `Riwayat terakhir: ${lastTemp.value.toFixed(1)} °C · ${formatTimestamp(lastTemp.createdAt)}`
                    : "Riwayat terakhir: Belum ada data suhu"}
                </span>
              </div>
            </div>

            {/* Humidity Sub-Instrument */}
            <div className="inst-sub-gauge">
              <div className="inst-sub-label">
                <Droplets size={13} /> Kelembapan Relatif
              </div>

              {viewMode === "instrument" ? (
                <div className="inst-ring-wrap">
                  <RingGauge
                    ratio={liveHum !== null ? liveHum / 100 : 0}
                    color="#1d4ed8"
                    disabled={!isOnline || liveHum === null}
                  />
                  <div className="inst-ring-center">
                    <strong className={!isOnline || liveHum === null ? "m-na" : ""}>
                      {!isOnline
                        ? "0.0"
                        : liveHum !== null
                        ? liveHum.toFixed(0)
                        : "—"}
                    </strong>
                    <span>%RH</span>
                  </div>
                </div>
              ) : (
                <div className="inst-stats-mini">
                  <div>
                    <span>Min</span>
                    <b>
                      {periodStats.humMin !== null
                        ? `${periodStats.humMin.toFixed(1)}%`
                        : "—"}
                    </b>
                  </div>
                  <div>
                    <span>Rata-rata</span>
                    <b>
                      {periodStats.humAvg !== null
                        ? `${periodStats.humAvg.toFixed(1)}%`
                        : "—"}
                    </b>
                  </div>
                  <div>
                    <span>Maks</span>
                    <b>
                      {periodStats.humMax !== null
                        ? `${periodStats.humMax.toFixed(1)}%`
                        : "—"}
                    </b>
                  </div>
                </div>
              )}

              <MiniSparkline values={humSpark} color="#1d4ed8" />

              <div className="m-last-history">
                <Clock size={12} />
                <span>
                  {lastHumidity
                    ? `Riwayat terakhir: ${lastHumidity.value.toFixed(1)} %RH · ${formatTimestamp(lastHumidity.createdAt)}`
                    : "Riwayat terakhir: Belum ada data RH"}
                </span>
              </div>
            </div>
          </div>
        </article>

        {/* MODULE B: Wind Dynamics Console (Anemometer Speedometer + Wind Vane Dial) */}
        <article className={`inst-module ${!isOnline ? "is-offline" : ""}`}>
          <div className="inst-module-head">
            <div className="inst-module-id">
              <span className="inst-badge-icon icon-wind">
                <Wind size={15} />
              </span>
              <div>
                <h3>Dinamika Angin · Anemometer & Vane</h3>
                <small>Kecepatan Pulsa & Arah Kompas 16-Titik</small>
              </div>
            </div>
            <div className="inst-head-right">
              {liveWindCalibrated !== null && (
                <div className="m-segmented inst-mini-seg">
                  <button
                    type="button"
                    className={windUnit === "ms" ? "active" : ""}
                    onClick={() => setWindUnit("ms")}
                  >
                    m/s
                  </button>
                  <button
                    type="button"
                    className={windUnit === "kmh" ? "active" : ""}
                    onClick={() => setWindUnit("kmh")}
                  >
                    km/h
                  </button>
                </div>
              )}
              <a href="#angin" className="inst-jump">
                Detail <ArrowDownRight size={13} />
              </a>
            </div>
          </div>

          <div className="inst-dual-split">
            {/* Wind Speed Speedometer */}
            <div className="inst-sub-gauge">
              <div className="inst-sub-label">
                <Wind size={13} /> Kecepatan Angin
              </div>

              {viewMode === "instrument" ? (
                <div className="inst-arc-wrap">
                  <SemiArcGauge
                    ratio={windDisplayVal.ratio}
                    color="#146c43"
                    disabled={!isOnline || windDisplayVal.text === "—"}
                  />
                  <div className="inst-arc-readout">
                    <strong className={!isOnline || windDisplayVal.text === "—" ? "m-na" : ""}>
                      {windDisplayVal.text}
                    </strong>
                    <span>{windDisplayVal.unit}</span>
                  </div>
                </div>
              ) : (
                <div className="inst-stats-mini">
                  <div>
                    <span>Rata-rata</span>
                    <b>
                      {periodStats.windAvg !== null
                        ? `${periodStats.windAvg.toFixed(2)} ${periodStats.windUnitLabel}`
                        : "—"}
                    </b>
                  </div>
                  <div>
                    <span>Puncak</span>
                    <b>
                      {periodStats.windMax !== null
                        ? `${periodStats.windMax.toFixed(2)} ${periodStats.windUnitLabel}`
                        : "—"}
                    </b>
                  </div>
                  <div>
                    <span>Pulsa Live</span>
                    <b>
                      {!isOnline
                        ? "0"
                        : isFiniteNumber(latestData?.anemometer_pulses)
                        ? `${latestData.anemometer_pulses}`
                        : "—"}
                    </b>
                  </div>
                </div>
              )}

              <MiniSparkline values={windSpark} color="#146c43" />

              <div className="m-last-history">
                <Clock size={12} />
                <span>
                  {lastWind && lastWindSummaryText
                    ? `Riwayat terakhir: ${lastWindSummaryText} · ${formatTimestamp(lastWind.createdAt)}`
                    : "Riwayat terakhir: Belum ada data angin"}
                </span>
              </div>
            </div>

            {/* Compact Live Wind Vector Compass */}
            <div className="inst-sub-gauge">
              <div className="inst-sub-label">
                <Compass size={13} /> Arah Angin
              </div>

              <div className="inst-mini-compass-wrap">
                <svg
                  viewBox="0 0 92 92"
                  className="inst-ring-svg"
                  aria-hidden="true"
                >
                  <circle
                    cx="46"
                    cy="46"
                    r="38"
                    fill="var(--m-surface-2)"
                    stroke="var(--m-border-strong)"
                    strokeWidth="1.5"
                  />
                  <text x="46" y="17" textAnchor="middle" fontSize="8" fontWeight="700" fill="#146c43">N</text>
                  <text x="76" y="49" textAnchor="middle" fontSize="7.5" fill="var(--m-text-muted)">E</text>
                  <text x="46" y="81" textAnchor="middle" fontSize="7.5" fill="var(--m-text-muted)">S</text>
                  <text x="16" y="49" textAnchor="middle" fontSize="7.5" fill="var(--m-text-muted)">W</text>
                  {isOnline && windInfo ? (
                    <g transform={`rotate(${windInfo.normalizedDegrees} 46 46)`}>
                      <polygon points="46,21 41,46 51,46" fill="#146c43" />
                      <polygon points="46,66 43,46 49,46" fill="var(--m-border-strong)" />
                      <circle cx="46" cy="46" r="3.5" fill="var(--m-surface)" stroke="#146c43" strokeWidth="1.5" />
                    </g>
                  ) : (
                    <circle cx="46" cy="46" r="3.5" fill="var(--m-surface)" stroke="var(--m-border-strong)" strokeWidth="1.5" />
                  )}
                </svg>

                <div className="inst-dir-text">
                  <strong
                    className={
                      !isOnline ||
                      (!windInfo && !isFiniteNumber(latestData?.wind_vane_raw))
                        ? "m-na"
                        : ""
                    }
                  >
                    {!isOnline
                      ? "0°"
                      : windInfo
                      ? `${windInfo.code} · ${windInfo.normalizedDegrees.toFixed(0)}°`
                      : isFiniteNumber(latestData?.wind_vane_raw)
                      ? `ADC ${latestData.wind_vane_raw}`
                      : "—"}
                  </strong>
                  <small>
                    {!isOnline
                      ? "Alat sedang mati"
                      : windInfo
                      ? isFiniteNumber(latestData?.wind_vane_raw)
                        ? `${windInfo.labelId} · ADC ${latestData.wind_vane_raw}`
                        : windInfo.labelId
                      : isFiniteNumber(latestData?.wind_vane_raw)
                      ? "Raw Wind Vane (langsung)"
                      : EMPTY_MESSAGES.sensorUnavailable}
                  </small>
                </div>
              </div>

              <div className="m-last-history">
                <Clock size={12} />
                <span>
                  {lastWindDir && lastWindDirInfo
                    ? `Riwayat terakhir: ${lastWindDirInfo.normalizedDegrees.toFixed(0)}° ${lastWindDirInfo.code} (${lastWindDirInfo.labelId}) · ${formatTimestamp(lastWindDir.createdAt)}`
                    : lastWindVaneRaw
                    ? `Riwayat terakhir: Raw ADC ${lastWindVaneRaw.value} · ${formatTimestamp(lastWindVaneRaw.createdAt)}`
                    : "Riwayat terakhir: Belum ada data arah"}
                </span>
              </div>
            </div>
          </div>
        </article>
      </div>

      {/* ROW 2: UV Radiometer Spectrum Bar + GNSS Satellite Console */}
      <div className="inst-bento-bottom">
        {/* MODULE C: UV Radiometer Spectrum Bar */}
        <article className={`inst-module ${!isOnline ? "is-offline" : ""}`}>
          <div className="inst-module-head">
            <div className="inst-module-id">
              <span className="inst-badge-icon icon-uv">
                <Sun size={15} />
              </span>
              <div>
                <h3>Radiometer Ultraviolet · GUVA-S12SD</h3>
                <small>Spektrum UV Index WHO & Tegangan Analog ADC</small>
              </div>
            </div>
            <a href="#uv" className="inst-jump">
              Kalibrasi <ArrowDownRight size={13} />
            </a>
          </div>

          <div className="inst-uv-row">
            <div className="inst-uv-main">
              <strong
                className={
                  !isOnline ||
                  (!uvCategory &&
                    !isFiniteNumber(latestData?.uv_voltage) &&
                    !isFiniteNumber(latestData?.uv_raw))
                    ? "m-na"
                    : ""
                }
              >
                {!isOnline
                  ? "0.0"
                  : uvCategory
                  ? uvCategory.index.toFixed(1)
                  : isFiniteNumber(latestData?.uv_voltage)
                  ? `${latestData.uv_voltage.toFixed(3)} V`
                  : isFiniteNumber(latestData?.uv_raw)
                  ? `ADC ${latestData.uv_raw}`
                  : "—"}
              </strong>
              <span>
                {!isOnline
                  ? uvEffectiveCalibrated
                    ? "UVI (Offline)"
                    : "V (Offline)"
                  : uvCategory
                  ? `${uvCategory.category} · ${uvCategory.labelId}`
                  : isFiniteNumber(latestData?.uv_voltage) ||
                    isFiniteNumber(latestData?.uv_raw)
                  ? "Pembacaan Langsung GUVA-S12SD"
                  : EMPTY_MESSAGES.uvUncalibrated}
              </span>
            </div>

            <div className="inst-uv-tech-chips">
              <span>
                ADC:{" "}
                <b>
                  {!isOnline
                    ? "0"
                    : isFiniteNumber(latestData?.uv_raw)
                    ? latestData.uv_raw
                    : "—"}
                </b>
              </span>
              <span>
                Tegangan:{" "}
                <b>
                  {!isOnline
                    ? "0.000 V"
                    : isFiniteNumber(latestData?.uv_voltage)
                    ? `${latestData.uv_voltage.toFixed(3)} V`
                    : "—"}
                </b>
              </span>
            </div>
          </div>

          {/* Interactive WHO UV Spectrum Meter */}
          <div className="inst-uv-meter" aria-label="Spektrum UV Index WHO">
            <div className="inst-uv-bar">
              <span className="seg-low" />
              <span className="seg-mod" />
              <span className="seg-high" />
              <span className="seg-vhigh" />
              <span className="seg-ext" />
              <i
                className={`inst-uv-marker ${!isOnline || !uvCategory ? "muted" : ""}`}
                style={{ left: `${uvPercent}%` }}
              />
            </div>
            <div className="inst-uv-ticks">
              <span>0 Low</span>
              <span>3 Mod</span>
              <span>6 High</span>
              <span>8 V.High</span>
              <span>11+ Ext</span>
            </div>
          </div>

          <div className="m-last-history">
            <Clock size={12} />
            <span>
              {lastUv && lastUvSummaryText
                ? `Riwayat terakhir: ${lastUvSummaryText} · ${formatTimestamp(lastUv.createdAt)}`
                : "Riwayat terakhir: Belum ada data UV"}
            </span>
          </div>
        </article>

        {/* MODULE D: GNSS / GPS Receiver Console */}
        <article className={`inst-module ${!isOnline ? "is-offline" : ""}`}>
          <div className="inst-module-head">
            <div className="inst-module-id">
              <span className="inst-badge-icon icon-gps">
                <Satellite size={15} />
              </span>
              <div>
                <h3>Receiver GNSS / GPS · u-blox NEO</h3>
                <small>Koordinat Geospasial & Status Lock Satelit</small>
              </div>
            </div>
            <a href="#gps" className="inst-jump">
              Lihat Peta <ArrowDownRight size={13} />
            </a>
          </div>

          <div className="inst-gps-body">
            <div className="inst-gps-coords">
              <div>
                <span>LATITUDE</span>
                <strong className={!isOnline || !gpsPosition ? "m-na" : ""}>
                  {!isOnline
                    ? "0.000000"
                    : gpsPosition
                    ? gpsPosition.latitude.toFixed(6)
                    : "—"}
                </strong>
              </div>
              <div>
                <span>LONGITUDE</span>
                <strong className={!isOnline || !gpsPosition ? "m-na" : ""}>
                  {!isOnline
                    ? "0.000000"
                    : gpsPosition
                    ? gpsPosition.longitude.toFixed(6)
                    : "—"}
                </strong>
              </div>
            </div>

            <div className="inst-gps-signal">
              <div className="inst-sat-bars" title="Kekuatan jumlah satelit GNSS">
                {[1, 2, 3, 4, 5].map((lvl) => (
                  <span
                    key={lvl}
                    className={satBars >= lvl ? "lit" : ""}
                    style={{ height: `${lvl * 5 + 4}px` }}
                  />
                ))}
              </div>
              <small>
                {!isOnline
                  ? "0 satelit (Offline)"
                  : gpsPosition
                  ? gpsPosition.satellites !== null
                    ? `${gpsPosition.satellites} satelit · Fix Aktif`
                    : "GPS Fix Aktif"
                  : EMPTY_MESSAGES.gpsWaiting}
              </small>
              {gpsPosition && (
                <button
                  type="button"
                  className="inst-copy-btn"
                  onClick={() => void copyCoordinates()}
                >
                  {copiedGps ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copiedGps ? "Tersalin" : "Salin"}</span>
                </button>
              )}
            </div>
          </div>

          <div className="m-last-history">
            <Clock size={12} />
            <span>
              {gpsPosition
                ? `Riwayat terakhir: ${gpsPosition.latitude.toFixed(5)}, ${gpsPosition.longitude.toFixed(5)} · ${formatTimestamp(gpsPosition.updatedAt)}`
                : "Riwayat terakhir: Belum ada fix GPS"}
            </span>
          </div>
        </article>
      </div>

      {/* ROW 3: Sistem Daya & Baterai 2S Li-Ion (GPIO 36) */}
      <article className={`inst-module inst-module-battery ${!isOnline ? "is-offline" : ""}`}>
        <div className="inst-module-head">
          <div className="inst-module-id">
            <span className="inst-badge-icon icon-bat">
              <BatteryCharging size={15} />
            </span>
            <div>
              <h3>Sistem Daya & Baterai · VBAT GPIO 36</h3>
              <small>Monitor Tegangan 2S Li-Ion (6.0–8.4 V) & Suplai USB 5 V</small>
            </div>
          </div>
          <span className={`m-bat-chip tone-${batteryDisplay.tone}`}>
            {batteryDisplay.badgeText}
          </span>
        </div>

        <div className="m-bat-deck-body">
          <div className="m-bat-deck-readout">
            <BatteryIconGraphic
              tone={batteryDisplay.tone}
              fillPct={batteryDisplay.fillPct}
              size="lg"
            />
            <div>
              <strong
                className={
                  batteryDisplay.tone === "offline" || batteryDisplay.tone === "empty"
                    ? "m-na"
                    : ""
                }
              >
                {batteryDisplay.voltageText}
              </strong>
              <span>
                {batteryDisplay.percentText} · {batteryDisplay.modeLabel}
              </span>
            </div>
          </div>

          <div className="m-bat-deck-scale">
            <div className="m-bat-scale-track">
              <span
                className={`m-bat-bar-fill tone-${batteryDisplay.tone}`}
                style={{ width: `${batteryDisplay.fillPct}%` }}
              />
              <i
                className="m-bat-threshold-pin"
                style={{ left: "25%" }}
                title="Ambang baterai lemah: 6.60 V (25%)"
              />
            </div>
            <div className="m-bat-scale-ticks">
              <span>6.0 V (0%)</span>
              <span>6.6 V Lemah</span>
              <span>7.2 V (50%)</span>
              <span>7.8 V (75%)</span>
              <span>8.4 V (100%)</span>
            </div>
          </div>

          <div className="m-bat-deck-spark">
            <small>Tren Tegangan (VBAT)</small>
            <MiniSparkline values={batterySpark} color="#15803d" height={30} />
          </div>
        </div>

        <div className="m-last-history">
          <Clock size={12} />
          <span>{batteryDisplay.subText}</span>
        </div>
      </article>
    </section>
  );
}
