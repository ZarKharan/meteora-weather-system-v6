"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  Gauge,
  Layers,
  Map as MapIcon,
  MapPin,
  MapPinOff,
  Minus,
  Pause,
  Play,
  Plus,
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

type OverlayMode =
  | "clouds"
  | "radar"
  | "wind"
  | "temp"
  | "humidity"
  | "pressure"
  | "none";
type BaseMapMode = "satellite" | "street";

interface WeatherFrame {
  time: number;
  url: string;
}

interface GridPoint {
  lat: number;
  lng: number;
  temp: number;
  hum: number;
  pressure: number;
  windKmh: number;
  windDir: number;
  u: number;
  v: number;
}

interface WeatherGrid {
  lats: number[];
  lngs: number[];
  rows: number;
  cols: number;
  points: GridPoint[];
}

interface WeatherMapProps {
  deviceId: string;
  gpsPosition: GpsPosition | null;
  latestData: TelemetryRow | null;
  online: boolean;
}

const REFERENCE_CITIES: Array<{ name: string; lat: number; lng: number }> = [
  { name: "Jakarta", lat: -6.2088, lng: 106.8456 },
  { name: "Bandung", lat: -6.9175, lng: 107.6191 },
  { name: "Semarang", lat: -6.9667, lng: 110.4167 },
  { name: "Yogyakarta", lat: -7.7956, lng: 110.3695 },
  { name: "Surabaya", lat: -7.2575, lng: 112.7521 },
];

function lerpRgb(
  stops: Array<[number, [number, number, number]]>,
  val: number
): [number, number, number] {
  if (val <= stops[0][0]) return stops[0][1];
  if (val >= stops[stops.length - 1][0]) return stops[stops.length - 1][1];
  for (let i = 0; i < stops.length - 1; i++) {
    const [v0, c0] = stops[i];
    const [v1, c1] = stops[i + 1];
    if (val >= v0 && val <= v1) {
      const f = (val - v0) / (v1 - v0);
      return [
        Math.round(c0[0] + (c1[0] - c0[0]) * f),
        Math.round(c0[1] + (c1[1] - c0[1]) * f),
        Math.round(c0[2] + (c1[2] - c0[2]) * f),
      ];
    }
  }
  return stops[0][1];
}

// Zoom Earth authentic color palettes
const TEMP_STOPS: Array<[number, [number, number, number]]> = [
  [10, [59, 130, 246]],
  [18, [34, 211, 238]],
  [23, [74, 222, 128]],
  [27, [250, 204, 21]],
  [31, [249, 115, 22]],
  [36, [220, 38, 38]],
  [42, [136, 19, 55]],
];

const HUM_STOPS: Array<[number, [number, number, number]]> = [
  [20, [214, 174, 108]],
  [45, [134, 239, 172]],
  [65, [34, 211, 238]],
  [82, [14, 165, 233]],
  [95, [37, 99, 235]],
];

const PRESSURE_STOPS: Array<[number, [number, number, number]]> = [
  [995, [37, 99, 235]],
  [1006, [125, 211, 252]],
  [1012, [241, 236, 228]],
  [1018, [234, 146, 108]],
  [1028, [185, 28, 28]],
];

const WIND_STOPS: Array<[number, [number, number, number]]> = [
  [0, [56, 189, 248]],
  [12, [34, 211, 238]],
  [25, [52, 211, 153]],
  [40, [250, 204, 21]],
  [60, [249, 115, 22]],
];

function windToUv(speedKmh: number, fromDeg: number): { u: number; v: number } {
  // Meteorological wind blows FROM fromDeg -> blows TOWARD (fromDeg + 180)
  const toRad = ((fromDeg + 180) % 360) * (Math.PI / 180);
  // u = eastward (+x), v = northward (-y in screen)
  return {
    u: Math.sin(toRad) * speedKmh,
    v: Math.cos(toRad) * speedKmh,
  };
}

function sampleGridAt(
  grid: WeatherGrid | null,
  lat: number,
  lng: number,
  station: {
    lat: number;
    lng: number;
    temp: number | null;
    hum: number | null;
    windKmh: number | null;
    windDir: number | null;
  }
): { temp: number; hum: number; pressure: number; u: number; v: number; windKmh: number } {
  let temp = isFiniteNumber(station.temp) ? station.temp : 29.0;
  let hum = isFiniteNumber(station.hum) ? station.hum : 76.0;
  let pressure = 1011.5;
  const stWind = isFiniteNumber(station.windKmh) ? station.windKmh : 6.0;
  const stDir = isFiniteNumber(station.windDir) ? station.windDir : 110;
  const stUv = windToUv(stWind, stDir);
  let u = stUv.u;
  let v = stUv.v;

  if (grid && grid.points.length === grid.rows * grid.cols) {
    const minLat = grid.lats[0];
    const maxLat = grid.lats[grid.rows - 1];
    const minLng = grid.lngs[0];
    const maxLng = grid.lngs[grid.cols - 1];

    const fy = Math.max(
      0,
      Math.min(grid.rows - 1.0001, ((lat - minLat) / (maxLat - minLat)) * (grid.rows - 1))
    );
    const fx = Math.max(
      0,
      Math.min(grid.cols - 1.0001, ((lng - minLng) / (maxLng - minLng)) * (grid.cols - 1))
    );
    const r0 = Math.floor(fy);
    const c0 = Math.floor(fx);
    const r1 = Math.min(grid.rows - 1, r0 + 1);
    const c1 = Math.min(grid.cols - 1, c0 + 1);
    const ty = fy - r0;
    const tx = fx - c0;

    const p00 = grid.points[r0 * grid.cols + c0];
    const p10 = grid.points[r0 * grid.cols + c1];
    const p01 = grid.points[r1 * grid.cols + c0];
    const p11 = grid.points[r1 * grid.cols + c1];

    const bilerp = (k: "temp" | "hum" | "pressure" | "u" | "v") => {
      const top = p00[k] * (1 - tx) + p10[k] * tx;
      const bot = p01[k] * (1 - tx) + p11[k] * tx;
      return top * (1 - ty) + bot * ty;
    };

    temp = bilerp("temp");
    hum = bilerp("hum");
    pressure = bilerp("pressure");
    u = bilerp("u");
    v = bilerp("v");

    // Fuse live ESP32 sensor smoothly near the station (Gaussian sigma ≈ 0.35°)
    const d2 = (lat - station.lat) ** 2 + (lng - station.lng) ** 2;
    const wStation = Math.exp(-d2 / (2 * 0.35 * 0.35));
    if (wStation > 0.01) {
      if (isFiniteNumber(station.temp)) {
        temp = temp * (1 - wStation) + station.temp * wStation;
      }
      if (isFiniteNumber(station.hum)) {
        hum = hum * (1 - wStation) + station.hum * wStation;
      }
      if (isFiniteNumber(station.windKmh) && isFiniteNumber(station.windDir)) {
        u = u * (1 - wStation) + stUv.u * wStation;
        v = v * (1 - wStation) + stUv.v * wStation;
      }
    }
  }

  return {
    temp,
    hum,
    pressure,
    u,
    v,
    windKmh: Math.hypot(u, v),
  };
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

function MapController({
  lat,
  lng,
  recenterNonce,
  zoomActionRef,
}: {
  lat: number;
  lng: number;
  recenterNonce: number;
  zoomActionRef: React.MutableRefObject<{ zoomIn: () => void; zoomOut: () => void } | null>;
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
      map.flyTo([lat, lng], 10, { duration: 0.75 });
    }
    const t = window.setTimeout(() => map.invalidateSize(), 150);
    return () => window.clearTimeout(t);
  }, [map, lat, lng, recenterNonce]);

  return null;
}

/**
 * Zoom Earth-Grade Meteorological Canvas Renderer:
 * - Bilinear interpolated scalar heatmaps from real Open-Meteo GFS/ICON grid + live ESP32 fusion
 * - Smooth Marching-Squares contour isobars/isotherms (for Pressure & Temperature)
 * - 420-particle curved Wind Streamline engine driven by real 2D (u, v) wind vectors
 */
function ZoomEarthFieldCanvas({
  overlay,
  playing,
  grid,
  stationLat,
  stationLng,
  stationTemp,
  stationHum,
  stationWindKmh,
  stationWindDir,
}: {
  overlay: OverlayMode;
  playing: boolean;
  grid: WeatherGrid | null;
  stationLat: number;
  stationLng: number;
  stationTemp: number | null;
  stationHum: number | null;
  stationWindKmh: number | null;
  stationWindDir: number | null;
}) {
  const map = useMap();

  useEffect(() => {
    const isScalar =
      overlay === "temp" || overlay === "humidity" || overlay === "pressure";
    const isWind = overlay === "wind";
    if (!isScalar && !isWind) return;

    const container = map.getContainer();
    const canvas = document.createElement("canvas");
    canvas.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:416;";
    container.appendChild(canvas);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      canvas.remove();
      return;
    }

    let w = container.clientWidth || 720;
    let h = container.clientHeight || 480;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = container.clientWidth || 720;
      h = container.clientHeight || 480;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const station = {
      lat: stationLat,
      lng: stationLng,
      temp: stationTemp,
      hum: stationHum,
      windKmh: stationWindKmh,
      windDir: stationWindDir,
    };

    const renderScalar = () => {
      ctx.clearRect(0, 0, w, h);
      const cols = 64;
      const rows = 40;
      const off = document.createElement("canvas");
      off.width = cols;
      off.height = rows;
      const octx = off.getContext("2d");
      if (!octx) return;

      const img = octx.createImageData(cols, rows);
      const vals = new Float32Array(cols * rows);

      for (let r = 0; r < rows; r++) {
        const py = (r / (rows - 1)) * h;
        for (let c = 0; c < cols; c++) {
          const px = (c / (cols - 1)) * w;
          const ll = map.containerPointToLatLng([px, py]);
          const s = sampleGridAt(grid, ll.lat, ll.lng, station);
          const v =
            overlay === "temp"
              ? s.temp
              : overlay === "humidity"
              ? s.hum
              : s.pressure;
          vals[r * cols + c] = v;

          const rgb =
            overlay === "temp"
              ? lerpRgb(TEMP_STOPS, v)
              : overlay === "humidity"
              ? lerpRgb(HUM_STOPS, v)
              : lerpRgb(PRESSURE_STOPS, v);
          const idx = (r * cols + c) * 4;
          img.data[idx] = rgb[0];
          img.data[idx + 1] = rgb[1];
          img.data[idx + 2] = rgb[2];
          img.data[idx + 3] = overlay === "pressure" ? 132 : 128;
        }
      }

      octx.putImageData(img, 0, 0);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(off, 0, 0, w, h);

      // Smooth Marching-Squares contour lines for Pressure (isobars) & Temperature
      if (overlay === "pressure" || overlay === "temp") {
        const step = overlay === "pressure" ? 1.0 : 2.0;
        let minV = Infinity;
        let maxV = -Infinity;
        for (let i = 0; i < vals.length; i++) {
          if (vals[i] < minV) minV = vals[i];
          if (vals[i] > maxV) maxV = vals[i];
        }
        const firstLevel = Math.ceil(minV / step) * step;
        const cellW = w / (cols - 1);
        const cellH = h / (rows - 1);

        ctx.strokeStyle =
          overlay === "pressure"
            ? "rgba(255, 255, 255, 0.52)"
            : "rgba(255, 255, 255, 0.2)";
        ctx.lineWidth = overlay === "pressure" ? 1.25 : 0.9;
        ctx.lineCap = "round";

        for (let lv = firstLevel; lv <= maxV; lv += step) {
          ctx.beginPath();
          let labelPlaced = false;
          for (let r = 0; r < rows - 1; r++) {
            for (let c = 0; c < cols - 1; c++) {
              const a = vals[r * cols + c];
              const b = vals[r * cols + (c + 1)];
              const d = vals[(r + 1) * cols + c];
              const e = vals[(r + 1) * cols + (c + 1)];
              const pts: Array<[number, number]> = [];
              const x0 = c * cellW;
              const y0 = r * cellH;
              if ((a < lv) !== (b < lv)) {
                pts.push([x0 + ((lv - a) / (b - a)) * cellW, y0]);
              }
              if ((b < lv) !== (e < lv)) {
                pts.push([x0 + cellW, y0 + ((lv - b) / (e - b)) * cellH]);
              }
              if ((d < lv) !== (e < lv)) {
                pts.push([x0 + ((lv - d) / (e - d)) * cellW, y0 + cellH]);
              }
              if ((a < lv) !== (d < lv)) {
                pts.push([x0, y0 + ((lv - a) / (d - a)) * cellH]);
              }
              if (pts.length >= 2) {
                ctx.moveTo(pts[0][0], pts[0][1]);
                ctx.lineTo(pts[1][0], pts[1][1]);
                if (
                  !labelPlaced &&
                  overlay === "pressure" &&
                  c > 12 &&
                  c < cols - 12 &&
                  r > 6 &&
                  r < rows - 8
                ) {
                  labelPlaced = true;
                  ctx.save();
                  ctx.font = "700 10px ui-sans-serif, system-ui, sans-serif";
                  ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
                  ctx.shadowColor = "rgba(0,0,0,0.65)";
                  ctx.shadowBlur = 4;
                  ctx.fillText(String(Math.round(lv)), pts[0][0] + 4, pts[0][1] - 3);
                  ctx.restore();
                }
              }
            }
          }
          ctx.stroke();
        }
      }
      ctx.restore();
    };

    // Wind particle streamlines driven by real interpolated 2D wind field
    const particles = Array.from({ length: 380 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      age: Math.floor(Math.random() * 80),
      maxAge: 65 + Math.floor(Math.random() * 65),
    }));

    // Precompute coarse screen-space (u, v) velocity lookup for 60fps zero-jank streamlines
    const vCols = 28;
    const vRows = 18;
    let velU = new Float32Array(vCols * vRows);
    let velV = new Float32Array(vCols * vRows);
    let velSpd = new Float32Array(vCols * vRows);

    const rebuildWindLookup = () => {
      velU = new Float32Array(vCols * vRows);
      velV = new Float32Array(vCols * vRows);
      velSpd = new Float32Array(vCols * vRows);
      for (let r = 0; r < vRows; r++) {
        const py = (r / (vRows - 1)) * h;
        for (let c = 0; c < vCols; c++) {
          const px = (c / (vCols - 1)) * w;
          const ll = map.containerPointToLatLng([px, py]);
          const s = sampleGridAt(grid, ll.lat, ll.lng, station);
          const idx = r * vCols + c;
          velU[idx] = s.u;
          velV[idx] = -s.v; // screen Y increases downward
          velSpd[idx] = s.windKmh;
        }
      }
    };

    let raf = 0;
    if (isScalar) {
      renderScalar();
    } else if (isWind) {
      rebuildWindLookup();
      const stepWind = () => {
        if (playing) {
          ctx.globalCompositeOperation = "destination-in";
          ctx.fillStyle = "rgba(0, 0, 0, 0.92)";
          ctx.fillRect(0, 0, w, h);
          ctx.globalCompositeOperation = "source-over";

          ctx.lineCap = "round";
          for (const p of particles) {
            const gx = Math.max(0, Math.min(vCols - 1.001, (p.x / w) * (vCols - 1)));
            const gy = Math.max(0, Math.min(vRows - 1.001, (p.y / h) * (vRows - 1)));
            const r0 = Math.floor(gy);
            const c0 = Math.floor(gx);
            const idx = r0 * vCols + c0;
            const u = velU[idx];
            const v = velV[idx];
            const spd = velSpd[idx];

            const scale = 0.14;
            const mag = Math.hypot(u, v) || 1;
            const stepMag = Math.max(0.95, Math.min(3.6, mag * scale));
            const nx = p.x + (u / mag) * stepMag;
            const ny = p.y + (v / mag) * stepMag;

            const [rr, gg, bb] = lerpRgb(WIND_STOPS, spd);
            ctx.strokeStyle =
              spd < 18
                ? "rgba(241, 245, 249, 0.84)"
                : `rgba(${rr}, ${gg}, ${bb}, 0.92)`;
            ctx.lineWidth = spd >= 25 ? 1.8 : 1.25;

            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(nx, ny);
            ctx.stroke();

            p.x = nx;
            p.y = ny;
            p.age += 1;
            if (p.age > p.maxAge || p.x < -10 || p.x > w + 10 || p.y < -10 || p.y > h + 10) {
              p.x = Math.random() * w;
              p.y = Math.random() * h;
              p.age = 0;
            }
          }
        }
        raf = window.requestAnimationFrame(stepWind);
      };
      raf = window.requestAnimationFrame(stepWind);
    }

    const onMoveEnd = () => {
      if (isScalar) {
        renderScalar();
      } else if (isWind) {
        ctx.clearRect(0, 0, w, h);
        rebuildWindLookup();
      }
    };

    const onMoveStart = () => {
      if (isWind) ctx.clearRect(0, 0, w, h);
    };

    map.on("resize", resize);
    map.on("movestart zoomstart", onMoveStart);
    map.on("moveend zoomend resize", onMoveEnd);

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      map.off("resize", resize);
      map.off("movestart zoomstart", onMoveStart);
      map.off("moveend zoomend resize", onMoveEnd);
      canvas.remove();
    };
  }, [
    map,
    overlay,
    playing,
    grid,
    stationLat,
    stationLng,
    stationTemp,
    stationHum,
    stationWindKmh,
    stationWindDir,
  ]);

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
  const [weatherGrid, setWeatherGrid] = useState<WeatherGrid | null>(null);
  const zoomActionRef = useRef<{ zoomIn: () => void; zoomOut: () => void } | null>(null);

  const geoPlace = useReverseGeocode(
    gpsPosition?.latitude,
    gpsPosition?.longitude
  );

  // 1. Fetch live RainViewer 512px HD Radar & Satellite Infrared Clouds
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
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // 2. Fetch real Open-Meteo (ICON/GFS) 5x4 regional grid around station (zero API key!)
  const stationLat = gpsPosition?.latitude ?? null;
  const stationLng = gpsPosition?.longitude ?? null;

  useEffect(() => {
    if (!isFiniteNumber(stationLat) || !isFiniteNumber(stationLng)) return;
    let alive = true;
    const rows = 4;
    const cols = 5;
    const latSpan = 4.2;
    const lngSpan = 6.4;
    const lats: number[] = [];
    const lngs: number[] = [];
    for (let r = 0; r < rows; r++) {
      lats.push(Number((stationLat - latSpan / 2 + (r * latSpan) / (rows - 1)).toFixed(3)));
    }
    for (let c = 0; c < cols; c++) {
      lngs.push(Number((stationLng - lngSpan / 2 + (c * lngSpan) / (cols - 1)).toFixed(3)));
    }

    const qLats: number[] = [];
    const qLngs: number[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        qLats.push(lats[r]);
        qLngs.push(lngs[c]);
      }
    }

    const url = `https://api.open-meteo.com/v1/forecast?latitude=${qLats.join(",")}&longitude=${qLngs.join(",")}&current=temperature_2m,relative_humidity_2m,pressure_msl,wind_speed_10m,wind_direction_10m&timezone=Asia%2FJakarta`;

    fetch(url)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!alive || !Array.isArray(data) || data.length !== rows * cols) return;
        const points: GridPoint[] = data.map((item, i) => {
          const cur = item?.current ?? {};
          const temp = typeof cur.temperature_2m === "number" ? cur.temperature_2m : 29;
          const hum = typeof cur.relative_humidity_2m === "number" ? cur.relative_humidity_2m : 75;
          const pressure = typeof cur.pressure_msl === "number" ? cur.pressure_msl : 1011;
          const windKmh = typeof cur.wind_speed_10m === "number" ? cur.wind_speed_10m : 8;
          const windDir = typeof cur.wind_direction_10m === "number" ? cur.wind_direction_10m : 110;
          const { u, v } = windToUv(windKmh, windDir);
          return {
            lat: qLats[i],
            lng: qLngs[i],
            temp,
            hum,
            pressure,
            windKmh,
            windDir,
            u,
            v,
          };
        });
        setWeatherGrid({ lats, lngs, rows, cols, points });
      })
      .catch(() => {});

    return () => {
      alive = false;
    };
  }, [stationLat, stationLng]);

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

  const latestWindMs = latestData?.wind_speed;
  const latestWindKmh = isFiniteNumber(latestWindMs) ? latestWindMs * 3.6 : null;
  const latestTemp = latestData?.temperature;
  const latestHum = latestData?.humidity;

  // Regional city badges sampled from the real Open-Meteo grid (like Zoom Earth)
  const cityBadges = useMemo(() => {
    if (!weatherGrid || !gpsPosition) return [];
    const st = {
      lat: gpsPosition.latitude,
      lng: gpsPosition.longitude,
      temp: latestTemp ?? null,
      hum: latestHum ?? null,
      windKmh: latestWindKmh,
      windDir: latestData?.wind_direction ?? null,
    };
    return REFERENCE_CITIES.map((city) => {
      const s = sampleGridAt(weatherGrid, city.lat, city.lng, st);
      const valText =
        overlay === "pressure"
          ? `${Math.round(s.pressure)}`
          : overlay === "humidity"
          ? `${Math.round(s.hum)}%`
          : overlay === "wind"
          ? `${Math.round(s.windKmh)}`
          : `${Math.round(s.temp)}°`;
      return { ...city, valText };
    });
  }, [weatherGrid, gpsPosition, overlay, latestTemp, latestHum, latestWindKmh, latestData?.wind_direction]);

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

  const stationBadgeText =
    overlay === "temp" && isFiniteNumber(latestTemp)
      ? `${latestTemp.toFixed(1)}°`
      : overlay === "humidity" && isFiniteNumber(latestHum)
      ? `${latestHum.toFixed(0)}%`
      : overlay === "wind" && isFiniteNumber(latestWindMs)
      ? `${latestWindMs.toFixed(1)} m/s`
      : overlay === "pressure"
      ? `${Math.round(
          sampleGridAt(weatherGrid, gpsPosition.latitude, gpsPosition.longitude, {
            lat: gpsPosition.latitude,
            lng: gpsPosition.longitude,
            temp: latestTemp ?? null,
            hum: latestHum ?? null,
            windKmh: latestWindKmh,
            windDir: latestData?.wind_direction ?? null,
          }).pressure
        )} hPa`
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
          <span className="ze-model-pill">ICON / GFS + ESP32</span>
        </div>
      </div>

      <div className="aw-map-frame ze-map-frame">
        {/* Zoom Earth Floating Dark-Slate Sidebar (Left) */}
        <aside className="ze-layer-dock" aria-label="Lapisan peta Zoom Earth">
          <div className="ze-dock-brand">
            <span className="ze-brand-orb" />
            <span>METEORA EARTH</span>
          </div>

          <div className="ze-dock-section">LIVE MAPS</div>
          <button
            type="button"
            className={overlay === "clouds" ? "active" : ""}
            onClick={() => setOverlay("clouds")}
          >
            <Cloud size={14} /> <span>Satelit</span>
          </button>
          <button
            type="button"
            className={overlay === "radar" ? "active" : ""}
            onClick={() => setOverlay("radar")}
          >
            <CloudRain size={14} /> <span>Radar</span>
          </button>

          <div className="ze-dock-section">FORECAST MAPS</div>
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
            className={overlay === "pressure" ? "active" : ""}
            onClick={() => setOverlay("pressure")}
          >
            <Gauge size={14} /> <span>Tekanan</span>
          </button>
          <button
            type="button"
            className={overlay === "none" ? "active" : ""}
            onClick={() => setOverlay("none")}
          >
            <Layers size={14} /> <span>Polos</span>
          </button>
        </aside>

        {/* Zoom Earth Right-Side Vertical Circular Action Rail */}
        <div className="ze-right-rail">
          <button
            type="button"
            onClick={() => setBaseMap((m) => (m === "satellite" ? "street" : "satellite"))}
            title={baseMap === "satellite" ? "Ganti ke Peta Jalan" : "Ganti ke Citra Satelit"}
            aria-label="Ganti peta dasar"
          >
            {baseMap === "satellite" ? <MapIcon size={16} /> : <Satellite size={16} />}
          </button>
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

        {/* Zoom Earth Bottom-Left Color Scale Legend */}
        {overlay !== "none" && (
          <div className="ze-legend">
            {overlay === "temp" && (
              <>
                <span className="ze-legend-unit">°C</span>
                <div className="ze-legend-bar ze-bar-temp">
                  <span>10</span>
                  <span>20</span>
                  <span>27</span>
                  <span>33</span>
                  <span>40</span>
                </div>
              </>
            )}
            {overlay === "humidity" && (
              <>
                <span className="ze-legend-unit">%</span>
                <div className="ze-legend-bar ze-bar-hum">
                  <span>20</span>
                  <span>45</span>
                  <span>65</span>
                  <span>82</span>
                  <span>95</span>
                </div>
              </>
            )}
            {overlay === "pressure" && (
              <>
                <span className="ze-legend-unit">hPa</span>
                <div className="ze-legend-bar ze-bar-pressure">
                  <span>995</span>
                  <span>1006</span>
                  <span>1012</span>
                  <span>1018</span>
                  <span>1028</span>
                </div>
              </>
            )}
            {overlay === "wind" && (
              <>
                <span className="ze-legend-unit">km/j</span>
                <div className="ze-legend-bar ze-bar-wind">
                  <span>0</span>
                  <span>12</span>
                  <span>25</span>
                  <span>40</span>
                  <span>60</span>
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
              aria-label={playing ? "Jeda animasi" : "Putar animasi"}
            >
              {playing ? <Pause size={13} /> : <Play size={13} />}
            </button>
            <span className="aw-player-label">
              {overlay === "radar" && currentFrame ? (
                <>
                  Radar · <b>{formatFrameTimeWib(currentFrame.time)}</b>
                </>
              ) : overlay === "clouds" && currentFrame ? (
                <>
                  Satelit · <b>{formatFrameTimeWib(currentFrame.time)}</b>
                </>
              ) : overlay === "wind" ? (
                <>
                  Angin ·{" "}
                  <b>
                    {isFiniteNumber(latestWindMs)
                      ? `${latestWindMs.toFixed(1)} m/s`
                      : "0.0 m/s"}
                    {compass ? ` ${compass.code}` : ""}
                  </b>
                </>
              ) : overlay === "temp" ? (
                <>
                  Suhu ·{" "}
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
                      ? `${latestHum.toFixed(0)}%`
                      : "—"}
                  </b>
                </>
              ) : (
                <>
                  Tekanan · <b>{stationBadgeText}</b>
                </>
              )}
            </span>
          </div>
        )}

        <MapContainer
          center={[gpsPosition.latitude, gpsPosition.longitude]}
          zoom={7}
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

          {/* Live RainViewer 512px Retina Satellite Clouds & Precipitation Radar */}
          {currentFrame && (overlay === "radar" || overlay === "clouds") && (
            <TileLayer
              key={currentFrame.url}
              attribution="Weather &copy; RainViewer"
              url={currentFrame.url}
              maxNativeZoom={overlay === "clouds" ? 6 : 7}
              maxZoom={18}
              opacity={overlay === "clouds" ? 0.62 : 0.75}
              zIndex={412}
              className="ze-smooth-weather-tile"
            />
          )}

          <ZoomEarthFieldCanvas
            overlay={overlay}
            playing={playing}
            grid={weatherGrid}
            stationLat={gpsPosition.latitude}
            stationLng={gpsPosition.longitude}
            stationTemp={latestTemp ?? null}
            stationHum={latestHum ?? null}
            stationWindKmh={latestWindKmh}
            stationWindDir={latestData?.wind_direction ?? null}
          />

          <MapController
            lat={gpsPosition.latitude}
            lng={gpsPosition.longitude}
            recenterNonce={recenterNonce}
            zoomActionRef={zoomActionRef}
          />

          {/* Regional City Weather Pills (Zoom Earth style) */}
          {overlay !== "none" &&
            cityBadges.map((city) => (
              <CircleMarker
                key={city.name}
                center={[city.lat, city.lng]}
                radius={2.5}
                pathOptions={{
                  color: "#ffffff",
                  weight: 1,
                  fillColor: "#ffffff",
                  fillOpacity: 0.7,
                }}
              >
                <LeafletTooltip
                  permanent
                  direction="top"
                  offset={[0, -4]}
                  className="ze-city-pill"
                >
                  <span>{city.name}</span>
                  <b>{city.valText}</b>
                </LeafletTooltip>
              </CircleMarker>
            ))}

          {/* Live ESP32 METEORA Station Marker */}
          <CircleMarker
            center={[gpsPosition.latitude, gpsPosition.longitude]}
            radius={16}
            pathOptions={{
              color: "transparent",
              fillColor: online ? "#38bdf8" : "#94a3b8",
              fillOpacity: 0.24,
            }}
          />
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
