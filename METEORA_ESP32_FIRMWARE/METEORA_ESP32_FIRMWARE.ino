/*
 * =============================================================================
 * METEORA — AIoT-Based Portable Weather Station (ESP32 Production Firmware)
 * =============================================================================
 * Target Board : ESP32 Dev Module (ESP32-WROOM-32 / DOIT DevKit V1 30-Pin)
 * Production   : https://meteora-weather-system-v6.vercel.app
 * API Endpoint : POST /api/device/telemetry (Header: x-device-token)
 * Database     : Supabase public.meteora_telemetry (via Vercel API gateway)
 *
 * Sensors:
 *   - SHT31 (I2C, 0x44 / 0x45)    : Air Temperature (°C), Relative Humidity (%RH)
 *   - Cup Anemometer (GPIO27 ISR) : Pulses, Frequency (Hz), Calibrated Wind Speed
 *   - Wind Vane (ADC1)            : Raw ADC, Calibrated Direction (0-360° met.)
 *   - GUVA-S12SD (ADC1)           : Raw ADC, Voltage (V), Calibrated UV Index
 *   - u-blox NEO-M8N (UART2)      : Latitude, Longitude, Satellites, GPS Fix
 *   - 2S Battery Sense (GPIO36)   : Voltage (V) via 33k/12k divider (optional)
 *
 * Security:
 *   - Credentials live exclusively in `config.h` (gitignored).
 *   - Never prints Wi-Fi password or DEVICE_API_TOKEN to Serial Monitor.
 *   - Never embeds Supabase Service Role Key in firmware.
 * =============================================================================
 */

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <Adafruit_SHT31.h>
#include <TinyGPSPlus.h>
#include <math.h>

#include "config.h"

// =============================================================================
// Verified Root CA Bundle for Vercel (*.vercel.app):
//   1. ISRG Root X1 (Let's Encrypt, valid until 2035-06-04)
//   2. GTS Root R1  (Google Trust Services — active issuer for *.vercel.app, until 2036-06-22)
//   3. GTS Root R4  (Google Trust Services ECC backup, until 2036-06-22)
// mbedTLS on ESP32 validates against all concatenated PEM certificates automatically.
// =============================================================================
static const char* ROOT_CA_BUNDLE = R"EOF(
-----BEGIN CERTIFICATE-----
MIIFazCCA1OgAwIBAgIRAIIQz7DSQONZRGPgu2OCiwAwDQYJKoZIhvcNAQELBQAwTzELMAkG
A1UEBhMCVVMxKTAnBgNVBAoTIEludGVybmV0IFNlY3VyaXR5IFJlc2VhcmNoIEdyb3VwMRUw
EwYDVQQDEwxJU1JHIFJvb3QgWDEwHhcNMTUwNjA0MTEwNDM4WhcNMzUwNjA0MTEwNDM4WjBP
MQswCQYDVQQGEwJVUzEpMCcGA1UEChMgSW50ZXJuZXQgU2VjdXJpdHkgUmVzZWFyY2ggR3Jv
dXAxFTATBgNVBAMTDElTUkcgUm9vdCBYMTCCAiIwDQYJKoZIhvcNAQEBBQADggIPADCCAgoC
ggIBAK3oJHP0FDfzm54rVygch77ct984kIxuPOZXoHj3dcKi/vVqbvYATyjb3miGbESTtrFj
/RQSa78f0uoxmyF+0TM8ukj13Xnfs7j/EvEhmkvBioZxaUpmZmyPfjxwv60pIgbz5MDmgK7i
S4+3mX6UA5/TR5d8mUgjU+g4rk8Kb4Mu0UlXjIB0ttov0DiNewNwIRt18jA8+o+u3dpjq+sW
T8KOEUt+zwvo/7V3LvSye0rgTBIlDHCNAymg4VMk7BPZ7hm/ELNKjD+Jo2FR3qyHB5T0Y3Hs
LuJvW5iB4YlcNHlsdu87kGJ55tukmi8mxdAQ4Q7e2RCOFvu396j3x+UCB5iPNgiV5+I3lg02
dZ77DnKxHZu8A/lJBdiB3QW0KtZB6awBdpUKD9jf1b0SHzUvKBds0pjBqAlkd25HN7rOrFle
aJ1/ctaJxQZBKT5ZPt0m9STJEadao0xAH0ahmbWnOlFuhjuefXKnEgV4We0+UXgVCwOPjdAv
BbI+e0ocS3MFEvzG6uBQE3xDk3SzynTnjh8BCNAw1FtxNrQHusEwMFxIt4I7mKZ9YIqioymC
zLq9gwQbooMDQaHWBfEbwrbwqHyGO0aoSCqI3Haadr8faqU9GY/rOPNk3sgrDQoo//fb4hVC
1CLQJ13hef4Y53CIrU7m2Ys6xt0nUW7/vGT1M0NPAgMBAAGjQjBAMA4GA1UdDwEB/wQEAwIB
BjAPBgNVHRMBAf8EBTADAQH/MB0GA1UdDgQWBBR5tFnme7bl5AFzgAiIyBpY9umbbjANBgkq
hkiG9w0BAQsFAAOCAgEAVR9YqbyyqFDQDLHYGmkgJykIrGF1XIpu+ILlaS/V9lZLubhzEFnT
IZd+50xx+7LSYK05qAvqFyFWhfFQDlnrzuBZ6brJFe+GnY+EgPbk6ZGQ3BebYhtF8GaV0nxv
wuo77x/Py9auJ/GpsMiu/X1+mvoiBOv/2X/qkSsisRcOj/KKNFtY2PwByVS5uCbMiogziUwt
hDyC3+6WVwW6LLv3xLfHTjuCvjHIInNzktHCgKQ5ORAzI4JMPJ+GslWYHb4phowim57iaztX
OoJwTdwJx4nLCgdNbOhdjsnvzqvHu7UrTkXWStAmzOVyyghqpZXjFaH3pO3JLF+l+/+sKAIu
vtd7u+Nxe5AW0wdeRlN8NwdCjNPElpzVmbUq4JUagEiuTDkHzsxHpFKVK7q4+63SM1N95R1N
bdWhscdCb+ZAJzVcoyi3B43njTOQ5yOf+1CceWxG1bQVs5ZufpsMljq4Ui0/1lvh+wjChP4k
qKOJ2qxq4RgqsahDYVvTH9w7jXbyLeiNdd8XM2w9U/t7y0Ff/9yi0GE44Za4rF2LN9d11TPA
mRGunUHBcnWEvgJBQl9nJEiU0Zsnvgc/ubhPgXRR4Xq37Z0j4r7g1SgEEzwxA57demyPxgcY
xn/eR44/KJ4EBs+lVDR3veyJm+kXQ99b21/+jh5Xos1AnX5iItreGCc=
-----END CERTIFICATE-----
-----BEGIN CERTIFICATE-----
MIIFVzCCAz+gAwIBAgINAgPlk28xsBNJiGuiFzANBgkqhkiG9w0BAQwFADBHMQswCQYDVQQG
EwJVUzEiMCAGA1UEChMZR29vZ2xlIFRydXN0IFNlcnZpY2VzIExMQzEUMBIGA1UEAxMLR1RT
IFJvb3QgUjEwHhcNMTYwNjIyMDAwMDAwWhcNMzYwNjIyMDAwMDAwWjBHMQswCQYDVQQGEwJV
UzEiMCAGA1UEChMZR29vZ2xlIFRydXN0IFNlcnZpY2VzIExMQzEUMBIGA1UEAxMLR1RTIFJv
b3QgUjEwggIiMA0GCSqGSIb3DQEBAQUAA4ICDwAwggIKAoICAQC2EQKLHuOhd5s73L+UPreV
p0A8of2C+X0yBoJx9vaMf/vo27xqLpeXo4xL+Sv2sfnOhB2x+cWX3u+58qPpvBKJXqeqUqv4
IyfLpLGcY9vXmX7wCl7raKb0xlpHDU0QM+NOsROjyBhsS+z8CZDfnWQpJSMHobTSPS5g4M/S
CYe7zUjwTcLCeoiKu7rPWRnWr4+wB7CeMfGCwcDfLqZtbBkOtdh+JhpFAz2weaSUKK0Pfybl
qAj+lug8aJRT7oM6iCsVlgmy4HqMLnXWnOunVmSPlk9orj2XwoSPwLxAwAtcvfaHszVsrBhQ
f4TgTM2S0yDpM7xSma8ytSmzJSq0SPly4cpk9+aCEI3oncKKiPo4Zor8Y/kB+Xj9e1x3+naH
+uzfsQ55lVe0vSbv1gHR6xYKu44LtcXFilWr06zqkUspzBmkMiVOKvFlRNACzqrOSbTqn3yD
sEB750Orp2yjj32JgfpMpf/VjsPOS+C12LOORc92wO1AK/1TD7Cn1TsNsYqiA94xrcx36m97
PtbfkSIS5r762DL8EGMUUXLeXdYWk70paDPvOmbsB4om3xPXV2V4J95eSRQAogB/mqghtqmx
lbCluQ0WEdrHbEg8QOB+DVrNVjzRlwW5y0vtOUucxD/SVRNuJLDWcfr0wbrM7Rv1/oFB2ACY
PTrIrnqYNxgFlQIDAQABo0IwQDAOBgNVHQ8BAf8EBAMCAYYwDwYDVR0TAQH/BAUwAwEB/zAd
BgNVHQ4EFgQU5K8rJnEaK0gnhS9SZizv8IkTcT4wDQYJKoZIhvcNAQEMBQADggIBAJ+qQibb
C5u+/x6Wki4+omVKapi6Ist9wTrYggoGxval3sBOh2Z5ofmmWJyq+bXmYOfg6LEeQkEzCzc9
zolwFcq1JKjPa7XSQCGYzyI0zzvFIoTgxQ6KfF2I5DUkzps+GlQebtuyh6f88/qBVRRiClmp
IgUxPoLW7ttXNLwzldMXG+gnoot7TiYaelpkttGsN/H9oPM47HLwEXWdyzRSjeZ2axfG34ar
J45JK3VmgRAhpuo+9K4l/3wV3s6MJT/KYnAK9y8JZgfIPxz88NtFMN9iiMG1D53Dn0reWVlH
xYciNuaCp+0KueIHoI17eko8cdLiA6EfMgfdG+RCzgwARWGAtQsgWSl4vflVy2PFPEz0tv/b
al8xa5meLMFrUKTX5hgUvYU/Z6tGn6D/Qqc6f1zLXbBwHSs09dR2CQzreExZBfMzQsNhFRAb
d03OIozUhfJFfbdT6u9AWpQKXCBfTkBdYiJ23//OYb2MI3jSNwLgjt7RETeJ9r/tSQdirpLs
QBqvFAnZ0E6yove+7u7Y/9waLd64NnHi/Hm3lCXRSHNboTXns5lndcEZOitHTtNCjv0xyBZm
2tIMPNuzjsmhDYAPexZ3FL//2wmUspO8IFgV6dtxQ/PeEMMA3KgqlbbC1j+Qa3bbbP6MvPJw
NQzcmRk13NfIRmPVNnGuV/u3gm3c
-----END CERTIFICATE-----
-----BEGIN CERTIFICATE-----
MIICCTCCAY6gAwIBAgINAgPlwGjvYxqccpBQUjAKBggqhkjOPQQDAzBHMQswCQYDVQQGEwJV
UzEiMCAGA1UEChMZR29vZ2xlIFRydXN0IFNlcnZpY2VzIExMQzEUMBIGA1UEAxMLR1RTIFJv
b3QgUjQwHhcNMTYwNjIyMDAwMDAwWhcNMzYwNjIyMDAwMDAwWjBHMQswCQYDVQQGEwJVUzEi
MCAGA1UEChMZR29vZ2xlIFRydXN0IFNlcnZpY2VzIExMQzEUMBIGA1UEAxMLR1RTIFJvb3Qg
UjQwdjAQBgcqhkjOPQIBBgUrgQQAIgNiAATzdHOnaItgrkO4NcWBMHtLSZ37wWHO5t5GvWvV
YRg1rkDdc/eJkTBa6zzuhXyiQHY7qca4R9gq55KRanPpsXI5nymfopjTX15YhmUPoYRlBtHc
i8nHc8iMai/lxKvRHYqjQjBAMA4GA1UdDwEB/wQEAwIBhjAPBgNVHRMBAf8EBTADAQH/MB0G
A1UdDgQWBBSATNbrdP9JNqPV2Py1PsVq8JQdjDAKBggqhkjOPQQDAwNpADBmAjEA6ED/g94D
9J+uHXqnLrmvT/aDHQ4thQEd0dlq7A/Cr8deVl5c1RxYIigL9zC2L7F8AjEA8GE8p/SgguMh
1YQdc4acLa/KNJvxn7kjNuK8YAOdgLOaVsjh4rsUecrNIdSUtUlD
-----END CERTIFICATE-----
-----BEGIN CERTIFICATE-----
MIIDXzCCAkegAwIBAgILBAAAAAABIVhTCKIwDQYJKoZIhvcNAQELBQAwTDEgMB4GA1UECxMX
R2xvYmFsU2lnbiBSb290IENBIC0gUjMxEzARBgNVBAoTCkdsb2JhbFNpZ24xEzARBgNVBAMT
Ckdsb2JhbFNpZ24wHhcNMDkwMzE4MTAwMDAwWhcNMjkwMzE4MTAwMDAwWjBMMSAwHgYDVQQL
ExdHbG9iYWxTaWduIFJvb3QgQ0EgLSBSMzETMBEGA1UEChMKR2xvYmFsU2lnbjETMBEGA1UE
AxMKR2xvYmFsU2lnbjCCASIwDQYJKoZIhvcNAQEBBQADggEPADCCAQoCggEBAMwldpB5Bngi
FvXAg7aEyiie/QV2EcWtiHL8RgJDx7KKnQRfJMsuS+FggkbhUqsMgUdwbN1k0ev1LKMPgj0M
K66X17YUhhB5uzsTgHeMCOFJ0mpiLx9e+pZo34knlTifBtc+ycsmWQ1z3rDI6SYOgxXG71uL
0gRgykmmKPZpO/bLyCiR5Z2KYVc3rHQU3HTgOu5yLy6c+9C7v/U9AOEGM+iCK65TpjoWc4zd
QQ4gOsC0p6Hpsk+QLjJg6VfLuQSSaGjlOCZgdbKfd/+RFO+uIEn8rUAVSNECMWEZXriX7613
t2Saer9fwRPvm2L7DWzgVGkWqQPabumDk3F2xmmFghcCAwEAAaNCMEAwDgYDVR0PAQH/BAQD
AgEGMA8GA1UdEwEB/wQFMAMBAf8wHQYDVR0OBBYEFI/wS3+oLkUkrk1Q+mOai97i3Ru8MA0G
CSqGSIb3DQEBCwUAA4IBAQBLQNvAUKr+yAzv95ZURUm7lgAJQayzE4aGKAczymvmdLm6AC2u
pArT9fHxD4q/c2dKg8dEe3jgr25sbwMpjjM5RcOO5LlXbKr8EpbsU8Yt5CRsuZRj+9xTaGdW
PoO4zzUhw8lo/s7awlOqzJCK6fBdRoyV3XpYKBovHd7NADdBj+1EbddTKJd+82cEHhXXipa0
095MJ6RMG3NzdvQXmcIfeg7jLQitChws/zyrVQ4PkX4268NXSb7hLi18YIvDQVETI53O9zJr
lAGomecsMx86OyXShkDOOyyGeMlhLxS67ttVb9+E7gUJTb0o2HLO02JQZR7rkpeDMdmztcpH
WD9f
-----END CERTIFICATE-----
)EOF";

// =============================================================================
// Hardware Objects & Interrupt State
// =============================================================================
Adafruit_SHT31 sht31 = Adafruit_SHT31();
TinyGPSPlus gps;
HardwareSerial gpsSerial(2);

static portMUX_TYPE anemMux = portMUX_INITIALIZER_UNLOCKED;
static volatile bool gAnemCountingEnabled = true;
static volatile bool gAnemInActivePulse = false;
static volatile uint32_t gAnemActiveStartUs = 0;
static volatile uint32_t gAnemLastValidUs = 0;
static volatile uint32_t gAnemPulseCount = 0;
static volatile uint32_t gAnemRejectedGlitches = 0;

void IRAM_ATTR onAnemometerChange() {
  if (!gAnemCountingEnabled) return;

  const uint32_t nowUs = micros();
  const bool pinActive =
    (digitalRead(ANEMOMETER_PULSE_PIN) == (ANEMOMETER_ACTIVE_HIGH ? HIGH : LOW));

  portENTER_CRITICAL_ISR(&anemMux);
  if (pinActive) {
    if (!gAnemInActivePulse) {
      gAnemInActivePulse = true;
      gAnemActiveStartUs = nowUs;
    }
  } else {
    if (gAnemInActivePulse) {
      gAnemInActivePulse = false;
      const uint32_t widthUs = (uint32_t)(nowUs - gAnemActiveStartUs);
      const uint32_t periodUs = (uint32_t)(nowUs - gAnemLastValidUs);
      if (widthUs >= ANEMOMETER_MIN_PULSE_WIDTH_US &&
          periodUs >= ANEMOMETER_MIN_PERIOD_US) {
        gAnemPulseCount++;
        gAnemLastValidUs = nowUs;
      } else {
        gAnemRejectedGlitches++;
      }
    }
  }
  portEXIT_CRITICAL_ISR(&anemMux);
}

// =============================================================================
// Runtime Telemetry & System State
// =============================================================================
struct SensorSnapshot {
  bool sht31Ok = false;
  float temperatureC = NAN;
  float humidityPct = NAN;

  uint32_t anemPulses = 0;
  uint32_t anemNoiseRejected = 0;
  float anemFreqHz = 0.0f;
  float windSpeedMs = NAN;      // NAN -> JSON null unless ANEMOMETER_CALIBRATED

  uint16_t windVaneRaw = 0;
  float windVaneVoltageV = NAN;
  float windDirectionDeg = NAN; // NAN -> JSON null unless WIND_VANE_CALIBRATED

  uint16_t uvRaw = 0;
  float uvVoltageV = NAN;
  float uvIndex = NAN;          // NAN -> JSON null unless UV_SENSOR_CALIBRATED

  bool gpsFix = false;
  int satellites = -1;          // < 0 -> JSON null
  double latitude = NAN;
  double longitude = NAN;

  bool batteryValid = false;
  float batteryVoltageV = NAN;
};

static SensorSnapshot gSnap;

// Scheduling & connectivity state
static bool gSht31Ready = false;
static uint8_t gSht31ActiveAddr = SHT31_I2C_ADDR;
static bool gWifiConnecting = false;
static bool gSentInitialHeartbeat = false;
static uint32_t gWifiConnectedAtMs = 0;
static uint32_t gLastAnemSampleMs = 0;
static uint32_t gLastTelemetryMs = 0;
static uint32_t gLastHeartbeatMs = 0;
static uint32_t gLastWifiAttemptMs = 0;
static uint32_t gLastShtRetryMs = 0;

static void pauseAnemometerCounting() {
  portENTER_CRITICAL(&anemMux);
  gAnemCountingEnabled = false;
  gAnemInActivePulse = false;
  portEXIT_CRITICAL(&anemMux);
}

static void resumeAnemometerCounting() {
  portENTER_CRITICAL(&anemMux);
  gAnemPulseCount = 0;
  gAnemRejectedGlitches = 0;
  gAnemInActivePulse = false;
  gAnemCountingEnabled = true;
  portEXIT_CRITICAL(&anemMux);
  gLastAnemSampleMs = millis();
}

// Backoff state for HTTP retries
static uint32_t gHttpBackoffMs = 0;
static uint32_t gNextHttpAllowedMs = 0;
static uint8_t gConsecutiveHttpFailures = 0;
static bool gLastApiAuthError = false;
static String gLastHttpErrorReason = "";

// Non-blocking LED timers
static uint32_t gWifiBlinkMs = 0;
static bool gWifiBlinkState = false;
static uint32_t gDataBlinkUntilMs = 0;
static uint32_t gErrorBlinkMs = 0;
static bool gErrorBlinkState = false;

// =============================================================================
// LED Control Helpers (Non-blocking, Active-High/Low configurable)
// =============================================================================
static void configureLedPin(int pin) {
  if (pin < 0) return;
  pinMode(pin, OUTPUT);
  digitalWrite(pin, LED_ACTIVE_LOW ? HIGH : LOW); // Start OFF
}

static void setLed(int pin, bool on) {
  if (pin < 0) return;
  const uint8_t level = LED_ACTIVE_LOW ? (on ? LOW : HIGH) : (on ? HIGH : LOW);
  digitalWrite(pin, level);
}

static void triggerDataLedPulse(uint32_t durationMs = 250UL) {
  gDataBlinkUntilMs = millis() + durationMs;
}

static void updateIndicatorLeds() {
  const uint32_t now = millis();

  // 1. POWER LED (Hardware-wired on METEORA PCB; supports GPIO if configured)
  setLed(LED_POWER_PIN, true);

  // 2. WIFI LED: solid ON when connected, blinking while connecting, OFF when disconnected
  if (WiFi.status() == WL_CONNECTED) {
    setLed(LED_WIFI_PIN, true);
  } else if (gWifiConnecting) {
    if (now - gWifiBlinkMs >= 300UL) {
      gWifiBlinkMs = now;
      gWifiBlinkState = !gWifiBlinkState;
    }
    setLed(LED_WIFI_PIN, gWifiBlinkState);
  } else {
    setLed(LED_WIFI_PIN, false);
  }

  // 3. DATA LED: pulses briefly ONLY after successful telemetry transmission
  setLed(LED_DATA_PIN, (int32_t)(gDataBlinkUntilMs - now) > 0);

  // 4. BATTERY LOW LED: ON only when valid battery voltage < threshold
  const bool batteryLow = gSnap.batteryValid && (gSnap.batteryVoltageV < VBAT_LOW_THRESHOLD_V);
  setLed(LED_BATTERY_LOW_PIN, batteryLow);

  // 5. ERROR LED:
  //    - Solid ON for critical hardware/sensor failure (e.g., SHT31 failed) or HTTP 401/403 auth error
  //    - Slow blink for repeated API delivery failures (>= 3 consecutive)
  //    - NEVER triggered by GPS no-fix or temporary Wi-Fi disconnect
  const bool criticalError = (!gSht31Ready) || gLastApiAuthError;
  const bool apiDegraded = (gConsecutiveHttpFailures >= 3);

  if (criticalError) {
    setLed(LED_ERROR_PIN, true);
  } else if (apiDegraded) {
    if (now - gErrorBlinkMs >= 700UL) {
      gErrorBlinkMs = now;
      gErrorBlinkState = !gErrorBlinkState;
    }
    setLed(LED_ERROR_PIN, gErrorBlinkState);
  } else {
    setLed(LED_ERROR_PIN, false);
  }
}

// =============================================================================
// Analog Sampling & Calibration Functions
// =============================================================================
static void readAveragedAdc(int pin, uint16_t &outRaw, float &outVoltageV, uint8_t samples = 16) {
  uint32_t rawSum = 0;
  uint32_t mvSum = 0;
  for (uint8_t i = 0; i < samples; i++) {
    rawSum += analogRead(pin);
    mvSum += analogReadMilliVolts(pin);
  }
  outRaw = (uint16_t)(rawSum / samples);
  outVoltageV = ((float)mvSum / (float)samples) / 1000.0f;
}

/*
 * Dedicated Wind Vane 16-point calibration function.
 * Meteorological convention: 0° = North (wind blowing FROM North), clockwise.
 * Uses the 16-point voltage mapping from METEORA PCB documentation (0..WIND_VANE_FULL_SCALE_V).
 * Magnetic declination in Purwokerto (~+0.5°) is negligible vs 22.5° 16-point resolution.
 */
static float calibrateWindVaneDegrees(uint16_t rawAdc, float adcVoltageV) {
#if WIND_VANE_CALIBRATED
  if (!isfinite(adcVoltageV) || adcVoltageV < 0.0f) return NAN;

  // ESP32 ADC1 has a ~0.14V floor when rawAdc is near 0 -> map directly to 0.0° (North)
  float deg = 0.0f;
  if (rawAdc > 5) {
    const float fullScale = (WIND_VANE_FULL_SCALE_V > 0.1f) ? WIND_VANE_FULL_SCALE_V : 2.50f;
    float bestDist = 999.0f;
    int bestIdx = 0;
    for (int i = 0; i < 16; i++) {
      const float expectedV = ((float)i / 16.0f) * fullScale;
      const float dist = fabsf(adcVoltageV - expectedV);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    deg = (float)bestIdx * 22.5f;
  }

  deg = fmodf(deg + WIND_VANE_NORTH_OFFSET_DEG, 360.0f);
  if (deg < 0.0f) deg += 360.0f;
  return deg;
#else
  (void)rawAdc;
  (void)adcVoltageV;
  return NAN;
#endif
}

static float calibrateUvIndex(float uvVoltageV) {
#if UV_SENSOR_CALIBRATED
  if (!isfinite(uvVoltageV)) return NAN;
  float uvi = (UV_INDEX_SLOPE * uvVoltageV) + UV_INDEX_OFFSET;
  if (uvi < 0.0f) uvi = 0.0f;
  if (uvi > 25.0f) return NAN;
  return uvi;
#else
  (void)uvVoltageV;
  return NAN;
#endif
}

static float calibrateAnemometerSpeed(float freqHz) {
#if ANEMOMETER_CALIBRATED
  if (!isfinite(freqHz) || freqHz < 0.0f) return NAN;
  if (freqHz == 0.0f) return 0.0f;
  float speed = (ANEMOMETER_FACTOR_MS_PER_HZ * freqHz) + ANEMOMETER_OFFSET_MS;
  return (speed < 0.0f) ? 0.0f : speed;
#else
  (void)freqHz;
  return NAN;
#endif
}

// =============================================================================
// Sensor Acquisition
// =============================================================================
static void scanI2cBus() {
  uint8_t found = 0;
  Serial.printf("[I2C] Scanning SDA=GPIO%d SCL=GPIO%d: ", SHT31_SDA_PIN, SHT31_SCL_PIN);
  for (uint8_t addr = 1; addr < 127; addr++) {
    Wire.beginTransmission(addr);
    if (Wire.endTransmission() == 0) {
      Serial.printf("0x%02X ", addr);
      found++;
    }
  }
  if (found == 0) {
    Serial.println("no devices found (check SHT31 VCC/GND/SDA/SCL wiring)");
  } else {
    Serial.printf("(%u device(s))\n", found);
  }
}

static void initSht31() {
  // Try configured address first (0x44), then alternate SHT31 address (0x45)
  const uint8_t altAddr = (SHT31_I2C_ADDR == 0x44) ? 0x45 : 0x44;
  if (sht31.begin(SHT31_I2C_ADDR)) {
    gSht31Ready = true;
    gSht31ActiveAddr = SHT31_I2C_ADDR;
    Serial.printf("[SHT31] Initialized at I2C 0x%02X\n", gSht31ActiveAddr);
  } else if (sht31.begin(altAddr)) {
    gSht31Ready = true;
    gSht31ActiveAddr = altAddr;
    Serial.printf("[SHT31] Initialized at alternate I2C 0x%02X\n", gSht31ActiveAddr);
  } else {
    gSht31Ready = false;
    Serial.println("[SHT31] ERROR: Sensor not detected at I2C 0x44 or 0x45");
  }
}

static void pollGpsContinuously() {
  while (gpsSerial.available() > 0) {
    gps.encode(gpsSerial.read());
  }

  // Allow up to 15s age so an HTTPS POST (~1-3s) never invalidates a valid GPS fix
  const bool locValid = gps.location.isValid() && (gps.location.age() < 15000UL);
  const double lat = gps.location.lat();
  const double lng = gps.location.lng();
  const bool nonZero = (fabs(lat) > 1e-6) || (fabs(lng) > 1e-6);
  const bool inBounds = (lat >= -90.0 && lat <= 90.0 && lng >= -180.0 && lng <= 180.0);

  if (locValid && nonZero && inBounds) {
    gSnap.gpsFix = true;
    gSnap.latitude = lat;
    gSnap.longitude = lng;
  } else {
    gSnap.gpsFix = false;
    gSnap.latitude = NAN;
    gSnap.longitude = NAN;
  }

  if (gps.satellites.isValid() && gps.satellites.age() < 15000UL) {
    gSnap.satellites = (int)gps.satellites.value();
  } else {
    gSnap.satellites = -1;
  }
}

static void sampleAnemometerIfDue() {
  const uint32_t now = millis();
  const uint32_t elapsed = now - gLastAnemSampleMs;
  if (elapsed < ANEMOMETER_SAMPLE_MS) return;

  uint32_t pulses = 0;
  uint32_t rejected = 0;
  portENTER_CRITICAL(&anemMux);
  pulses = gAnemPulseCount;
  rejected = gAnemRejectedGlitches;
  gAnemPulseCount = 0;
  gAnemRejectedGlitches = 0;
  portEXIT_CRITICAL(&anemMux);

  gLastAnemSampleMs = now;
  gSnap.anemNoiseRejected = rejected;

  // Enforce clean 0.00 Hz whenever no qualified pulses occurred in the sampling window
  if (pulses == 0) {
    gSnap.anemPulses = 0;
    gSnap.anemFreqHz = 0.0f;
    gSnap.windSpeedMs = calibrateAnemometerSpeed(0.0f);
  } else {
    gSnap.anemPulses = pulses;
    gSnap.anemFreqHz = ((float)pulses * 1000.0f) / (float)elapsed;
    gSnap.windSpeedMs = calibrateAnemometerSpeed(gSnap.anemFreqHz);
  }
}

static void readAllSensors() {
  // 1. SHT31 Temperature & Humidity
  if (!gSht31Ready && (millis() - gLastShtRetryMs >= 15000UL)) {
    gLastShtRetryMs = millis();
    initSht31();
  }

  if (gSht31Ready) {
    const float t = sht31.readTemperature();
    const float h = sht31.readHumidity();
    const bool tOk = isfinite(t) && (t >= -40.0f) && (t <= 85.0f);
    const bool hOk = isfinite(h) && (h >= 0.0f) && (h <= 100.0f);

    gSnap.sht31Ok = tOk && hOk;
    gSnap.temperatureC = tOk ? t : NAN;
    gSnap.humidityPct = hOk ? h : NAN;

    if (!gSnap.sht31Ok) {
      Serial.println("[SHT31] WARNING: Invalid reading (NaN or out of range); re-checking I2C.");
      gSht31Ready = false;
    }
  } else {
    gSnap.sht31Ok = false;
    gSnap.temperatureC = NAN;
    gSnap.humidityPct = NAN;
  }

  // 2. GUVA-S12SD UV Sensor (ADC1)
  readAveragedAdc(UV_SENSOR_ADC_PIN, gSnap.uvRaw, gSnap.uvVoltageV);
  gSnap.uvIndex = calibrateUvIndex(gSnap.uvVoltageV);

  // 3. Wind Vane (ADC1)
  readAveragedAdc(WIND_VANE_ADC_PIN, gSnap.windVaneRaw, gSnap.windVaneVoltageV);
  gSnap.windDirectionDeg = calibrateWindVaneDegrees(gSnap.windVaneRaw, gSnap.windVaneVoltageV);

  // 4. 2S Battery Voltage Monitor (ADC1_CH0 / GPIO36)
#if ENABLE_BATTERY_MONITOR
  uint16_t vbatRaw = 0;
  float vbatAdcV = 0.0f;
  readAveragedAdc(VBAT_ADC_PIN, vbatRaw, vbatAdcV);
  const float vbat = vbatAdcV * VBAT_DIVIDER_RATIO;
  if (isfinite(vbat) && vbat >= VBAT_MIN_VALID_V && vbat <= VBAT_MAX_VALID_V) {
    gSnap.batteryValid = true;
    gSnap.batteryVoltageV = vbat;
  } else {
    gSnap.batteryValid = false;
    gSnap.batteryVoltageV = NAN;
  }
#else
  gSnap.batteryValid = false;
  gSnap.batteryVoltageV = NAN;
#endif
}

// =============================================================================
// JSON Formatting Helpers (Strict RFC-8259 with `null` for missing/NaN values)
// =============================================================================
static void formatNullableFloat(char* buf, size_t len, float val, uint8_t decimals) {
  if (!isfinite(val)) {
    snprintf(buf, len, "null");
  } else {
    snprintf(buf, len, "%.*f", decimals, val);
  }
}

static void formatNullableDouble(char* buf, size_t len, double val, uint8_t decimals) {
  if (!isfinite(val)) {
    snprintf(buf, len, "null");
  } else {
    snprintf(buf, len, "%.*f", decimals, val);
  }
}

static void formatNullableInt(char* buf, size_t len, int val, bool valid) {
  if (!valid) {
    snprintf(buf, len, "null");
  } else {
    snprintf(buf, len, "%d", val);
  }
}

static String buildHeartbeatJson() {
  char vbatStr[20];
  formatNullableFloat(vbatStr, sizeof(vbatStr), gSnap.batteryVoltageV, 2);

  char json[256];
  snprintf(
    json,
    sizeof(json),
    "{\"device_id\":\"%s\",\"event_type\":\"heartbeat\",\"wifi_connected\":%s,"
    "\"device_on\":true,\"battery_voltage\":%s}",
    DEVICE_ID,
    (WiFi.status() == WL_CONNECTED) ? "true" : "false",
    vbatStr
  );
  return String(json);
}

static String buildTelemetryJson() {
  char tempStr[20], humStr[20], wsStr[20], wdStr[20];
  char uviStr[20], uvVoltStr[20], freqStr[20];
  char satStr[16], latStr[24], lngStr[24], vbatStr[20];

  formatNullableFloat(tempStr, sizeof(tempStr), gSnap.temperatureC, 2);
  formatNullableFloat(humStr, sizeof(humStr), gSnap.humidityPct, 2);
  formatNullableFloat(wsStr, sizeof(wsStr), gSnap.windSpeedMs, 2);
  formatNullableFloat(wdStr, sizeof(wdStr), gSnap.windDirectionDeg, 1);
  formatNullableFloat(uviStr, sizeof(uviStr), gSnap.uvIndex, 2);
  formatNullableFloat(uvVoltStr, sizeof(uvVoltStr), gSnap.uvVoltageV, 4);
  formatNullableFloat(freqStr, sizeof(freqStr), gSnap.anemFreqHz, 3);
  formatNullableInt(satStr, sizeof(satStr), gSnap.satellites, gSnap.satellites >= 0);
  formatNullableDouble(latStr, sizeof(latStr), gSnap.latitude, 6);
  formatNullableDouble(lngStr, sizeof(lngStr), gSnap.longitude, 6);
  formatNullableFloat(vbatStr, sizeof(vbatStr), gSnap.batteryVoltageV, 2);

  char json[640];
  snprintf(
    json,
    sizeof(json),
    "{\"device_id\":\"%s\",\"event_type\":\"data\",\"wifi_connected\":%s,"
    "\"device_on\":true,\"temperature\":%s,\"humidity\":%s,"
    "\"wind_speed\":%s,\"wind_direction\":%s,\"wind_vane_raw\":%u,"
    "\"anemometer_pulses\":%lu,\"anemometer_frequency\":%s,"
    "\"uv_index\":%s,\"uv_raw\":%u,\"uv_voltage\":%s,\"uv_calibrated\":%s,"
    "\"gps_fix\":%s,\"satellites\":%s,\"latitude\":%s,\"longitude\":%s,"
    "\"battery_voltage\":%s}",
    DEVICE_ID,
    (WiFi.status() == WL_CONNECTED) ? "true" : "false",
    tempStr,
    humStr,
    wsStr,
    wdStr,
    (unsigned int)gSnap.windVaneRaw,
    (unsigned long)gSnap.anemPulses,
    freqStr,
    uviStr,
    (unsigned int)gSnap.uvRaw,
    uvVoltStr,
    UV_SENSOR_CALIBRATED ? "true" : "false",
    gSnap.gpsFix ? "true" : "false",
    satStr,
    latStr,
    lngStr,
    vbatStr
  );
  return String(json);
}

// =============================================================================
// Wi-Fi Management (Non-blocking auto-reconnect)
// =============================================================================
static void startWifiConnection() {
  Serial.printf("[WiFi] Connecting to SSID \"%s\"...\n", WIFI_SSID);
  WiFi.mode(WIFI_STA);
  // 15 dBm reduces peak TX current spikes so ESP32 doesn't brown-out when sensors share 3.3V
  WiFi.setTxPower(WIFI_POWER_15dBm);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  gWifiConnecting = true;
  gLastWifiAttemptMs = millis();
}

static void maintainWifiConnection() {
  const wl_status_t st = WiFi.status();
  if (st == WL_CONNECTED) {
    if (gWifiConnecting) {
      gWifiConnecting = false;
      gWifiConnectedAtMs = millis();
      gSentInitialHeartbeat = false;
      // Clear stale backoff when Wi-Fi reconnects
      gHttpBackoffMs = 0;
      gNextHttpAllowedMs = 0;
      // Sync NTP clock (WIB UTC+7) for accurate TLS certificate validation
      configTime(7 * 3600, 0, "pool.ntp.org", "time.google.com");
      Serial.printf("[WiFi] Connected! IP=%s GW=%s DNS=%s RSSI=%d dBm\n",
                    WiFi.localIP().toString().c_str(),
                    WiFi.gatewayIP().toString().c_str(),
                    WiFi.dnsIP().toString().c_str(),
                    WiFi.RSSI());
    }
    return;
  }

  const uint32_t now = millis();
  if (now - gLastWifiAttemptMs >= WIFI_RECONNECT_INTERVAL_MS) {
    Serial.printf("[WiFi] Not connected (status=%d: 1=NO_SSID, 4=AUTH_FAIL, 6=DISCONNECTED) — retrying...\n",
                  (int)st);
    WiFi.disconnect(false, false);
    startWifiConnection();
  }
}

// =============================================================================
// HTTPS Telemetry Transmission with Exponential Backoff
// =============================================================================
static bool postJsonToApi(const String& payload, const char* label) {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.printf("[API] Skip %s: Wi-Fi not connected.\n", label);
    return false;
  }

  if ((int32_t)(millis() - gNextHttpAllowedMs) < 0) {
    Serial.printf("[API] Skip %s: Backoff active (%lu ms remaining | last error: %s)\n",
                  label,
                  (unsigned long)(gNextHttpAllowedMs - millis()),
                  gLastHttpErrorReason.c_str());
    return false;
  }

  // Extract host from API_ENDPOINT for DNS diagnostics
  String ep = String(API_ENDPOINT);
  int hostStart = ep.indexOf("://");
  hostStart = (hostStart >= 0) ? hostStart + 3 : 0;
  int hostEnd = ep.indexOf('/', hostStart);
  String host = (hostEnd > hostStart) ? ep.substring(hostStart, hostEnd) : ep.substring(hostStart);

  IPAddress resolvedIp;
  if (!WiFi.hostByName(host.c_str(), resolvedIp)) {
    gConsecutiveHttpFailures++;
    gHttpBackoffMs = (gHttpBackoffMs == 0)
                       ? HTTP_BACKOFF_INITIAL_MS
                       : min(gHttpBackoffMs * 2UL, HTTP_BACKOFF_MAX_MS);
    gNextHttpAllowedMs = millis() + gHttpBackoffMs;
    gLastHttpErrorReason = "DNS lookup failed for " + host + " (check hotspot internet)";
    Serial.printf("[API] %s DNS ERROR: cannot resolve %s — retry in %lu ms\n",
                  label, host.c_str(), (unsigned long)gHttpBackoffMs);
    return false;
  }

  WiFiClientSecure client;
  client.setHandshakeTimeout(15);
#if TLS_ALLOW_INSECURE_PROTOTYPE
  Serial.println("[TLS] WARNING: setInsecure() enabled — prototype testing only, NOT for production!");
  client.setInsecure();
#else
  client.setCACert(ROOT_CA_BUNDLE);
#endif

  HTTPClient http;
  http.setReuse(false);
  http.setConnectTimeout(HTTP_CONNECT_TIMEOUT_MS);
  http.setTimeout(HTTP_RESPONSE_TIMEOUT_MS);

  if (!http.begin(client, API_ENDPOINT)) {
    gLastHttpErrorReason = "http.begin() failed";
    Serial.println("[API] ERROR: Failed to initialize HTTPS client.");
    return false;
  }

  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-token", DEVICE_API_TOKEN);

  // Pause anemometer ISR counting during Wi-Fi HTTPS TX bursts to prevent RF noise spikes
  pauseAnemometerCounting();
  const int httpCode = http.POST(payload);
  const String responseBody = (httpCode > 0) ? http.getString() : "";
  char tlsErrBuf[128] = {0};
  int tlsErrCode = (httpCode < 0) ? client.lastError(tlsErrBuf, sizeof(tlsErrBuf)) : 0;
  http.end();
  resumeAnemometerCounting();

  if (httpCode == 200 || httpCode == 201 || httpCode == 204) {
    Serial.printf("[API] %s OK (HTTP %d)\n", label, httpCode);
    if (responseBody.indexOf("warning") >= 0) {
      Serial.printf("[API] Notice: %s\n", responseBody.c_str());
    }
    gHttpBackoffMs = 0;
    gNextHttpAllowedMs = 0;
    gConsecutiveHttpFailures = 0;
    gLastApiAuthError = false;
    gLastHttpErrorReason = "";
    return true;
  }

  // Classify failure & apply non-blocking exponential backoff
  gConsecutiveHttpFailures++;
  gHttpBackoffMs = (gHttpBackoffMs == 0)
                     ? HTTP_BACKOFF_INITIAL_MS
                     : min(gHttpBackoffMs * 2UL, HTTP_BACKOFF_MAX_MS);
  gNextHttpAllowedMs = millis() + gHttpBackoffMs;

  if (httpCode < 0) {
    gLastHttpErrorReason =
      "NET/TLS " + String(httpCode) + " (" + http.errorToString(httpCode) +
      ", IP=" + resolvedIp.toString() +
      (tlsErrCode != 0 ? ", TLS=" + String(tlsErrCode) + ":" + String(tlsErrBuf) : "") + ")";
    Serial.printf("[API] %s %s — retry backoff %lu ms\n",
                  label, gLastHttpErrorReason.c_str(),
                  (unsigned long)gHttpBackoffMs);
  } else if (httpCode == 400) {
    gLastHttpErrorReason = "HTTP 400: " + responseBody.substring(0, 120);
    Serial.printf("[API] %s HTTP 400 Bad Request: %s\n", label, responseBody.c_str());
  } else if (httpCode == 401 || httpCode == 403) {
    gLastApiAuthError = true;
    gLastHttpErrorReason = "HTTP " + String(httpCode) + " Auth/Permission: " + responseBody.substring(0, 120);
    Serial.printf("[API] %s HTTP %d AUTH/PERMISSION ERROR: %s\n",
                  label, httpCode, responseBody.c_str());
  } else if (httpCode == 404) {
    gLastHttpErrorReason = "HTTP 404 Not Found";
    Serial.printf("[API] %s HTTP 404 Not Found — verify API_ENDPOINT.\n", label);
  } else if (httpCode == 429) {
    gLastHttpErrorReason = "HTTP 429 Rate Limited";
    Serial.printf("[API] %s HTTP 429 Rate Limited — backoff %lu ms\n",
                  label, (unsigned long)gHttpBackoffMs);
  } else if (httpCode >= 500) {
    gLastHttpErrorReason = "HTTP " + String(httpCode) + ": " + responseBody.substring(0, 120);
    Serial.printf("[API] %s HTTP %d Backend Error: %s\n",
                  label, httpCode, responseBody.c_str());
  } else {
    gLastHttpErrorReason = "HTTP " + String(httpCode) + ": " + responseBody.substring(0, 120);
    Serial.printf("[API] %s Unexpected HTTP %d: %s\n",
                  label, httpCode, responseBody.c_str());
  }

  return false;
}

// =============================================================================
// Setup & Main Non-Blocking Loop
// =============================================================================
void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.println();
  Serial.println("============================================================");
  Serial.println("  METEORA — AIoT Portable Weather Station (ESP32 Firmware)");
  Serial.printf("  Device ID : %s\n", DEVICE_ID);
  Serial.printf("  Endpoint  : %s\n", API_ENDPOINT);
  Serial.printf("  PCB Mode  : %s\n", USE_METEORA_PCB_REV_A ? "METEORA PCB Rev A" : "Legacy Breadboard");
  Serial.println("============================================================");

  // Configure 5 indicator LEDs
  configureLedPin(LED_POWER_PIN);
  configureLedPin(LED_WIFI_PIN);
  configureLedPin(LED_DATA_PIN);
  configureLedPin(LED_BATTERY_LOW_PIN);
  configureLedPin(LED_ERROR_PIN);
  setLed(LED_POWER_PIN, true);

  // Enable +12V boost rail for Wind Vane & Cup Anemometer (METEORA PCB Rev A)
  if (EN_12V_PIN >= 0) {
    pinMode(EN_12V_PIN, OUTPUT);
    digitalWrite(EN_12V_PIN, HIGH);
    Serial.printf("[PWR] +12V boost gate enabled on GPIO %d\n", EN_12V_PIN);
  }

  // Configure ADC1 (12-bit, 11 dB attenuation ~ 0 - 3.1V linear range)
  analogReadResolution(12);
  analogSetPinAttenuation(WIND_VANE_ADC_PIN, ADC_11db);
  analogSetPinAttenuation(UV_SENSOR_ADC_PIN, ADC_11db);
#if ENABLE_BATTERY_MONITOR
  analogSetPinAttenuation(VBAT_ADC_PIN, ADC_11db);
#endif

  // Configure I2C for SHT31 & scan bus
  Wire.begin(SHT31_SDA_PIN, SHT31_SCL_PIN);
  Wire.setClock(100000);
  scanI2cBus();
  initSht31();

  // Configure Cup Anemometer pulse interrupt with glitch-width filtering (CHANGE edge)
  pinMode(ANEMOMETER_PULSE_PIN, ANEMOMETER_ACTIVE_HIGH ? INPUT_PULLDOWN : INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(ANEMOMETER_PULSE_PIN), onAnemometerChange, CHANGE);
  gLastAnemSampleMs = millis();
  Serial.printf("[ANEM] GPIO %d configured (%s, idle=%s, minWidth=%luus)\n",
                ANEMOMETER_PULSE_PIN,
                ANEMOMETER_ACTIVE_HIGH ? "ACTIVE_HIGH/INPUT_PULLDOWN" : "ACTIVE_LOW/INPUT_PULLUP",
                digitalRead(ANEMOMETER_PULSE_PIN) ? "HIGH" : "LOW",
                (unsigned long)ANEMOMETER_MIN_PULSE_WIDTH_US);

  // Configure GPS UART2 with larger 1024-byte RX buffer so NMEA sentences aren't dropped during HTTPS POST
  gpsSerial.setRxBufferSize(1024);
  gpsSerial.begin(GPS_BAUD_RATE, SERIAL_8N1, GPS_RX_PIN, GPS_TX_PIN);
  Serial.printf("[GPS] UART2 started at %d baud (RX=%d, TX=%d, buf=1024B)\n",
                GPS_BAUD_RATE, GPS_RX_PIN, GPS_TX_PIN);

  // Start Wi-Fi connection (non-blocking)
  startWifiConnection();

  const uint32_t now = millis();
  gLastTelemetryMs = now;
  gLastHeartbeatMs = now;
}

void loop() {
  // 1. Continuously parse GPS NMEA stream (must never be starved)
  pollGpsContinuously();

  // 2. Sample Cup Anemometer pulses on non-blocking interval
  sampleAnemometerIfDue();

  // 3. Maintain Wi-Fi connection
  maintainWifiConnection();

  const uint32_t now = millis();

  // 4. Send initial heartbeat once Wi-Fi has warmed up (1.5s), then every HEARTBEAT_INTERVAL_MS
  const bool wifiReadyForInitialHb =
    (WiFi.status() == WL_CONNECTED) &&
    !gSentInitialHeartbeat &&
    (now - gWifiConnectedAtMs >= 1500UL);

  if (wifiReadyForInitialHb || (now - gLastHeartbeatMs >= HEARTBEAT_INTERVAL_MS)) {
    gLastHeartbeatMs = now;
    gSentInitialHeartbeat = true; // Prevent rapid retry spam on failure; backoff governs retries
    const String hbJson = buildHeartbeatJson();
    Serial.printf("[HB]  Sending heartbeat (%u bytes)\n", hbJson.length());
    postJsonToApi(hbJson, "heartbeat");
  }

  // 5. Periodic Sensor Read & Telemetry POST
  if (now - gLastTelemetryMs >= TELEMETRY_INTERVAL_MS) {
    gLastTelemetryMs = now;
    pollGpsContinuously();
    readAllSensors();
    const String dataJson = buildTelemetryJson();
    Serial.printf("[DATA] T=%sC RH=%s%% Pulses=%lu Freq=%.2fHz (NoiseRej=%lu,Pin=%s) WV=%sdeg(raw=%u,V=%.3f) UV_raw=%u UV_V=%.3fV GPS=%s(sat=%d,nmea=%lu,fix=%lu,fail=%lu)\n",
                  isfinite(gSnap.temperatureC) ? String(gSnap.temperatureC, 1).c_str() : "null",
                  isfinite(gSnap.humidityPct) ? String(gSnap.humidityPct, 1).c_str() : "null",
                  (unsigned long)gSnap.anemPulses,
                  gSnap.anemFreqHz,
                  (unsigned long)gSnap.anemNoiseRejected,
                  digitalRead(ANEMOMETER_PULSE_PIN) ? "H" : "L",
                  isfinite(gSnap.windDirectionDeg) ? String(gSnap.windDirectionDeg, 1).c_str() : "null",
                  (unsigned int)gSnap.windVaneRaw,
                  gSnap.windVaneVoltageV,
                  (unsigned int)gSnap.uvRaw,
                  gSnap.uvVoltageV,
                  gSnap.gpsFix ? "FIX" : (gps.charsProcessed() > 0 ? "NO-FIX" : "NO-NMEA"),
                  gSnap.satellites,
                  (unsigned long)gps.charsProcessed(),
                  (unsigned long)gps.sentencesWithFix(),
                  (unsigned long)gps.failedChecksum());

    if (postJsonToApi(dataJson, "telemetry")) {
      triggerDataLedPulse(250UL);
    }
  }

  // 6. Update 5 PCB Indicator LEDs (non-blocking)
  updateIndicatorLeds();
}
