# METEORA — Portable AIoT Weather Station (Website v5)

Project Next.js 14 + React 18 + TypeScript + Tailwind CSS.

## Fitur yang diperbarui
- Landing page dengan ilustrasi animasi CSS perangkat METEORA: anemometer berputar, vane mengikuti arah angin, aliran angin, serta kartu SHT31, wind vane, anemometer, sensor UV, dan GPS.
- Animasi menggunakan `prefers-reduced-motion` untuk mengurangi gerakan bagi pengguna yang memilih pengurangan animasi.
- Galeri ilustratif area penggunaan: persawahan, kebun, pekarangan rumah, dan perkotaan.
- Tombol untuk menyembunyikan/menampilkan navigasi landing page.
- Pemetaan lapangan: layer citra satelit Esri dan peta jalan OpenStreetMap, penempatan pin manual, serta tombol lokasi browser/perangkat.
- Dashboard menampilkan grafik suhu, kelembapan, arah angin, kecepatan angin, dan indeks UV.
- Buku panduan PDF tersedia dari menu navigasi dan `public/manual-penggunaan.pdf`.
- `index.html` di root dan `public/index.html` adalah versi pratinjau statis mandiri. Aplikasi Next.js utamanya tetap menggunakan `app/page.tsx`.

## Menjalankan lokal (Windows)
```powershell
npm install
npm run dev
```
Buka http://localhost:3000.

## Penting: status data dan integrasi GPS
- Data dashboard, grafik, nilai sensor di hero, dan lokasi contoh tetap berupa data simulasi/dummy. Jangan menganggapnya sebagai hasil pembacaan perangkat aktual.
- Tombol "Gunakan lokasi perangkat" pada peta memakai Geolocation API browser setelah pengguna memberi izin. Ini bukan pembacaan GPS internal stasiun METEORA.
- Agar GPS/GNSS dari ESP32 otomatis tampil di peta, firmware harus mengirim latitude, longitude, timestamp, dan device_id ke backend/API; dashboard kemudian perlu mengambil data terbaru dari API tersebut.
- Sensor yang digunakan adalah SHT31, Wind Vane, Cup Anemometer, GUVA-S12SD, dan GPS u-blox NEO-M8N/M10. Model breakout dan pinout aktual tetap harus diverifikasi.
- Klasifikasi machine learning belum terlatih/terintegrasi. Kartu klasifikasi yang ada adalah aturan ilustratif, bukan hasil model ML.
- Nilai contoh pada hero hanya visualisasi; tidak mewakili kondisi cuaca aktual.

## Peta
- Citra satelit memakai Esri World Imagery. Tanggal citra dapat berbeda antar lokasi.
- Peta jalan memakai OpenStreetMap.
- Titik manual disimpan pada `localStorage` browser dan belum tersinkron ke database.
- Lokasi browser membutuhkan HTTPS atau localhost dan izin lokasi.

## Buku panduan
Buku panduan bergambar disimpan pada `public/manual-penggunaan.pdf` dan dapat dibuka melalui menu "Panduan".

## Build
Pastikan `npm install` selesai, lalu jalankan `npm run build`. Jika ada error, periksa versi Node dan dependency di `package.json`.


## Monitoring status perangkat + Supabase

Website menyediakan dua mode melalui panel **Status Perangkat** di dashboard:
- **Dummy**: status Wi-Fi, power, dan data disimulasikan di browser untuk uji tampilan tanpa perangkat/database.
- **Real / Supabase**: dashboard polling endpoint `/api/device/telemetry` setiap 3 detik. Status alat dianggap ON jika telemetry terakhir berumur kurang dari 30 detik; status menerima data aktif jika event terakhir bertipe `data` dan berumur kurang dari 10 detik. LED receive berkedip dengan siklus 2 detik.

### Setup Supabase
1. Buat project di Supabase.
2. Buka SQL Editor, jalankan isi `supabase/schema.sql`.
3. Salin `.env.example` menjadi `.env.local`. Isi `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, dan `DEVICE_API_TOKEN`. Service role key hanya untuk server, jangan pernah ditaruh di firmware/browser.
4. Restart `npm run dev`. Pilih mode Real / Supabase di dashboard.

### Format kiriman ESP32
Kirim POST ke `https://DOMAIN-WEBSITE/api/device/telemetry` dengan header `Content-Type: application/json` dan `x-device-token: TOKEN_YANG_SAMA`. Contoh body:
```json
{
  "device_id":"METEORA-001", "event_type":"data",
  "wifi_connected":true, "device_on":true,
  "temperature":28.4, "humidity":76.2, "wind_direction":135, "wind_speed":1.8, "uv_index":5.2,
  "latitude":-7.424, "longitude":109.239
}
```
Kirim `event_type: "heartbeat"` setiap 5-10 detik untuk menandakan alat masih hidup (tanpa harus mengirim nilai sensor). Kirim `event_type: "data"` setiap kali data sensor berhasil dibaca. Untuk indikator receive yang responsif, kirim data sensor secara berkala (mis. 2-5 detik). Jika alat mati atau kehilangan Wi-Fi, heartbeat berhenti dan status Power otomatis OFF setelah 30 detik. Wi-Fi OFF ditampilkan dari nilai `wifi_connected:false` pada heartbeat terakhir.

### Uji API manual
Setelah `.env.local` diisi dan server aktif, uji endpoint POST dengan PowerShell (ganti URL dan token):
```powershell
$headers = @{ "Content-Type"="application/json"; "x-device-token"="TOKEN_YANG_SAMA" }
$body = @{ device_id="METEORA-001"; event_type="data"; wifi_connected=$true; device_on=$true; temperature=28.4; humidity=76.2; wind_direction=135; wind_speed=1.8; uv_index=5.2 } | ConvertTo-Json
Invoke-RestMethod -Uri "http://localhost:3000/api/device/telemetry" -Method Post -Headers $headers -Body $body
Invoke-RestMethod -Uri "http://localhost:3000/api/device/telemetry" -Method Get
```

**Keamanan:** service role key hanya berada di server Next.js. Firmware hanya memegang `DEVICE_API_TOKEN`; gunakan token acak panjang dan HTTPS saat deployment publik. Endpoint ini merupakan fondasi uji coba, belum dilengkapi rate limiting atau rotasi token.


## METEORA UI refresh
- Landing page and login panels use remote Unsplash photography for field contexts. Internet access is required for those images.
- Dashboard includes the floating tactical radial navigation and a local simulation reset / restart control.
- Device information includes a browser Web Serial monitor (Chrome/Edge desktop, HTTPS, USB permission required).
- AI chat uses a server-side OpenAI-compatible endpoint. Configure `AI_API_KEY`, `AI_BASE_URL`, and `AI_MODEL` in Vercel and redeploy. Do not put provider keys in browser code or commit them.
- Forecast horizon selector currently changes an explicitly illustrative projection only; it is not a trained forecasting model.
- Dark mode suppresses decorative photos and uses a dark slate palette to preserve contrast.


## METEORA v7.1 — Navigation & field-card fixes
- Replaced legacy dashboard sidebars with the bottom-left Radial Tactical Arc navigation.
- Fixed the users page authentication guard to use the Supabase session rather than a stale local demo flag.
- Fixed field photo layering: photo background, readable overlay, device illustration, and separate white text panel.
- Added USB Web Serial monitor to the device page (Chrome/Edge desktop, HTTPS, close Arduino Serial Monitor before connecting).


## METEORA v8 – Sensor and device integration update

The current sensor configuration is SHT31 (temperature + relative humidity), Wind Vane (wind direction), Cup Anemometer (wind speed), GUVA-S12SD (UV), and u-blox NEO-M8N/NEO-M10 (GPS). The main controller is a conventional ESP32 Dev Module (confirm 30-pin or 38-pin board variant before wiring).

### Supabase migration
Run `supabase/schema.sql` in the Supabase SQL Editor. It adds `wind_direction` and `uv_index` telemetry columns while retaining legacy columns so existing projects are not destructively modified.

### Device API
Configure these server-side environment variables in `.env.local` and your hosting provider:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server only; never expose to browser code)
- `DEVICE_API_TOKEN` (server only)

Device POST endpoint: `/api/device/telemetry` with the `x-device-token` header. The payload fields are `device_id`, `event_type`, `wifi_connected`, `device_on`, `temperature`, `humidity`, `wind_direction`, `wind_speed`, `uv_index`, `latitude`, and `longitude`.

The dashboard's classification is currently a transparent decision-tree baseline using sensor thresholds. It is not a trained or scientifically validated machine-learning model. To claim trained ML, collect labeled weather observations, train and evaluate a model, then replace the baseline classifier with the exported model. Do not treat this baseline as a weather forecast.

Before deploying, confirm the exact ESP32 DevKit pin count, exact sensor breakout variants, sensor output voltage levels, and GPS module dimensions. Wind Vane and Cup Anemometer interfaces vary by manufacturer; GUVA-S12SD bare photodiode and breakout boards require different circuits.
