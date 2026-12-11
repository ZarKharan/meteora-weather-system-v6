# METEORA — Panduan Pengujian (Serial Monitor → API → Dashboard)

## Tahap 1: Uji Serial Monitor (Bench Test)

1. Upload `METEORA_ESP32_FIRMWARE.ino` ke ESP32 Dev Module.
2. Buka Serial Monitor pada **`115200` baud**.
3. Pastikan log startup menampilkan:
   - `Device ID : meteora-esp32-01`
   - `[SHT31] Initialized at I2C 0x44`
   - `[GPS] UART2 started at 9600 baud (RX=16, TX=17)`
   - `[WiFi] Connected! IP=... RSSI=... dBm`
   - Pastikan **tidak ada** password Wi-Fi maupun `DEVICE_API_TOKEN` yang tercetak.

## Tahap 2: Verifikasi 5 LED Indikator PCB

1. **POWER (`LED1`)**: Menyala langsung begitu daya masuk.
2. **WIFI (`LED2`, GPIO32)**: Berkedip saat menyambung Wi-Fi → menyala stabil saat terhubung → mati jika hotspot dimatikan.
3. **DATA (`LED3`, GPIO33)**: Berkedip singkat (~250 ms) setiap kali log mencetak `[API] telemetry OK (HTTP 201)`. Tidak berkedip jika HTTP gagal.
4. **BAT LOW (`LED4`, GPIO25)**: Mati saat USB-only atau baterai ≥ `6.60 V`; menyala hanya jika tegangan baterai valid `< 6.60 V`.
5. **ERROR (`LED5`, GPIO26)**: Mati saat normal (termasuk ketika GPS `NO-FIX`). Menyala stabil jika SHT31 dilepas atau `DEVICE_API_TOKEN` salah (HTTP 401).

## Tahap 3: Verifikasi Response API & Supabase

1. Perhatikan log Serial Monitor:
   - `[API] heartbeat OK (HTTP 201)`
   - `[API] telemetry OK (HTTP 201)`
2. Jika muncul **HTTP 401**: periksa kesesuaian `DEVICE_API_TOKEN` di `config.h` dengan Vercel Environment Variables.
3. Jika muncul **warning kolom lanjutan** di response JSON: jalankan ulang `supabase/schema.sql` pada Supabase SQL Editor.
4. Buka Supabase Dashboard → Table Editor → `public.meteora_telemetry` dan pastikan baris baru dengan `device_id = meteora-esp32-01` tersimpan.

## Tahap 4: Verifikasi Website Production

1. Buka https://meteora-weather-system-v6.vercel.app dan login dengan akun Supabase Anda.
2. Pada Dashboard:
   - Status Perangkat menampilkan **`meteora-esp32-01` · Online**, Wi-Fi **Terhubung**, dan **Aktif Menerima**.
   - Suhu dan kelembapan SHT31 tampil sesuai Serial Monitor.
   - Jika kalibrasi UV/Wind Vane belum diaktifkan, dashboard menampilkan `"UV Index belum terkalibrasi."` dan `"Data sensor tidak tersedia."` (bukan 0 palsu).
   - Bawa perangkat ke area terbuka agar GPS NEO-M8N memperoleh fix; koordinat dan marker akan muncul otomatis di peta GPS.
