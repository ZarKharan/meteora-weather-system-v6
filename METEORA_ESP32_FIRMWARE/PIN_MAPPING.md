# METEORA — ESP32 GPIO & PCB Pin Mapping (Audited)

Pemetaan pin ini diaudit langsung dari schematic KiCad **`METEORA.kicad_sch`** dan dokumen **`docs/03_ESP32_GPIO_and_Connector_Pinouts.md`** untuk board **DOIT ESP32 DevKit V1 (30-Pin / ESP32 Dev Module)**.

---

## 1. Pemetaan Sensor & Power Control

| Fungsi | Net KiCad | ESP32 GPIO | Tipe / Kanal | Keterangan PCB Rev A |
| :--- | :--- | :---: | :--- | :--- |
| SHT31 SDA | `I2C_SDA` | **GPIO 21** | I²C Data | `100 Ω` + `BAT85` clamp + `4.7 kΩ` pull-up (`J1`, alamat `0x44`) |
| SHT31 SCL | `I2C_SCL` | **GPIO 22** | I²C Clock | `100 Ω` + `BAT85` clamp + `4.7 kΩ` pull-up (`100 kHz`) |
| Wind Vane Analog | `WV_ADC` | **GPIO 34** | ADC1_CH6 (Input-Only) | `P6KE6.8A` + divider `10k/10k` (`0.5×`) + buffer `MCP6002 U2A` (`J2`) |
| GUVA-S12SD UV | `UV_ADC` | **GPIO 35** | ADC1_CH7 (Input-Only) | LPF `4.7k/100nF` + `BAT85` + buffer `MCP6002 U2B` (`J4`) |
| Cup Anemometer | `ANEM_PULSE` | **GPIO 27** | Digital Input (ISR) | `P6KE15A` + `BAT85` + debounce + `Q3 (2N3904)` shaper, **RISING edge** (`J3`) |
| GPS RX (ESP32) | `UART2_RX` | **GPIO 16** | UART2 RX2 | Dari GPS `TX` melalui `R23 (220 Ω)`, baud `9600` (`MOD4`/`J5`) |
| GPS TX (ESP32) | `UART2_TX` | **GPIO 17** | UART2 TX2 | Ke GPS `RX` melalui `R22 (220 Ω)` |
| GPS 1PPS (opsional) | `GPS_PPS` | **GPIO 4** | Digital Input | Pulsa 1PPS melalui `R24 (220 Ω)` |
| 2S Battery Monitor | `VBAT_ADC` | **GPIO 36** (`VP`) | ADC1_CH0 (Input-Only) | Divider `33.0k / 12.0k` 1% (`×3.75`), rentang `6.0–8.4 V` → `1.60–2.24 V` |
| +12V Boost Gate | `EN_12V` | **GPIO 13** | Digital Output | `HIGH` = aktifkan rail `+12V` untuk `J2` (Wind Vane) & `J3` (Anemometer) |

> **PERHATIAN PENTING (GPIO 34 vs GPIO 35)**:
> - Pada **PCB KiCad METEORA Rev A**, **Wind Vane** terhubung ke **GPIO 34 (`WV_ADC`)** dan **GUVA-S12SD** terhubung ke **GPIO 35 (`UV_ADC`)**.
> - Pada sketsa/breadboard lama, posisi keduanya sempat tertukar (UV di GPIO 34, Wind Vane di GPIO 35).
> - Firmware menyediakan opsi `#define USE_METEORA_PCB_REV_A true` di `config.h`. Set ke `true` untuk PCB final, atau `false` jika menguji pada breadboard lama.

---

## 2. Pemetaan 5 LED Indikator PCB (Diaudit dari `METEORA.kicad_sch`)

Seluruh LED terkontrol GPIO (`LED2`–`LED5`) menggunakan rangkaian driver low-side NPN **`10 kΩ` → `2N3904`**, sehingga polaritasnya **ACTIVE HIGH** (`#define LED_ACTIVE_LOW false`).

| Ref | Nama LED | Warna | Net KiCad | ESP32 GPIO | Polaritas | Fungsi |
| :---: | :--- | :--- | :--- | :---: | :--- | :--- |
| `LED1` | **POWER** | Hijau | *Hardwired +5V* | **`-1` (No GPIO)** | Hardware | Menyala otomatis saat PCB mendapat daya (tidak bergantung ESP32/Wi-Fi). |
| `LED2` | **WIFI** | Biru | `LED_WIFI` | **GPIO 32** | Active HIGH (`Q4`) | Berkedip saat menghubungkan Wi-Fi, menyala stabil saat terhubung, mati saat putus. |
| `LED3` | **DATA** | Kuning | `LED_DATA` | **GPIO 33** | Active HIGH (`Q5`) | Berkedip 250 ms **hanya** setelah POST telemetry sukses (HTTP 200/201/204). |
| `LED4` | **BAT LOW** | Amber | `LED_BATLOW` | **GPIO 25** | Active HIGH (`Q6`) | Menyala jika pembacaan `VBAT_ADC` valid dan `< 6.60 V`. Mati jika tidak ada baterai/USB-only. |
| `LED5` | **ERROR** | Merah | `LED_ERR` | **GPIO 26** | Active HIGH (`Q7`) | Menyala stabil jika SHT31 gagal / HTTP 401/403; berkedip lambat jika gagal kirim ≥ 3× berturut-turut. Tidak menyala karena GPS no-fix. |

---

## 3. Audit Keamanan Pin ESP32

- **Tidak ada duplikasi pin**: Semua GPIO sensor, LED, dan kontrol daya unik.
- **Pin Input-Only (`GPIO 34, 35, 36, 39`)**: Hanya digunakan sebagai input `ADC1` (`WV_ADC`, `UV_ADC`, `VBAT_ADC`). Tidak ada output/LED pada pin ini.
- **ADC1 Only**: Seluruh pembacaan analog menggunakan `ADC1` sehingga tidak bentrok dengan radio Wi-Fi (`ADC2` dihindari).
- **Strapping Pins (`GPIO 0, 2, 5, 12, 15`)**: Semuanya bebas dari beban sensor/LED agar proses boot dan flashing ESP32 selalu stabil.
