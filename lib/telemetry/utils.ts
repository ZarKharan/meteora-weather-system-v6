import {
  COMPASS_16_POINTS,
  DATA_ACTIVE_TIMEOUT_SEC,
  DEFAULT_DEVICE_ID,
  DEFAULT_SETTINGS,
  DEVICE_ONLINE_TIMEOUT_SEC,
  SETTINGS_STORAGE_KEY,
} from "./constants";
import type {
  DashboardSettings,
  DeviceStatusInfo,
  GpsPosition,
  TelemetryRow,
  UvCategoryInfo,
  WeatherClassificationResult,
  WindDirectionInfo,
} from "./types";

export function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

export function normalizeDegrees(deg: number): number {
  const mod = deg % 360;
  return mod < 0 ? mod + 360 : mod;
}

/**
 * Convert wind direction in degrees (0-360) to 16-point standard compass.
 * Returns null if value is missing or invalid.
 */
export function degreesToCompass16(deg: number | null | undefined): WindDirectionInfo | null {
  if (!isFiniteNumber(deg)) return null;
  const normalized = normalizeDegrees(deg);
  const index = Math.round(normalized / 22.5) % 16;
  const point = COMPASS_16_POINTS[index];
  return {
    degrees: deg,
    normalizedDegrees: normalized,
    code: point.code,
    labelId: point.labelId,
    labelEn: point.labelEn,
  };
}

/**
 * Compute circular mean of wind direction angles in degrees (0-360).
 * Avoids wrap-around distortion across the 0°/360° boundary.
 */
export function circularMeanDegrees(values: ReadonlyArray<number | null | undefined>): number | null {
  let sinSum = 0;
  let cosSum = 0;
  let count = 0;

  for (const val of values) {
    if (!isFiniteNumber(val)) continue;
    const rad = (normalizeDegrees(val) * Math.PI) / 180;
    sinSum += Math.sin(rad);
    cosSum += Math.cos(rad);
    count += 1;
  }

  if (count === 0) return null;
  if (Math.abs(sinSum) < 1e-9 && Math.abs(cosSum) < 1e-9) return null;

  const meanRad = Math.atan2(sinSum / count, cosSum / count);
  return normalizeDegrees((meanRad * 180) / Math.PI);
}

/**
 * Standard arithmetic mean that ignores null/undefined/NaN values.
 * Returns null when there are no valid readings.
 */
export function safeMean(values: ReadonlyArray<number | null | undefined>): number | null {
  let sum = 0;
  let count = 0;
  for (const v of values) {
    if (isFiniteNumber(v)) {
      sum += v;
      count += 1;
    }
  }
  return count > 0 ? sum / count : null;
}

/**
 * Standard WHO UV Index risk categories.
 * Only returns a category when uvIndex is a valid non-negative number AND calibration is not explicitly false.
 */
export function getUvCategory(
  uvIndex: number | null | undefined,
  uvCalibrated?: boolean | null
): UvCategoryInfo | null {
  if (!isFiniteNumber(uvIndex) || uvIndex < 0) return null;
  if (uvCalibrated === false) return null;

  if (uvIndex < 3) {
    return { index: uvIndex, category: "Low", labelId: "Rendah", color: "#15803d", bgColor: "#dcfce7" };
  }
  if (uvIndex < 6) {
    return { index: uvIndex, category: "Moderate", labelId: "Sedang", color: "#a16207", bgColor: "#fef9c3" };
  }
  if (uvIndex < 8) {
    return { index: uvIndex, category: "High", labelId: "Tinggi", color: "#c2410c", bgColor: "#ffedd5" };
  }
  if (uvIndex < 11) {
    return { index: uvIndex, category: "Very High", labelId: "Sangat Tinggi", color: "#b91c1c", bgColor: "#fee2e2" };
  }
  return { index: uvIndex, category: "Extreme", labelId: "Ekstrem", color: "#6b21a8", bgColor: "#f3e8ff" };
}

/**
 * Extract valid GPS position from a telemetry row.
 * Rejects null, NaN, out-of-range coordinates, gps_fix === false, and (0, 0) uninitialized GPS sentinel.
 */
export function extractValidGps(row: TelemetryRow | null | undefined): GpsPosition | null {
  if (!row) return null;
  if (row.gps_fix === false) return null;
  if (!isFiniteNumber(row.latitude) || !isFiniteNumber(row.longitude)) return null;
  if (row.latitude < -90 || row.latitude > 90 || row.longitude < -180 || row.longitude > 180) return null;
  if (Math.abs(row.latitude) < 1e-6 && Math.abs(row.longitude) < 1e-6) return null;

  return {
    latitude: row.latitude,
    longitude: row.longitude,
    gpsFix: row.gps_fix ?? true,
    satellites: isFiniteNumber(row.satellites) ? Math.round(row.satellites) : null,
    updatedAt: row.created_at,
  };
}

export function computeAgeSeconds(iso: string | null | undefined, nowMs: number): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.round((nowMs - t) / 1000));
}

export function computeDeviceStatus(
  deviceId: string,
  latestHeartbeat: TelemetryRow | null,
  latestData: TelemetryRow | null,
  latestEvent: TelemetryRow | null,
  serverTimeIso?: string | null
): DeviceStatusInfo {
  const nowMs = serverTimeIso && Number.isFinite(new Date(serverTimeIso).getTime())
    ? new Date(serverTimeIso).getTime()
    : Date.now();

  const lastHeartbeatAt = latestHeartbeat?.created_at ?? null;
  const lastDataAt = latestData?.created_at ?? null;
  const lastEventAt = latestEvent?.created_at ?? lastDataAt ?? lastHeartbeatAt;

  const heartbeatAgeSec = computeAgeSeconds(lastHeartbeatAt ?? lastEventAt, nowMs);
  const dataAgeSec = computeAgeSeconds(lastDataAt, nowMs);
  const eventAgeSec = computeAgeSeconds(lastEventAt, nowMs);

  const hasAnyTelemetry = Boolean(latestEvent || latestData || latestHeartbeat);
  const wifiDisconnected = Boolean(
    latestEvent &&
      latestEvent.event_type === "heartbeat" &&
      latestEvent.wifi_connected === false &&
      latestEvent.device_on === false &&
      eventAgeSec !== null &&
      eventAgeSec <= 35
  );
  const online =
    hasAnyTelemetry &&
    eventAgeSec !== null &&
    eventAgeSec <= DEVICE_ONLINE_TIMEOUT_SEC &&
    latestEvent?.device_on !== false;

  const wifiConnected =
    online &&
    !wifiDisconnected &&
    (Boolean(latestEvent?.wifi_connected) || latestEvent?.event_type === "data");
  const rawSsid =
    latestEvent?.wifi_ssid ??
    latestData?.wifi_ssid ??
    latestHeartbeat?.wifi_ssid ??
    null;
  const wifiSsid =
    typeof rawSsid === "string" && rawSsid.trim() ? rawSsid.trim() : null;
  const rawRssi =
    latestEvent?.wifi_rssi ??
    latestData?.wifi_rssi ??
    latestHeartbeat?.wifi_rssi ??
    null;
  const wifiRssi = isFiniteNumber(rawRssi) ? Math.round(rawRssi) : null;
  const receivingData =
    online && dataAgeSec !== null && dataAgeSec <= DATA_ACTIVE_TIMEOUT_SEC;

  // Median of recent valid readings (event, data, heartbeat) to ignore single-packet ADC glitches
  const recentBatts = [
    latestEvent?.battery_voltage,
    latestData?.battery_voltage,
    latestHeartbeat?.battery_voltage,
  ].filter((v): v is number => isFiniteNumber(v) && v > 0.5);
  let batterySource: number | null =
    latestEvent?.battery_voltage ??
    latestData?.battery_voltage ??
    latestHeartbeat?.battery_voltage ??
    null;
  if (recentBatts.length >= 2) {
    const sorted = [...recentBatts].sort((a, b) => a - b);
    batterySource = sorted[Math.floor(sorted.length / 2)];
  }
  const batteryAvailable = isFiniteNumber(batterySource);

  return {
    deviceId: deviceId || DEFAULT_DEVICE_ID,
    hasAnyTelemetry,
    online,
    wifiDisconnected,
    wifiConnected,
    wifiSsid,
    wifiRssi,
    receivingData,
    lastHeartbeatAt,
    lastDataAt,
    lastEventAt,
    heartbeatAgeSec,
    dataAgeSec,
    batteryVoltage: batteryAvailable ? batterySource : null,
    batteryAvailable,
    sensors: {
      sht31: Boolean(latestData && (isFiniteNumber(latestData.temperature) || isFiniteNumber(latestData.humidity))),
      anemometer: Boolean(
        latestData &&
          (isFiniteNumber(latestData.wind_speed) ||
            isFiniteNumber(latestData.anemometer_pulses) ||
            isFiniteNumber(latestData.anemometer_frequency))
      ),
      windVane: Boolean(
        latestData && (isFiniteNumber(latestData.wind_direction) || isFiniteNumber(latestData.wind_vane_raw))
      ),
      uv: Boolean(
        latestData &&
          (isFiniteNumber(latestData.uv_index) ||
            isFiniteNumber(latestData.uv_raw) ||
            isFiniteNumber(latestData.uv_voltage))
      ),
      gps: Boolean(extractValidGps(latestData)),
    },
  };
}

/**
 * Honest rule-based weather classification.
 * Returns null if required real sensor inputs (temperature, humidity, wind_speed) are missing.
 */
export function classifyWeatherRuleBased(
  row: TelemetryRow | null | undefined
): WeatherClassificationResult | null {
  if (!row) return null;
  const { temperature, humidity, wind_speed, uv_index, uv_calibrated } = row;

  if (!isFiniteNumber(temperature) || !isFiniteNumber(humidity) || !isFiniteNumber(wind_speed)) {
    return null;
  }

  const hasValidUv = isFiniteNumber(uv_index) && uv_calibrated !== false;
  const parametersUsed: Array<{ name: string; value: string }> = [
    { name: "Suhu (SHT31)", value: `${temperature.toFixed(1)} °C` },
    { name: "Kelembapan (SHT31)", value: `${humidity.toFixed(1)} %RH` },
    { name: "Kecepatan Angin (Anemometer)", value: `${wind_speed.toFixed(2)} m/s` },
  ];
  if (hasValidUv) {
    parametersUsed.push({ name: "Indeks UV (GUVA-S12SD)", value: uv_index.toFixed(1) });
  }

  if (wind_speed >= 8) {
    return {
      label: "Berangin Kencang",
      detail: "Kecepatan angin terukur ≥ 8,0 m/s pada stasiun pengamatan.",
      method: "Rule-based weather classification",
      parametersUsed,
    };
  }
  if (hasValidUv && uv_index >= 7 && humidity < 75 && wind_speed < 5) {
    return {
      label: "Cerah / Radiasi UV Tinggi",
      detail: "Indeks UV ≥ 7,0 dengan kelembapan relatif di bawah 75% dan angin ringan.",
      method: "Rule-based weather classification",
      parametersUsed,
    };
  }
  if (humidity >= 88 && wind_speed < 2.5) {
    return {
      label: "Lembap / Potensi Berawan Tebal",
      detail: "Kelembapan relatif ≥ 88% dengan pergerakan angin rendah (< 2,5 m/s).",
      method: "Rule-based weather classification",
      parametersUsed,
    };
  }
  if (hasValidUv && uv_index <= 2 && humidity >= 80) {
    return {
      label: "Mendung / Redup",
      detail: "Radiasi UV rendah (≤ 2,0) disertai kelembapan relatif ≥ 80%.",
      method: "Rule-based weather classification",
      parametersUsed,
    };
  }
  if (temperature >= 33 && humidity < 65) {
    return {
      label: "Panas & Kering",
      detail: "Suhu udara ≥ 33,0 °C dengan kelembapan relatif di bawah 65%.",
      method: "Rule-based weather classification",
      parametersUsed,
    };
  }

  return {
    label: "Normal / Cerah Berawan",
    detail: "Parameter suhu, kelembapan, dan angin berada pada rentang ambang menengah.",
    method: "Rule-based weather classification",
    parametersUsed,
  };
}

export function formatTimestamp(iso: string | null | undefined, withDate = true): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "—";
  const timeStr = d
    .toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    })
    .replace(/\./g, ":");
  if (!withDate) return timeStr;
  const dateStr = d.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  return `${dateStr}, ${timeStr}`;
}

export interface LastSensorRecord<T> {
  value: T;
  createdAt: string;
}

/**
 * Find the most recent valid reading for a given sensor across latestData and historical rows.
 */
export function findLastValidReading<T>(
  latestData: TelemetryRow | null,
  rows: ReadonlyArray<TelemetryRow>,
  extractor: (row: TelemetryRow) => T | null
): LastSensorRecord<T> | null {
  if (latestData) {
    const val = extractor(latestData);
    if (val !== null) {
      return { value: val, createdAt: latestData.created_at };
    }
  }
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const val = extractor(rows[i]);
    if (val !== null) {
      return { value: val, createdAt: rows[i].created_at };
    }
  }
  return null;
}

export function formatChartTime(iso: string, range: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  if (range === "7d" || range === "30d" || range === "custom") {
    return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short" }) +
      " " +
      d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

export function formatRelativeAge(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return "Belum ada data";
  if (seconds < 5) return "Baru saja";
  if (seconds < 60) return `${seconds} detik lalu`;
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return `${mins} menit lalu`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  return `${days} hari lalu`;
}

export function loadDashboardSettings(): DashboardSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<DashboardSettings>;
    return {
      deviceId:
        typeof parsed.deviceId === "string" && parsed.deviceId.trim()
          ? parsed.deviceId.trim()
          : DEFAULT_SETTINGS.deviceId,
      refreshIntervalMs:
        typeof parsed.refreshIntervalMs === "number" && parsed.refreshIntervalMs >= 3000
          ? parsed.refreshIntervalMs
          : DEFAULT_SETTINGS.refreshIntervalMs,
      compact: Boolean(parsed.compact),
      notifications: parsed.notifications ?? DEFAULT_SETTINGS.notifications,
      windCalibrationNote:
        typeof parsed.windCalibrationNote === "string"
          ? parsed.windCalibrationNote
          : DEFAULT_SETTINGS.windCalibrationNote,
      uvCalibrated: Boolean(parsed.uvCalibrated),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveDashboardSettings(settings: DashboardSettings): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
}

export function rowsToCsv(rows: ReadonlyArray<TelemetryRow>): string {
  const headers = [
    "id",
    "created_at",
    "device_id",
    "event_type",
    "wifi_connected",
    "device_on",
    "temperature_c",
    "humidity_rh",
    "wind_speed_ms",
    "wind_direction_deg",
    "wind_direction_compass",
    "wind_vane_raw",
    "anemometer_pulses",
    "anemometer_frequency_hz",
    "uv_index",
    "uv_raw",
    "uv_voltage_v",
    "gps_fix",
    "satellites",
    "latitude",
    "longitude",
    "battery_voltage_v",
  ];

  const escapeCell = (v: unknown): string => {
    if (v === null || v === undefined) return "";
    const s = String(v);
    if (s.includes(",") || s.includes('"') || s.includes("\n")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const lines = rows.map((r) => {
    const compass = degreesToCompass16(r.wind_direction);
    return [
      r.id,
      r.created_at,
      r.device_id,
      r.event_type,
      r.wifi_connected,
      r.device_on,
      r.temperature,
      r.humidity,
      r.wind_speed,
      r.wind_direction,
      compass ? compass.code : "",
      r.wind_vane_raw ?? "",
      r.anemometer_pulses ?? "",
      r.anemometer_frequency ?? "",
      r.uv_index,
      r.uv_raw ?? "",
      r.uv_voltage ?? "",
      r.gps_fix ?? "",
      r.satellites ?? "",
      r.latitude,
      r.longitude,
      r.battery_voltage ?? "",
    ]
      .map(escapeCell)
      .join(",");
  });

  return ["sep=,", headers.join(","), ...lines].join("\r\n");
}
