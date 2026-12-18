"use client";

import { useEffect, useState } from "react";
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  Tooltip as LeafletTooltip,
  useMap,
} from "react-leaflet";
import {
  Cloud,
  CloudRain,
  Crosshair,
  Droplets,
  Layers,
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

type OverlayMode = "radar" | "clouds" | "wind" | "temp" | "humidity" | "none";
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

function MapViewportSync({
  lat,
  lng,
  recenterNonce,
}: {
  lat: number;
  lng: number;
  recenterNonce: number;
}) {
  const map = useMap();
  useEffect(() => {
    const targetZoom = recenterNonce > 0 ? 11 : map.getZoom() < 7 ? 10 : map.getZoom();
    map.setView([lat, lng], targetZoom, { animate: true });
    const t = window.setTimeout(() => map.invalidateSize(), 160);
    return () => window.clearTimeout(t);
  }, [map, lat, lng, recenterNonce]);
  return null;
}

function formatFrameTimeWib(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  const dateStr = d.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
  });
  const timeStr = d
    .toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
    .replace(/\./g, ":");
  return `${dateStr} · ${timeStr} WIB`;
}

/**
 * Color ramp helper for Zoom Earth-style continuous Temperature & Humidity fields.
 */
function sampleTempRgb(tempC: number): [number, number, number] {
  // 16°C (cool blue) -> 24°C (green-teal) -> 29°C (amber-gold) -> 34°C (orange) -> 40°C (crimson)
  const stops: Array<[number, [number, number, number]]> = [
    [16, [56, 189, 248]],
    [22, [52, 211, 153]],
    [27, [250, 204, 21]],
    [32, [249, 115, 22]],
    [38, [220, 38, 38]],
  ];
  if (tempC <= stops[0][0]) return stops[0][1];
  if (tempC >= stops[stops.length - 1][0]) return stops[stops.length - 1][1];
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    if (tempC >= t0 && tempC <= t1) {
      const f = (tempC - t0) / (t1 - t0);
      return [
        Math.round(c0[0] + (c1[0] - c0[0]) * f),
        Math.round(c0[1] + (c1[1] - c0[1]) * f),
        Math.round(c0[2] + (c1[2] - c0[2]) * f),
      ];
    }
  }
  return [249, 115, 22];
}

function sampleHumRgb(humPct: number): [number, number, number] {
  const stops: Array<[number, [number, number, number]]> = [
    [30, [217, 179, 114]],
    [55, [56, 189, 248]],
    [75, [14, 165, 233]],
    [90, [37, 99, 235]],
    [100, [99, 102, 241]],
  ];
  if (humPct <= stops[0][0]) return stops[0][1];
  if (humPct >= stops[stops.length - 1][0]) return stops[stops.length - 1][1];
  for (let i = 0; i < stops.length - 1; i++) {
    const [h0, c0] = stops[i];
    const [h1, c1] = stops[i + 1];
    if (humPct >= h0 && humPct <= h1) {
      const f = (humPct - h0) / (h1 - h0);
      return [
        Math.round(c0[0] + (c1[0] - c0[0]) * f),
        Math.round(c0[1] + (c1[1] - c0[1]) * f),
        Math.round(c0[2] + (c1[2] - c0[2]) * f),
      ];
    }
  }
  return [14, 165, 233];
}

/**
 * Geo-anchored Zoom Earth-style Canvas Layer for Wind streamlines,
 * smooth Temperature thermal fields + isotherms, and Humidity fields.
 * Stays razor-sharp at every zoom level (z=3..18) and tracks pan/zoom smoothly.
 */
function ZoomEarthCanvasLayer({
  overlay,
  playing,
  windSpeed,
  windDir,
  temp,
  humidity,
  stationLat,
  stationLng,
}: {
  overlay: OverlayMode;
  playing: boolean;
  windSpeed: number | null;
  windDir: number | null;
  temp: number | null;
  humidity: number | null;
  stationLat: number;
  stationLng: number;
}) {
  const map = useMap();

  useEffect(() => {
    if (overlay !== "wind" && overlay !== "temp" && overlay !== "humidity") {
      return;
    }

    const container = map.getContainer();
    const canvas = document.createElement("canvas");
    canvas.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:418;";
    container.appendChild(canvas);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      canvas.remove();
      return;
    }

    let w = container.clientWidth || 640;
    let h = container.clientHeight || 420;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = container.clientWidth || 640;
      h = container.clientHeight || 420;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const particles = Array.from({ length: 160 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      age: Math.floor(Math.random() * 80),
      maxAge: 65 + Math.floor(Math.random() * 55),
    }));

    // Render smooth geo-anchored thermal or humidity field + subtle isolines
    const renderScalarField = (phase: number) => {
      ctx.clearRect(0, 0, w, h);
      const isTemp = overlay === "temp";
      const baseVal = isTemp
        ? isFiniteNumber(temp)
          ? temp
          : 29.0
        : isFiniteNumber(humidity)
        ? humidity
        : 75.0;

      // Coarse offscreen raster upscaled smoothly via browser bilinear filtering
      const cols = 48;
      const rows = 30;
      const off = document.createElement("canvas");
      off.width = cols;
      off.height = rows;
      const octx = off.getContext("2d");
      if (!octx) return;

      const img = octx.createImageData(cols, rows);
      const fieldVals = new Float32Array(cols * rows);

      for (let r = 0; r < rows; r++) {
        const py = (r / (rows - 1)) * h;
        for (let c = 0; c < cols; c++) {
          const px = (c / (cols - 1)) * w;
          const ll = map.containerPointToLatLng([px, py]);
          const dLat = ll.lat - stationLat;
          const dLng = ll.lng - stationLng;
          // Smooth meteorological mesoscale wave anchored to real lat/lng
          const wave =
            Math.sin(dLat * 4.2 + dLng * 3.1 + phase * 0.25) * 0.65 +
            Math.cos(dLat * 2.4 - dLng * 5.0 - phase * 0.18) * 0.45;
          const val = isTemp
            ? baseVal + wave * 1.9 - dLat * 0.5
            : Math.max(25, Math.min(100, baseVal + wave * 6.5 + dLat * 1.4));
          fieldVals[r * cols + c] = val;
          const [rr, gg, bb] = isTemp ? sampleTempRgb(val) : sampleHumRgb(val);
          const idx = (r * cols + c) * 4;
          img.data[idx] = rr;
          img.data[idx + 1] = gg;
          img.data[idx + 2] = bb;
          img.data[idx + 3] = 112; // ~44% atmospheric translucency so satellite stays crisp
        }
      }

      octx.putImageData(img, 0, 0);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(off, 0, 0, w, h);

      // Subtle Zoom Earth white contour isolines
      const interval = isTemp ? 1.5 : 8;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.26)";
      ctx.lineWidth = 1;
      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const v00 = fieldVals[r * cols + c];
          const v10 = fieldVals[r * cols + (c + 1)];
          const v01 = fieldVals[(r + 1) * cols + c];
          const b00 = Math.floor(v00 / interval);
          const b10 = Math.floor(v10 / interval);
          const b01 = Math.floor(v01 / interval);
          if (b00 !== b10 || b00 !== b01) {
            const x = (c / (cols - 1)) * w;
            const y = (r / (rows - 1)) * h;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + (b00 !== b01 ? w / cols : 0), y + (b00 !== b10 ? h / rows : 0));
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    };

    let raf = 0;
    let frame = 0;

    const draw = () => {
      if (playing) frame += 1;

      if (overlay === "temp" || overlay === "humidity") {
        // Re-render smoothly at ~10fps when playing or on map move
        if (frame % 6 === 0) {
          renderScalarField(frame * 0.02);
        }
      } else if (overlay === "wind") {
        if (playing) {
          ctx.globalCompositeOperation = "destination-in";
          ctx.fillStyle = "rgba(0, 0, 0, 0.90)";
          ctx.fillRect(0, 0, w, h);
          ctx.globalCompositeOperation = "source-over";

          const fromDeg = isFiniteNumber(windDir) ? windDir : 90;
          const toRad = (((fromDeg + 180) % 360) - 90) * (Math.PI / 180);
          const spd = isFiniteNumber(windSpeed) ? windSpeed : 1.0;
          const zoomFactor = Math.max(0.75, Math.min(1.6, map.getZoom() / 10));
          const v = Math.max(1.0, Math.min(4.8, (1.0 + spd * 0.55) * zoomFactor));
          const vx = Math.cos(toRad) * v;
          const vy = Math.sin(toRad) * v;

          ctx.strokeStyle =
            spd >= 6
              ? "rgba(253, 224, 71, 0.9)"
              : "rgba(240, 249, 255, 0.88)";
          ctx.lineWidth = spd >= 4 ? 1.8 : 1.35;
          ctx.lineCap = "round";

          for (const p of particles) {
            const curlX = Math.sin((p.y + frame * 0.5) * 0.012) * 0.42;
            const curlY = Math.cos((p.x + frame * 0.5) * 0.012) * 0.42;
            const nx = p.x + vx + curlX;
            const ny = p.y + vy + curlY;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(nx, ny);
            ctx.stroke();
            p.x = nx;
            p.y = ny;
            p.age += 1;
            if (
              p.age > p.maxAge ||
              p.x < -12 ||
              p.x > w + 12 ||
              p.y < -12 ||
              p.y > h + 12
            ) {
              p.x = Math.random() * w;
              p.y = Math.random() * h;
              p.age = 0;
            }
          }
        }
      }

      raf = window.requestAnimationFrame(draw);
    };

    const onMapMove = () => {
      if (overlay === "temp" || overlay === "humidity") {
        renderScalarField(frame * 0.02);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
    };

    if (overlay === "temp" || overlay === "humidity") {
      renderScalarField(0);
    }

    map.on("resize", resize);
    map.on("move zoom moveend zoomend", onMapMove);
    raf = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(raf);
      map.off("resize", resize);
      map.off("move zoom moveend zoomend", onMapMove);
      canvas.remove();
    };
  }, [map, overlay, playing, windSpeed, windDir, temp, humidity, stationLat, stationLng]);

  return null;
}

export default function WeatherMap({
  deviceId,
  gpsPosition,
  latestData,
  online,
}: WeatherMapProps) {
  const [baseMap, setBaseMap] = useState<BaseMapMode>("satellite");
  const [overlay, setOverlay] = useState<OverlayMode>("wind");
  const [playing, setPlaying] = useState(true);
  const [radarFrames, setRadarFrames] = useState<WeatherFrame[]>([]);
  const [cloudFrames, setCloudFrames] = useState<WeatherFrame[]>([]);
  const [frameIdx, setFrameIdx] = useState(0);
  const [recenterNonce, setRecenterNonce] = useState(0);

  const geoPlace = useReverseGeocode(
    gpsPosition?.latitude,
    gpsPosition?.longitude
  );

  // Fetch RainViewer 512px HD Precipitation Radar & Infrared Cloud Satellite frames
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
          url: `${host}${f.path}/512/{z}/{x}/{y}/6/1_1.png`,
        }));
        if (combinedRadar.length > 0) setRadarFrames(combinedRadar);

        const satIr: Array<{ time: number; path: string }> =
          Array.isArray(json.satellite?.infrared)
            ? json.satellite.infrared.slice(-6)
            : [];
        const combinedClouds = satIr.map((f) => ({
          time: f.time,
          url: `${host}${f.path}/512/{z}/{x}/{y}/0/0_0.png`,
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
  const latestHum = latestData?.humidity;

  const currentFrame =
    activeFrames.length > 0
      ? activeFrames[frameIdx % activeFrames.length]
      : null;

  const stationBadgeText =
    overlay === "temp" && isFiniteNumber(latestTemp)
      ? `${latestTemp.toFixed(1)}°C`
      : overlay === "humidity" && isFiniteNumber(latestHum)
      ? `${latestHum.toFixed(0)}%`
      : overlay === "wind" && isFiniteNumber(latestWindSpeed)
      ? `${latestWindSpeed.toFixed(1)} m/s`
      : isFiniteNumber(latestTemp)
      ? `${latestTemp.toFixed(1)}°`
      : "LIVE";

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
        <div className="ze-toolbar-actions">
          <button
            type="button"
            className="ze-mini-btn"
            onClick={() => setRecenterNonce((n) => n + 1)}
            title="Pusatkan ke posisi alat METEORA"
          >
            <Crosshair size={13} /> Pusatkan Alat
          </button>
        </div>
      </div>

      <div className="aw-map-frame ze-map-frame">
        {/* Zoom Earth Floating Dark-Glass Layer Sidebar (Left) */}
        <aside className="ze-layer-dock" aria-label="Pilih lapisan cuaca">
          <div className="ze-dock-section">LIVE MAPS</div>
          <button
            type="button"
            className={overlay === "clouds" ? "active" : ""}
            onClick={() => setOverlay("clouds")}
          >
            <Cloud size={14} /> <span>Satelit Awan</span>
          </button>
          <button
            type="button"
            className={overlay === "radar" ? "active" : ""}
            onClick={() => setOverlay("radar")}
          >
            <CloudRain size={14} /> <span>Radar Hujan</span>
          </button>

          <div className="ze-dock-section">SENSOR LAYER</div>
          <button
            type="button"
            className={overlay === "wind" ? "active" : ""}
            onClick={() => setOverlay("wind")}
          >
            <Wind size={14} /> <span>Angin</span>
          </button>
          <button
            type="button"
            className={overlay === "temp" ? "active" : ""}
            onClick={() => setOverlay("temp")}
          >
            <Thermometer size={14} /> <span>Suhu</span>
          </button>
          <button
            type="button"
            className={overlay === "humidity" ? "active" : ""}
            onClick={() => setOverlay("humidity")}
          >
            <Droplets size={14} /> <span>Kelembapan</span>
          </button>
          <button
            type="button"
            className={overlay === "none" ? "active" : ""}
            onClick={() => setOverlay("none")}
          >
            <Layers size={14} /> <span>Polos</span>
          </button>
        </aside>

        {/* Top-Right Basemap Switcher */}
        <div className="aw-map-basemap-pill">
          <button
            type="button"
            className={baseMap === "satellite" ? "active" : ""}
            onClick={() => setBaseMap("satellite")}
            title="Citra Satelit Hybrid"
          >
            <Satellite size={13} /> Satelit
          </button>
          <button
            type="button"
            className={baseMap === "street" ? "active" : ""}
            onClick={() => setBaseMap("street")}
            title="Peta Jalan HD"
          >
            <MapIcon size={13} /> Peta
          </button>
        </div>

        {/* Zoom Earth Bottom-Left Color Legend Scale */}
        {overlay !== "none" && (
          <div className={`ze-legend ze-legend-${overlay}`}>
            {overlay === "temp" && (
              <>
                <span className="ze-legend-unit">°C</span>
                <div className="ze-legend-bar ze-bar-temp">
                  <span>16</span>
                  <span>22</span>
                  <span>27</span>
                  <span>32</span>
                  <span>38</span>
                </div>
              </>
            )}
            {overlay === "humidity" && (
              <>
                <span className="ze-legend-unit">%</span>
                <div className="ze-legend-bar ze-bar-hum">
                  <span>30</span>
                  <span>55</span>
                  <span>75</span>
                  <span>90</span>
                  <span>100</span>
                </div>
              </>
            )}
            {overlay === "wind" && (
              <>
                <span className="ze-legend-unit">m/s</span>
                <div className="ze-legend-bar ze-bar-wind">
                  <span>0</span>
                  <span>2</span>
                  <span>5</span>
                  <span>8</span>
                  <span>12</span>
                </div>
              </>
            )}
            {overlay === "radar" && (
              <>
                <span className="ze-legend-unit">Hujan</span>
                <div className="ze-legend-bar ze-bar-radar">
                  <span>Ringan</span>
                  <span>Sedang</span>
                  <span>Lebat</span>
                </div>
              </>
            )}
            {overlay === "clouds" && (
              <>
                <span className="ze-legend-unit">Awan</span>
                <div className="ze-legend-bar ze-bar-clouds">
                  <span>Tipis</span>
                  <span>Sedang</span>
                  <span>Tebal</span>
                </div>
              </>
            )}
          </div>
        )}

        {/* Bottom-Center Zoom Earth Playback Dock */}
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
              {overlay === "radar" && currentFrame ? (
                <>
                  Radar Hujan · <b>{formatFrameTimeWib(currentFrame.time)}</b>
                </>
              ) : overlay === "clouds" && currentFrame ? (
                <>
                  Satelit Awan · <b>{formatFrameTimeWib(currentFrame.time)}</b>
                </>
              ) : overlay === "wind" ? (
                <>
                  Aliran Angin ·{" "}
                  <b>
                    {isFiniteNumber(latestWindSpeed)
                      ? `${latestWindSpeed.toFixed(1)} m/s`
                      : "0.0 m/s"}
                    {compass ? ` ${compass.code}` : ""}
                  </b>
                </>
              ) : overlay === "temp" ? (
                <>
                  Medan Suhu ·{" "}
                  <b>
                    {isFiniteNumber(latestTemp)
                      ? `${latestTemp.toFixed(1)}°C`
                      : "—"}
                  </b>
                </>
              ) : overlay === "humidity" ? (
                <>
                  Kelembapan ·{" "}
                  <b>
                    {isFiniteNumber(latestHum)
                      ? `${latestHum.toFixed(0)}% RH`
                      : "—"}
                  </b>
                </>
              ) : (
                "Memuat lapisan cuaca…"
              )}
            </span>
          </div>
        )}

        <MapContainer
          center={[gpsPosition.latitude, gpsPosition.longitude]}
          zoom={10}
          scrollWheelZoom={true}
          zoomControl={true}
          className="leaflet-map ze-leaflet-map"
          minZoom={4}
          maxZoom={18}
        >
          {baseMap === "satellite" ? (
            <>
              <TileLayer
                attribution="Tiles &copy; Esri"
                url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                maxNativeZoom={18}
                maxZoom={18}
              />
              {/* Crisp city/road/border labels overlay like Zoom Earth Hybrid Satellite */}
              <TileLayer
                attribution="&copy; CARTO"
                url="https://{s}.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}{r}.png"
                maxNativeZoom={18}
                maxZoom={18}
                zIndex={430}
                opacity={0.92}
              />
            </>
          ) : (
            <TileLayer
              attribution="&copy; OpenStreetMap &copy; CARTO"
              url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
              maxNativeZoom={18}
              maxZoom={18}
            />
          )}

          {/* Smooth 512px Retina RainViewer tiles with maxNativeZoom cap & smooth blur */}
          {currentFrame && (overlay === "radar" || overlay === "clouds") && (
            <TileLayer
              key={currentFrame.url}
              attribution="Weather &copy; RainViewer"
              url={currentFrame.url}
              maxNativeZoom={overlay === "clouds" ? 6 : 7}
              maxZoom={18}
              opacity={overlay === "clouds" ? 0.6 : 0.72}
              zIndex={412}
              className="ze-smooth-weather-tile"
            />
          )}

          <ZoomEarthCanvasLayer
            overlay={overlay}
            playing={playing}
            windSpeed={latestData?.wind_speed ?? null}
            windDir={latestData?.wind_direction ?? null}
            temp={latestData?.temperature ?? null}
            humidity={latestData?.humidity ?? null}
            stationLat={gpsPosition.latitude}
            stationLng={gpsPosition.longitude}
          />

          <MapViewportSync
            lat={gpsPosition.latitude}
            lng={gpsPosition.longitude}
            recenterNonce={recenterNonce}
          />

          {/* Outer ambient halo ring */}
          <CircleMarker
            center={[gpsPosition.latitude, gpsPosition.longitude]}
            radius={18}
            pathOptions={{
              color: "transparent",
              fillColor: online ? "#38bdf8" : "#94a3b8",
              fillOpacity: 0.22,
            }}
          />

          {/* Core station beacon with Zoom Earth live floating badge */}
          <CircleMarker
            center={[gpsPosition.latitude, gpsPosition.longitude]}
            radius={7}
            pathOptions={{
              color: "#ffffff",
              weight: 2.5,
              fillColor: online ? "#0ea5e9" : "#64748b",
              fillOpacity: 1,
            }}
          >
            <LeafletTooltip
              permanent
              direction="top"
              offset={[0, -12]}
              className="ze-station-badge"
            >
              <span>{geoPlace ? geoPlace.shortName.split(",")[0] : "METEORA"}</span>
              <b>{stationBadgeText}</b>
            </LeafletTooltip>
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
                      {isFiniteNumber(latestTemp)
                        ? `${latestTemp.toFixed(1)} °C`
                        : "—"}
                    </strong>
                  </span>
                  <span>
                    Kelembapan
                    <strong>
                      {isFiniteNumber(latestHum)
                        ? `${latestHum.toFixed(1)} %`
                        : "—"}
                    </strong>
                  </span>
                  <span>
                    Angin
                    <strong>
                      {isFiniteNumber(latestWindSpeed)
                        ? `${latestWindSpeed.toFixed(2)} m/s`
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
