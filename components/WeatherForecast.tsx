"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudSun,
  Compass,
  Droplets,
  Flame,
  MapPin,
  Moon,
  RefreshCw,
  Sun,
  Wind,
} from "lucide-react";
import { createBrowserSupabase } from "@/lib/supabase/client";
import type {
  ForecastHourSlot,
  MeteoraForecastReport,
  WeatherIconKind,
} from "@/lib/forecast/engine";
import { formatTimestamp } from "@/lib/telemetry/utils";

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
          <Sun size={size} strokeWidth={1.7} />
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

export default function WeatherForecast({ deviceId }: { deviceId: string }) {
  const [report, setReport] = useState<MeteoraForecastReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeDay, setActiveDay] = useState<0 | 1 | 2>(0);
  const [selectedSlot, setSelectedSlot] = useState<ForecastHourSlot | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);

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
      if (!res.ok) throw new Error(json.error || "Gagal memuat prakiraan lokal.");

      setReport(json as MeteoraForecastReport);
      const firstDay = (json as MeteoraForecastReport).days?.[0];
      setSelectedSlot(firstDay?.slots?.[0] ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat prakiraan.");
    } finally {
      setLoading(false);
    }
  }, [deviceId]);

  useEffect(() => {
    void loadForecast();
  }, [loadForecast]);

  function selectDay(offset: 0 | 1 | 2) {
    setActiveDay(offset);
    const dayObj = report?.days.find((d) => d.dayOffset === offset);
    setSelectedSlot(dayObj?.slots?.[0] ?? null);
    if (stripRef.current) stripRef.current.scrollTo({ left: 0, behavior: "smooth" });
  }

  function scrollStrip(dir: -1 | 1) {
    stripRef.current?.scrollBy({ left: dir * 240, behavior: "smooth" });
  }

  const currentDay = report?.days.find((d) => d.dayOffset === activeDay) ?? null;
  const heroSlot = selectedSlot ?? currentDay?.slots?.[0] ?? null;

  return (
    <section className="m-panel wf-panel" id="forecast">
      <div className="m-panel-head m-panel-head-wrap">
        <div>
          <span className="wf-kicker">METEORA LOCAL WEATHER FORECAST</span>
          <h2>Prakiraan Cuaca Lokal (Hari Ini, Besok, Lusa)</h2>
          <p>Estimasi berdasarkan data historis sensor METEORA.</p>
        </div>

        <div className="wf-head-actions">
          <span className="wf-gps-chip">
            <MapPin size={13} />
            {report?.gps
              ? `${report.gps.latitude.toFixed(4)}, ${report.gps.longitude.toFixed(4)}`
              : "Lokasi GPS belum tersedia"}
          </span>
          <button
            type="button"
            className="m-btn m-btn-secondary"
            onClick={() => void loadForecast()}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? "spin" : ""} />
            <span>Perbarui</span>
          </button>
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
        /* Concise BMKG-inspired Hero Banner when data is empty/insufficient */
        <div className="wf-hero-banner is-empty">
          <div className="wf-hero-icon-big">
            <WeatherAnimatedIcon kind="unknown" size={64} />
          </div>
          <div className="wf-hero-main">
            <span className="wf-hero-kicker">PRAKIRAAN LOKAL</span>
            <div className="wf-hero-temp-row">
              <strong>— °C</strong>
              <span className="wf-hero-cond">
                {report.totalRecords === 0
                  ? "Belum bisa diprediksi dikarenakan data kosong."
                  : `Belum bisa diprediksi — data historis belum mencukupi (${report.hourlyBuckets}/${report.requiredHourlyBuckets} jam valid).`}
              </span>
            </div>
            <div className="wf-hero-pills">
              <span>
                <Droplets size={13} /> Kelembapan: <b>—</b>
              </span>
              <span>
                <Wind size={13} /> Angin: <b>—</b>
              </span>
              <span>
                <Compass size={13} /> Arah Angin: <b>—</b>
              </span>
            </div>
          </div>
        </div>
      ) : report && report.sufficient ? (
        <>
          {/* BMKG-style Top Hero Summary Banner with Large Animated Weather Icon */}
          <div className="wf-hero-banner">
            <div className="wf-hero-icon-big">
              <WeatherAnimatedIcon
                kind={heroSlot?.icon ?? "partly-cloudy"}
                size={68}
                hourOfDay={heroSlot?.hourOfDay}
              />
            </div>
            <div className="wf-hero-main">
              <span className="wf-hero-kicker">
                {currentDay?.dayLabel.toUpperCase()} · {heroSlot?.wibHourLabel}
              </span>
              <div className="wf-hero-temp-row">
                <strong>
                  {heroSlot?.temperature !== null && heroSlot?.temperature !== undefined
                    ? `${heroSlot.temperature.toFixed(0)} °C`
                    : "—"}
                </strong>
                <span className="wf-hero-cond">
                  {heroSlot?.conditionLabel ?? "—"}
                  {report.gps
                    ? ` · ${report.gps.latitude.toFixed(3)}, ${report.gps.longitude.toFixed(3)}`
                    : ""}
                </span>
              </div>
              <div className="wf-hero-pills">
                <span>
                  <Droplets size={13} /> Kelembapan:{" "}
                  <b>
                    {heroSlot?.humidity !== null && heroSlot?.humidity !== undefined
                      ? `${heroSlot.humidity.toFixed(0)}%`
                      : "—"}
                  </b>
                </span>
                <span>
                  <Wind size={13} /> Kecepatan Angin:{" "}
                  <b>
                    {heroSlot?.windSpeed !== null && heroSlot?.windSpeed !== undefined
                      ? `${heroSlot.windSpeed.toFixed(1)} m/s`
                      : "—"}
                  </b>
                </span>
                <span>
                  <Compass size={13} /> Arah Angin:{" "}
                  <b>
                    {heroSlot?.windDirectionCode
                      ? `${heroSlot.windDirectionCode} (${heroSlot.windDirectionDeg}°)`
                      : "—"}
                  </b>
                </span>
              </div>
            </div>
          </div>

          {/* Day Selector Tabs */}
          <div className="wf-day-tabs">
            {report.days.map((d) => (
              <button
                key={d.dayOffset}
                type="button"
                className={`wf-day-tab ${activeDay === d.dayOffset ? "active" : ""}`}
                onClick={() => selectDay(d.dayOffset)}
              >
                <div className="wf-day-tab-top">
                  <strong>{d.dayLabel}</strong>
                  <small>{d.displayDate}</small>
                </div>
                <div className="wf-day-tab-mid">
                  <WeatherAnimatedIcon kind={d.icon} size={22} hourOfDay={12} />
                  <span>{d.dominantCondition}</span>
                </div>
                <div className="wf-day-tab-range">
                  <span>
                    {d.tempMin !== null && d.tempMax !== null
                      ? `${d.tempMin.toFixed(0)}°–${d.tempMax.toFixed(0)}°C`
                      : "—"}
                  </span>
                  <span>{d.humAvg !== null ? `RH ${d.humAvg}%` : ""}</span>
                </div>
              </button>
            ))}
          </div>

          {/* Hourly Forecast Table (BMKG-style horizontal scroll) */}
          <div className="wf-hourly-head">
            <h3>
              Prakiraan per Jam (WIB) — {currentDay?.displayDate}
            </h3>
            <div className="wf-scroll-btns">
              <button
                type="button"
                className="m-icon-btn"
                onClick={() => scrollStrip(-1)}
                aria-label="Jam sebelumnya"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className="m-icon-btn"
                onClick={() => scrollStrip(1)}
                aria-label="Jam berikutnya"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          <div className="wf-hourly-strip" ref={stripRef}>
            {currentDay?.slots.map((slot) => {
              const isSelected = heroSlot?.isoTime === slot.isoTime;
              return (
                <button
                  key={slot.isoTime}
                  type="button"
                  className={`wf-hour-card ${isSelected ? "selected" : ""}`}
                  onClick={() => setSelectedSlot(slot)}
                >
                  <span className="wf-hour-time">
                    {slot.wibHourLabel.replace(" WIB", "")}
                  </span>
                  <WeatherAnimatedIcon
                    kind={slot.icon}
                    size={28}
                    hourOfDay={slot.hourOfDay}
                  />
                  <strong className="wf-hour-temp">
                    {slot.temperature !== null
                      ? `${slot.temperature.toFixed(0)}°`
                      : "—"}
                  </strong>
                  <span className="wf-hour-hum">
                    {slot.humidity !== null ? `${slot.humidity.toFixed(0)}%` : "—"}
                  </span>
                  <div className="wf-hour-wind-row">
                    <b>
                      {slot.windSpeed !== null
                        ? `${slot.windSpeed.toFixed(1)} m/s`
                        : "—"}
                    </b>
                    <small>{slot.windDirectionCode ?? "—"}</small>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="wf-model-footer">
            <span>
              Model: <b>{report.modelName}</b>
            </span>
            <span>
              Data latih: <b>{report.totalRecords} record</b> ({report.hourlyBuckets} jam)
            </span>
            <span>
              Dibuat: {formatTimestamp(report.generatedAt)}
            </span>
          </div>
        </>
      ) : null}
    </section>
  );
}
