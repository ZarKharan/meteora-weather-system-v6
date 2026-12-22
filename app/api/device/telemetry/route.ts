import { NextRequest, NextResponse } from "next/server";
import type { TelemetryEventType, TelemetryRow } from "@/lib/telemetry/types";
import {
  consumePendingWifiCommand,
  getWifiCommand,
  markWifiCommandDelivered,
} from "@/lib/device/wifi-command-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_DEVICE_ID = "Meteora_1";
const DEVICE_ID_REGEX = /^[A-Za-z0-9_-]{2,48}$/;

function getSupabaseConfig() {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  return { base, serviceKey, anonKey };
}

/**
 * Build PostgREST auth headers compatible with both legacy JWT service_role keys
 * (`eyJ...`) and modern Supabase opaque secret keys (`sb_secret_...`).
 */
function buildServiceHeaders(serviceKey: string, extra?: Record<string, string>) {
  const headers: Record<string, string> = {
    apikey: serviceKey,
    ...extra,
  };
  if (!serviceKey.startsWith("sb_secret_")) {
    headers.Authorization = `Bearer ${serviceKey}`;
  }
  return headers;
}

/**
 * Safely inspect a JWT's `role` claim (without logging or exposing the token)
 * to provide a clear diagnostic if an anon key was accidentally placed in
 * SUPABASE_SERVICE_ROLE_KEY.
 */
function detectMisconfiguredAnonKey(serviceKey: string): boolean {
  if (serviceKey.startsWith("sb_publishable_")) return true;
  const parts = serviceKey.split(".");
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8")
    ) as { role?: string };
    return payload.role === "anon";
  } catch {
    return false;
  }
}

function formatSupabasePermissionError(
  rawMessage: string | undefined,
  serviceKey: string
): string {
  if (detectMisconfiguredAnonKey(serviceKey)) {
    return "Konfigurasi salah: SUPABASE_SERVICE_ROLE_KEY di server berisi anon/publishable key, bukan service_role/secret key. Perbaiki di Vercel Environment Variables.";
  }
  if (rawMessage && rawMessage.toLowerCase().includes("permission denied")) {
    return `${rawMessage}. Jalankan GRANT di supabase/schema.sql pada Supabase SQL Editor dan pastikan SUPABASE_SERVICE_ROLE_KEY di Vercel adalah service_role key.`;
  }
  return rawMessage || "Gagal mengakses tabel meteora_telemetry di Supabase.";
}

function parseFiniteInRange(
  value: unknown,
  min: number,
  max: number
): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return null;
  if (num < min || num > max) return null;
  return num;
}

function parseOptionalInt(
  value: unknown,
  min: number,
  max: number
): number | null {
  const num = parseFiniteInRange(value, min, max);
  return num === null ? null : Math.round(num);
}

function parseOptionalBool(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (value === "true" || value === 1) return true;
  if (value === "false" || value === 0) return false;
  return null;
}

function parseIsoOrNull(value: string | null): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
}

function computeRangeStartIso(range: string | null): string | null {
  const now = Date.now();
  switch (range) {
    case "1h":
      return new Date(now - 60 * 60 * 1000).toISOString();
    case "24h":
      return new Date(now - 24 * 60 * 60 * 1000).toISOString();
    case "7d":
      return new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
    case "30d":
      return new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();
    default:
      return null;
  }
}

export async function GET(req: NextRequest) {
  const { base, serviceKey, anonKey } = getSupabaseConfig();

  const accessToken = req.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();

  if (!accessToken || !anonKey || !base) {
    return NextResponse.json(
      { configured: Boolean(base && serviceKey), error: "Unauthorized" },
      { status: 401 }
    );
  }

  // Validate Supabase user JWT before reading telemetry
  try {
    const authRes = await fetch(`${base}/auth/v1/user`, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
    });
    if (!authRes.ok) {
      return NextResponse.json(
        { configured: true, error: "Sesi login tidak valid atau telah berakhir." },
        { status: 401 }
      );
    }
  } catch {
    return NextResponse.json(
      { configured: true, error: "Gagal memvalidasi sesi pengguna ke Supabase." },
      { status: 502 }
    );
  }

  if (!serviceKey) {
    return NextResponse.json(
      {
        configured: false,
        error: "SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di server.",
      },
      { status: 503 }
    );
  }

  const sp = req.nextUrl.searchParams;
  const rawDeviceId = (sp.get("device_id") || DEFAULT_DEVICE_ID).trim();
  const deviceId = DEVICE_ID_REGEX.test(rawDeviceId)
    ? rawDeviceId
    : DEFAULT_DEVICE_ID;

  const limitParam = Number(sp.get("limit") || 200);
  const limit = Number.isFinite(limitParam)
    ? Math.min(1000, Math.max(1, Math.floor(limitParam)))
    : 200;

  const range = sp.get("range");
  const fromIso = parseIsoOrNull(sp.get("from")) || computeRangeStartIso(range);
  const toIso = parseIsoOrNull(sp.get("to"));

  const tableUrl = `${base}/rest/v1/meteora_telemetry`;
  const serviceHeaders = buildServiceHeaders(serviceKey);
  const userHeaders = {
    apikey: anonKey,
    Authorization: `Bearer ${accessToken}`,
  };

  // Build historical data query
  const historyParams = new URLSearchParams();
  historyParams.set("select", "*");
  historyParams.set("device_id", `eq.${deviceId}`);
  historyParams.set("event_type", "eq.data");
  historyParams.set("order", "created_at.desc");
  historyParams.set("limit", String(limit));

  let historyQuery = `${tableUrl}?${historyParams.toString()}`;
  if (fromIso) historyQuery += `&created_at=gte.${encodeURIComponent(fromIso)}`;
  if (toIso) historyQuery += `&created_at=lte.${encodeURIComponent(toIso)}`;

  const latestDataQuery = `${tableUrl}?select=*&device_id=eq.${encodeURIComponent(deviceId)}&event_type=eq.data&order=created_at.desc&limit=1`;
  const latestHeartbeatQuery = `${tableUrl}?select=*&device_id=eq.${encodeURIComponent(deviceId)}&event_type=eq.heartbeat&order=created_at.desc&limit=1`;
  const latestEventQuery = `${tableUrl}?select=*&device_id=eq.${encodeURIComponent(deviceId)}&order=created_at.desc&limit=1`;

  async function runQueries(headers: Record<string, string>) {
    return Promise.all([
      fetch(historyQuery, { headers, cache: "no-store" }),
      fetch(latestDataQuery, { headers, cache: "no-store" }),
      fetch(latestHeartbeatQuery, { headers, cache: "no-store" }),
      fetch(latestEventQuery, { headers, cache: "no-store" }),
    ]);
  }

  try {
    let [historyRes, latestDataRes, latestHbRes, latestEventRes] =
      await runQueries(serviceHeaders);
    let historyJson = await historyRes.json();

    // If serviceKey query failed (e.g. misconfigured anon key or missing service_role grant),
    // try authenticated user's own JWT respecting RLS SELECT policy on meteora_telemetry.
    if (!historyRes.ok) {
      const [uHist, uData, uHb, uEvt] = await runQueries(userHeaders);
      const uHistJson = await uHist.json();
      if (uHist.ok) {
        historyRes = uHist;
        latestDataRes = uData;
        latestHbRes = uHb;
        latestEventRes = uEvt;
        historyJson = uHistJson;
      } else {
        return NextResponse.json(
          {
            configured: true,
            error: formatSupabasePermissionError(historyJson?.message, serviceKey),
          },
          { status: 502 }
        );
      }
    }

    const latestDataJson = latestDataRes.ok ? await latestDataRes.json() : [];
    const latestHbJson = latestHbRes.ok ? await latestHbRes.json() : [];
    const latestEventJson = latestEventRes.ok ? await latestEventRes.json() : [];

    const rows: TelemetryRow[] = Array.isArray(historyJson) ? historyJson : [];
    const latestData: TelemetryRow | null =
      Array.isArray(latestDataJson) && latestDataJson[0] ? latestDataJson[0] : null;
    const latestHeartbeat: TelemetryRow | null =
      Array.isArray(latestHbJson) && latestHbJson[0] ? latestHbJson[0] : null;
    const latestEvent: TelemetryRow | null =
      Array.isArray(latestEventJson) && latestEventJson[0] ? latestEventJson[0] : null;

    return NextResponse.json({
      configured: true,
      device_id: deviceId,
      server_time: new Date().toISOString(),
      latest_data: latestData,
      latest_heartbeat: latestHeartbeat,
      latest_event: latestEvent,
      rows,
      count: rows.length,
    });
  } catch {
    return NextResponse.json(
      { configured: true, error: "Tidak dapat menghubungi Supabase saat ini." },
      { status: 502 }
    );
  }
}

export async function POST(req: NextRequest) {
  const expectedToken = process.env.DEVICE_API_TOKEN?.trim();
  const providedToken = req.headers.get("x-device-token")?.trim();

  if (!expectedToken || !providedToken || providedToken !== expectedToken) {
    return NextResponse.json(
      { error: "Unauthorized device token." },
      { status: 401 }
    );
  }

  const { base, serviceKey } = getSupabaseConfig();
  if (!base || !serviceKey) {
    return NextResponse.json(
      { error: "Supabase belum dikonfigurasi pada server." },
      { status: 503 }
    );
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json(
        { error: "Body JSON harus berupa objek." },
        { status: 400 }
      );
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const rawDeviceId =
    typeof body.device_id === "string" && body.device_id.trim()
      ? body.device_id.trim()
      : DEFAULT_DEVICE_ID;

  if (!DEVICE_ID_REGEX.test(rawDeviceId)) {
    return NextResponse.json(
      { error: "Format device_id tidak valid (2-48 karakter alfanumerik, _, -)." },
      { status: 400 }
    );
  }

  // If Admin explicitly set device to Disconnect (wifi_off), pause live telemetry ingestion
  // so dashboard stays in Disconnect mode (sensors off, battery preserved) until Admin clicks Connect.
  const activeWifiCmd = await getWifiCommand(rawDeviceId);
  if (activeWifiCmd?.action === "wifi_off") {
    return NextResponse.json(
      {
        ok: true,
        paused: true,
        wifi_cmd: {
          id: activeWifiCmd.id,
          action: "wifi_off",
        },
      },
      { status: 200 }
    );
  }

  const rawEventType =
    typeof body.event_type === "string" ? body.event_type.trim().toLowerCase() : "data";
  if (rawEventType !== "data" && rawEventType !== "heartbeat") {
    return NextResponse.json(
      { error: "event_type harus bernilai 'data' atau 'heartbeat'." },
      { status: 400 }
    );
  }
  const eventType: TelemetryEventType = rawEventType;

  const rawWindDir = parseFiniteInRange(body.wind_direction, -360, 720);
  const normalizedWindDir =
    rawWindDir !== null ? ((rawWindDir % 360) + 360) % 360 : null;

  const parsedDeviceOn = parseOptionalBool(body.device_on) ?? true;
  const parsedWifiConnected = parseOptionalBool(body.wifi_connected) ?? false;
  // A live HTTP POST with event_type="data" can only arrive over an active Wi-Fi link;
  // guard against buffered LittleFS offline-sync records that were serialized with wifi_connected=false.
  const effectiveWifiConnected =
    eventType === "data" && parsedDeviceOn ? true : parsedWifiConnected;

  const corePayload = {
    device_id: rawDeviceId,
    event_type: eventType,
    wifi_connected: effectiveWifiConnected,
    device_on: parsedDeviceOn,
    temperature: parseFiniteInRange(body.temperature, -50, 85),
    humidity: parseFiniteInRange(body.humidity, 0, 100),
    wind_direction: normalizedWindDir,
    wind_speed: parseFiniteInRange(body.wind_speed, 0, 100),
    uv_index: parseFiniteInRange(body.uv_index, 0, 100),
    latitude: parseFiniteInRange(body.latitude, -90, 90),
    longitude: parseFiniteInRange(body.longitude, -180, 180),
  };

  const extendedFields: Record<string, number | boolean | string | null> = {};
  if ("uv_raw" in body) extendedFields.uv_raw = parseFiniteInRange(body.uv_raw, 0, 65535);
  if ("uv_voltage" in body) extendedFields.uv_voltage = parseFiniteInRange(body.uv_voltage, 0, 10);
  if ("uv_calibrated" in body) extendedFields.uv_calibrated = parseOptionalBool(body.uv_calibrated);
  if ("wind_vane_raw" in body) extendedFields.wind_vane_raw = parseFiniteInRange(body.wind_vane_raw, 0, 65535);
  if ("anemometer_pulses" in body) extendedFields.anemometer_pulses = parseOptionalInt(body.anemometer_pulses, 0, 1_000_000);
  if ("anemometer_frequency" in body) extendedFields.anemometer_frequency = parseFiniteInRange(body.anemometer_frequency, 0, 100_000);
  if ("gps_fix" in body) extendedFields.gps_fix = parseOptionalBool(body.gps_fix);
  if ("satellites" in body) extendedFields.satellites = parseOptionalInt(body.satellites, 0, 64);
  if ("battery_voltage" in body) extendedFields.battery_voltage = parseFiniteInRange(body.battery_voltage, 0, 30);
  if ("wifi_ssid" in body) {
    const rawSsid = typeof body.wifi_ssid === "string" ? body.wifi_ssid.trim() : "";
    extendedFields.wifi_ssid = rawSsid ? rawSsid.slice(0, 64) : null;
  }
  if ("wifi_rssi" in body) extendedFields.wifi_rssi = parseOptionalInt(body.wifi_rssi, -120, 0);

  const tableUrl = `${base}/rest/v1/meteora_telemetry`;
  const headers = buildServiceHeaders(serviceKey, {
    "Content-Type": "application/json",
    Prefer: "return=representation",
  });

  const payloadToSend: Record<string, unknown> = { ...corePayload, ...extendedFields };
  const skippedColumns: string[] = [];

  try {
    let response: Response | null = null;
    let result: Record<string, unknown> | Record<string, unknown>[] | null = null;

    // Strip only individual unmigrated optional columns reported by PostgREST
    // so existing extended columns (e.g. anemometer_pulses, anemometer_frequency) are still saved.
    for (let attempt = 0; attempt < 6; attempt += 1) {
      response = await fetch(tableUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(payloadToSend),
        cache: "no-store",
      });
      result = await response.json();

      if (response.ok) break;

      const msg =
        result && !Array.isArray(result) && typeof result.message === "string"
          ? result.message
          : "";

      const missingMatch = msg.match(
        /Could not find the '([a-z0-9_]+)' column|column "([a-z0-9_]+)" of relation/i
      );
      const missingCol = missingMatch?.[1] || missingMatch?.[2];

      if (missingCol && missingCol in extendedFields && missingCol in payloadToSend) {
        delete payloadToSend[missingCol];
        skippedColumns.push(missingCol);
        continue;
      }

      // Generic fallback if PostgREST reports an unknown column format
      if (
        attempt === 0 &&
        Object.keys(extendedFields).length > 0 &&
        msg.toLowerCase().includes("column")
      ) {
        for (const key of Object.keys(extendedFields)) {
          if (key in payloadToSend) {
            delete payloadToSend[key];
            skippedColumns.push(key);
          }
        }
        continue;
      }

      break;
    }

    if (!response || !response.ok) {
      const errMsg =
        result && !Array.isArray(result) && typeof result.message === "string"
          ? result.message
          : undefined;
      return NextResponse.json(
        {
          error: formatSupabasePermissionError(errMsg, serviceKey),
        },
        {
          status:
            response && response.status >= 400 && response.status < 600
              ? response.status
              : 502,
        }
      );
    }

    const record = Array.isArray(result) ? result[0] : result;
    const incomingSsid =
      typeof extendedFields.wifi_ssid === "string" ? extendedFields.wifi_ssid : null;
    let wifiCmd = await consumePendingWifiCommand(rawDeviceId);
    if (
      wifiCmd &&
      (wifiCmd.action === "connect" || wifiCmd.action === "connect_preset") &&
      wifiCmd.ssid &&
      incomingSsid &&
      wifiCmd.ssid.toLowerCase() === incomingSsid.toLowerCase()
    ) {
      // Device already switched & confirmed on target SSID — mark delivered and don't resend
      await markWifiCommandDelivered(rawDeviceId, incomingSsid);
      wifiCmd = null;
    }
    if (skippedColumns.length > 0) {
      return NextResponse.json(
        {
          ok: true,
          record,
          ...(wifiCmd ? { wifi_cmd: wifiCmd } : {}),
          warning: `Kolom belum dimigrasi di Supabase (${skippedColumns.join(", ")}). Field sensor lain tetap tersimpan. Jalankan supabase/schema.sql untuk melengkapi.`,
        },
        { status: 201 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        record,
        ...(wifiCmd ? { wifi_cmd: wifiCmd } : {}),
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Gagal terhubung ke Supabase saat menyimpan telemetry." },
      { status: 502 }
    );
  }
}
