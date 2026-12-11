# METEORA ESP32 Production Firmware

Firmware final berbasis Arduino IDE untuk **METEORA — AIoT-Based Portable Weather Station** yang terintegrasi penuh dengan website production:

- **Website Production**: https://meteora-weather-system-v6.vercel.app
- **API Ingestion Endpoint**: `POST https://meteora-weather-system-v6.vercel.app/api/device/telemetry`
- **Database**: Supabase (`public.meteora_telemetry`, diakses melalui gateway API Vercel)
- **Device ID Default**: `meteora-esp32-01`

---

## 1. Struktur Folder

- `METEORA_ESP32_FIRMWARE.ino` — Firmware utama ESP32 (non-blocking, `millis()`, ISR-safe, HTTPS).
- `config.example.h` — Template konfigurasi tanpa kredensial asli (aman di GitHub).
- `config.h` — Konfigurasi lokal dengan kredensial Anda (**diabaikan oleh `.gitignore`**).
- `PIN_MAPPING.md` — Tabel pemetaan GPIO sensor, power gate, baterai, dan 5 LED berdasarkan audit PCB KiCad.
- `CALIBRATION_GUIDE.md` — Prosedur kalibrasi Wind Vane, Cup Anemometer, dan GUVA-S12SD.
- `TELEMETRY_FORMAT.md` — Kontrak payload JSON `data` dan `heartbeat`.
- `TESTING_GUIDE.md` — Panduan pengujian Serial Monitor hingga dashboard production.

---

## 2. Konfigurasi Arduino IDE (WAJIB ESP32)

> **PENTING**: Jangan pilih Arduino Uno. Gunakan **ESP32 Dev Module**.

1. **Install Board Package**:
   - Buka Arduino IDE → **File → Preferences**.
   - Pada *Additional Boards Manager URLs*, tambahkan:
     `https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json`
   - Buka **Tools → Board → Boards Manager**, cari **`esp32` by Espressif Systems**, lalu install (disarankan v2.0.x atau v3.0.x).

2. **Install Library (Sketch → Include Library → Manage Libraries)**:
   - `Adafruit SHT31 Library` (by Adafruit) — otomatis menginstal `Adafruit BusIO`
   - `TinyGPSPlus` (by Mikal Hart)
   - *Built-in ESP32 Core (tidak perlu install terpisah)*: `WiFi.h`, `WiFiClientSecure.h`, `HTTPClient.h`, `Wire.h`.

3. **Pengaturan Tools (ESP32 Dev Module)**:
   - **Board**: `ESP32 Dev Module`
   - **Upload Speed**: `921600` (turunkan ke `115200` jika kabel USB kurang stabil)
   - **CPU Frequency**: `240MHz (WiFi/BT)`
   - **Flash Frequency**: `80MHz`
   - **Flash Mode**: `QIO` (gunakan `DIO` jika flash gagal pada board tertentu)
   - **Flash Size**: `4MB (32Mb)`
   - **Partition Scheme**: `Default 4MB with spiffs (1.2MB APP/1.5MB SPIFFS)` (atau `Huge APP` jika perlu ruang kode lebih besar)
   - **Port**: Pilih `COMx` yang muncul saat ESP32 DevKit terhubung via USB (driver CP2102 atau CH340).

---

## 3. Konfigurasi Kredensial (`config.h`)

1. Buka `METEORA_ESP32_FIRMWARE/config.h` (atau salin dari `config.example.h`).
2. Isi:
   - `WIFI_SSID` & `WIFI_PASSWORD` — kredensial Wi-Fi 2.4 GHz.
   - `DEVICE_API_TOKEN` — ambil nilainya dari **Vercel Dashboard → Project `meteora-weather-system-v6` → Settings → Environment Variables → `DEVICE_API_TOKEN`**.
   - `USE_METEORA_PCB_REV_A` — `true` untuk PCB KiCad METEORA Rev A (`WV_ADC=GPIO34`, `UV_ADC=GPIO35`), atau `false` jika menggunakan breadboard lama (`UV=GPIO34`, `WV=GPIO35`).
3. **Jangan pernah** menaruh `SUPABASE_SERVICE_ROLE_KEY` di firmware dan jangan pernah men-commit `config.h` ke GitHub.

---

## 4. Upload & Verifikasi

1. Buka `METEORA_ESP32_FIRMWARE.ino` di Arduino IDE.
2. Klik **Verify** (ikon centang) untuk memastikan kompilasi berhasil tanpa error.
3. Hubungkan ESP32 Dev Module via USB, pastikan `J8` debug header tidak sedang terhubung ke alat lain.
4. Klik **Upload**.
5. Buka **Serial Monitor** pada baud rate **`115200`**. Lihat `TESTING_GUIDE.md` untuk langkah pengujian lengkap.
