export type TelemetryEventType = "data" | "heartbeat";

export interface TelemetryRow {
  id: number;
  device_id: string;
  event_type: TelemetryEventType;
  wifi_connected: boolean;
  wifi_ssid?: string | null;
  wifi_rssi?: number | null;
  device_on: boolean;
  temperature: number | null;
  humidity: number | null;
  wind_direction: number | null;
  wind_speed: number | null;
  uv_index: number | null;
  uv_raw?: number | null;
  uv_voltage?: number | null;
  uv_calibrated?: boolean | null;
  wind_vane_raw?: number | null;
  anemometer_pulses?: number | null;
  anemometer_frequency?: number | null;
  gps_fix?: boolean | null;
  satellites?: number | null;
  latitude: number | null;
  longitude: number | null;
  battery_voltage?: number | null;
  created_at: string;
}

export interface TelemetryApiResponse {
  configured: boolean;
  device_id: string;
  server_time: string;
  latest_data: TelemetryRow | null;
  latest_heartbeat: TelemetryRow | null;
  latest_event: TelemetryRow | null;
  rows: TelemetryRow[];
  count: number;
  error?: string;
}

export type TimeRangeKey = "1h" | "24h" | "7d" | "30d" | "custom";

export interface WindDirectionInfo {
  degrees: number;
  normalizedDegrees: number;
  code: string;
  labelId: string;
  labelEn: string;
}

export interface UvCategoryInfo {
  index: number;
  category: "Low" | "Moderate" | "High" | "Very High" | "Extreme";
  labelId: string;
  color: string;
  bgColor: string;
}

export interface GpsPosition {
  latitude: number;
  longitude: number;
  gpsFix: boolean;
  satellites: number | null;
  updatedAt: string;
  source?: "gps" | "wifi";
}

export interface SensorAvailability {
  sht31: boolean;
  anemometer: boolean;
  windVane: boolean;
  uv: boolean;
  gps: boolean;
}

export interface DeviceStatusInfo {
  deviceId: string;
  hasAnyTelemetry: boolean;
  online: boolean;
  wifiDisconnected?: boolean;
  wifiConnected: boolean;
  wifiSsid: string | null;
  wifiRssi: number | null;
  receivingData: boolean;
  lastHeartbeatAt: string | null;
  lastDataAt: string | null;
  lastEventAt: string | null;
  heartbeatAgeSec: number | null;
  dataAgeSec: number | null;
  batteryVoltage: number | null;
  batteryAvailable: boolean;
  sensors: SensorAvailability;
}

export interface WeatherClassificationResult {
  label: string;
  detail: string;
  method: "Rule-based weather classification";
  parametersUsed: Array<{ name: string; value: string }>;
}

export interface DashboardSettings {
  deviceId: string;
  refreshIntervalMs: number;
  compact: boolean;
  notifications: boolean;
  windCalibrationNote: string;
  uvCalibrated: boolean;
}
