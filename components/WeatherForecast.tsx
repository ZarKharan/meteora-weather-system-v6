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
  Info,
  MapPin,
  RefreshCw,
  Sun,
  Thermometer,
  Wind,
} from "lucide-react";
import { createBrowserSupabase } from "@/lib/supabase/client";
import type {
  ForecastHourSlot,
  MeteoraForecastReport,
  WeatherIconKind,
} from "@/lib/forecast/engine";
import { formatTimestamp } from "@/lib/telemetry/utils";

function WeatherAnimatedIcon({
  kind,
  size = 26,
}: {
  kind: WeatherIconKind;
  size?: number;
}) {
  switch (kind) {
    case "sunny":
      return (
        <span className="wf-icon wf-sunny">
          <Sun size={size} />
        </span>
      );
    case "partly-cloudy":
      return (
        <span className="wf-icon wf-partly">
          <CloudSun size={size} />
        </span>
      );
    case "cloudy":
      return (
        <span className="wf-icon wf-cloudy">
          <Cloud size={size} />
        </span>
      );
    case "windy":
      return (
        <span className="wf-icon wf-windy">
          <Wind size={size} />
        </span>
      );
    case "hot":
      return (
        <span className="wf-icon wf-hot">
          <Flame size={size} />
        </span>
      );
    case "dry":
      return (
        <span className="wf-icon wf-dry">
          <Sun size={size} />
        </span>
      );
    default:
      return (
        <span className="wf-icon wf-unknown">
          <Cloud size={size} />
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
    stripRef.current?.scrollBy({ left: dir * 260, behavior: "smooth" });
  }

  const currentDay = report?.days.find((d) => d.dayOffset === activeDay) ?? null;

  return (
    <section className="m-panel wf-panel" id="forecast">
      <div className="m-panel-head m-panel-head-wrap">
        <div>
          <span className="wf-kicker">METEORA LOCAL WEATHER FORECAST</span>
          <h2>Prakiraan Cuaca Lokal (Hari Ini, Besok, Lusa)</h2>
          <p>Estimasi berdasarkan data historis sensor METEORA (bukan data BMKG).</p>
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
        <div className="wf-insufficient">
          <div className="wf-insuff-head">
            <Info size={18} />
            <div>
              <strong>{report.statusMessage}</strong>
              <p>
                Sistem tidak menghasilkan prakiraan buatan ketika data historis
                belum memadai. Kumpulkan minimal{" "}
                <b>{report.requiredHourlyBuckets} jam</b> data suhu & kelembapan
                valid dari sensor SHT31.
              </p>
            </div>
          </div>

          <div className="wf-meta-grid">
            <div>
              <span>Data Historis Terkumpul</span>
              <b>
                {report.totalRecords} rekaman ({report.hourlyBuckets} /{" "}
                {report.requiredHourlyBuckets} jam valid)
              </b>
            </div>
            <div>
              <span>Model Baseline</span>
              <b>{report.modelName}</b>
            </div>
            <div>
              <span>Periode Data</span>
              <b>
                {report.trainingStart && report.trainingEnd
                  ? `${formatTimestamp(report.trainingStart)} — ${formatTimestamp(report.trainingEnd)}`
                  : "Belum ada data"}
              </b>
            </div>
            <div>
              <span>Status Kualitas</span>
              <b>Belum mencukupi</b>
            </div>
          </div>

          <div className="wf-missing-list">
            <span>Parameter belum tersedia / terbatas:</span>
            <ul>
              {report.missingParameters.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : report && report.sufficient ? (
        <>
          {/* Day selector tabs (Hari Ini / Besok / Lusa) */}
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
                  <WeatherAnimatedIcon kind={d.icon} size={24} />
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

          {/* Hourly horizontal scroll bar (BMKG-inspired layout) */}
          <div className="wf-hourly-head">
            <h3>
              Prakiraan per Jam — {currentDay?.dayLabel} ({currentDay?.displayDate})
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
              const isSelected = selectedSlot?.isoTime === slot.isoTime;
              return (
                <button
                  key={slot.isoTime}
                  type="button"
                  className={`wf-hour-card ${isSelected ? "selected" : ""}`}
                  onClick={() => setSelectedSlot(slot)}
                >
                  <span className="wf-hour-time">{slot.wibHourLabel}</span>
                  <WeatherAnimatedIcon kind={slot.icon} size={28} />
                  <strong className="wf-hour-temp">
                    {slot.temperature !== null
                      ? `${slot.temperature.toFixed(1)}°C`
                      : "—"}
                  </strong>
                  <span className="wf-hour-cond">{slot.conditionLabel}</span>
                  <div className="wf-hour-mini">
                    <span>
                      <Droplets size={11} />{" "}
                      {slot.humidity !== null ? `${slot.humidity.toFixed(0)}%` : "—"}
                    </span>
                    <span>
                      <Wind size={11} />{" "}
                      {slot.windSpeed !== null ? `${slot.windSpeed.toFixed(1)} m/s` : "—"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Hour Detail Panel */}
          {selectedSlot && (
            <div className="wf-detail-card">
              <div className="wf-detail-head">
                <WeatherAnimatedIcon kind={selectedSlot.icon} size={32} />
                <div>
                  <strong>
                    {selectedSlot.wibHourLabel} · {selectedSlot.conditionLabel}
                  </strong>
                  <p>{selectedSlot.basisNote}</p>
                </div>
              </div>
              <div className="wf-detail-grid">
                <div>
                  <Thermometer size={14} />
                  <span>Suhu (Rentang Ketidakpastian)</span>
                  <b>
                    {selectedSlot.temperature !== null
                      ? `${selectedSlot.temperature.toFixed(1)} °C (${selectedSlot.tempLower}–${selectedSlot.tempUpper} °C)`
                      : "—"}
                  </b>
                </div>
                <div>
                  <Droplets size={14} />
                  <span>Kelembapan Relatif</span>
                  <b>
                    {selectedSlot.humidity !== null
                      ? `${selectedSlot.humidity.toFixed(0)}% (${selectedSlot.humLower}–${selectedSlot.humUpper}%)`
                      : "—"}
                  </b>
                </div>
                <div>
                  <Wind size={14} />
                  <span>Kecepatan Angin</span>
                  <b>
                    {selectedSlot.windSpeed !== null
                      ? `${selectedSlot.windSpeed.toFixed(2)} m/s`
                      : "Belum terkalibrasi"}
                  </b>
                </div>
                <div>
                  <Compass size={14} />
                  <span>Arah Angin & UV</span>
                  <b>
                    {selectedSlot.windDirectionCode
                      ? `${selectedSlot.windDirectionDeg}° ${selectedSlot.windDirectionCode}`
                      : "—"}
                    {selectedSlot.uvIndex !== null
                      ? ` · UV ${selectedSlot.uvIndex.toFixed(1)}`
                      : ""}
                  </b>
                </div>
              </div>
            </div>
          )}

          {/* Model & Data Quality Footer */}
          <div className="wf-model-footer">
            <span>
              Model: <b>{report.modelName}</b>
            </span>
            <span>
              Data latih: <b>{report.totalRecords} record</b> ({report.hourlyBuckets} jam) · Kualitas:{" "}
              <b>{report.dataQuality === "good" ? "Memadai" : "Terbatas"}</b>
            </span>
            <span>
              Std residu: Suhu ±{report.residualStdTemp ?? "—"} °C · RH ±
              {report.residualStdHum ?? "—"}% · Dibuat:{" "}
              {formatTimestamp(report.generatedAt)}
            </span>
          </div>
        </>
      ) : null}
    </section>
  );
}
