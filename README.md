# METEORA AIoT — Portable Weather Station Monitoring Platform

Next.js 14 + TypeScript + Tailwind CSS + Supabase monitoring platform for the **METEORA Portable AIoT Weather Station** (ESP32 Dev Module).

## Hardware Architecture

- **Microcontroller**: ESP32 Dev Module (Wi-Fi)
- **Sensors**:
  1. **SHT31** (I²C) — Air temperature (°C) & Relative humidity (%RH)
  2. **Cup Anemometer** (Pulse / Reed Switch) — Wind speed (m/s), pulses, frequency
  3. **Wind Vane** (Analog ADC / resistor ladder) — Wind direction (0°–360°, 16-point compass)
  4. **GUVA-S12SD** (Analog ADC) — UV radiation (raw ADC, analog voltage, calibrated UV Index)
  5. **u-blox NEO-M8N / NEO-M10** (UART) — Latitude, longitude, GPS fix, satellite count

## Data Flow

`Sensors → ESP32 → Wi-Fi (HTTPS POST + x-device-token) → /api/device/telemetry → Supabase (public.meteora_telemetry) → METEORA Web Dashboard`

No simulated or dummy telemetry is displayed in the production dashboard. When no telemetry exists, the device is offline, a sensor reading is `null`, or GPS fix is unavailable, the UI displays explicit empty/offline states.

## Environment Variables

Copy `.env.example` to `.env.local` and fill in your real credentials:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=SERVER_ONLY_SECRET
DEVICE_API_TOKEN=LONG_RANDOM_DEVICE_TOKEN
AI_API_KEY=YOUR_PROVIDER_KEY
AI_BASE_URL=https://api.groq.com/openai/v1
AI_MODEL=llama-3.1-8b-instant
```

> **Security**: `SUPABASE_SERVICE_ROLE_KEY`, `DEVICE_API_TOKEN`, and `AI_API_KEY` are strictly server-only. Never prefix them with `NEXT_PUBLIC_` or expose them in browser code.

## Supabase Setup & Migration

1. Open your Supabase project → **SQL Editor**.
2. Run the full contents of `supabase/schema.sql`.
3. The script is **non-destructive**: it preserves `public.meteora_profiles`, `public.meteora_telemetry`, historical data, and Row Level Security (RLS), while adding optional extended hardware columns (`uv_raw`, `uv_voltage`, `uv_calibrated`, `wind_vane_raw`, `anemometer_pulses`, `anemometer_frequency`, `gps_fix`, `satellites`, `battery_voltage`) via `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`.

## Device Telemetry API (`/api/device/telemetry`)

### `POST /api/device/telemetry` (ESP32 → Server)

Headers:
- `Content-Type: application/json`
- `x-device-token: <DEVICE_API_TOKEN>`

Supported `event_type` values:
- `"data"` — Sensor telemetry payload
- `"heartbeat"` — Device liveness / Wi-Fi status ping

Example `data` payload:
```json
{
  "device_id": "METEORA-001",
  "event_type": "data",
  "wifi_connected": true,
  "device_on": true,
  "temperature": 28.4,
  "humidity": 72.5,
  "wind_speed": 2.35,
  "wind_direction": 135,
  "wind_vane_raw": 1840,
  "anemometer_pulses": 12,
  "anemometer_frequency": 2.4,
  "uv_index": null,
  "uv_raw": 412,
  "uv_voltage": 0.332,
  "uv_calibrated": false,
  "gps_fix": true,
  "satellites": 7,
  "latitude": -7.42412,
  "longitude": 109.23915
}
```

Example `heartbeat` payload:
```json
{
  "device_id": "METEORA-001",
  "event_type": "heartbeat",
  "wifi_connected": true,
  "device_on": true
}
```

### `GET /api/device/telemetry` (Dashboard → Server)

Requires a valid Supabase user JWT in `Authorization: Bearer <access_token>`.

Query parameters:
- `device_id` (default: `METEORA-001`)
- `range`: `1h` | `24h` | `7d` | `30d`
- `from` / `to`: ISO-8601 timestamps for custom range
- `limit`: 1–1000 (default: 200)

## Sensor Conventions & Calibration Notes

- **Wind Direction**: Meteorological convention — reported degrees indicate the direction **from which** the wind blows (`0° = North / Utara`, clockwise). Historical averages use **circular mean** (`atan2(Σsin, Σcos)`) to avoid `0°/360°` boundary distortion.
- **UV Radiation (GUVA-S12SD)**: UV Index and WHO risk categories are only displayed when calibration is confirmed (`uv_calibrated: true` in payload or enabled in Settings after firmware calibration). Otherwise, the UI displays `"UV Index belum terkalibrasi."` alongside raw ADC/voltage readings.
- **Weather Classification**: Explicitly labeled **"Rule-based weather classification"** based on transparent sensor thresholds. It is not a trained machine-learning model and does not produce output when required inputs are missing.
- **Device Status Thresholds**: Online when latest heartbeat/telemetry is within **60 seconds** (`device_on !== false`); actively receiving data when latest `data` event is within **30 seconds**.

## Local Development & Build

```powershell
npm install
npm run dev
```

Verify production build & TypeScript:
```powershell
npx tsc --noEmit
npm run build
```
