"use client";

import { useMemo, useState, type CSSProperties } from "react";
import {
  AlertTriangle,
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
import { useReverseGeocode } from "@/lib/telemetry/useReverseGeocode";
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

function getTempComfort(temp: number): string {
  if (temp < 20) return "Sejuk";
  if (temp < 27) return "Nyaman";
  if (temp < 32) return "Hangat";
  if (temp < 36) return "Panas";
  return "Sangat Panas";
}

function getHumidityComfort(rh: number): string {
  if (rh < 40) return "Kering";
  if (rh < 65) return "Ideal";
  if (rh < 80) return "Lembap";
  return "Sangat Lembap";
}

function calcDewPointC(tempC: number | null, rh: number | null): number | null {
  if (tempC === null || rh === null || rh <= 0) return null;
  const gamma = Math.log(rh / 100) + (17.625 * tempC) / (243.04 + tempC);
  return (243.04 * gamma) / (17.625 - gamma);
}

function getBeaufortLabel(ms: number): string {
  if (ms < 0.3) return "Tenang";
  if (ms < 1.6) return "Sepoi Lemah";
  if (ms < 3.4) return "Sepoi Ringan";
  if (ms < 5.5) return "Sepoi Sedang";
  if (ms < 8.0) return "Angin Sedang";
  return "Angin Kencang";
}

function ThermometerColumn({
  temp,
  disabled,
}: {
  temp: number | null;
  disabled: boolean;
}) {
  const ratio = disabled || temp === null ? 0 : clamp((temp - 10) / 35, 0.05, 1);
  const tubeTop = 10;
  const tubeH = 44;
  const fillH = tubeH * ratio;
  const fillY = tubeTop + (tubeH - fillH);
  const color =
    disabled || temp === null
      ? "var(--m-border-strong)"
      : temp < 22
      ? "#06b6d4"
      : temp < 28
      ? "#10b981"
      : temp < 33
      ? "#f59e0b"
      : "#ef4444";

  return (
    <svg viewBox="0 0 36 74" className="pro-thermo-svg" aria-hidden="true">
      <defs>
        <linearGradient id="mThermoGrad" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#06b6d4" />
          <stop offset="45%" stopColor="#10b981" />
          <stop offset="75%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#ef4444" />
        </linearGradient>
      </defs>
      {/* Glass outer stem */}
      <rect x="13" y="8" width="10" height="48" rx="5" fill="var(--m-surface)" stroke="var(--m-border-strong)" strokeWidth="1.4" />
      {/* Scale ticks */}
      <line x1="25" y1="14" x2="29" y2="14" stroke="var(--m-text-muted)" strokeWidth="1.2" opacity="0.6" />
      <line x1="25" y1="26" x2="28" y2="26" stroke="var(--m-text-muted)" strokeWidth="1.1" opacity="0.45" />
      <line x1="25" y1="38" x2="29" y2="38" stroke="var(--m-text-muted)" strokeWidth="1.2" opacity="0.6" />
      <line x1="25" y1="50" x2="28" y2="50" stroke="var(--m-text-muted)" strokeWidth="1.1" opacity="0.45" />
      {/* Liquid column */}
      <rect
        x="15.5"
        y={fillY}
        width="5"
        height={fillH + 6}
        rx="2.5"
        fill={disabled ? "var(--m-border-strong)" : "url(#mThermoGrad)"}
        className="pro-svg-smooth"
      />
      {/* Bulb */}
      <circle cx="18" cy="60" r="9.5" fill="var(--m-surface)" stroke="var(--m-border-strong)" strokeWidth="1.4" />
      <circle cx="18" cy="60" r="6.8" fill={color} className="pro-svg-smooth" />
      <circle cx="15.8" cy="57.8" r="1.8" fill="rgba(255,255,255,0.45)" />
    </svg>
  );
}

function HumidityDropletGauge({
  humidity,
  disabled,
}: {
  humidity: number | null;
  disabled: boolean;
}) {
  const pct = disabled || humidity === null ? 0 : clamp(humidity, 0, 100);
  // Droplet path spans y=6..68 (height 62)
  const fillTop = 68 - (pct / 100) * 58;

  return (
    <svg viewBox="0 0 60 74" className="pro-drop-svg" aria-hidden="true">
      <defs>
        <clipPath id="mDropClip">
          <path d="M30 6 C30 6 10 31 10 47 C10 58.6 19 68 30 68 C41 68 50 58.6 50 47 C50 31 30 6 30 6 Z" />
        </clipPath>
        <linearGradient id="mWaterGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#1d4ed8" />
        </linearGradient>
      </defs>
      <path
        d="M30 6 C30 6 10 31 10 47 C10 58.6 19 68 30 68 C41 68 50 58.6 50 47 C50 31 30 6 30 6 Z"
        fill="var(--m-surface)"
        stroke="var(--m-border-strong)"
        strokeWidth="1.6"
      />
      <g clipPath="url(#mDropClip)">
        <g
          className="pro-water-level"
          style={{ transform: `translateY(${fillTop}px)` }}
        >
          <path
            className="pro-water-wave"
            d="M-30 2 Q-15 -3 0 2 T30 2 T60 2 T90 2 L90 74 L-30 74 Z"
            fill={disabled ? "var(--m-border-strong)" : "url(#mWaterGrad)"}
            opacity="0.88"
          />
          <path
            className="pro-water-wave-back"
            d="M-30 4 Q-15 8 0 4 T30 4 T60 4 T90 4 L90 74 L-30 74 Z"
            fill={disabled ? "var(--m-border)" : "#0ea5e9"}
            opacity="0.4"
          />
        </g>
      </g>
      {/* Subtle glass highlight */}
      <path
        d="M20 42 C18.5 48 20 55 24 59"
        fill="none"
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function WindStreamLines({
  speedMs,
  disabled,
}: {
  speedMs: number | null;
  disabled: boolean;
}) {
  const spd = disabled || speedMs === null ? 0 : Math.max(0, speedMs);
  const active = !disabled && spd >= 0.15;
  // Faster animation duration as wind speed increases (3.2s gentle -> 0.65s strong)
  const durationSec = active
    ? Math.max(0.65, Math.min(3.2, 3.0 - spd * 0.28))
    : 0;
  const color = disabled
    ? "var(--m-border-strong)"
    : spd < 0.3
    ? "#38bdf8"
    : spd < 3.4
    ? "#10b981"
    : spd < 8.0
    ? "#f59e0b"
    : "#ef4444";

  const animStyle = (mult: number): CSSProperties =>
    active
      ? {
          animation: `proWindFlow ${(durationSec * mult).toFixed(2)}s linear infinite`,
        }
      : {};

  return (
    <svg viewBox="0 0 76 64" className="pro-wind-svg" aria-hidden="true">
      {/* Subtle static guide tracks */}
      <g fill="none" stroke="var(--m-border-strong)" strokeWidth="3" strokeLinecap="round" opacity="0.35">
        <path d="M6 20 Q22 14 38 20 T58 14 C64 11 66 19 60 22" />
        <path d="M4 34 Q24 27 44 34 T68 32" />
        <path d="M10 48 Q26 42 42 48 T56 54 C61 56 64 49 58 46" />
      </g>

      {/* Active flowing 3 wavy wind streams */}
      <g fill="none" stroke={color} strokeWidth="3.2" strokeLinecap="round" className="pro-svg-smooth">
        <path
          d="M6 20 Q22 14 38 20 T58 14 C64 11 66 19 60 22"
          strokeDasharray={active ? "48 26" : "none"}
          opacity={disabled ? 0.35 : spd < 0.3 ? 0.55 : 0.95}
          style={animStyle(1.0)}
        />
        <path
          d="M4 34 Q24 27 44 34 T68 32"
          strokeDasharray={active ? "54 24" : "none"}
          opacity={disabled ? 0.35 : spd < 0.3 ? 0.7 : 1}
          style={animStyle(0.84)}
        />
        <path
          d="M10 48 Q26 42 42 48 T56 54 C61 56 64 49 58 46"
          strokeDasharray={active ? "44 28" : "none"}
          opacity={disabled ? 0.35 : spd < 1.2 ? 0.45 : 0.92}
          style={animStyle(1.15)}
        />
      </g>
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
  const geoPlace = useReverseGeocode(
    gpsPosition?.latitude,
    gpsPosition?.longitude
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

  const sensorFaults = useMemo(() => {
    if (!isOnline || !latestData) {
      return {
        sht31: false,
        windVane: false,
        gps: false,
        uv: false,
        list: [] as string[],
      };
    }
    const sht31 =
      !isFiniteNumber(latestData.temperature) ||
      !isFiniteNumber(latestData.humidity);
    const windVane = !isFiniteNumber(latestData.wind_direction);
    const gps =
      latestData.satellites === null || latestData.satellites === undefined;
    const uv =
      latestData.uv_calibrated !== false && !isFiniteNumber(latestData.uv_index);

    const list: string[] = [];
    if (sht31) list.push("SHT31 (Suhu & Kelembapan)");
    if (windVane) list.push("Wind Vane (Arah Angin)");
    if (gps) list.push("GPS u-blox NEO");
    if (uv) list.push("GUVA-S12SD (Radiasi UV)");

    return { sht31, windVane, gps, uv, list };
  }, [isOnline, latestData]);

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
            <h2>Sensor Live</h2>
            {!isOnline ? (
              <span className="m-offline-tag">OFFLINE</span>
            ) : (
              <span className="inst-live-chip">
                <Radio size={12} />
                {realtimeConnected ? "Realtime" : "Live"}
              </span>
            )}
          </div>
          <p className="inst-subtitle">
            {latestData?.created_at
              ? `Update: ${formatTimestamp(latestData.created_at)}`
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

      {sensorFaults.list.length > 0 && (
        <div className="inst-fault-banner" role="alert">
          <div className="inst-fault-banner-icon">
            <AlertTriangle size={18} />
          </div>
          <div className="inst-fault-banner-body">
            <strong>
              SENSOR FAULT TERDETEKSI · {sensorFaults.list.join(", ")} tidak merespons
            </strong>
            <small>
              Indikator LED 3 pada alat menyala. Periksa konektor/kabel sensor — sistem pulih otomatis tanpa reset saat terpasang kembali.
            </small>
          </div>
        </div>
      )}

      {/* ROW 1: Atmospheric Console (SHT31) + Wind Dynamics (Anemometer & Wind Vane) */}
      <div className="inst-bento-top">
        {/* MODULE A: SHT31 Thermal + Hygrometer Dual Console */}
        <article className={`inst-module ${!isOnline ? "is-offline" : ""} ${sensorFaults.sht31 ? "is-fault" : ""}`}>
          <div className="inst-module-head">
            <div className="inst-module-id">
              <span className="inst-badge-icon icon-temp">
                <Thermometer size={15} />
              </span>
              <div>
                <h3>Suhu & Kelembapan</h3>
                <small>SHT31</small>
              </div>
            </div>
            <div className="inst-head-right">
              {sensorFaults.sht31 && (
                <span className="inst-fault-pill">
                  <AlertTriangle size={11} /> Tercabut
                </span>
              )}
              <a href="/dashboard/charts" className="inst-jump">
                Grafik <ArrowDownRight size={13} />
              </a>
            </div>
          </div>

          <div className="inst-dual-split">
            {/* Temperature Sub-Instrument */}
            <div className="inst-sub-gauge">
              <div className="inst-sub-label">
                <Thermometer size={13} /> Suhu Udara
              </div>

              {viewMode === "instrument" ? (
                <div className="pro-visual-row">
                  <ThermometerColumn
                    temp={liveTemp}
                    disabled={!isOnline || liveTemp === null}
                  />
                  <div className="pro-visual-copy">
                    <div className="pro-metric-num">
                      <strong className={!isOnline || liveTemp === null ? "m-na" : ""}>
                        {!isOnline
                          ? "0.0"
                          : liveTemp !== null
                          ? liveTemp.toFixed(1)
                          : "—"}
                      </strong>
                      <span>°C</span>
                    </div>
                    <span className="pro-metric-pill">
                      {!isOnline
                        ? "Offline"
                        : liveTemp !== null
                        ? getTempComfort(liveTemp)
                        : "—"}
                    </span>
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
            </div>

            {/* Humidity Sub-Instrument */}
            <div className="inst-sub-gauge">
              <div className="inst-sub-label">
                <Droplets size={13} /> Kelembapan Relatif
              </div>

              {viewMode === "instrument" ? (
                <div className="pro-visual-row">
                  <HumidityDropletGauge
                    humidity={liveHum}
                    disabled={!isOnline || liveHum === null}
                  />
                  <div className="pro-visual-copy">
                    <div className="pro-metric-num pro-metric-hum">
                      <strong className={!isOnline || liveHum === null ? "m-na" : ""}>
                        {!isOnline
                          ? "0%"
                          : liveHum !== null
                          ? `${liveHum.toFixed(0)}%`
                          : "—"}
                      </strong>
                    </div>
                    <span className="pro-metric-pill">
                      {!isOnline
                        ? "Offline"
                        : liveHum !== null
                        ? (() => {
                            const dp = calcDewPointC(liveTemp, liveHum);
                            return dp !== null
                              ? `${getHumidityComfort(liveHum)} · Embun ${dp.toFixed(1)}°`
                              : getHumidityComfort(liveHum);
                          })()
                        : "—"}
                    </span>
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
            </div>
          </div>
        </article>

        {/* MODULE B: Wind Dynamics Console (Anemometer Speedometer + Wind Vane Dial) */}
        <article className={`inst-module ${!isOnline ? "is-offline" : ""} ${sensorFaults.windVane ? "is-fault" : ""}`}>
          <div className="inst-module-head">
            <div className="inst-module-id">
              <span className="inst-badge-icon icon-wind">
                <Wind size={15} />
              </span>
              <div>
                <h3>Angin</h3>
                <small>Anemometer & Wind Vane</small>
              </div>
            </div>
            <div className="inst-head-right">
              {sensorFaults.windVane && (
                <span className="inst-fault-pill">
                  <AlertTriangle size={11} /> Wind Vane Tercabut
                </span>
              )}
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
                <div className="pro-visual-row">
                  <WindStreamLines
                    speedMs={liveWindCalibrated}
                    disabled={!isOnline || windDisplayVal.text === "—"}
                  />
                  <div className="pro-visual-copy">
                    <div className="pro-metric-num">
                      <strong className={!isOnline || windDisplayVal.text === "—" ? "m-na" : ""}>
                        {windDisplayVal.text}
                      </strong>
                      <span>{windDisplayVal.unit}</span>
                    </div>
                    <span className="pro-metric-pill">
                      {!isOnline
                        ? "Offline"
                        : liveWindCalibrated !== null
                        ? getBeaufortLabel(liveWindCalibrated)
                        : "Pulse"}
                    </span>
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
            </div>

            {/* Compact Live Wind Vector Compass */}
            <div className="inst-sub-gauge">
              <div className="inst-sub-label">
                <Compass size={13} /> Arah Angin
              </div>

              <div className="inst-mini-compass-wrap">
                <svg
                  viewBox="0 0 120 120"
                  className="inst-ring-svg"
                  style={{ width: 96, height: 96 }}
                  aria-hidden="true"
                >
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="var(--m-surface-2)"
                    stroke="var(--m-border-strong)"
                    strokeWidth="1.5"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="38"
                    fill="none"
                    stroke="var(--m-border)"
                    strokeDasharray="2 3"
                    strokeWidth="1"
                  />
                  {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
                    const rad = ((deg - 90) * Math.PI) / 180;
                    const r1 = deg % 90 === 0 ? 44 : 47;
                    const r2 = 51;
                    return (
                      <line
                        key={deg}
                        x1={60 + Math.cos(rad) * r1}
                        y1={60 + Math.sin(rad) * r1}
                        x2={60 + Math.cos(rad) * r2}
                        y2={60 + Math.sin(rad) * r2}
                        stroke={deg === 0 ? "#22c55e" : "var(--m-text-muted)"}
                        strokeWidth={deg % 90 === 0 ? 1.5 : 0.9}
                        opacity={deg % 90 === 0 ? 0.9 : 0.45}
                      />
                    );
                  })}
                  <text x="60" y="21" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#22c55e">N</text>
                  <text x="86" y="34" textAnchor="middle" fontSize="7" fontWeight="600" fill="var(--m-text-muted)">NE</text>
                  <text x="100" y="63" textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--m-text)">E</text>
                  <text x="86" y="90" textAnchor="middle" fontSize="7" fontWeight="600" fill="var(--m-text-muted)">SE</text>
                  <text x="60" y="106" textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--m-text)">S</text>
                  <text x="34" y="90" textAnchor="middle" fontSize="7" fontWeight="600" fill="var(--m-text-muted)">SW</text>
                  <text x="20" y="63" textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--m-text)">W</text>
                  <text x="34" y="34" textAnchor="middle" fontSize="7" fontWeight="600" fill="var(--m-text-muted)">NW</text>
                  {isOnline && windInfo ? (
                    <g
                      className="pro-compass-needle"
                      style={{
                        transform: `rotate(${windInfo.normalizedDegrees}deg)`,
                        transformOrigin: "60px 60px",
                      }}
                    >
                      <polygon points="60,23 54.5,60 65.5,60" fill="#16a34a" />
                      <polygon points="60,92 56.5,60 63.5,60" fill="var(--m-border-strong)" />
                      <circle cx="60" cy="60" r="4.5" fill="var(--m-surface)" stroke="#22c55e" strokeWidth="2" />
                    </g>
                  ) : (
                    <circle cx="60" cy="60" r="4.2" fill="var(--m-surface)" stroke="var(--m-border-strong)" strokeWidth="1.5" />
                  )}
                </svg>

                <div className="inst-dir-text">
                  <strong
                    className={
                      !isOnline || !windInfo ? "m-na" : ""
                    }
                  >
                    {!isOnline
                      ? "0°"
                      : windInfo
                      ? `${windInfo.code} · ${windInfo.normalizedDegrees.toFixed(0)}°`
                      : "—"}
                  </strong>
                  <small>
                    {!isOnline
                      ? "Offline"
                      : windInfo
                      ? windInfo.labelId
                      : "Menunggu arah"}
                  </small>
                </div>
              </div>
            </div>
          </div>
        </article>
      </div>

      {/* ROW 2: UV Radiometer Spectrum Bar + GNSS Satellite Console */}
      <div className="inst-bento-bottom">
        {/* MODULE C: UV Radiometer Spectrum Bar */}
        <article className={`inst-module ${!isOnline ? "is-offline" : ""} ${sensorFaults.uv ? "is-fault" : ""}`}>
          <div className="inst-module-head">
            <div className="inst-module-id">
              <span className="inst-badge-icon icon-uv">
                <Sun size={15} />
              </span>
              <div>
                <h3>Radiasi UV</h3>
                <small>GUVA-S12SD</small>
              </div>
            </div>
            <div className="inst-head-right">
              {sensorFaults.uv && (
                <span className="inst-fault-pill">
                  <AlertTriangle size={11} /> Fault
                </span>
              )}
              <a href="#uv" className="inst-jump">
                Kalibrasi <ArrowDownRight size={13} />
              </a>
            </div>
          </div>

          <div className="msn-uv-live-card">
            <div className="msn-uv-live-left">
              <strong
                className={`msn-uv-live-num ${
                  !isOnline ||
                  (!uvCategory &&
                    !isFiniteNumber(latestData?.uv_voltage) &&
                    !isFiniteNumber(latestData?.uv_raw))
                    ? "m-na"
                    : ""
                }`}
              >
                {!isOnline
                  ? "0"
                  : uvCategory
                  ? uvCategory.index.toFixed(uvCategory.index >= 10 ? 0 : 1)
                  : isFiniteNumber(latestData?.uv_voltage)
                  ? `${(latestData.uv_voltage * 3.35).toFixed(1)}`
                  : isFiniteNumber(latestData?.uv_raw)
                  ? `ADC ${latestData.uv_raw}`
                  : "—"}
              </strong>
              <span className="msn-uv-live-cat">
                {!isOnline
                  ? "Offline"
                  : uvCategory
                  ? uvCategory.labelId
                  : isFiniteNumber(latestData?.uv_voltage)
                  ? "GUVA-S12SD"
                  : "—"}
              </span>
            </div>

            {/* MSN Weather Vertical Rounded Pill Gauge */}
            <div className="msn-uv-live-tube" aria-label="Indikator UV vertikal WHO">
              <div
                className="msn-uv-live-fill"
                style={{
                  height: `${!isOnline ? 0 : Math.max(12, Math.min(100, uvPercent))}%`,
                  background: !uvCategory
                    ? "linear-gradient(180deg, #4ade80 0%, #16a34a 100%)"
                    : uvCategory.index < 3
                    ? "linear-gradient(180deg, #4ade80 0%, #16a34a 100%)"
                    : uvCategory.index < 6
                    ? "linear-gradient(180deg, #fde047 0%, #eab308 100%)"
                    : uvCategory.index < 8
                    ? "linear-gradient(180deg, #fb923c 0%, #ea580c 100%)"
                    : uvCategory.index < 11
                    ? "linear-gradient(180deg, #f87171 0%, #dc2626 100%)"
                    : "linear-gradient(180deg, #c084fc 0%, #7e22ce 100%)",
                }}
              />
            </div>
          </div>
        </article>

        {/* MODULE D: GNSS / GPS Receiver Console */}
        <article className={`inst-module ${!isOnline ? "is-offline" : ""} ${sensorFaults.gps ? "is-fault" : ""}`}>
          <div className="inst-module-head">
            <div className="inst-module-id">
              <span className="inst-badge-icon icon-gps">
                <Satellite size={15} />
              </span>
              <div>
                <h3>Lokasi GPS</h3>
                <small>
                  {sensorFaults.gps
                    ? "u-blox NEO · Tidak Merespons"
                    : isOnline && geoPlace
                    ? geoPlace.shortName
                    : "u-blox NEO"}
                </small>
              </div>
            </div>
            <div className="inst-head-right">
              {sensorFaults.gps && (
                <span className="inst-fault-pill">
                  <AlertTriangle size={11} /> GPS Tercabut
                </span>
              )}
              <a href="#gps" className="inst-jump">
                Lihat Peta <ArrowDownRight size={13} />
              </a>
            </div>
          </div>

          <div className="inst-gps-body">
            <div className="inst-gps-place-block">
              <span className="inst-gps-place-label">
                {isOnline && gpsPosition?.source === "wifi"
                  ? "LOKASI WI-FI"
                  : "LOKASI GPS"}
              </span>
              <strong
                className={`inst-gps-place-hero ${!isOnline || !gpsPosition ? "m-na" : ""}`}
                title={geoPlace?.fullName || ""}
              >
                {!isOnline
                  ? "Perangkat Offline"
                  : geoPlace
                  ? geoPlace.shortName
                  : gpsPosition
                  ? "Memuat nama lokasi…"
                  : "Menunggu GPS Fix"}
              </strong>
              <div className="inst-gps-coords-mini">
                <span>
                  Lat:{" "}
                  <b>
                    {!isOnline
                      ? "0.00000"
                      : gpsPosition
                      ? gpsPosition.latitude.toFixed(5)
                      : "—"}
                  </b>
                </span>
                <span>
                  Lng:{" "}
                  <b>
                    {!isOnline
                      ? "0.00000"
                      : gpsPosition
                      ? gpsPosition.longitude.toFixed(5)
                      : "—"}
                  </b>
                </span>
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
                  : gpsPosition?.source === "wifi"
                  ? "Lokasi Wi-Fi"
                  : gpsPosition
                  ? gpsPosition.satellites !== null
                    ? `${gpsPosition.satellites} satelit · Lokasi GPS`
                    : "Lokasi GPS"
                  : EMPTY_MESSAGES.gpsWaiting}
              </small>
              {isOnline && gpsPosition && (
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
        </article>
      </div>
    </section>
  );
}
