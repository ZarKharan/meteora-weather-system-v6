"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Cloud,
  CloudRain,
  CloudSun,
  Compass,
  Droplets,
  Flame,
  MapPin,
  Moon,
  Sun,
  Wind,
} from "lucide-react";
import { createBrowserSupabase } from "@/lib/supabase/client";
import type {
  MeteoraForecastReport,
  WeatherIconKind,
} from "@/lib/forecast/engine";
import { useReverseGeocode } from "@/lib/telemetry/useReverseGeocode";
import { formatTimestamp } from "@/lib/telemetry/utils";

interface ShortTermSlot {
  offsetMin: number;
  label: string;
  clockWib: string;
  hourOfDay: number;
  temperature: number | null;
  humidity: number | null;
  windSpeed: number | null;
  windDirectionDeg: number | null;
  windDirectionCode: string | null;
  conditionLabel: string;
  icon: WeatherIconKind;
}

function isNightWib(hourOfDay?: number): boolean {
  const h =
    typeof hourOfDay === "number"
      ? hourOfDay
      : (new Date().getUTCHours() + 7) % 24;
  return h < 6 || h >= 18;
}

function WeatherAnimatedIcon({
  kind,
  size = 26,
  hourOfDay,
}: {
  kind: WeatherIconKind;
  size?: number;
  hourOfDay?: number;
}) {
  const night = isNightWib(hourOfDay);
  if (night && (kind === "sunny" || kind === "unknown" || kind === "partly-cloudy")) {
    return (
      <span className="wf-icon wf-moon">
        <Moon size={size} strokeWidth={1.6} />
      </span>
    );
  }
  switch (kind) {
    case "sunny":
      return (
        <span className="wf-icon wf-sunny">
          <Sun size={size} strokeWidth={1.7} />
        </span>
      );
    case "partly-cloudy":
      return (
        <span className="wf-icon wf-partly">
          <CloudSun size={size} strokeWidth={1.7} />
        </span>
      );
    case "cloudy":
      return (
        <span className="wf-icon wf-cloudy">
          <Cloud size={size} strokeWidth={1.7} />
        </span>
      );
    case "windy":
      return (
        <span className="wf-icon wf-windy">
          <Wind size={size} strokeWidth={1.7} />
        </span>
      );
    case "hot":
      return (
        <span className="wf-icon wf-hot">
          <Flame size={size} strokeWidth={1.7} />
        </span>
      );
    case "dry":
      return (
        <span className="wf-icon wf-dry">
          <CloudRain size={size} strokeWidth={1.7} />
        </span>
      );
    default:
      return (
        <span className="wf-icon wf-cloudy">
          <CloudSun size={size} strokeWidth={1.6} />
        </span>
      );
  }
}

function lerpNullable(a: number | null, b: number | null, t: number): number | null {
  if (a === null && b === null) return null;
  if (a === null) return b;
  if (b === null) return a;
  return a + (b - a) * t;
}

export default function WeatherForecast({ deviceId }: { deviceId: string }) {
  const [report, setReport] = useState<MeteoraForecastReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedOffset, setSelectedOffset] = useState<number>(0);

  const geoPlace = useReverseGeocode(
    report?.gps?.latitude,
    report?.gps?.longitude
  );

  const loadForecast = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const {
        data: { session },
      } = await createBrowserSupabase().auth.getSession();
      if (!session) throw new Error("Sesi login berakhir.");

      const res = await fetch(
        `/api/forecast?device_id=${encodeURIComponent(deviceId)}`,
        {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: "no-store",
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal memuat prediksi lokal.");
      setReport(json as MeteoraForecastReport);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat prediksi.");
    } finally {
      setLoading(false);
    }
  }, [deviceId]);

  useEffect(() => {
    void loadForecast();
  }, [loadForecast]);

  // Build 1-hour maximum short-term nowcast slots (Sekarang, +15m, +30m, +45m, +60m)
  const oneHourSlots = useMemo<ShortTermSlot[]>(() => {
    const todaySlots = report?.days?.[0]?.slots ?? [];
    if (todaySlots.length === 0) return [];
    const s0 = todaySlots[0];
    const s1 = todaySlots[1] ?? s0;
    const baseMs = Date.now();
    const offsets = [0, 15, 30, 45, 60];

    return offsets.map((min) => {
      const ratio = min / 60;
      const dt = new Date(baseMs + min * 60 * 1000);
      const clockWib = dt
        .toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        })
        .replace(/\./g, ":");
      const hourWib = (dt.getUTCHours() + 7) % 24;
      const src = ratio < 0.5 ? s0 : s1;
      return {
        offsetMin: min,
        label: min === 0 ? "Sekarang" : `+${min} mnt`,
        clockWib,
        hourOfDay: hourWib,
        temperature: lerpNullable(s0.temperature, s1.temperature, ratio),
        humidity: lerpNullable(s0.humidity, s1.humidity, ratio),
        windSpeed: lerpNullable(s0.windSpeed, s1.windSpeed, ratio),
        windDirectionDeg: src.windDirectionDeg,
        windDirectionCode: src.windDirectionCode,
        conditionLabel: src.conditionLabel,
        icon: src.icon,
      };
    });
  }, [report]);

  const heroSlot =
    oneHourSlots.find((s) => s.offsetMin === selectedOffset) ??
    oneHourSlots[0] ??
    null;

  return (
    <section className="m-panel wf-panel" id="forecast">
      <div className="m-panel-head m-panel-head-wrap">
        <div>
          <span className="wf-kicker">NOWCASTING · MAKS 1 JAM</span>
          <h2>Prediksi Cuaca (1 Jam Ke Depan)</h2>
          <p>Estimasi jangka pendek berbasis tren sensor lokal METEORA.</p>
        </div>

        <div className="wf-head-actions">
          <span className="wf-gps-chip">
            <MapPin size={13} />
            {geoPlace
              ? geoPlace.shortName
              : report?.gps
              ? `${report.gps.latitude.toFixed(4)}, ${report.gps.longitude.toFixed(4)}`
              : "Lokasi GPS belum tersedia"}
          </span>
        </div>
      </div>

      {error && (
        <div className="m-alert m-alert-error" role="alert">
          {error}
        </div>
      )}

      {loading && !report ? (
        <div className="wf-skeleton-grid" aria-busy="true">
          <div className="wf-skeleton-card" />
          <div className="wf-skeleton-card" />
          <div className="wf-skeleton-card" />
        </div>
      ) : report && !report.sufficient ? (
        <div className="wf-hero-banner is-empty">
          <div className="wf-hero-icon-big">
            <WeatherAnimatedIcon kind="unknown" size={60} />
          </div>
          <div className="wf-hero-main">
            <span className="wf-hero-kicker">PREDIKSI 1 JAM</span>
            <div className="wf-hero-temp-row">
              <strong>— °C</strong>
              <span className="wf-hero-cond">
                {report.totalRecords === 0
                  ? "Menunggu data sensor untuk mulai prediksi."
                  : `Data historis sedang dikumpulkan (${report.hourlyBuckets}/${report.requiredHourlyBuckets} jam).`}
              </span>
            </div>
          </div>
        </div>
      ) : report && report.sufficient && heroSlot ? (
        <>
          <div className="wf-hero-banner">
            <div className="wf-hero-icon-big">
              <WeatherAnimatedIcon
                kind={heroSlot.icon}
                size={64}
                hourOfDay={heroSlot.hourOfDay}
              />
            </div>
            <div className="wf-hero-main">
              <span className="wf-hero-kicker">
                {heroSlot.label.toUpperCase()} · {heroSlot.clockWib} WIB
              </span>
              <div className="wf-hero-temp-row">
                <strong>
                  {heroSlot.temperature !== null
                    ? `${heroSlot.temperature.toFixed(1)}°`
                    : "—"}
                </strong>
                <span className="wf-hero-cond">
                  {heroSlot.conditionLabel}
                  {geoPlace ? ` · ${geoPlace.shortName}` : ""}
                </span>
              </div>
              <div className="wf-hero-pills">
                <span>
                  <Droplets size={13} /> RH:{" "}
                  <b>
                    {heroSlot.humidity !== null
                      ? `${heroSlot.humidity.toFixed(0)}%`
                      : "—"}
                  </b>
                </span>
                <span>
                  <Wind size={13} /> Angin:{" "}
                  <b>
                    {heroSlot.windSpeed !== null
                      ? `${heroSlot.windSpeed.toFixed(1)} m/s`
                      : "—"}
                  </b>
                </span>
                <span>
                  <Compass size={13} /> Arah:{" "}
                  <b>{heroSlot.windDirectionCode ?? "—"}</b>
                </span>
              </div>
            </div>
          </div>

          {/* 1-Hour Max Nowcasting Strip (5 slots: Sekarang, +15, +30, +45, +60 mnt) */}
          <div className="wf-onehour-grid">
            {oneHourSlots.map((slot) => {
              const isSelected = heroSlot.offsetMin === slot.offsetMin;
              return (
                <button
                  key={slot.offsetMin}
                  type="button"
                  className={`wf-hour-card ${isSelected ? "selected" : ""}`}
                  onClick={() => setSelectedOffset(slot.offsetMin)}
                >
                  <span className="wf-hour-time">{slot.label}</span>
                  <small className="wf-hour-clock">{slot.clockWib}</small>
                  <WeatherAnimatedIcon
                    kind={slot.icon}
                    size={26}
                    hourOfDay={slot.hourOfDay}
                  />
                  <strong className="wf-hour-temp">
                    {slot.temperature !== null
                      ? `${slot.temperature.toFixed(1)}°`
                      : "—"}
                  </strong>
                  <span className="wf-hour-hum">
                    {slot.humidity !== null
                      ? `${slot.humidity.toFixed(0)}%`
                      : "—"}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="wf-model-footer">
            <span>
              Horizon: <b>Maks. 60 Menit</b>
            </span>
            <span>
              Data latih: <b>{report.totalRecords} record</b>
            </span>
            <span>Diperbarui: {formatTimestamp(report.generatedAt, false)}</span>
          </div>
        </>
      ) : null}
    </section>
  );
}
