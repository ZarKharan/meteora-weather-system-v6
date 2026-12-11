# METEORA — Panduan Kalibrasi Sensor

Secara default pada `config.h`, flag kalibrasi (`ANEMOMETER_CALIBRATED`, `WIND_VANE_CALIBRATED`, `UV_SENSOR_CALIBRATED`) bernilai **`false`**. Selama belum dikalibrasi, firmware tetap mengirim pembacaan mentah (`anemometer_pulses`, `anemometer_frequency`, `wind_vane_raw`, `uv_raw`, `uv_voltage`) dan mengirim **`null`** untuk nilai terkalibrasi agar dashboard tidak menampilkan angka yang menyesatkan.

---

## 1. Kalibrasi Cup Anemometer

1. Pastikan `EN_12V` aktif (jika sensor Hall/NPN butuh +12V) dan anemometer terhubung ke `J3` (`GPIO 27`).
2. Buka Serial Monitor (`115200` baud) dan amati nilai `Pulses` serta `Freq (Hz)` setiap 2 detik.
3. Periksa datasheet anemometer Anda untuk konstanta konversi $v = K \cdot f + c$, atau ukur bersamaan dengan anemometer referensi di beberapa kecepatan angin.
4. Masukkan nilai ke `config.h`:
   ```cpp
   #define ANEMOMETER_CALIBRATED        true
   #define ANEMOMETER_FACTOR_MS_PER_HZ  0.667f // Ganti sesuai datasheet/uji aktual
   #define ANEMOMETER_OFFSET_MS         0.0f
   ```

---

## 2. Kalibrasi Wind Vane (Konvensi Meteorologi)

Konvensi website METEORA: **0° = Utara (arah asal datangnya angin), bertambah searah jarum jam (90° = Timur, 180° = Selatan, 270° = Barat)**.

1. Arahkan penanda Utara (N) bodi Wind Vane sejajar Utara sejati menggunakan kompas.
2. Putar baling-baling ke 8 atau 16 titik arah (`N`, `NNE`, `NE`, ..., `NNW`) dan catat nilai `WV_raw` (ADC 12-bit) serta tegangan pada `GPIO 34` di Serial Monitor.
3. Perbarui fungsi `calibrateWindVaneDegrees()` di `METEORA_ESP32_FIRMWARE.ino` menggunakan tabel lookup (LUT) hasil pengukuran Anda (atau rumus linear jika sensor Anda tipe output aktif 0–5 V dengan divider 0.5× pada PCB).
4. Aktifkan di `config.h`:
   ```cpp
   #define WIND_VANE_CALIBRATED true
   ```

---

## 3. Kalibrasi Sensor UV (GUVA-S12SD)

1. Amati `UV_raw` dan `UV_V` pada Serial Monitor saat sensor ditutup total (gelap → ~0.000 V) dan saat terkena sinar matahari langsung.
2. Bandingkan `UV_V` terhadap UV meter referensi atau spesifikasi modul breakout GUVA-S12SD yang terpasang (catatan: photodiode bare vs modul op-amp memiliki faktor penguatan berbeda).
3. Tentukan persamaan linear $\text{UVI} = \text{slope} \cdot V + \text{offset}$ lalu perbarui `config.h`:
   ```cpp
   #define UV_SENSOR_CALIBRATED true
   #define UV_INDEX_SLOPE       10.0f  // Ganti sesuai hasil kalibrasi aktual
   #define UV_INDEX_OFFSET      0.0f
   ```
4. Saat `UV_SENSOR_CALIBRATED` bernilai `true`, firmware otomatis mengirim `"uv_calibrated": true` sehingga dashboard menampilkan UV Index dan kategori WHO secara otomatis.

---

## 4. Verifikasi Pembacaan Baterai 2S (`GPIO 36`)

- PCB METEORA Rev A memakai pembagi tegangan `33.0 kΩ / 12.0 kΩ` 1% → rasio `3.75`.
- Ukur tegangan baterai 2S aktual dengan multimeter dan bandingkan dengan `battery_voltage` di telemetry. Sesuaikan `VBAT_DIVIDER_RATIO` sedikit jika terdapat toleransi resistor/ADC.
- Jika ESP32 dinyalakan hanya lewat USB tanpa baterai terpasang, tegangan ADC < `4.5 V` akan otomatis dilaporkan sebagai `null` sehingga LED `BAT LOW` tidak menyala palsu.
