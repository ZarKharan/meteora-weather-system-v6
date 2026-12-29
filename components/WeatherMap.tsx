"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  Tooltip as LeafletTooltip,
  useMap,
} from "react-leaflet";
import {
  Crosshair,
  Map as MapIcon,
  MapPin,
  MapPinOff,
  Minus,
  Plus,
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

type BaseMapMode = "satellite" | "street";

interface WeatherMapProps {
  deviceId: string;
  gpsPosition: GpsPosition | null;
  latestData: TelemetryRow | null;
  online: boolean;
}

function MapController({
  lat,
  lng,
  recenterNonce,
  zoomActionRef,
}: {
  lat: number;
  lng: number;
  recenterNonce: number;
  zoomActionRef: MutableRefObject<{ zoomIn: () => void; zoomOut: () => void } | null>;
}) {
  const map = useMap();

  useEffect(() => {
    zoomActionRef.current = {
      zoomIn: () => map.zoomIn(),
      zoomOut: () => map.zoomOut(),
    };
  }, [map, zoomActionRef]);

  useEffect(() => {
    if (recenterNonce > 0) {
      map.flyTo([lat, lng], 14, { duration: 0.7 });
    }
    const t = window.setTimeout(() => map.invalidateSize(), 150);
    return () => window.clearTimeout(t);
  }, [map, lat, lng, recenterNonce]);

  return null;
}

export default function WeatherMap({
  deviceId,
  gpsPosition,
  latestData,
  online,
}: WeatherMapProps) {
  const [baseMap, setBaseMap] = useState<BaseMapMode>("satellite");
  const [recenterNonce, setRecenterNonce] = useState(0);
  const zoomActionRef = useRef<{ zoomIn: () => void; zoomOut: () => void } | null>(null);

  const geoPlace = useReverseGeocode(
    gpsPosition?.latitude,
    gpsPosition?.longitude
  );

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
  const latestWindMs = latestData?.wind_speed;
  const latestTemp = latestData?.temperature;
  const latestHum = latestData?.humidity;

  return (
    <div className="m-gps-map-wrap">
      <div className="m-map-toolbar">
        <div className="m-map-status">
          <MapPin size={15} />
          <span>
            {online ? (
              gpsPosition.source === "wifi" ? (
                <>
                  <strong>{geoPlace ? geoPlace.shortName : "Estimasi Wi-Fi"}</strong>
                  {" · Estimasi Wi-Fi (Menunggu GPS Fix)"}
                </>
              ) : (
                <>
                  <strong>{geoPlace ? geoPlace.shortName : "GPS Fix Aktif"}</strong>
                  {gpsPosition.satellites !== null
                    ? ` · ${gpsPosition.satellites} satelit`
                    : ""}
                </>
              )
            ) : (
              <>
                <strong>Perangkat Offline</strong> · Menunggu sinyal perangkat
              </>
            )}
          </span>
        </div>
        <div className="m-segmented" role="group" aria-label="Pilih tampilan peta">
          <button
            type="button"
            className={baseMap === "satellite" ? "active" : ""}
            onClick={() => setBaseMap("satellite")}
          >
            <Satellite size={13} /> Satelit
          </button>
          <button
            type="button"
            className={baseMap === "street" ? "active" : ""}
            onClick={() => setBaseMap("street")}
          >
            <MapIcon size={13} /> Peta
          </button>
        </div>
      </div>

      <div className="aw-map-frame ze-map-frame">
        {/* Clean Right-Side Action Rail */}
        <div className="ze-right-rail">
          <button
            type="button"
            onClick={() => setRecenterNonce((n) => n + 1)}
            title="Pusatkan ke posisi alat METEORA"
            aria-label="Pusatkan ke alat"
          >
            <Crosshair size={16} />
          </button>
          <button
            type="button"
            onClick={() => zoomActionRef.current?.zoomIn()}
            title="Perbesar"
            aria-label="Perbesar peta"
          >
            <Plus size={16} />
          </button>
          <button
            type="button"
            onClick={() => zoomActionRef.current?.zoomOut()}
            title="Perkecil"
            aria-label="Perkecil peta"
          >
            <Minus size={16} />
          </button>
        </div>

        <MapContainer
          center={[gpsPosition.latitude, gpsPosition.longitude]}
          zoom={14}
          scrollWheelZoom={true}
          zoomControl={false}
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
              <TileLayer
                attribution="Labels &copy; Esri"
                url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
                maxNativeZoom={18}
                maxZoom={18}
                zIndex={430}
                opacity={0.92}
              />
            </>
          ) : (
            <TileLayer
              attribution="&copy; OpenStreetMap"
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
              maxNativeZoom={18}
              maxZoom={18}
            />
          )}

          <MapController
            lat={gpsPosition.latitude}
            lng={gpsPosition.longitude}
            recenterNonce={recenterNonce}
            zoomActionRef={zoomActionRef}
          />

          {/* Live ESP32 METEORA Station Marker — hidden when device is Offline */}
          {online && (
            <>
              <CircleMarker
                center={[gpsPosition.latitude, gpsPosition.longitude]}
                radius={15}
                pathOptions={{
                  color: "transparent",
                  fillColor: "#38bdf8",
                  fillOpacity: 0.25,
                }}
              />
              <CircleMarker
                center={[gpsPosition.latitude, gpsPosition.longitude]}
                radius={7}
                pathOptions={{
                  color: "#ffffff",
                  weight: 2.5,
                  fillColor: "#0ea5e9",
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
                  <b>{isFiniteNumber(latestTemp) ? `${latestTemp.toFixed(1)}°C` : "LIVE"}</b>
                </LeafletTooltip>
                <Popup>
                  <div className="weather-popup">
                    <b>{geoPlace ? geoPlace.shortName : deviceId}</b>
                    <span
                      style={{
                        color: "#0284c7",
                        fontWeight: 700,
                      }}
                    >
                      {deviceId} · Online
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
                          {isFiniteNumber(latestWindMs)
                            ? `${latestWindMs.toFixed(2)} m/s`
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
                  </div>
                </Popup>
              </CircleMarker>
            </>
          )}
        </MapContainer>
      </div>

      <div className="m-gps-footer">
        <div>
          <span>Lokasi</span>
          <strong title={online && geoPlace ? geoPlace.fullName : ""}>
            {!online
              ? "Perangkat Offline"
              : geoPlace
              ? geoPlace.shortName
              : "Memuat nama lokasi…"}
          </strong>
        </div>
        <div>
          <span>Koordinat</span>
          <strong>
            {online
              ? `${gpsPosition.latitude.toFixed(5)}, ${gpsPosition.longitude.toFixed(5)}`
              : "—"}
          </strong>
        </div>
        <div>
          <span>Satelit</span>
          <strong>
            {online && gpsPosition.satellites !== null
              ? gpsPosition.satellites
              : "0"}
          </strong>
        </div>
      </div>
    </div>
  );
}
