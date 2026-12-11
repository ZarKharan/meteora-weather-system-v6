import type { DashboardSettings } from "./types";

export const DEFAULT_DEVICE_ID = "meteora-esp32-01";

/**
 * Centralized device connectivity thresholds (seconds).
 * - Online: latest heartbeat or telemetry event received within 18 seconds and device_on !== false.
 *   (ESP32 transmits every 8s, so a dropped hotspot/power loss is detected rapidly without false flickers.)
 * - Receiving Data: latest `data` telemetry event received within 15 seconds while online.
 */
export const DEVICE_ONLINE_TIMEOUT_SEC = 18;
export const DATA_ACTIVE_TIMEOUT_SEC = 15;

export const DEFAULT_REFRESH_INTERVAL_MS = 3_000;

export const REFRESH_INTERVAL_OPTIONS = [
  { label: "3 detik (Realtime)", value: 3_000 },
  { label: "5 detik", value: 5_000 },
  { label: "10 detik", value: 10_000 },
  { label: "30 detik", value: 30_000 },
] as const;

export const DEFAULT_SETTINGS: DashboardSettings = {
  deviceId: DEFAULT_DEVICE_ID,
  refreshIntervalMs: DEFAULT_REFRESH_INTERVAL_MS,
  compact: false,
  notifications: true,
  windCalibrationNote: "Belum terverifikasi di server",
  uvCalibrated: false,
};

export const SETTINGS_STORAGE_KEY = "meteora-settings-v4";

/**
 * Standard meteorological wind direction convention:
 * Reported degree indicates the direction FROM WHICH the wind blows (clockwise from true North).
 * 0° = North (Utara), 90° = East (Timur), 180° = South (Selatan), 270° = West (Barat).
 */
export const WIND_DIRECTION_CONVENTION =
  "Konvensi meteorologi: arah asal datangnya angin (0° = Utara, searah jarum jam). Pastikan orientasi panah Wind Vane sejajar Utara saat kalibrasi.";

export const EMPTY_MESSAGES = {
  noTelemetry: "Belum ada data sensor yang diterima.",
  deviceOffline: "Perangkat tidak terhubung.",
  sensorUnavailable: "Data sensor tidak tersedia.",
  uvUncalibrated: "UV Index belum terkalibrasi.",
  gpsWaiting: "Menunggu sinyal GPS.",
  batteryUnavailable: "Monitoring baterai belum tersedia.",
} as const;

export const COMPASS_16_POINTS: ReadonlyArray<{
  code: string;
  labelId: string;
  labelEn: string;
  deg: number;
}> = [
  { code: "N", labelId: "Utara", labelEn: "North", deg: 0 },
  { code: "NNE", labelId: "Utara-Timur Laut", labelEn: "North-Northeast", deg: 22.5 },
  { code: "NE", labelId: "Timur Laut", labelEn: "Northeast", deg: 45 },
  { code: "ENE", labelId: "Timur-Timur Laut", labelEn: "East-Northeast", deg: 67.5 },
  { code: "E", labelId: "Timur", labelEn: "East", deg: 90 },
  { code: "ESE", labelId: "Timur-Tenggara", labelEn: "East-Southeast", deg: 112.5 },
  { code: "SE", labelId: "Tenggara", labelEn: "Southeast", deg: 135 },
  { code: "SSE", labelId: "Selatan-Tenggara", labelEn: "South-Southeast", deg: 157.5 },
  { code: "S", labelId: "Selatan", labelEn: "South", deg: 180 },
  { code: "SSW", labelId: "Selatan-Barat Daya", labelEn: "South-Southwest", deg: 202.5 },
  { code: "SW", labelId: "Barat Daya", labelEn: "Southwest", deg: 225 },
  { code: "WSW", labelId: "Barat-Barat Daya", labelEn: "West-Southwest", deg: 247.5 },
  { code: "W", labelId: "Barat", labelEn: "West", deg: 270 },
  { code: "WNW", labelId: "Barat-Barat Laut", labelEn: "West-Northwest", deg: 292.5 },
  { code: "NW", labelId: "Barat Laut", labelEn: "Northwest", deg: 315 },
  { code: "NNW", labelId: "Utara-Barat Laut", labelEn: "North-Northwest", deg: 337.5 },
];
