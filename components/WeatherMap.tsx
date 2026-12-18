"use client";

import { useEffect, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  useMap,
} from "react-leaflet";
import {
  Cloud,
  CloudRain,
  Map as MapIcon,
  MapPin,
  MapPinOff,
  Pause,
  Play,
  Satellite,
  Thermometer,
  Wind,
} from "lucide-react";
import "leaflet/dist/leaflet.css";
import { EMPTY_MESSAGES } from "@/lib/telemetry/constants";
import type { GpsPosition, TelemetryRow } from "@/lib/telemetry/types";
import { useReverseGeocode } from "@/lib/telemetry/useReverseGeocode";
import {
  degreesToCompass16,
  formatTimestamp,
  isFiniteNumber,
} from "@/lib/telemetry/utils";

type OverlayMode = "radar" | "clouds" | "wind" | "temp" | "none";
type BaseMapMode = "satellite" | "street";

interface WeatherFrame {
  time: number;
  url: string;
}

interface WeatherMapProps {
  deviceId: string;
  gpsPosition: GpsPosition | null;
  latestData: TelemetryRow | null;
  online: boolean;
}

function MapViewportSync({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], map.getZoom() < 8 ? 11 : map.getZoom(), {
      animate: true,
    });
    const t = window.setTimeout(() => map.invalidateSize(), 150);
    return () => window.clearTimeout(t);
  }, [map, lat, lng]);
  return null;
}

function formatFrameTimeWib(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  return d
    .toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
    .replace(/\./g, ":");
}

/**
 * Smooth animated Canvas overlay for Wind streamlines & Temperature atmospheric tint.
 */
function MapCanvasAnimation({
  overlay,
  playing,
  windSpeed,
  windDir,
  temp,
}: {
  overlay: OverlayMode;
  playing: boolean;
  windSpeed: number | null;
  windDir: number | null;
  temp: number | null;
}) {
  const map = useMap();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (overlay !== "wind" && overlay !== "temp") return;

    const container = map.getContainer();
    const canvas = document.createElement("canvas");
    canvas.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:415;";
    container.appendChild(canvas);
    canvasRef.current = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      canvas.remove();
      return;
    }

    let w = container.clientWidth || 640;
    let h = container.clientHeight || 380;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = container.clientWidth || 640;
      h = container.clientHeight || 380;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const particles = Array.from({ length: 120 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      age: Math.floor(Math.random() * 70),
      maxAge: 55 + Math.floor(Math.random() * 55),
    }));

    let raf = 0;
    let frame = 0;

    const draw = () => {
      if (playing) frame += 1;

      if (overlay === "temp") {
        ctx.clearRect(0, 0, w, h);
        const t = isFiniteNumber(temp) ? temp : 29;
        const pulse = 0.04 * Math.sin(frame * 0.03);
        const topCol =
          t < 24
            ? `rgba(56, 189, 248, ${0.26 + pulse})`
            : t < 30
            ? `rgba(250, 204, 21, ${0.25 + pulse})`
            : t < 34
            ? `rgba(249, 115, 22, ${0.3 + pulse})`
            : `rgba(239, 68, 68, ${0.34 + pulse})`;
        const botCol =
          t < 24
            ? "rgba(14, 165, 233, 0.14)"
            : t < 30
            ? "rgba(245, 158, 11, 0.14)"
            : "rgba(234, 88, 12, 0.16)";
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, topCol);
        g.addColorStop(1, botCol);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      } else if (overlay === "wind" && playing) {
        ctx.globalCompositeOperation = "destination-in";
        ctx.fillStyle = "rgba(0, 0, 0, 0.88)";
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = "source-over";

        const fromDeg = isFiniteNumber(windDir) ? windDir : 90;
        const toRad = (((fromDeg + 180) % 360) - 90) * (Math.PI / 180);
        const spd = isFiniteNumber(windSpeed) ? windSpeed : 0.8;
        const v = Math.max(0.9, Math.min(4.5, 0.9 + spd * 0.55));
        const vx = Math.cos(toRad) * v;
        const vy = Math.sin(toRad) * v;

        ctx.strokeStyle = "rgba(224, 242, 254, 0.85)";
        ctx.lineWidth = spd >= 4 ? 1.9 : 1.4;
        ctx.lineCap = "round";

        for (const p of particles) {
          const nx = p.x + vx + Math.sin((p.y + frame * 0.6) * 0.014) * 0.3;
          const ny = p.y + vy + Math.cos((p.x + frame * 0.6) * 0.014) * 0.3;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(nx, ny);
          ctx.stroke();
          p.x = nx;
          p.y = ny;
          p.age += 1;
          if (
            p.age > p.maxAge ||
            p.x < -10 ||
            p.x > w + 10 ||
            p.y < -10 ||
            p.y > h + 10
          ) {
            p.x = Math.random() * w;
            p.y = Math.random() * h;
            p.age = 0;
          }
        }
      }

      raf = window.requestAnimationFrame(draw);
    };

    const clearOnMove = () => ctx.clearRect(0, 0, w, h);
    map.on("resize", resize);
    map.on("move zoom", clearOnMove);
    raf = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(raf);
      map.off("resize", resize);
      map.off("move zoom", clearOnMove);
      canvas.remove();
      canvasRef.current = null;
    };
  }, [map, overlay, playing, windSpeed, windDir, temp]);

  return null;
}

export default function WeatherMap({
  deviceId,
  gpsPosition,
  latestData,
  online,
}: WeatherMapProps) {
  const [baseMap, setBaseMap] = useState<BaseMapMode>("satellite");
  const [overlay, setOverlay] = useState<OverlayMode>("radar");
  const [playing, setPlaying] = useState(true);
  const [radarFrames, setRadarFrames] = useState<WeatherFrame[]>([]);
  const [cloudFrames, setCloudFrames] = useState<WeatherFrame[]>([]);
  const [frameIdx, setFrameIdx] = useState(0);

  const geoPlace = useReverseGeocode(
    gpsPosition?.latitude,
    gpsPosition?.longitude
  );

  // Fetch real live animated RainViewer Precipitation Radar & Infrared Cloud Satellite frames
  useEffect(() => {
    let alive = true;
    fetch("https://api.rainviewer.com/public/weather-maps.json")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!alive || !json?.host) return;
        const host: string = json.host;
        const pastRadar: Array<{ time: number; path: string }> =
          Array.isArray(json.radar?.past) ? json.radar.past.slice(-6) : [];
        const nowcastRadar: Array<{ time: number; path: string }> =
          Array.isArray(json.radar?.nowcast) ? json.radar.nowcast.slice(0, 3) : [];
        const combinedRadar = [...pastRadar, ...nowcastRadar].map((f) => ({
          time: f.time,
          url: `${host}${f.path}/256/{z}/{x}/{y}/6/1_1.png`,
        }));
        if (combinedRadar.length > 0) setRadarFrames(combinedRadar);

        const satIr: Array<{ time: number; path: string }> =
          Array.isArray(json.satellite?.infrared)
            ? json.satellite.infrared.slice(-6)
            : [];
        const combinedClouds = satIr.map((f) => ({
          time: f.time,
          url: `${host}${f.path}/256/{z}/{x}/{y}/0/0_0.png`,
        }));
        if (combinedClouds.length > 0) setCloudFrames(combinedClouds);
      })
      .catch(() => {
        // optional live weather layer
      });
    return () => {
      alive = false;
    };
  }, []);

  const activeFrames =
    overlay === "radar"
      ? radarFrames
      : overlay === "clouds"
      ? cloudFrames
      : [];

  useEffect(() => {
    if (!playing || activeFrames.length <= 1) return;
    const id = window.setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % activeFrames.length);
    }, 950);
    return () => window.clearInterval(id);
  }, [playing, activeFrames.length]);

  useEffect(() => {
    setFrameIdx(0);
  }, [overlay]);

  if (!gpsPosition) {
    return (
      <div className="m-gps-empty">
        <div className="m-gps-empty-icon">
          <MapPinOff size={26} />
        </div>
        <h3>{EMPTY_MESSAGES.gpsWaiting}</h3>
        <p>
          Belum ada koordinat GPS valid dari modul u-blox NEO-M8N pada perangkat{" "}
          <strong>{deviceId}</strong>.
        </p>
        <div className="m-gps-meta-row">
          <span>Fix: Menunggu</span>
          <span>Satelit: {latestData?.satellites ?? "—"}</span>
          <span>
            Update:{" "}
            {latestData?.created_at
              ? formatTimestamp(latestData.created_at)
              : "Belum ada"}
          </span>
        </div>
      </div>
    );
  }

  const compass = degreesToCompass16(latestData?.wind_direction);
  const latestWindSpeed = latestData?.wind_speed;
  const latestTemp = latestData?.temperature;
  const currentFrame =
    activeFrames.length > 0
      ? activeFrames[frameIdx % activeFrames.length]
      : null;

  return (
    <div className="m-gps-map-wrap">
      <div className="m-map-toolbar">
        <div className="m-map-status">
          <MapPin size={15} />
          <span>
            <strong>{geoPlace ? geoPlace.shortName : "GPS Fix Aktif"}</strong>
            {gpsPosition.satellites !== null
              ? ` · ${gpsPosition.satellites} satelit`
              : ""}
          </span>
        </div>
        <div className="m-segmented">
          <button
            type="button"
            className={overlay === "radar" ? "active" : ""}
            onClick={() => setOverlay("radar")}
          >
            <CloudRain size={13} /> Hujan
          </button>
          <button
            type="button"
            className={overlay === "clouds" ? "active" : ""}
            onClick={() => setOverlay("clouds")}
          >
            <Cloud size={13} /> Awan
          </button>
          <button
            type="button"
            className={overlay === "wind" ? "active" : ""}
            onClick={() => setOverlay("wind")}
          >
            <Wind size={13} /> Angin
          </button>
          <button
            type="button"
            className={overlay === "temp" ? "active" : ""}
            onClick={() => setOverlay("temp")}
          >
            <Thermometer size={13} /> Suhu
          </button>
          <button
            type="button"
            className={overlay === "none" ? "active" : ""}
            onClick={() => setOverlay("none")}
          >
            Polos
          </button>
        </div>
      </div>

      <div className="aw-map-frame">
        <div className="aw-map-basemap-pill">
          <button
            type="button"
            className={baseMap === "satellite" ? "active" : ""}
            onClick={() => setBaseMap("satellite")}
            title="Citra Satelit"
          >
            <Satellite size={13} /> Satelit
          </button>
          <button
            type="button"
            className={baseMap === "street" ? "active" : ""}
            onClick={() => setBaseMap("street")}
            title="Peta Jalan"
          >
            <MapIcon size={13} /> Peta
          </button>
        </div>

        {/* Bottom-Center Animated Status & Play/Pause Pill */}
        {overlay !== "none" && (
          <div className="aw-map-player">
            <button
              type="button"
              className="aw-play-btn"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? "Jeda animasi cuaca" : "Putar animasi cuaca"}
            >
              {playing ? <Pause size={13} /> : <Play size={13} />}
            </button>
            <span className="aw-player-label">
              {overlay === "radar" && currentFrame
                ? <>Radar Hujan · <b>{formatFrameTimeWib(currentFrame.time)} WIB</b></>
                : overlay === "clouds" && currentFrame
                ? <>Awan Satelit · <b>{formatFrameTimeWib(currentFrame.time)} WIB</b></>
                : overlay === "wind"
                ? <>Aliran Angin · <b>{isFiniteNumber(latestWindSpeed) ? `${latestWindSpeed.toFixed(1)} m/s` : "0.0 m/s"}{compass ? ` ${compass.code}` : ""}</b></>
                : overlay === "temp"
                ? <>Medan Suhu · <b>{isFiniteNumber(latestTemp) ? `${latestTemp.toFixed(1)}°C` : "—"}</b></>
                : "Memuat lapisan cuaca…"}
            </span>
          </div>
        )}

        <MapContainer
          center={[gpsPosition.latitude, gpsPosition.longitude]}
          zoom={11}
          scrollWheelZoom={true}
          zoomControl={true}
          className="leaflet-map"
          minZoom={3}
          maxZoom={18}
        >
          {baseMap === "satellite" ? (
            <TileLayer
              attribution="Tiles &copy; Esri"
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              maxNativeZoom={18}
            />
          ) : (
            <TileLayer
              attribution="&copy; OpenStreetMap"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              maxNativeZoom={18}
            />
          )}

          {/* maxNativeZoom={7} prevents RainViewer "Zoom Level Not Supported" at high zoom! */}
          {currentFrame && (overlay === "radar" || overlay === "clouds") && (
            <TileLayer
              key={currentFrame.url}
              attribution="Weather &copy; RainViewer"
              url={currentFrame.url}
              maxNativeZoom={overlay === "clouds" ? 6 : 7}
              maxZoom={18}
              opacity={overlay === "clouds" ? 0.58 : 0.75}
              zIndex={410}
            />
          )}

          <MapCanvasAnimation
            overlay={overlay}
            playing={playing}
            windSpeed={latestData?.wind_speed ?? null}
            windDir={latestData?.wind_direction ?? null}
            temp={latestData?.temperature ?? null}
          />

          <MapViewportSync
            lat={gpsPosition.latitude}
            lng={gpsPosition.longitude}
          />
          <CircleMarker
            center={[gpsPosition.latitude, gpsPosition.longitude]}
            radius={9}
            pathOptions={{
              color: "#ffffff",
              weight: 3,
              fillColor: online ? "#38bdf8" : "#64748b",
              fillOpacity: 1,
            }}
          >
            <Popup>
              <div className="weather-popup">
                <b>{geoPlace ? geoPlace.shortName : deviceId}</b>
                <span
                  style={{
                    color: online ? "#0284c7" : "#64748b",
                    fontWeight: 700,
                  }}
                >
                  {deviceId} · {online ? "Online" : "Offline"}
                </span>
                <div className="popup-grid">
                  <span>
                    Suhu
                    <strong>
                      {isFiniteNumber(latestData?.temperature)
                        ? `${latestData.temperature.toFixed(1)} °C`
                        : "—"}
                    </strong>
                  </span>
                  <span>
                    Kelembapan
                    <strong>
                      {isFiniteNumber(latestData?.humidity)
                        ? `${latestData.humidity.toFixed(1)} %`
                        : "—"}
                    </strong>
                  </span>
                  <span>
                    Angin
                    <strong>
                      {isFiniteNumber(latestData?.wind_speed)
                        ? `${latestData.wind_speed.toFixed(2)} m/s`
                        : "—"}
                    </strong>
                  </span>
                  <span>
                    Arah
                    <strong>
                      {compass
                        ? `${compass.normalizedDegrees.toFixed(0)}° ${compass.code}`
                        : "—"}
                    </strong>
                  </span>
                </div>
                <small>
                  GPS: {gpsPosition.latitude.toFixed(5)},{" "}
                  {gpsPosition.longitude.toFixed(5)}
                </small>
                <small>Update: {formatTimestamp(gpsPosition.updatedAt)}</small>
              </div>
            </Popup>
          </CircleMarker>
        </MapContainer>
      </div>

      <div className="m-gps-footer">
        <div>
          <span>Lokasi</span>
          <strong title={geoPlace?.fullName || ""}>
            {geoPlace ? geoPlace.shortName : "Memuat nama lokasi…"}
          </strong>
        </div>
        <div>
          <span>Koordinat</span>
          <strong>
            {gpsPosition.latitude.toFixed(5)}, {gpsPosition.longitude.toFixed(5)}
          </strong>
        </div>
        <div>
          <span>Satelit</span>
          <strong>
            {gpsPosition.satellites !== null ? gpsPosition.satellites : "—"}
          </strong>
        </div>
        <div>
          <span>Update GPS</span>
          <strong>{formatTimestamp(gpsPosition.updatedAt, false)}</strong>
        </div>
      </div>
    </div>
  );
}
