const COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes per alert key
const lastSentMap = new Map<string, number>();

export function isTelegramConfigured(): boolean {
  return Boolean(
    process.env.TELEGRAM_BOT_TOKEN?.trim() &&
      process.env.TELEGRAM_CHAT_ID?.trim()
  );
}

export async function sendTelegramMessage(
  text: string
): Promise<{ ok: boolean; error?: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (!token || !chatId) {
    return {
      ok: false,
      error:
        "TELEGRAM_BOT_TOKEN atau TELEGRAM_CHAT_ID belum diset di Vercel Environment Variables.",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: "HTML",
          disable_web_page_preview: true,
        }),
        signal: controller.signal,
      }
    );
    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      return {
        ok: false,
        error: `Telegram API HTTP ${res.status}${errBody ? `: ${errBody.slice(0, 120)}` : ""}`,
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal menghubungi Telegram.",
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface TelemetryAlertInput {
  device_id?: string | null;
  temperature?: number | null;
  wind_speed?: number | null;
  uv_index?: number | null;
  battery_voltage?: number | null;
}

export async function evaluateTelemetryAlerts(
  rec: TelemetryAlertInput | null | undefined
): Promise<void> {
  if (!rec || !isTelegramConfigured()) return;
  const device = rec.device_id || "Meteora_1";
  const now = Date.now();

  const candidates: Array<{ key: string; msg: string }> = [];

  if (
    typeof rec.battery_voltage === "number" &&
    rec.battery_voltage >= 5.55 &&
    rec.battery_voltage < 6.5
  ) {
    candidates.push({
      key: `${device}:battery_low`,
      msg: `⚠️ <b>[METEORA] Baterai 2S Lemah</b>\nPerangkat: <code>${device}</code>\nTegangan: <b>${rec.battery_voltage.toFixed(2)} V</b> — segera isi ulang sebelum cutoff 6.20 V.`,
    });
  }

  if (typeof rec.uv_index === "number" && rec.uv_index >= 8.0) {
    candidates.push({
      key: `${device}:uv_high`,
      msg: `☀️ <b>[METEORA] Radiasi UV Sangat Tinggi</b>\nPerangkat: <code>${device}</code>\nIndeks UV: <b>${rec.uv_index.toFixed(1)}</b> (WHO Sangat Tinggi/Ekstrem).`,
    });
  }

  if (typeof rec.wind_speed === "number" && rec.wind_speed >= 10.0) {
    candidates.push({
      key: `${device}:wind_high`,
      msg: `💨 <b>[METEORA] Peringatan Angin Kencang</b>\nPerangkat: <code>${device}</code>\nKecepatan: <b>${rec.wind_speed.toFixed(1)} m/s</b> (${(rec.wind_speed * 3.6).toFixed(0)} km/j).`,
    });
  }

  if (typeof rec.temperature === "number" && rec.temperature >= 37.0) {
    candidates.push({
      key: `${device}:temp_extreme`,
      msg: `🌡️ <b>[METEORA] Suhu Udara Ekstrem</b>\nPerangkat: <code>${device}</code>\nSuhu: <b>${rec.temperature.toFixed(1)} °C</b>.`,
    });
  }

  for (const c of candidates) {
    const prev = lastSentMap.get(c.key) ?? 0;
    if (now - prev >= COOLDOWN_MS) {
      lastSentMap.set(c.key, now);
      await sendTelegramMessage(c.msg);
    }
  }
}
