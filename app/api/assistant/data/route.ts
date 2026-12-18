import { NextRequest, NextResponse } from "next/server";
import {
  queryTelemetryRows,
  sanitizeDeviceId,
  verifyUserSession,
} from "@/lib/supabase/server-rest";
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
import {
  buildDeterministicPredictiveReply,
  buildPredictiveReport,
} from "@/lib/telemetry/predictive-model";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type IntentId =
  | "rain_prediction"
  | "battery_prediction"
  | "compare_yesterday"
  | "trend_24h"
  | "average_today"
  | "missing_sensors"
  | "last_update"
  | "gps"
  | "anemometer_frequency"
  | "wind_direction"
  | "wind_speed"
  | "humidity"
  | "temperature"
  | "uv"
  | "weather_change"
  | "summary";

function detectIntent(rawQuestion: string): IntentId {
  const q = rawQuestion.toLowerCase();

  if (/(hujan|gerimis|kapan.*turun|berapa jam lagi|prediksi|prakiraan|ramalan|proyeksi|jam ke depan)/.test(q)) {
    return "rain_prediction";
  }
  if (/(baterai|battery|daya|volt|tahan berapa|habis)/.test(q)) {
    return "battery_prediction";
  }
  if (/(kemarin|bandingkan|perbandingan|yesterday|compare)/.test(q)) {
    return "compare_yesterday";
  }
  if (/(sensor apa|tidak tersedia|mati|hilang|missing|offline sensor|rusak)/.test(q)) {
    return "missing_sensors";
  }
  if (/(kapan terakhir|terakhir mengirim|heartbeat|status alat|status perangkat|online|offline)/.test(q)) {
    return "last_update";
  }
  if (/(gps|koordinat|lokasi|satelit|latitude|longitude|fix)/.test(q)) {
    return "gps";
  }
  if (/(frekuensi|anemometer|pulsa|hz)/.test(q)) {
    return "anemometer_frequency";
  }
  if (/(arah angin|kompas|wind vane|mata angin)/.test(q)) {
    return "wind_direction";
  }
  if (/(kecepatan angin|angin|wind speed)/.test(q)) {
    return "wind_speed";
  }
  if (/(24 jam|meningkat|menurun|naik atau turun|tren|perubahan suhu)/.test(q)) {
    return "trend_24h";
  }
  if (/(rata-rata|rata rata|average|mean)/.test(q)) {
    return "average_today";
  }
  if (/(perubahan kondisi cuaca|indikasi cuaca|kondisi cuaca|klasifikasi|cuaca sekarang)/.test(q)) {
    return "weather_change";
  }
  if (/(kelembapan|kelembaban|humidity|rh)/.test(q)) {
    return "humidity";
  }
  if (/(suhu|temperatur|temperature|panas|dingin)/.test(q)) {
    return "temperature";
  }
  if (/(uv|ultraviolet|radiasi)/.test(q)) {
    return "uv";
  }
  return "summary";
}

function getStartOfDayWibIso(daysOffset = 0): string {
  // WIB = UTC+7
  const nowWibMs = Date.now() + 7 * 3600 * 1000 + daysOffset * 86400 * 1000;
  const d = new Date(nowWibMs);
  const startWib = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0) - 7 * 3600 * 1000;
  return new Date(startWib).toISOString();
}

function computeLinearSlope(points: Array<{ tMs: number; v: number }>): number | null {
  if (points.length < 3) return null;
  const t0 = points[0].tMs;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  const n = points.length;
  for (const p of points) {
    const x = (p.tMs - t0) / 3600000; // hours
    sumX += x;
    sumY += p.v;
    sumXY += x * p.v;
    sumXX += x * x;
  }
  const denom = n * sumXX - sumX * sumX;
  if (Math.abs(denom) < 1e-9) return null;
  return (n * sumXY - sumX * sumY) / denom; // unit per hour
}

export async function POST(req: NextRequest) {
  const session = await verifyUserSession(req);
  if (!session.ok) {
    return NextResponse.json({ error: session.error }, { status: session.status });
  }

  let body: { question?: unknown; device_id?: unknown };
  try {
    body = (await req.json()) as { question?: unknown; device_id?: unknown };
  } catch {
    return NextResponse.json(
      { error: "Body JSON tidak valid." },
      { status: 400 }
    );
  }

  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (!question) {
    return NextResponse.json(
      { error: "Masukkan pertanyaan tentang data sensor METEORA." },
      { status: 400 }
    );
  }

  const deviceId = sanitizeDeviceId(
    typeof body.device_id === "string" ? body.device_id : undefined
  );
  const intent = detectIntent(question);
  const nowMs = Date.now();
  const from48hIso = new Date(nowMs - 48 * 3600 * 1000).toISOString();

  const [dataQuery, latestAllQuery] = await Promise.all([
    queryTelemetryRows({
      accessToken: session.accessToken,
      deviceId,
      eventType: "data",
      fromIso: from48hIso,
      limit: 1200,
    }),
    queryTelemetryRows({
      accessToken: session.accessToken,
      deviceId,
      eventType: "all",
      limit: 5,
    }),
  ]);

  if (dataQuery.error) {
    return NextResponse.json({ error: dataQuery.error }, { status: 502 });
  }

  const rowsDesc = dataQuery.rows; // newest first
  const rowsAsc = [...rowsDesc].reverse(); // oldest first
  const latestData: TelemetryRow | null = rowsDesc[0] ?? null;
  const latestEvent: TelemetryRow | null = latestAllQuery.rows[0] ?? latestData;

  const latestTimestamp = latestEvent?.created_at ?? latestData?.created_at ?? null;
  const ageSec = computeAgeSeconds(latestTimestamp, nowMs);
  const isLive = ageSec !== null && ageSec <= DEVICE_ONLINE_TIMEOUT_SEC && latestEvent?.device_on !== false;

  const staleNotice =
    !latestTimestamp
      ? ""
      : !isLive
      ? `\nCatatan kesegaran data: Data terakhir tercatat pada ${formatTimestamp(latestTimestamp)} (${formatRelativeAge(ageSec)}). Belum ada pembaruan terbaru (perangkat saat ini Offline).`
      : `\nStatus kesegaran: Live (${formatRelativeAge(ageSec)}, ${formatTimestamp(latestTimestamp)}).`;

  const startTodayIso = getStartOfDayWibIso(0);
  const startYesterdayIso = getStartOfDayWibIso(-1);
  const from24hMs = nowMs - 24 * 3600 * 1000;

  const todayRows = rowsAsc.filter((r) => r.created_at >= startTodayIso);
  const yesterdayRows = rowsAsc.filter(
    (r) => r.created_at >= startYesterdayIso && r.created_at < startTodayIso
  );
  const last24hRows = rowsAsc.filter(
    (r) => new Date(r.created_at).getTime() >= from24hMs
  );

  let answer = "";
  let analysisPeriod = "48 jam terakhir";
  let recordsUsed = rowsDesc.length;
  let parameters: string[] = [];
  let availability: "live" | "stale" | "partial" | "empty" =
    rowsDesc.length === 0 ? "empty" : isLive ? "live" : "stale";

  if (rowsDesc.length === 0 && !latestEvent) {
    return NextResponse.json({
      answer:
        "Belum ada data telemetry yang tersedia untuk periode tersebut dari perangkat " +
        deviceId +
        ". Pastikan ESP32 sudah menyala dan mengirim data ke /api/device/telemetry.",
      intent,
      trace: {
        device_id: deviceId,
        source: "Supabase (public.meteora_telemetry)",
        latest_timestamp: null,
        analysis_period: "48 jam terakhir",
        records_used: 0,
        parameters: [],
        data_availability: "empty",
      },
    });
  }

  switch (intent) {
    case "rain_prediction": {
      const report = buildPredictiveReport(deviceId, rowsDesc, latestAllQuery.rows);
      parameters = ["temperature", "humidity", "wind_speed", "wind_direction", "uv_index", "created_at"];
      analysisPeriod = "48 jam terakhir + tren termodinamika";
      recordsUsed = rowsDesc.length;
      if (!report.rain.available) {
        availability = "partial";
      }
      answer = buildDeterministicPredictiveReply(question, report);
      break;
    }

    case "battery_prediction": {
      const report = buildPredictiveReport(deviceId, rowsDesc, latestAllQuery.rows);
      parameters = ["battery_voltage", "created_at"];
      analysisPeriod = "6 jam terakhir + status terbaru";
      recordsUsed = rowsDesc.filter((r) => isFiniteNumber(r.battery_voltage)).length || (latestEvent ? 1 : 0);
      if (!report.battery.available) {
        availability = "partial";
      }
      answer = buildDeterministicPredictiveReply(question, report);
      break;
    }

    case "temperature": {
      parameters = ["temperature"];
      analysisPeriod = "Pembacaan terbaru";
      recordsUsed = latestData ? 1 : 0;
      const latestTempRow = rowsDesc.find((r) => isFiniteNumber(r.temperature));
      if (!latestTempRow || !isFiniteNumber(latestTempRow.temperature)) {
        availability = "partial";
        answer = "Data suhu belum tersedia dari perangkat METEORA.";
      } else {
        answer = `Suhu udara terakhir yang terbaca sensor SHT31 adalah ${latestTempRow.temperature.toFixed(1)} °C pada ${formatTimestamp(latestTempRow.created_at)}.${staleNotice}`;
      }
      break;
    }

    case "humidity": {
      parameters = ["humidity"];
      analysisPeriod = "Hari ini (WIB)";
      const hums = todayRows
        .map((r) => r.humidity)
        .filter((v): v is number => isFiniteNumber(v));
      recordsUsed = hums.length;
      const latestHumRow = rowsDesc.find((r) => isFiniteNumber(r.humidity));
      if (!latestHumRow || !isFiniteNumber(latestHumRow.humidity)) {
        availability = "partial";
        answer = "Data kelembapan belum tersedia dari perangkat METEORA.";
      } else if (hums.length > 0) {
        const avg = safeMean(hums)!;
        const min = Math.min(...hums);
        const max = Math.max(...hums);
        answer =
          `Kelembapan relatif hari ini (berdasarkan ${hums.length} rekaman SHT31): rata-rata ${avg.toFixed(1)} %RH (min ${min.toFixed(1)} %, maks ${max.toFixed(1)} %). ` +
          `Pembacaan terakhir: ${latestHumRow.humidity.toFixed(1)} %RH pada ${formatTimestamp(latestHumRow.created_at)}.${staleNotice}`;
      } else {
        answer = `Belum ada data kelembapan hari ini. Pembacaan terakhir tercatat ${latestHumRow.humidity.toFixed(1)} %RH pada ${formatTimestamp(latestHumRow.created_at)}.${staleNotice}`;
      }
      break;
    }

    case "anemometer_frequency": {
      parameters = ["anemometer_frequency", "anemometer_pulses", "wind_speed"];
      analysisPeriod = "Pembacaan terbaru";
      const row = rowsDesc.find(
        (r) =>
          isFiniteNumber(r.anemometer_frequency) ||
          isFiniteNumber(r.anemometer_pulses)
      );
      recordsUsed = row ? 1 : 0;
      if (!row) {
        availability = "partial";
        answer = "Data frekuensi dan pulsa Cup Anemometer belum tersedia dari perangkat METEORA.";
      } else {
        const freqText = isFiniteNumber(row.anemometer_frequency)
          ? `${row.anemometer_frequency.toFixed(2)} Hz`
          : "tidak tersedia";
        const pulseText = isFiniteNumber(row.anemometer_pulses)
          ? `${row.anemometer_pulses} pulsa`
          : "tidak tersedia";
        const speedText = isFiniteNumber(row.wind_speed)
          ? `${row.wind_speed.toFixed(2)} m/s`
          : "belum terkalibrasi (null)";
        answer = `Frekuensi anemometer terakhir: ${freqText} (${pulseText}) pada ${formatTimestamp(row.created_at)}. Kecepatan terkalibrasi: ${speedText}.${staleNotice}`;
      }
      break;
    }

    case "wind_speed": {
      parameters = ["wind_speed", "anemometer_frequency", "anemometer_pulses"];
      analysisPeriod = "Pembacaan terbaru";
      const speedRow = rowsDesc.find((r) => isFiniteNumber(r.wind_speed));
      const freqRow = rowsDesc.find((r) => isFiniteNumber(r.anemometer_frequency));
      recordsUsed = speedRow || freqRow ? 1 : 0;
      if (speedRow && isFiniteNumber(speedRow.wind_speed)) {
        answer = `Kecepatan angin terkalibrasi terakhir adalah ${speedRow.wind_speed.toFixed(2)} m/s pada ${formatTimestamp(speedRow.created_at)}.${staleNotice}`;
      } else if (freqRow && isFiniteNumber(freqRow.anemometer_frequency)) {
        availability = "partial";
        answer = `Kecepatan angin terkalibrasi (m/s) belum tersedia karena faktor kalibrasi Cup Anemometer belum dikonfigurasi. Data mentah terakhir: ${freqRow.anemometer_frequency.toFixed(2)} Hz (${freqRow.anemometer_pulses ?? "—"} pulsa) pada ${formatTimestamp(freqRow.created_at)}.${staleNotice}`;
      } else {
        availability = "partial";
        answer = "Data kecepatan angin belum tersedia dari perangkat METEORA.";
      }
      break;
    }

    case "wind_direction": {
      parameters = ["wind_direction", "wind_vane_raw"];
      analysisPeriod = "Pembacaan terbaru & 24 jam";
      const dirRow = rowsDesc.find((r) => isFiniteNumber(r.wind_direction));
      const rawRow = rowsDesc.find((r) => isFiniteNumber(r.wind_vane_raw));
      recordsUsed = dirRow || rawRow ? 1 : 0;
      if (dirRow && isFiniteNumber(dirRow.wind_direction)) {
        const c = degreesToCompass16(dirRow.wind_direction)!;
        const meanDeg = circularMeanDegrees(last24hRows.map((r) => r.wind_direction));
        const meanC = degreesToCompass16(meanDeg);
        answer =
          `Arah angin terakhir: ${c.normalizedDegrees.toFixed(0)}° (${c.code} · ${c.labelId}) pada ${formatTimestamp(dirRow.created_at)}. ` +
          (meanC
            ? `Rata-rata melingkar 24 jam: ${meanC.normalizedDegrees.toFixed(0)}° (${meanC.code}).`
            : "") +
          staleNotice;
      } else if (rawRow && isFiniteNumber(rawRow.wind_vane_raw)) {
        availability = "partial";
        answer = `Arah angin terkalibrasi (derajat) belum tersedia karena Wind Vane belum dikalibrasi. Nilai ADC mentah terakhir: ${rawRow.wind_vane_raw} pada ${formatTimestamp(rawRow.created_at)}.${staleNotice}`;
      } else {
        availability = "partial";
        answer = "Data arah angin belum tersedia dari perangkat METEORA.";
      }
      break;
    }

    case "uv": {
      parameters = ["uv_index", "uv_raw", "uv_voltage"];
      analysisPeriod = "Pembacaan terbaru";
      const uvRow = rowsDesc.find(
        (r) =>
          isFiniteNumber(r.uv_index) ||
          isFiniteNumber(r.uv_voltage) ||
          isFiniteNumber(r.uv_raw)
      );
      recordsUsed = uvRow ? 1 : 0;
      if (!uvRow) {
        availability = "partial";
        answer = "Data sensor UV GUVA-S12SD belum tersedia dari perangkat METEORA.";
      } else {
        const cat = getUvCategory(uvRow.uv_index, uvRow.uv_calibrated);
        if (cat) {
          answer = `Indeks UV terkalibrasi terakhir: ${cat.index.toFixed(1)} (${cat.category} / ${cat.labelId}) pada ${formatTimestamp(uvRow.created_at)}.${staleNotice}`;
        } else {
          availability = "partial";
          answer = `UV Index belum terkalibrasi. Pembacaan teknis GUVA-S12SD terakhir: tegangan ${isFiniteNumber(uvRow.uv_voltage) ? `${uvRow.uv_voltage.toFixed(3)} V` : "—"}, raw ADC ${isFiniteNumber(uvRow.uv_raw) ? uvRow.uv_raw : "—"} pada ${formatTimestamp(uvRow.created_at)}.${staleNotice}`;
        }
      }
      break;
    }

    case "last_update": {
      parameters = ["created_at", "event_type", "wifi_connected", "device_on"];
      analysisPeriod = "Status terbaru";
      recordsUsed = latestAllQuery.rows.length;
      answer =
        `Perangkat ${deviceId} terakhir mengirim paket (${latestEvent?.event_type ?? "data"}) pada ${formatTimestamp(latestTimestamp)} (${formatRelativeAge(ageSec)}). ` +
        `Status saat ini: ${isLive ? "Online" : "Offline"} · Wi-Fi: ${isLive && latestEvent?.wifi_connected ? "Terhubung" : "Tidak terhubung"}.`;
      break;
    }

    case "gps": {
      parameters = ["gps_fix", "latitude", "longitude", "satellites"];
      analysisPeriod = "48 jam terakhir";
      const gpsRow = rowsDesc.find((r) => extractValidGps(r) !== null);
      const pos = extractValidGps(gpsRow);
      recordsUsed = gpsRow ? 1 : rowsDesc.length;
      if (!pos) {
        availability = "partial";
        const sat = latestData?.satellites;
        answer = `Sensor GPS u-blox NEO belum mendapatkan fix valid. Satelit terakhir: ${isFiniteNumber(sat) ? sat : "tidak tersedia"}. Lokasi GPS belum tersedia.${staleNotice}`;
      } else {
        answer = `GPS memperoleh fix valid pada ${formatTimestamp(pos.updatedAt)}: Latitude ${pos.latitude.toFixed(6)}, Longitude ${pos.longitude.toFixed(6)}${pos.satellites !== null ? ` (${pos.satellites} satelit)` : ""}.${staleNotice}`;
      }
      break;
    }

    case "trend_24h": {
      parameters = ["temperature", "humidity", "created_at"];
      analysisPeriod = "24 jam terakhir";
      const pts = last24hRows
        .filter((r) => isFiniteNumber(r.temperature))
        .map((r) => ({
          tMs: new Date(r.created_at).getTime(),
          v: r.temperature as number,
        }));
      recordsUsed = pts.length;
      if (pts.length < 3) {
        availability = "partial";
        answer = `Belum cukup data suhu dalam 24 jam terakhir untuk menghitung tren (tersedia ${pts.length} rekaman suhu valid, minimal 3 rekaman).`;
      } else {
        const slope = computeLinearSlope(pts);
        const first = pts[0];
        const last = pts[pts.length - 1];
        const delta = last.v - first.v;
        const min = Math.min(...pts.map((p) => p.v));
        const max = Math.max(...pts.map((p) => p.v));
        const direction =
          slope === null
            ? "stabil"
            : slope > 0.15
            ? "meningkat"
            : slope < -0.15
            ? "menurun"
            : "relatif stabil";
        answer =
          `Selama 24 jam terakhir (${pts.length} rekaman suhu): tren suhu ${direction} ` +
          `(perubahan ${delta >= 0 ? "+" : ""}${delta.toFixed(1)} °C dari ${first.v.toFixed(1)} °C ke ${last.v.toFixed(1)} °C; min ${min.toFixed(1)} °C, maks ${max.toFixed(1)} °C` +
          `${slope !== null ? `, laju ${slope >= 0 ? "+" : ""}${slope.toFixed(2)} °C/jam` : ""}).${staleNotice}`;
      }
      break;
    }

    case "average_today": {
      parameters = ["temperature", "humidity", "wind_speed"];
      analysisPeriod = "Hari ini (WIB)";
      recordsUsed = todayRows.length;
      const avgT = safeMean(todayRows.map((r) => r.temperature));
      const avgH = safeMean(todayRows.map((r) => r.humidity));
      const avgW = safeMean(todayRows.map((r) => r.wind_speed));
      const avgF = safeMean(todayRows.map((r) => r.anemometer_frequency));
      if (todayRows.length === 0) {
        availability = "empty";
        answer = "Belum ada data telemetry yang tersedia untuk hari ini.";
      } else {
        answer =
          `Rata-rata pengukuran hari ini (${todayRows.length} rekaman):\n` +
          `• Suhu: ${avgT !== null ? `${avgT.toFixed(2)} °C` : "belum tersedia"}\n` +
          `• Kelembapan: ${avgH !== null ? `${avgH.toFixed(1)} %RH` : "belum tersedia"}\n` +
          `• Angin: ${avgW !== null ? `${avgW.toFixed(2)} m/s` : avgF !== null ? `${avgF.toFixed(2)} Hz (raw, belum terkalibrasi m/s)` : "belum tersedia"}` +
          staleNotice;
      }
      break;
    }

    case "missing_sensors": {
      parameters = [
        "temperature",
        "humidity",
        "wind_speed",
        "anemometer_frequency",
        "wind_direction",
        "uv_index",
        "gps_fix",
        "battery_voltage",
      ];
      analysisPeriod = "Rekaman data terbaru";
      recordsUsed = latestData ? 1 : 0;
      const missing: string[] = [];
      const available: string[] = [];
      if (latestData && (isFiniteNumber(latestData.temperature) || isFiniteNumber(latestData.humidity))) {
        available.push("SHT31 (Suhu & RH)");
      } else {
        missing.push("SHT31 (Suhu & Kelembapan)");
      }
      if (latestData && (isFiniteNumber(latestData.wind_speed) || isFiniteNumber(latestData.anemometer_frequency))) {
        available.push(
          isFiniteNumber(latestData.wind_speed)
            ? "Cup Anemometer (terkalibrasi m/s)"
            : "Cup Anemometer (raw Hz/pulsa, belum terkalibrasi m/s)"
        );
      } else {
        missing.push("Cup Anemometer");
      }
      if (latestData && isFiniteNumber(latestData.wind_direction)) {
        available.push("Wind Vane (derajat)");
      } else if (latestData && isFiniteNumber(latestData.wind_vane_raw)) {
        missing.push("Wind Vane (hanya raw ADC, arah derajat belum dikalibrasi)");
      } else {
        missing.push("Wind Vane");
      }
      if (latestData && getUvCategory(latestData.uv_index, latestData.uv_calibrated)) {
        available.push("GUVA-S12SD (UV Index terkalibrasi)");
      } else {
        missing.push("GUVA-S12SD (UV Index belum terkalibrasi)");
      }
      if (extractValidGps(latestData)) {
        available.push("GPS u-blox NEO (Fix aktif)");
      } else {
        missing.push("GPS u-blox NEO (belum ada fix koordinat)");
      }
      if (!latestData || !isFiniteNumber(latestData.battery_voltage)) {
        missing.push("Monitoring Baterai (belum tersedia)");
      } else {
        available.push(`Baterai (${latestData.battery_voltage.toFixed(2)} V)`);
      }

      availability = missing.length > 0 ? "partial" : availability;
      answer =
        `Status ketersediaan sensor pada rekaman terakhir (${formatTimestamp(latestData?.created_at)}):\n` +
        `• Tersedia: ${available.length ? available.join(", ") : "Belum ada"}\n` +
        `• Belum tersedia / belum terkalibrasi: ${missing.length ? missing.join(", ") : "Semua tersedia"}` +
        staleNotice;
      break;
    }

    case "compare_yesterday": {
      parameters = ["temperature", "humidity", "wind_speed", "anemometer_frequency"];
      analysisPeriod = "Hari ini vs Kemarin (WIB)";
      recordsUsed = todayRows.length + yesterdayRows.length;
      if (todayRows.length === 0 || yesterdayRows.length === 0) {
        availability = "partial";
        answer = `Perbandingan hari ini dengan kemarin belum dapat dihitung lengkap. Rekaman hari ini: ${todayRows.length}, rekaman kemarin: ${yesterdayRows.length}. Diperlukan data pada kedua hari untuk membandingkan.`;
      } else {
        const tToday = safeMean(todayRows.map((r) => r.temperature));
        const tYest = safeMean(yesterdayRows.map((r) => r.temperature));
        const hToday = safeMean(todayRows.map((r) => r.humidity));
        const hYest = safeMean(yesterdayRows.map((r) => r.humidity));
        const lines = [
          `Perbandingan Hari Ini (${todayRows.length} rekaman) vs Kemarin (${yesterdayRows.length} rekaman):`,
          `• Suhu rata-rata: ${tToday !== null ? `${tToday.toFixed(1)} °C` : "—"} vs ${tYest !== null ? `${tYest.toFixed(1)} °C` : "—"}${tToday !== null && tYest !== null ? ` (${tToday - tYest >= 0 ? "+" : ""}${(tToday - tYest).toFixed(1)} °C)` : ""}`,
          `• Kelembapan rata-rata: ${hToday !== null ? `${hToday.toFixed(1)} %RH` : "—"} vs ${hYest !== null ? `${hYest.toFixed(1)} %RH` : "—"}${hToday !== null && hYest !== null ? ` (${hToday - hYest >= 0 ? "+" : ""}${(hToday - hYest).toFixed(1)} %)` : ""}`,
        ];
        answer = lines.join("\n") + staleNotice;
      }
      break;
    }

    case "weather_change": {
      parameters = ["temperature", "humidity", "wind_speed", "uv_index"];
      analysisPeriod = "Rekaman terbaru & 24 jam";
      recordsUsed = last24hRows.length;
      const cls = classifyWeatherRuleBased(latestData);
      if (!cls) {
        availability = "partial";
        answer =
          "Indikasi kondisi cuaca belum dapat disimpulkan karena parameter dasar (suhu SHT31, kelembapan SHT31, dan kecepatan angin terkalibrasi) belum lengkap pada rekaman terbaru." +
          staleNotice;
      } else {
        answer =
          `Klasifikasi berbasis aturan (rule-based) dari data terbaru (${formatTimestamp(latestData?.created_at)}): ${cls.label}. ${cls.detail} ` +
          `Parameter dipakai: ${cls.parametersUsed.map((p) => `${p.name} ${p.value}`).join(", ")}. ` +
          `(Catatan: METEORA tidak memiliki sensor curah hujan sehingga tidak mengukur hujan secara langsung.)` +
          staleNotice;
      }
      break;
    }

    default: {
      parameters = ["temperature", "humidity", "wind_speed", "anemometer_frequency", "wind_direction", "uv_index", "gps_fix"];
      analysisPeriod = "Ringkasan terbaru";
      recordsUsed = latestData ? 1 : 0;
      const dir = degreesToCompass16(latestData?.wind_direction);
      const gps = extractValidGps(latestData);
      answer =
        `Ringkasan telemetry terakhir (${deviceId} · ${formatTimestamp(latestData?.created_at)}):\n` +
        `• Suhu: ${isFiniteNumber(latestData?.temperature) ? `${latestData.temperature.toFixed(1)} °C` : "belum tersedia"}\n` +
        `• Kelembapan: ${isFiniteNumber(latestData?.humidity) ? `${latestData.humidity.toFixed(1)} %RH` : "belum tersedia"}\n` +
        `• Angin: ${isFiniteNumber(latestData?.wind_speed) ? `${latestData.wind_speed.toFixed(2)} m/s` : isFiniteNumber(latestData?.anemometer_frequency) ? `${latestData.anemometer_frequency.toFixed(2)} Hz (${latestData.anemometer_pulses ?? 0} pulsa, belum terkalibrasi m/s)` : "belum tersedia"}\n` +
        `• Arah Angin: ${dir ? `${dir.normalizedDegrees.toFixed(0)}° ${dir.code} (${dir.labelId})` : "belum tersedia"}\n` +
        `• GPS: ${gps ? `${gps.latitude.toFixed(5)}, ${gps.longitude.toFixed(5)} (Fix)` : "belum ada fix"}` +
        staleNotice;
      break;
    }
  }

  return NextResponse.json({
    answer,
    intent,
    trace: {
      device_id: deviceId,
      source: "Supabase (public.meteora_telemetry)",
      latest_timestamp: latestTimestamp,
      analysis_period: analysisPeriod,
      records_used: recordsUsed,
      parameters,
      data_availability: availability,
    },
  });
}
