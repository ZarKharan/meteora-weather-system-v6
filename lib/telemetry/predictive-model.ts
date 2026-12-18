import { buildMeteoraForecast } from "@/lib/forecast/engine";
import { DEVICE_ONLINE_TIMEOUT_SEC } from "@/lib/telemetry/constants";
import type { TelemetryRow } from "@/lib/telemetry/types";
import {
  circularMeanDegrees,
  classifyWeatherRuleBased,
  computeAgeSeconds,
  degreesToCompass16,
  extractValidGps,
  formatRelativeAge,
  formatTimestamp,
  getUvCategory,
  isFiniteNumber,
  safeMean,
} from "@/lib/telemetry/utils";

export interface RainPotentialEstimate {
  available: boolean;
  level: "low" | "moderate" | "high" | "imminent" | "insufficient";
  label: string;
  estimatedHoursMin: number | null;
  estimatedHoursMax: number | null;
  windowText: string;
  dewPointC: number | null;
  dewPointSpreadC: number | null;
  heatIndexC: number | null;
  tempSlopePerHr: number | null;
  humSlopePerHr: number | null;
  spreadSlopePerHr: number | null;
  trendSpanMinutes: number;
  pointsUsed: number;
  reasons: string[];
  disclaimer: string;
}

export interface BatteryEstimate {
  available: boolean;
  voltage: number | null;
  percentage: number | null;
  mode: "2s-liion" | "usb-5v" | "unavailable";
  slopeVPerHr: number | null;
  estimatedHoursLeft: number | null;
  statusLabel: string;
}

export interface PredictiveTelemetryReport {
  deviceId: string;
  hasData: boolean;
  isOnline: boolean;
  latestTimestamp: string | null;
  ageSec: number | null;
  recordsCount: number;
  latest: {
    temperature: number | null;
    humidity: number | null;
    windSpeed: number | null;
    anemFreq: number | null;
    windDirectionDeg: number | null;
    windDirectionCode: string | null;
    windDirectionLabel: string | null;
    uvIndex: number | null;
    uvVoltage: number | null;
    uvRaw: number | null;
    gpsLat: number | null;
    gpsLng: number | null;
    satellites: number | null;
  };
  rain: RainPotentialEstimate;
  battery: BatteryEstimate;
  tempProjection3h: number | null;
  humProjection3h: number | null;
  forecastSummary: string;
  promptContext: string;
}

interface TimePoint {
  tMs: number;
  v: number;
}

/**
 * Magnus-Tetens dew point formula (°C).
 */
export function computeMagnusDewPoint(tempC: number, rhPct: number): number | null {
  if (!isFiniteNumber(tempC) || !isFiniteNumber(rhPct) || rhPct <= 0) return null;
  const clampedRh = Math.min(100, Math.max(1, rhPct));
  const b = 17.625;
  const c = 243.04;
  const gamma = Math.log(clampedRh / 100) + (b * tempC) / (c + tempC);
  const denominator = b - gamma;
  if (Math.abs(denominator) < 1e-6) return null;
  return (c * gamma) / denominator;
}

/**
 * Apparent Heat Index in °C (valid when T >= 26 °C and RH >= 40 %).
 */
export function computeHeatIndexC(tempC: number, rhPct: number): number | null {
  if (!isFiniteNumber(tempC) || !isFiniteNumber(rhPct)) return null;
  if (tempC < 26 || rhPct < 40) return tempC;
  const tF = tempC * 1.8 + 32;
  const r = rhPct;
  const hiF =
    -42.379 +
    2.04901523 * tF +
    10.14333127 * r -
    0.22475541 * tF * r -
    0.00683783 * tF * tF -
    0.05481717 * r * r +
    0.00122874 * tF * tF * r +
    0.00085282 * tF * r * r -
    0.00000199 * tF * tF * r * r;
  return (hiF - 32) / 1.8;
}

/**
 * Linear regression slope in unit/hour, guarded against tiny observation spans.
 */
function computeSlopePerHour(
  pointsAsc: TimePoint[],
  minSpanMinutes = 5
): { slope: number | null; spanMinutes: number } {
  if (pointsAsc.length < 3) {
    return { slope: null, spanMinutes: 0 };
  }
  const t0 = pointsAsc[0].tMs;
  const tEnd = pointsAsc[pointsAsc.length - 1].tMs;
  const spanMinutes = (tEnd - t0) / 60_000;
  if (spanMinutes < minSpanMinutes) {
    return { slope: null, spanMinutes };
  }

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  const n = pointsAsc.length;
  for (const p of pointsAsc) {
    const x = (p.tMs - t0) / 3_600_000;
    sumX += x;
    sumY += p.v;
    sumXY += x * p.v;
    sumXX += x * x;
  }
  const denom = n * sumXX - sumX * sumX;
  if (Math.abs(denom) < 1e-9) {
    return { slope: null, spanMinutes };
  }
  return { slope: (n * sumXY - sumX * sumY) / denom, spanMinutes };
}

export function computeBatteryPercentage2S(voltage: number): number {
  return Math.max(0, Math.min(100, Math.round(((voltage - 6.0) / 2.4) * 100)));
}

function analyzeBattery(
  rowsDesc: TelemetryRow[],
  latestEvent: TelemetryRow | null
): BatteryEstimate {
  const latestWithBat = [latestEvent, ...rowsDesc].find(
    (r) => r && isFiniteNumber(r.battery_voltage)
  );
  const v =
    latestWithBat && isFiniteNumber(latestWithBat.battery_voltage)
      ? latestWithBat.battery_voltage
      : null;

  if (v === null) {
    return {
      available: false,
      voltage: null,
      percentage: null,
      mode: "unavailable",
      slopeVPerHr: null,
      estimatedHoursLeft: null,
      statusLabel: "Monitoring baterai belum tersedia",
    };
  }

  if (v < 5.8) {
    return {
      available: true,
      voltage: v,
      percentage: null,
      mode: "usb-5v",
      slopeVPerHr: null,
      estimatedHoursLeft: null,
      statusLabel: `Daya USB / 5V (${v.toFixed(2)} V)`,
    };
  }

  const pct = computeBatteryPercentage2S(v);
  const nowMs = Date.now();
  const cutoffMs = nowMs - 6 * 3_600_000;
  const ptsAsc = [...rowsDesc]
    .reverse()
    .filter(
      (r) =>
        isFiniteNumber(r.battery_voltage) &&
        r.battery_voltage >= 5.8 &&
        new Date(r.created_at).getTime() >= cutoffMs
    )
    .map((r) => ({
      tMs: new Date(r.created_at).getTime(),
      v: r.battery_voltage as number,
    }));

  const { slope } = computeSlopePerHour(ptsAsc, 15);
  let estimatedHoursLeft: number | null = null;
  if (slope !== null && slope < -0.02 && v > 6.4) {
    estimatedHoursLeft = Number(
      Math.min(120, Math.max(0.2, (v - 6.4) / Math.abs(slope))).toFixed(1)
    );
  }

  const statusLabel =
    v < 6.6
      ? `Baterai Lemah (${v.toFixed(2)} V · ${pct}%)`
      : `2S Li-Ion (${v.toFixed(2)} V · ${pct}%)`;

  return {
    available: true,
    voltage: v,
    percentage: pct,
    mode: "2s-liion",
    slopeVPerHr: slope,
    estimatedHoursLeft,
    statusLabel,
  };
}

function analyzeRainPotential(
  rowsDesc: TelemetryRow[],
  latestTemp: number | null,
  latestHum: number | null,
  latestWind: number | null,
  latestUv: number | null
): RainPotentialEstimate {
  const disclaimer =
    "Catatan: METEORA tidak memiliki sensor curah hujan atau barometer fisik; estimasi dihitung dari kelembapan, titik embun Magnus (T − Td), suhu, angin, dan radiasi UV.";

  if (latestTemp === null || latestHum === null) {
    return {
      available: false,
      level: "insufficient",
      label: "Belum dapat diestimasi",
      estimatedHoursMin: null,
      estimatedHoursMax: null,
      windowText:
        "Data suhu dan kelembapan SHT31 belum lengkap untuk menghitung titik embun dan potensi hujan.",
      dewPointC: null,
      dewPointSpreadC: null,
      heatIndexC: null,
      tempSlopePerHr: null,
      humSlopePerHr: null,
      spreadSlopePerHr: null,
      trendSpanMinutes: 0,
      pointsUsed: 0,
      reasons: ["Sensor SHT31 (suhu/kelembapan) belum mengirim pembacaan valid."],
      disclaimer,
    };
  }

  const dewPointC = computeMagnusDewPoint(latestTemp, latestHum);
  const spread = dewPointC !== null ? latestTemp - dewPointC : null;
  const heatIndexC = computeHeatIndexC(latestTemp, latestHum);

  // Use last 4 hours of telemetry for short-term weather momentum
  const nowMs = Date.now();
  const recentCutoffMs = nowMs - 4 * 3_600_000;
  const recentAsc = [...rowsDesc]
    .reverse()
    .filter((r) => new Date(r.created_at).getTime() >= recentCutoffMs);

  const tempPts: TimePoint[] = [];
  const humPts: TimePoint[] = [];
  const spreadPts: TimePoint[] = [];

  for (const r of recentAsc) {
    const tMs = new Date(r.created_at).getTime();
    if (!Number.isFinite(tMs)) continue;
    if (isFiniteNumber(r.temperature)) tempPts.push({ tMs, v: r.temperature });
    if (isFiniteNumber(r.humidity)) humPts.push({ tMs, v: r.humidity });
    if (isFiniteNumber(r.temperature) && isFiniteNumber(r.humidity)) {
      const dp = computeMagnusDewPoint(r.temperature, r.humidity);
      if (dp !== null) spreadPts.push({ tMs, v: r.temperature - dp });
    }
  }

  const tempTrend = computeSlopePerHour(tempPts, 5);
  const humTrend = computeSlopePerHour(humPts, 5);
  const spreadTrend = computeSlopePerHour(spreadPts, 5);
  const trendSpanMinutes = Math.round(spreadTrend.spanMinutes);

  const reasons: string[] = [];
  if (dewPointC !== null && spread !== null) {
    reasons.push(
      `Titik embun saat ini ${dewPointC.toFixed(1)} °C (selisih T − Td = ${spread.toFixed(1)} °C).`
    );
  }
  if (humTrend.slope !== null) {
    reasons.push(
      `Laju kelembapan ${humTrend.slope >= 0 ? "+" : ""}${humTrend.slope.toFixed(1)} %RH/jam dalam ${trendSpanMinutes} menit terakhir.`
    );
  } else {
    reasons.push(
      `Rentang historis baru ${Math.max(0, trendSpanMinutes)} menit (${spreadPts.length} titik valid); laju perubahan per jam belum stabil.`
    );
  }
  if (tempTrend.slope !== null) {
    reasons.push(
      `Laju suhu ${tempTrend.slope >= 0 ? "+" : ""}${tempTrend.slope.toFixed(2)} °C/jam.`
    );
  }
  if (latestWind !== null && latestWind >= 4.0) {
    reasons.push(`Angin cukup kencang (${latestWind.toFixed(2)} m/s).`);
  }
  if (latestUv !== null && latestUv <= 2.0) {
    reasons.push(`Radiasi UV rendah (${latestUv.toFixed(1)}), konsisten dengan tutupan awan atau sore/malam hari.`);
  }

  // Compute transparent hourly window estimate
  let level: RainPotentialEstimate["level"] = "low";
  let label = "Peluang Hujan Rendah";
  let estMin: number | null = null;
  let estMax: number | null = null;
  let windowText = "";

  const currentSpread = spread ?? 10;
  const spreadSlope = spreadTrend.slope;
  const humSlope = humTrend.slope;

  if (currentSpread <= 1.6 && latestHum >= 90) {
    level = "imminent";
    label = "Potensi Hujan / Gerimis Dekat";
    estMin = 0.5;
    estMax = 2.0;
    windowText =
      "Sekitar 0,5 – 2 jam ke depan (udara sudah sangat mendekati titik jenuh).";
  } else if (
    spreadSlope !== null &&
    spreadSlope < -0.15 &&
    (humSlope === null || humSlope > 0.4)
  ) {
    const rawHours = Math.max(0.5, (currentSpread - 1.5) / Math.abs(spreadSlope));
    if (rawHours <= 10) {
      estMin = Number(Math.max(0.5, rawHours * 0.75).toFixed(1));
      estMax = Number(Math.min(12, rawHours * 1.25 + 0.5).toFixed(1));
      if (estMax <= 3) {
        level = "high";
        label = "Potensi Hujan Meningkat";
      } else {
        level = "moderate";
        label = "Potensi Awan / Hujan Sedang";
      }
      windowText = `Estimasi sekitar ${estMin} – ${estMax} jam lagi jika laju pendinginan & kenaikan kelembapan berlanjut.`;
    } else {
      level = "low";
      label = "Peluang Hujan Rendah (>10 jam)";
      windowText =
        "Kelembapan naik lambat dan udara masih cukup kering; potensi hujan masih > 10 jam ke depan.";
    }
  } else if (currentSpread <= 3.2 && latestHum >= 82) {
    level = "moderate";
    label = "Lembap / Berawan (Pantau 2–6 Jam)";
    estMin = 2.0;
    estMax = 6.0;
    windowText =
      "Udara cukup lembap (RH ≥ 82%, T − Td ≤ 3,2 °C); berpotensi berawan tebal atau hujan lokal dalam 2 – 6 jam ke depan bila kelembapan terus naik.";
  } else if (currentSpread <= 5.5 && latestHum >= 74) {
    level = "low";
    label = "Berawan Sebagian / Peluang Rendah-Sedang";
    windowText =
      "Belum ada tanda kuat hujan dalam 1–3 jam ke depan; pantau jika kelembapan naik melewati 85%.";
  } else {
    level = "low";
    label = "Cerah / Kering · Peluang Hujan Rendah";
    windowText =
      "Udara relatif kering terhadap titik embunnya; peluang hujan rendah dalam 6–12 jam ke depan.";
  }

  return {
    available: true,
    level,
    label,
    estimatedHoursMin: estMin,
    estimatedHoursMax: estMax,
    windowText,
    dewPointC,
    dewPointSpreadC: spread,
    heatIndexC,
    tempSlopePerHr: tempTrend.slope,
    humSlopePerHr: humTrend.slope,
    spreadSlopePerHr: spreadTrend.slope,
    trendSpanMinutes,
    pointsUsed: spreadPts.length,
    reasons,
    disclaimer,
  };
}

export function buildPredictiveReport(
  deviceId: string,
  rowsDesc: TelemetryRow[],
  latestAllRows: TelemetryRow[] = []
): PredictiveTelemetryReport {
  const nowMs = Date.now();
  const latestData = rowsDesc[0] ?? null;
  const latestEvent = latestAllRows[0] ?? latestData;
  const latestTimestamp = latestEvent?.created_at ?? latestData?.created_at ?? null;
  const ageSec = computeAgeSeconds(latestTimestamp, nowMs);
  const isOnline =
    ageSec !== null &&
    ageSec <= DEVICE_ONLINE_TIMEOUT_SEC &&
    latestEvent?.device_on !== false;

  const tempRow = rowsDesc.find((r) => isFiniteNumber(r.temperature));
  const humRow = rowsDesc.find((r) => isFiniteNumber(r.humidity));
  const windRow = rowsDesc.find((r) => isFiniteNumber(r.wind_speed));
  const anemRow = rowsDesc.find((r) => isFiniteNumber(r.anemometer_frequency));
  const dirRow = rowsDesc.find((r) => isFiniteNumber(r.wind_direction));
  const uvRow = rowsDesc.find(
    (r) =>
      isFiniteNumber(r.uv_index) ||
      isFiniteNumber(r.uv_voltage) ||
      isFiniteNumber(r.uv_raw)
  );
  const gpsRow = rowsDesc.find((r) => extractValidGps(r) !== null);
  const gpsPos = extractValidGps(gpsRow);

  const latestTemp = tempRow && isFiniteNumber(tempRow.temperature) ? tempRow.temperature : null;
  const latestHum = humRow && isFiniteNumber(humRow.humidity) ? humRow.humidity : null;
  const latestWind = windRow && isFiniteNumber(windRow.wind_speed) ? windRow.wind_speed : null;
  const latestAnemFreq =
    anemRow && isFiniteNumber(anemRow.anemometer_frequency)
      ? anemRow.anemometer_frequency
      : null;
  const latestDirDeg =
    dirRow && isFiniteNumber(dirRow.wind_direction) ? dirRow.wind_direction : null;
  const dirInfo = degreesToCompass16(latestDirDeg);

  const latestUvIndex =
    uvRow && isFiniteNumber(uvRow.uv_index) && uvRow.uv_calibrated !== false
      ? uvRow.uv_index
      : null;
  const latestUvVolt = uvRow && isFiniteNumber(uvRow.uv_voltage) ? uvRow.uv_voltage : null;
  const latestUvRaw = uvRow && isFiniteNumber(uvRow.uv_raw) ? uvRow.uv_raw : null;

  const rain = analyzeRainPotential(
    rowsDesc,
    latestTemp,
    latestHum,
    latestWind,
    latestUvIndex
  );
  const battery = analyzeBattery(rowsDesc, latestEvent);

  // Short-term damped 3-hour linear projection
  const tempProjection3h =
    latestTemp !== null && rain.tempSlopePerHr !== null
      ? Number(
          Math.max(
            -10,
            Math.min(55, latestTemp + Math.max(-4, Math.min(4, rain.tempSlopePerHr * 3 * 0.7)))
          ).toFixed(1)
        )
      : null;

  const humProjection3h =
    latestHum !== null && rain.humSlopePerHr !== null
      ? Number(
          Math.max(
            5,
            Math.min(100, latestHum + Math.max(-20, Math.min(20, rain.humSlopePerHr * 3 * 0.7)))
          ).toFixed(1)
        )
      : null;

  const forecast = buildMeteoraForecast(deviceId, rowsDesc);
  const todaySummary = forecast.days[0];
  const forecastSummary = forecast.sufficient
    ? `Model ${forecast.modelName} (${forecast.hourlyBuckets} bucket jam): Hari ini dominan ${todaySummary?.dominantCondition ?? "—"}, rentang suhu ${todaySummary?.tempMin?.toFixed(1) ?? "—"}–${todaySummary?.tempMax?.toFixed(1) ?? "—"} °C, rata-rata RH ${todaySummary?.humAvg?.toFixed(0) ?? "—"}%.`
    : forecast.statusMessage;

  const cls = classifyWeatherRuleBased(latestData);
  const uvCat = getUvCategory(latestUvIndex, true);
  const circMean = circularMeanDegrees(rowsDesc.slice(0, 120).map((r) => r.wind_direction));
  const circMeanInfo = degreesToCompass16(circMean);
  const meanTemp24h = safeMean(rowsDesc.slice(0, 300).map((r) => r.temperature));
  const meanHum24h = safeMean(rowsDesc.slice(0, 300).map((r) => r.humidity));

  const lines = [
    `Perangkat: ${deviceId} | Status: ${!latestTimestamp ? "Belum ada data" : isOnline ? "Online Live" : `Offline (terakhir ${formatRelativeAge(ageSec)})`}`,
    `Timestamp terakhir: ${latestTimestamp ? formatTimestamp(latestTimestamp) : "Belum ada"} | Jumlah record 48 jam: ${rowsDesc.length}`,
    `Suhu (SHT31): ${latestTemp !== null ? `${latestTemp.toFixed(1)} °C` : "tidak tersedia"}${meanTemp24h !== null ? ` (rata-rata periode ${meanTemp24h.toFixed(1)} °C)` : ""}`,
    `Kelembapan (SHT31): ${latestHum !== null ? `${latestHum.toFixed(1)} %RH` : "tidak tersedia"}${meanHum24h !== null ? ` (rata-rata periode ${meanHum24h.toFixed(1)} %RH)` : ""}`,
    `Angin (Anemometer): ${latestWind !== null ? `${latestWind.toFixed(2)} m/s` : "belum terkalibrasi m/s"}${latestAnemFreq !== null ? ` · frekuensi ${latestAnemFreq.toFixed(2)} Hz` : ""}`,
    `Arah Angin (Wind Vane): ${dirInfo ? `${dirInfo.normalizedDegrees.toFixed(0)}° ${dirInfo.code} (${dirInfo.labelId})` : "tidak tersedia"}${circMeanInfo ? ` · rata-rata melingkar ${circMeanInfo.normalizedDegrees.toFixed(0)}° ${circMeanInfo.code}` : ""}`,
    `UV (GUVA-S12SD): ${uvCat ? `${uvCat.index.toFixed(1)} (${uvCat.category})` : latestUvVolt !== null ? `${latestUvVolt.toFixed(3)} V (raw ${latestUvRaw ?? "—"})` : "tidak tersedia"}`,
    `GPS: ${gpsPos ? `${gpsPos.latitude.toFixed(6)}, ${gpsPos.longitude.toFixed(6)} (${gpsPos.satellites ?? "?"} satelit)` : "belum fix"}`,
    `Baterai: ${battery.statusLabel}${battery.estimatedHoursLeft !== null ? ` · estimasi sisa daya ±${battery.estimatedHoursLeft} jam (laju ${battery.slopeVPerHr?.toFixed(2)} V/jam)` : ""}`,
    `Klasifikasi saat ini: ${cls ? `${cls.label} (${cls.detail})` : "Belum cukup parameter"}`,
    `--- ANALISIS PREDIKTIF METEORA ---`,
    `Potensi & Waktu Hujan: ${rain.label} — ${rain.windowText}`,
    `Parameter Termodinamika: ${rain.dewPointC !== null ? `Titik embun Td=${rain.dewPointC.toFixed(1)} °C, selisih T−Td=${rain.dewPointSpreadC?.toFixed(1)} °C` : "Td belum tersedia"}${rain.heatIndexC !== null ? `, Indeks Panas=${rain.heatIndexC.toFixed(1)} °C` : ""}`,
    `Laju Tren (${rain.trendSpanMinutes} menit, ${rain.pointsUsed} titik): dT/dt=${rain.tempSlopePerHr !== null ? `${rain.tempSlopePerHr.toFixed(2)} °C/jam` : "belum cukup"}, dRH/dt=${rain.humSlopePerHr !== null ? `${rain.humSlopePerHr.toFixed(1)} %/jam` : "belum cukup"}`,
    `Proyeksi 3 Jam ke Depan: Suhu ~${tempProjection3h !== null ? `${tempProjection3h} °C` : "belum cukup tren"}, Kelembapan ~${humProjection3h !== null ? `${humProjection3h} %RH` : "belum cukup tren"}`,
    `Prakiraan METEORA: ${forecastSummary}`,
  ];

  return {
    deviceId,
    hasData: rowsDesc.length > 0 || Boolean(latestEvent),
    isOnline,
    latestTimestamp,
    ageSec,
    recordsCount: rowsDesc.length,
    latest: {
      temperature: latestTemp,
      humidity: latestHum,
      windSpeed: latestWind,
      anemFreq: latestAnemFreq,
      windDirectionDeg: latestDirDeg,
      windDirectionCode: dirInfo?.code ?? null,
      windDirectionLabel: dirInfo?.labelId ?? null,
      uvIndex: latestUvIndex,
      uvVoltage: latestUvVolt,
      uvRaw: latestUvRaw,
      gpsLat: gpsPos?.latitude ?? null,
      gpsLng: gpsPos?.longitude ?? null,
      satellites: gpsPos?.satellites ?? null,
    },
    rain,
    battery,
    tempProjection3h,
    humProjection3h,
    forecastSummary,
    promptContext: lines.join("\n"),
  };
}

/**
 * Generates an honest, data-grounded predictive reply directly from Supabase metrics
 * (used by both the local METEORA Predictor model and AI Data Assistant).
 */
export function buildDeterministicPredictiveReply(
  question: string,
  report: PredictiveTelemetryReport
): string {
  if (!report.hasData) {
    return (
      `Belum ada data sensor yang tersedia untuk perangkat ${report.deviceId} di Supabase. ` +
      `Saya membutuhkan minimal pembacaan suhu dan kelembapan aktual untuk membuat prediksi cuaca.`
    );
  }

  const q = question.toLowerCase();
  const stale = !report.isOnline && report.latestTimestamp
    ? `\nCatatan status: Perangkat sedang Offline (data terakhir ${formatTimestamp(report.latestTimestamp)}, ${formatRelativeAge(report.ageSec)}).`
    : report.latestTimestamp
    ? `\nSumber waktu: Data aktual ${formatTimestamp(report.latestTimestamp)} (${report.recordsCount} rekaman 48 jam).`
    : "";

  if (/(baterai|battery|daya|habis|tahan berapa|volt|charging|cas)/.test(q)) {
    if (!report.battery.available) {
      return `Data tegangan baterai belum tersedia pada telemetry ${report.deviceId} sehingga ketahanan daya belum dapat diprediksi.${stale}`;
    }
    if (report.battery.mode === "usb-5v") {
      return `Perangkat sedang terdeteksi menggunakan daya USB / 5 V (${report.battery.voltage?.toFixed(2)} V), bukan baterai 2S Li-Ion, sehingga tidak terjadi pengurasan baterai.${stale}`;
    }
    const est =
      report.battery.estimatedHoursLeft !== null
        ? `Berdasarkan laju penurunan ${report.battery.slopeVPerHr?.toFixed(2)} V/jam, sisa waktu operasi menuju batas aman 6,40 V diperkirakan sekitar ±${report.battery.estimatedHoursLeft} jam.`
        : `Laju pengosongan baterai belum menunjukkan penurunan yang cukup panjang (butuh minimal 15 menit data pemakaian aktif) untuk memprediksi sisa jam secara akurat.`;
    return `Status baterai saat ini: ${report.battery.statusLabel}. ${est}${stale}`;
  }

  if (/(hujan|gerimis|mendung|rain|kapan.*turun|berapa jam lagi)/.test(q)) {
    if (!report.rain.available) {
      return `${report.rain.windowText} (${report.rain.reasons.join(" ")})${stale}`;
    }
    const reasonsText = report.rain.reasons.map((r) => `• ${r}`).join("\n");
    return (
      `Estimasi Potensi Hujan (${report.rain.label}):\n` +
      `${report.rain.windowText}\n\n` +
      `Dasar perhitungan data aktual (${report.latest.temperature?.toFixed(1)} °C, ${report.latest.humidity?.toFixed(1)} %RH):\n` +
      `${reasonsText}\n\n` +
      `${report.rain.disclaimer}${stale}`
    );
  }

  // General multi-parameter prediction reply (3h projection, comfort, UV, wind, rain)
  const parts: string[] = [
    `Prediksi Kondisi Cuaca METEORA (${report.deviceId}):`,
    `• Potensi Hujan: ${report.rain.label} — ${report.rain.windowText}`,
  ];

  if (report.latest.temperature !== null && report.latest.humidity !== null) {
    parts.push(
      `• Kondisi Termodinamika: Suhu ${report.latest.temperature.toFixed(1)} °C, RH ${report.latest.humidity.toFixed(1)} %RH` +
        `${report.rain.dewPointC !== null ? `, Titik Embun ${report.rain.dewPointC.toFixed(1)} °C` : ""}` +
        `${report.rain.heatIndexC !== null ? `, Terasa seperti ${report.rain.heatIndexC.toFixed(1)} °C` : ""}.`
    );
  }

  if (report.tempProjection3h !== null || report.humProjection3h !== null) {
    parts.push(
      `• Proyeksi ~3 Jam ke Depan (berdasar laju tren ${report.rain.trendSpanMinutes} menit): ` +
        `Suhu ~${report.tempProjection3h ?? "—"} °C, Kelembapan ~${report.humProjection3h ?? "—"} %RH.`
    );
  } else {
    parts.push(
      `• Proyeksi 3 Jam ke Depan: Belum cukup durasi tren per jam (rentang data terbaru ${report.rain.trendSpanMinutes} menit; butuh ≥ 5 menit pembacaan berkelanjutan).`
    );
  }

  if (report.latest.windSpeed !== null || report.latest.windDirectionCode) {
    parts.push(
      `• Angin: ${report.latest.windSpeed !== null ? `${report.latest.windSpeed.toFixed(2)} m/s` : `${report.latest.anemFreq?.toFixed(2) ?? "—"} Hz (raw)`}` +
        `${report.latest.windDirectionCode ? ` dari arah ${report.latest.windDirectionDeg?.toFixed(0)}° ${report.latest.windDirectionCode} (${report.latest.windDirectionLabel})` : ""}.`
    );
  }

  if (report.battery.available) {
    parts.push(
      `• Baterai: ${report.battery.statusLabel}` +
        `${report.battery.estimatedHoursLeft !== null ? ` (estimasi sisa ±${report.battery.estimatedHoursLeft} jam)` : ""}.`
    );
  }

  parts.push(`• Ringkasan Model 3 Hari: ${report.forecastSummary}`);
  parts.push(`\n${report.rain.disclaimer}${stale}`);
  return parts.join("\n");
}
