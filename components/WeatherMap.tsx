"use client";

import { useEffect, useState } from "react";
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

type OverlayMode = "radar" | "clouds" | "none";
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
    map.setView([lat, lng], map.getZoom() < 8 ? 10 : map.getZoom(), {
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

  // Animate real cloud / rain radar frames continuously (like Zoom Earth / Apple Weather)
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
            className={overlay === "none" ? "active" : ""}
            onClick={() => setOverlay("none")}
          >
            Polos
          </button>
        </div>
      </div>

      <div className="aw-map-frame">
        {/* Floating Basemap Toggle (Top-Right) */}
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

        {/* Bottom-Center Animated Radar/Cloud Timeline Pill (Zoom Earth style) */}
        {activeFrames.length > 0 && currentFrame && (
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
              {overlay === "radar" ? "Radar Hujan" : "Awan Satelit"} ·{" "}
              <b>{formatFrameTimeWib(currentFrame.time)} WIB</b>
            </span>
          </div>
        )}

        <MapContainer
          center={[gpsPosition.latitude, gpsPosition.longitude]}
          zoom={10}
          scrollWheelZoom={true}
          zoomControl={true}
          className="leaflet-map"
          minZoom={3}
          maxZoom={19}
        >
          {baseMap === "satellite" ? (
            <TileLayer
              attribution="Tiles &copy; Esri"
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            />
          ) : (
            <TileLayer
              attribution="&copy; OpenStreetMap"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
          )}

          {/* Real live moving RainViewer Precipitation Radar or Infrared Cloud Satellite */}
          {currentFrame && (
            <TileLayer
              key={currentFrame.url}
              attribution="Weather &copy; RainViewer"
              url={currentFrame.url}
              opacity={overlay === "clouds" ? 0.62 : 0.76}
              zIndex={410}
            />
          )}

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
