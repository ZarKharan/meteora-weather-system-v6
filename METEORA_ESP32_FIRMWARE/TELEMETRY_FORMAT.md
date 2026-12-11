# METEORA — Format Payload Telemetry

Seluruh payload telah diaudit dan diselaraskan 1:1 dengan:
- `app/api/device/telemetry/route.ts`
- `lib/telemetry/types.ts`
- `supabase/schema.sql` (`public.meteora_telemetry`)

## Endpoint & Header

- **URL**: `POST https://meteora-weather-system-v6.vercel.app/api/device/telemetry`
- **Headers**:
  - `Content-Type: application/json`
  - `x-device-token: <DEVICE_API_TOKEN>`

---

## 1. Event `heartbeat` (Interval default: 30 detik)

```json
{
  "device_id": "meteora-esp32-01",
  "event_type": "heartbeat",
  "wifi_connected": true,
  "device_on": true,
  "battery_voltage": 7.62
}
```
*(Jika baterai tidak terbaca/USB-only, `"battery_voltage": null`.)*

---

## 2. Event `data` (Interval default: 5 detik)

### Contoh sebelum kalibrasi sensor & GPS belum fix:
```json
{
  "device_id": "meteora-esp32-01",
  "event_type": "data",
  "wifi_connected": true,
  "device_on": true,
  "temperature": 28.45,
  "humidity": 71.20,
  "wind_speed": null,
  "wind_direction": null,
  "wind_vane_raw": 1842,
  "anemometer_pulses": 0,
  "anemometer_frequency": 0.000,
  "uv_index": null,
  "uv_raw": 412,
  "uv_voltage": 0.3320,
  "uv_calibrated": false,
  "gps_fix": false,
  "satellites": 0,
  "latitude": null,
  "longitude": null,
  "battery_voltage": null
}
```

### Contoh setelah seluruh sensor terkalibrasi & GPS fix:
```json
{
  "device_id": "meteora-esp32-01",
  "event_type": "data",
  "wifi_connected": true,
  "device_on": true,
  "temperature": 29.12,
  "humidity": 68.50,
  "wind_speed": 2.40,
  "wind_direction": 135.0,
  "wind_vane_raw": 1165,
  "anemometer_pulses": 7,
  "anemometer_frequency": 3.500,
  "uv_index": 5.20,
  "uv_raw": 640,
  "uv_voltage": 0.5200,
  "uv_calibrated": true,
  "gps_fix": true,
  "satellites": 8,
  "latitude": -7.424120,
  "longitude": 109.239150,
  "battery_voltage": 7.84
}
```

## Aturan Nilai `null`

Firmware **tidak pernah** mengganti pembacaan tidak valid atau belum terkalibrasi dengan angka `0`. Field `temperature`, `humidity`, `wind_speed`, `wind_direction`, `uv_index`, `satellites`, `latitude`, `longitude`, dan `battery_voltage` selalu dikirim sebagai `null` saat tidak valid.
