#ifndef METEORA_CONFIG_H
#define METEORA_CONFIG_H

// =============================================================================
// METEORA AIoT Weather Station — Firmware Configuration Template
// =============================================================================
// 1. Copy this file to `config.h` in the same folder as METEORA_ESP32_FIRMWARE.ino
// 2. Fill in your real Wi-Fi credentials and DEVICE_API_TOKEN (from Vercel Env)
// 3. NEVER commit `config.h` to GitHub (already listed in .gitignore)
// 4. NEVER put SUPABASE_SERVICE_ROLE_KEY in ESP32 firmware
// =============================================================================

// --- Wi-Fi Credentials ---
#define WIFI_SSID        "YOUR_WIFI_SSID"
#define WIFI_PASSWORD    "YOUR_WIFI_PASSWORD"

// --- METEORA Production Backend (Vercel Gateway -> Supabase) ---
#define API_ENDPOINT     "https://meteora-weather-system-v6.vercel.app/api/device/telemetry"
#define DEVICE_ID        "meteora-esp32-01"
// Obtain DEVICE_API_TOKEN from Vercel Project Settings -> Environment Variables
#define DEVICE_API_TOKEN "YOUR_DEVICE_API_TOKEN_FROM_VERCEL"

// --- TLS / HTTPS Security ---
// Recommended: true (validates Vercel HTTPS certificate with ISRG Root X1 CA).
// Set TLS_ALLOW_INSECURE_PROTOTYPE to true ONLY for temporary bench debugging
// if CA certificate rotation occurs; NOT safe for production deployment.
#define TLS_ALLOW_INSECURE_PROTOTYPE false

// --- PCB Hardware Revision Selection ---
// true  = Verified METEORA KiCad PCB Rev A (WV_ADC = GPIO34, UV_ADC = GPIO35)
// false = Legacy breadboard wiring         (UV_ADC = GPIO34, WV_ADC = GPIO35)
#define USE_METEORA_PCB_REV_A true

// --- Sensor Pin Mapping (ESP32 Dev Module / DOIT DevKit V1 30-Pin) ---
#define SHT31_SDA_PIN          21   // I2C SDA
#define SHT31_SCL_PIN          22   // I2C SCL
#define SHT31_I2C_ADDR         0x44

#if USE_METEORA_PCB_REV_A
  #define WIND_VANE_ADC_PIN    34   // Input-only ADC1_CH6 (WV_ADC on METEORA PCB)
  #define UV_SENSOR_ADC_PIN    35   // Input-only ADC1_CH7 (UV_ADC on METEORA PCB)
#else
  #define UV_SENSOR_ADC_PIN    34   // Input-only ADC1_CH6 (legacy breadboard)
  #define WIND_VANE_ADC_PIN    35   // Input-only ADC1_CH7 (legacy breadboard)
#endif

#define ANEMOMETER_PULSE_PIN           27   // Digital pulse input
// true  = PCB Rev A Q3 shaper / push-pull active-HIGH pulse (uses INPUT_PULLDOWN)
// false = Direct reed-switch / NPN open-collector to GND    (uses INPUT_PULLUP)
#define ANEMOMETER_ACTIVE_HIGH         true
#define ANEMOMETER_MIN_PULSE_WIDTH_US  1500UL  // Reject RF/EMI & bounce spikes < 1.5 ms
#define ANEMOMETER_MIN_PERIOD_US       5000UL  // Max 200 Hz valid pulse rate
#define ANEMOMETER_STOP_TIMEOUT_MS     2500UL  // Force 0.00 Hz if stopped
#define GPS_RX_PIN             16   // ESP32 UART2 RX2 <- GPS TX
#define GPS_TX_PIN             17   // ESP32 UART2 TX2 -> GPS RX
#define GPS_BAUD_RATE          9600

// --- +12V Boost Rail Gate (METEORA PCB Rev A: GPIO13 -> Q1/Q2 -> J2/J3 +12V) ---
// Set to -1 if your breadboard does not use a switched +12V boost gate.
#define EN_12V_PIN             13

// --- 2S Battery Voltage Monitor (METEORA PCB Rev A: GPIO36 / VP, 33k/12k = 3.75x) ---
// Set ENABLE_BATTERY_MONITOR to false if voltage divider hardware is not populated.
#define ENABLE_BATTERY_MONITOR true
#define VBAT_ADC_PIN           36   // Input-only ADC1_CH0 (VP)
#define VBAT_DIVIDER_RATIO     3.75f
#define VBAT_LOW_THRESHOLD_V   6.60f
#define VBAT_MIN_VALID_V       4.50f // Below this assumes USB-only / no battery sense
#define VBAT_MAX_VALID_V       9.50f

// --- 5 PCB Indicator LEDs (Verified from METEORA.kicad_sch) ---
// LED1 (POWER) is hardware-wired directly to the PCB power rail (no ESP32 GPIO).
// LED2..LED5 are driven via 10k base resistor -> 2N3904 NPN low-side switches (Active HIGH).
#define LED_POWER_PIN          -1   // Hardware-wired on PCB (always ON with power)
#define LED_WIFI_PIN           32   // LED2 (Blue)   via R27/Q4
#define LED_DATA_PIN           33   // LED3 (Yellow) via R29/Q5
#define LED_BATTERY_LOW_PIN    25   // LED4 (Amber)  via R31/Q6
#define LED_ERROR_PIN          26   // LED5 (Red)    via R33/Q7
#define LED_ACTIVE_LOW         false

// --- Sensor Calibration Flags ---
// IMPORTANT: Keep these `false` until you verify calibration with your actual
// hardware datasheet / reference instrument. Uncalibrated parameters transmit
// JSON `null` so the website never displays fabricated measurements.
#define ANEMOMETER_CALIBRATED        false
#define ANEMOMETER_FACTOR_MS_PER_HZ  0.0f   // e.g. from datasheet: v = K * f + offset
#define ANEMOMETER_OFFSET_MS         0.0f

#define WIND_VANE_CALIBRATED         true   // 16-point linear baseline (verify with compass)
#define WIND_VANE_FULL_SCALE_V       2.50f  // 2.50V for PCB 0-5V x0.5 divider; 3.10V for direct 3.3V
#define WIND_VANE_NORTH_OFFSET_DEG   0.0f   // Software North alignment offset

#define UV_SENSOR_CALIBRATED         true
#define UV_INDEX_SLOPE               10.0f  // Direct GUVA-S12SD conversion (~100mV = 1 UVI)
#define UV_INDEX_OFFSET              0.0f

// --- Scheduling Intervals (milliseconds) ---
#define ANEMOMETER_SAMPLE_MS         2000UL
#define TELEMETRY_INTERVAL_MS        8000UL   // +3s from previous 5000 ms
#define HEARTBEAT_INTERVAL_MS        33000UL  // +3s from previous 30000 ms
#define WIFI_RECONNECT_INTERVAL_MS   20000UL
#define HTTP_CONNECT_TIMEOUT_MS      8000
#define HTTP_RESPONSE_TIMEOUT_MS     10000

// --- Backoff Settings for Failed API Requests ---
#define HTTP_BACKOFF_INITIAL_MS      5000UL
#define HTTP_BACKOFF_MAX_MS          60000UL

#endif // METEORA_CONFIG_H
