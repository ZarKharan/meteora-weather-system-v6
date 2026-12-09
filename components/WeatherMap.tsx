"use client";

import { useEffect, useState } from "react";
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  useMap,
} from "react-leaflet";
import { Satellite, MapPinOff } from "lucide-react";
import "leaflet/dist/leaflet.css";
import { EMPTY_MESSAGES } from "@/lib/telemetry/constants";
import type { GpsPosition, TelemetryRow } from "@/lib/telemetry/types";
import {
  degreesToCompass16,
  formatTimestamp,
  isFiniteNumber,
} from "@/lib/telemetry/utils";

interface WeatherMapProps {
  deviceId: string;
  gpsPosition: GpsPosition | null;
  latestData: TelemetryRow | null;
  online: boolean;
}

function MapViewportSync({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], map.getZoom() < 13 ? 15 : map.getZoom(), {
      animate: true,
    });
    const t = window.setTimeout(() => map.invalidateSize(), 150);
    return () => window.clearTimeout(t);
  }, [map, lat, lng]);
  return null;
}

export default function WeatherMap({
  deviceId,
  gpsPosition,
  latestData,
  online,
}: WeatherMapProps) {
  const [mapStyle, setMapStyle] = useState<"satellite" | "street">("satellite");

  if (!gpsPosition) {
    return (
      <div className="m-gps-empty">
        <div className="m-gps-empty-icon">
          <MapPinOff size={26} />
        </div>
        <h3>{EMPTY_MESSAGES.gpsWaiting}</h3>
        <p>
          Belum ada koordinat GPS valid dari modul u-blox NEO-M8N / NEO-M10 pada
          perangkat <strong>{deviceId}</strong>. Peta tidak menampilkan titik
          koordinat contoh agar posisi stasiun tetap akurat.
        </p>
        <div className="m-gps-meta-row">
          <span>Status Fix: Tidak ada fix</span>
          <span>Satelit: {latestData?.satellites ?? "—"}</span>
          <span>
            Update GPS:{" "}
            {latestData?.created_at
              ? formatTimestamp(latestData.created_at)
              : "Belum ada"}
          </span>
        </div>
      </div>
    );
  }

  const compass = degreesToCompass16(latestData?.wind_direction);

  return (
    <div className="m-gps-map-wrap">
      <div className="m-map-toolbar">
        <div className="m-map-status">
          <Satellite size={15} />
          <span>
            GPS Fix: <strong>Aktif</strong>
            {gpsPosition.satellites !== null
              ? ` · ${gpsPosition.satellites} satelit`
              : ""}
          </span>
        </div>
        <div className="m-segmented">
          <button
            type="button"
            className={mapStyle === "satellite" ? "active" : ""}
            onClick={() => setMapStyle("satellite")}
          >
            Satelit
          </button>
          <button
            type="button"
            className={mapStyle === "street" ? "active" : ""}
            onClick={() => setMapStyle("street")}
          >
            Peta Jalan
          </button>
        </div>
      </div>

      <MapContainer
        center={[gpsPosition.latitude, gpsPosition.longitude]}
        zoom={15}
        scrollWheelZoom={true}
        zoomControl={true}
        className="leaflet-map"
        minZoom={3}
        maxZoom={19}
      >
        {mapStyle === "satellite" ? (
          <TileLayer
            attribution="Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics"
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          />
        ) : (
          <TileLayer
            attribution="&copy; OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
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
            fillColor: online ? "#146c43" : "#64748b",
            fillOpacity: 1,
          }}
        >
          <Popup>
            <div className="weather-popup">
              <b>{deviceId}</b>
              <span
                style={{
                  color: online ? "#146c43" : "#64748b",
                  fontWeight: 700,
                }}
              >
                {online ? "Perangkat Online" : "Perangkat Offline (data terakhir)"}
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
                GPS: {gpsPosition.latitude.toFixed(6)},{" "}
                {gpsPosition.longitude.toFixed(6)}
              </small>
              <small>Update: {formatTimestamp(gpsPosition.updatedAt)}</small>
            </div>
          </Popup>
        </CircleMarker>
      </MapContainer>

      <div className="m-gps-footer">
        <div>
          <span>Latitude</span>
          <strong>{gpsPosition.latitude.toFixed(6)}</strong>
        </div>
        <div>
          <span>Longitude</span>
          <strong>{gpsPosition.longitude.toFixed(6)}</strong>
        </div>
        <div>
          <span>Satelit</span>
          <strong>
            {gpsPosition.satellites !== null ? gpsPosition.satellites : "—"}
          </strong>
        </div>
        <div>
          <span>Update GPS Terakhir</span>
          <strong>{formatTimestamp(gpsPosition.updatedAt)}</strong>
        </div>
      </div>
    </div>
  );
}
