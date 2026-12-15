import type { GpsPosition, TelemetryRow } from "@/lib/telemetry/types";
import {
  circularMeanDegrees,
  degreesToCompass16,
  extractValidGps,
  isFiniteNumber,
  safeMean,
} from "@/lib/telemetry/utils";

export type WeatherIconKind =
  | "sunny"
  | "partly-cloudy"
  | "cloudy"
  | "windy"
  | "hot"
  | "dry"
  | "unknown";

export interface ForecastHourSlot {
  isoTime: string;
  wibDate: string; // YYYY-MM-DD
  wibHourLabel: string; // "14:00 WIB"
  hourOfDay: number;
  dayOffset: 0 | 1 | 2;
  temperature: number | null;
  tempLower: number | null;
  tempUpper: number | null;
  humidity: number | null;
  humLower: number | null;
  humUpper: number | null;
  windSpeed: number | null;
  windDirectionDeg: number | null;
  windDirectionCode: string | null;
  uvIndex: number | null;
  conditionLabel: string;
  icon: WeatherIconKind;
  basisNote: string;
}

export interface ForecastDaySummary {
  dayOffset: 0 | 1 | 2;
  dayLabel: "Hari Ini" | "Besok" | "Lusa";
  wibDate: string;
  displayDate: string;
  tempMin: number | null;
  tempMax: number | null;
  humAvg: number | null;
  windAvg: number | null;
  dominantCondition: string;
  icon: WeatherIconKind;
  slots: ForecastHourSlot[];
}

export interface MeteoraForecastReport {
  deviceId: string;
  generatedAt: string;
  sufficient: boolean;
  dataQuality: "good" | "limited" | "insufficient";
  statusMessage: string;
  modelName: string;
  trainingStart: string | null;
  trainingEnd: string | null;
  totalRecords: number;
  hourlyBuckets: number;
  requiredHourlyBuckets: number;
  missingParameters: string[];
  residualStdTemp: number | null;
  residualStdHum: number | null;
  gps: GpsPosition | null;
  days: ForecastDaySummary[];
}

interface HourlyBucket {
  key: string; // YYYY-MM-DDTHH (WIB)
  hourOfDay: number;
  epochMs: number;
  temperature: number | null;
  humidity: number | null;
  windSpeed: number | null;
  windDirection: number | null;
  uvIndex: number | null;
}

const MIN_REQUIRED_HOURLY_BUCKETS = 6;
const WIB_OFFSET_MS = 7 * 3600 * 1000;

function toWibParts(ms: number) {
  const d = new Date(ms + WIB_OFFSET_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  const hr = d.getUTCHours();
  return {
    dateKey: `${y}-${m}-${day}`,
    hour: hr,
    hourKey: `${y}-${m}-${day}T${String(hr).padStart(2, "0")}`,
    displayDate: new Date(Date.UTC(y, d.getUTCMonth(), d.getUTCDate())).toLocaleDateString(
      "id-ID",
      { weekday: "short", day: "2-digit", month: "short" }
    ),
  };
}

function rejectOutliers(values: number[]): number[] {
  if (values.length < 4) return values;
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = sorted[Math.floor(sorted.length * 0.25)];
  const q3 = sorted[Math.floor(sorted.length * 0.75)];
  const iqr = q3 - q1;
  if (iqr < 1e-6) return values;
  const low = q1 - 1.5 * iqr;
  const high = q3 + 1.5 * iqr;
  return values.filter((v) => v >= low && v <= high);
}

function expSmooth(values: number[], alpha = 0.35): { level: number; stdDev: number } {
  if (values.length === 0) return { level: 0, stdDev: 0 };
  let level = values[0];
  const residuals: number[] = [];
  for (let i = 1; i < values.length; i += 1) {
    residuals.push(values[i] - level);
    level = alpha * values[i] + (1 - alpha) * level;
  }
  const variance =
    residuals.length > 1
      ? residuals.reduce((acc, r) => acc + r * r, 0) / residuals.length
      : 0;
  return { level, stdDev: Math.sqrt(variance) };
}

function classifyForecastSlot(params: {
  temp: number | null;
  hum: number | null;
  wind: number | null;
  uv: number | null;
  hourOfDay: number;
}): { label: string; icon: WeatherIconKind; basis: string } {
  const { temp, hum, wind, uv, hourOfDay } = params;
  if (temp === null || hum === null) {
    return {
      label: "Belum dapat diprediksi",
      icon: "unknown",
      basis: "Parameter suhu/kelembapan tidak mencukupi.",
    };
  }
  const isDay = hourOfDay >= 6 && hourOfDay <= 17;

  if (wind !== null && wind >= 7.5) {
    return {
      label: "Berangin",
      icon: "windy",
      basis: `Estimasi kecepatan angin ≥ 7,5 m/s (${wind.toFixed(1)} m/s).`,
    };
  }
  if (temp >= 33.0 && hum < 62) {
    return {
      label: "Potensi panas",
      icon: "hot",
      basis: `Estimasi suhu tinggi (${temp.toFixed(1)} °C) dengan kelembapan ${hum.toFixed(0)}%.`,
    };
  }
  if (hum < 50) {
    return {
      label: "Potensi kondisi kering",
      icon: "dry",
      basis: `Estimasi kelembapan relatif rendah (${hum.toFixed(0)}%).`,
    };
  }
  if (hum >= 86) {
    return {
      label: "Berawan",
      icon: "cloudy",
      basis: `Estimasi kelembapan tinggi (${hum.toFixed(0)}%). Sensor curah hujan tidak tersedia sehingga hujan tidak diklaim.`,
    };
  }
  if (isDay && ((uv !== null && uv >= 6) || (hum < 72 && temp >= 28))) {
    return {
      label: "Cerah",
      icon: "sunny",
      basis: `Estimasi siang hari dengan suhu ${temp.toFixed(1)} °C dan kelembapan ${hum.toFixed(0)}%.`,
    };
  }
  return {
    label: "Berawan sebagian",
    icon: "partly-cloudy",
    basis: `Estimasi kombinasi suhu ${temp.toFixed(1)} °C dan kelembapan ${hum.toFixed(0)}%.`,
  };
}

export function buildMeteoraForecast(
  deviceId: string,
  rawRowsDesc: ReadonlyArray<TelemetryRow>,
  nowMs = Date.now()
): MeteoraForecastReport {
  const generatedAt = new Date(nowMs).toISOString();
  const rowsAsc = [...rawRowsDesc]
    .filter((r) => r.event_type === "data")
    .reverse();

  // Extract latest valid GPS from real telemetry only
  let gps: GpsPosition | null = null;
  for (let i = rawRowsDesc.length - 1; i >= 0; i -= 1) {
    const candidate = extractValidGps(rawRowsDesc[i]);
    if (candidate) gps = candidate;
  }
  for (const r of rawRowsDesc) {
    const candidate = extractValidGps(r);
    if (candidate) {
      gps = candidate;
      break;
    }
  }

  // Group into hourly WIB buckets with physical validation & outlier cleaning
  const bucketMap = new Map<
    string,
    {
      hourOfDay: number;
      epochMs: number;
      temps: number[];
      hums: number[];
      winds: number[];
      dirs: number[];
      uvs: number[];
    }
  >();

  for (const r of rowsAsc) {
    const ms = new Date(r.created_at).getTime();
    if (!Number.isFinite(ms)) continue;
    const wib = toWibParts(ms);
    let b = bucketMap.get(wib.hourKey);
    if (!b) {
      b = {
        hourOfDay: wib.hour,
        epochMs: ms,
        temps: [],
        hums: [],
        winds: [],
        dirs: [],
        uvs: [],
      };
      bucketMap.set(wib.hourKey, b);
    }
    if (isFiniteNumber(r.temperature) && r.temperature >= -10 && r.temperature <= 55) {
      b.temps.push(r.temperature);
    }
    if (isFiniteNumber(r.humidity) && r.humidity >= 5 && r.humidity <= 100) {
      b.hums.push(r.humidity);
    }
    if (isFiniteNumber(r.wind_speed) && r.wind_speed >= 0 && r.wind_speed <= 60) {
      b.winds.push(r.wind_speed);
    }
    if (isFiniteNumber(r.wind_direction)) {
      b.dirs.push(r.wind_direction);
    }
    if (isFiniteNumber(r.uv_index) && r.uv_calibrated === true && r.uv_index >= 0 && r.uv_index <= 20) {
      b.uvs.push(r.uv_index);
    }
  }

  const buckets: HourlyBucket[] = Array.from(bucketMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, b]) => ({
      key,
      hourOfDay: b.hourOfDay,
      epochMs: b.epochMs,
      temperature: safeMean(rejectOutliers(b.temps)),
      humidity: safeMean(rejectOutliers(b.hums)),
      windSpeed: safeMean(rejectOutliers(b.winds)),
      windDirection: circularMeanDegrees(b.dirs),
      uvIndex: safeMean(rejectOutliers(b.uvs)),
    }));

  const tempBuckets = buckets.filter((b) => b.temperature !== null);
  const humBuckets = buckets.filter((b) => b.humidity !== null);
  const windBuckets = buckets.filter((b) => b.windSpeed !== null);
  const uvBuckets = buckets.filter((b) => b.uvIndex !== null);

  const missingParameters: string[] = [];
  if (tempBuckets.length < MIN_REQUIRED_HOURLY_BUCKETS) {
    missingParameters.push(`Suhu SHT31 (${tempBuckets.length}/${MIN_REQUIRED_HOURLY_BUCKETS} jam)`);
  }
  if (humBuckets.length < MIN_REQUIRED_HOURLY_BUCKETS) {
    missingParameters.push(`Kelembapan SHT31 (${humBuckets.length}/${MIN_REQUIRED_HOURLY_BUCKETS} jam)`);
  }
  if (windBuckets.length === 0) {
    missingParameters.push("Kecepatan angin terkalibrasi (m/s)");
  }
  if (uvBuckets.length === 0) {
    missingParameters.push("UV Index terkalibrasi");
  }
  missingParameters.push("Sensor curah hujan (tidak tersedia di hardware METEORA)");

  const trainingStart = rowsAsc.length > 0 ? rowsAsc[0].created_at : null;
  const trainingEnd = rowsAsc.length > 0 ? rowsAsc[rowsAsc.length - 1].created_at : null;
  const coreHours = Math.min(tempBuckets.length, humBuckets.length);

  if (coreHours < MIN_REQUIRED_HOURLY_BUCKETS) {
    return {
      deviceId,
      generatedAt,
      sufficient: false,
      dataQuality: "insufficient",
      statusMessage: "Belum tersedia — data historis belum mencukupi",
      modelName: "Exponential Smoothing + Diurnal Hourly Baseline (α=0.35)",
      trainingStart,
      trainingEnd,
      totalRecords: rowsAsc.length,
      hourlyBuckets: coreHours,
      requiredHourlyBuckets: MIN_REQUIRED_HOURLY_BUCKETS,
      missingParameters,
      residualStdTemp: null,
      residualStdHum: null,
      gps,
      days: [],
    };
  }

  // Fit lightweight exponential smoothing + diurnal hourly profile
  const tempSeries = tempBuckets.map((b) => b.temperature as number);
  const humSeries = humBuckets.map((b) => b.humidity as number);
  const windSeries = windBuckets.map((b) => b.windSpeed as number);
  const uvSeries = uvBuckets.map((b) => b.uvIndex as number);

  const tempFit = expSmooth(tempSeries, 0.35);
  const humFit = expSmooth(humSeries, 0.35);
  const windFit = windSeries.length > 0 ? expSmooth(windSeries, 0.35) : null;
  const uvFit = uvSeries.length > 0 ? expSmooth(uvSeries, 0.35) : null;
  const meanDir = circularMeanDegrees(buckets.map((b) => b.windDirection));

  const tempOverallMean = safeMean(tempSeries) ?? tempFit.level;
  const humOverallMean = safeMean(humSeries) ?? humFit.level;

  // Hourly diurnal offset from real historical data (if hour observed)
  const diurnalTemp = new Map<number, number>();
  const diurnalHum = new Map<number, number>();
  const diurnalUv = new Map<number, number>();
  for (let h = 0; h < 24; h += 1) {
    const hTemps = tempBuckets.filter((b) => b.hourOfDay === h).map((b) => b.temperature as number);
    const hHums = humBuckets.filter((b) => b.hourOfDay === h).map((b) => b.humidity as number);
    const hUvs = uvBuckets.filter((b) => b.hourOfDay === h).map((b) => b.uvIndex as number);
    if (hTemps.length > 0) diurnalTemp.set(h, (safeMean(hTemps) ?? tempOverallMean) - tempOverallMean);
    if (hHums.length > 0) diurnalHum.set(h, (safeMean(hHums) ?? humOverallMean) - humOverallMean);
    if (hUvs.length > 0) diurnalUv.set(h, safeMean(hUvs) ?? 0);
  }

  // Generate 3-hour step slots for Today (remaining hours), Tomorrow (00..21), Day+2 (00..21)
  const nowWib = toWibParts(nowMs);
  const startTodayUtcMs =
    Date.UTC(
      Number(nowWib.dateKey.slice(0, 4)),
      Number(nowWib.dateKey.slice(5, 7)) - 1,
      Number(nowWib.dateKey.slice(8, 10)),
      0,
      0,
      0
    ) - WIB_OFFSET_MS;

  const dayLabels: Array<"Hari Ini" | "Besok" | "Lusa"> = ["Hari Ini", "Besok", "Lusa"];
  const days: ForecastDaySummary[] = [];

  for (let dIdx = 0; dIdx < 3; dIdx += 1) {
    const dayOffset = dIdx as 0 | 1 | 2;
    const dayStartMs = startTodayUtcMs + dIdx * 86_400_000;
    const wibDay = toWibParts(dayStartMs + 3600_000);
    const slots: ForecastHourSlot[] = [];

    const startHour = dIdx === 0 ? Math.max(0, Math.floor(nowWib.hour / 3) * 3) : 0;

    for (let h = startHour; h < 24; h += 3) {
      const slotMs = dayStartMs + h * 3600_000;
      const horizonHours = Math.max(1, (slotMs - nowMs) / 3600_000);
      const spreadFactor = Math.sqrt(1 + horizonHours / 24);

      const tOff = diurnalTemp.get(h) ?? 0;
      const hOff = diurnalHum.get(h) ?? 0;

      const predTemp = Number((tempFit.level + tOff * 0.7).toFixed(1));
      const predHum = Number(Math.max(5, Math.min(100, humFit.level + hOff * 0.7)).toFixed(1));
      const tempMargin = Number((Math.max(0.5, tempFit.stdDev * 1.28) * spreadFactor).toFixed(1));
      const humMargin = Number((Math.max(2.0, humFit.stdDev * 1.28) * spreadFactor).toFixed(1));

      const predWind = windFit ? Number(Math.max(0, windFit.level).toFixed(2)) : null;
      const predUv =
        h >= 6 && h <= 17
          ? diurnalUv.has(h)
            ? Number((diurnalUv.get(h) as number).toFixed(1))
            : uvFit
            ? Number(Math.max(0, uvFit.level).toFixed(1))
            : null
          : uvFit
          ? 0
          : null;

      const dirInfo = degreesToCompass16(meanDir);
      const cls = classifyForecastSlot({
        temp: predTemp,
        hum: predHum,
        wind: predWind,
        uv: predUv,
        hourOfDay: h,
      });

      slots.push({
        isoTime: new Date(slotMs).toISOString(),
        wibDate: wibDay.dateKey,
        wibHourLabel: `${String(h).padStart(2, "0")}:00 WIB`,
        hourOfDay: h,
        dayOffset,
        temperature: predTemp,
        tempLower: Number((predTemp - tempMargin).toFixed(1)),
        tempUpper: Number((predTemp + tempMargin).toFixed(1)),
        humidity: predHum,
        humLower: Number(Math.max(0, predHum - humMargin).toFixed(1)),
        humUpper: Number(Math.min(100, predHum + humMargin).toFixed(1)),
        windSpeed: predWind,
        windDirectionDeg: meanDir !== null ? Number(meanDir.toFixed(0)) : null,
        windDirectionCode: dirInfo ? dirInfo.code : null,
        uvIndex: predUv,
        conditionLabel: cls.label,
        icon: cls.icon,
        basisNote: cls.basis,
      });
    }

    const temps = slots.map((s) => s.temperature).filter((v): v is number => v !== null);
    const hums = slots.map((s) => s.humidity).filter((v): v is number => v !== null);
    const winds = slots.map((s) => s.windSpeed).filter((v): v is number => v !== null);
    const midSlot = slots[Math.floor(slots.length / 2)] ?? slots[0];

    days.push({
      dayOffset,
      dayLabel: dayLabels[dayOffset],
      wibDate: wibDay.dateKey,
      displayDate: wibDay.displayDate,
      tempMin: temps.length ? Math.min(...temps) : null,
      tempMax: temps.length ? Math.max(...temps) : null,
      humAvg: safeMean(hums) !== null ? Number((safeMean(hums) as number).toFixed(0)) : null,
      windAvg: safeMean(winds) !== null ? Number((safeMean(winds) as number).toFixed(1)) : null,
      dominantCondition: midSlot?.conditionLabel ?? "Belum dapat diprediksi",
      icon: midSlot?.icon ?? "unknown",
      slots,
    });
  }

  return {
    deviceId,
    generatedAt,
    sufficient: true,
    dataQuality: coreHours >= 24 ? "good" : "limited",
    statusMessage:
      coreHours >= 24
        ? "Data historis memadai untuk estimasi tren lokal."
        : "Data historis terbatas (< 24 jam); ketidakpastian estimasi lebih lebar.",
    modelName: "Exponential Smoothing + Diurnal Hourly Baseline (α=0.35)",
    trainingStart,
    trainingEnd,
    totalRecords: rowsAsc.length,
    hourlyBuckets: coreHours,
    requiredHourlyBuckets: MIN_REQUIRED_HOURLY_BUCKETS,
    missingParameters,
    residualStdTemp: Number(tempFit.stdDev.toFixed(2)),
    residualStdHum: Number(humFit.stdDev.toFixed(2)),
    gps,
    days,
  };
}
