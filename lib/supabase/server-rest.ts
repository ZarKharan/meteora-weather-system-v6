import type { NextRequest } from "next/server";
import type { TelemetryRow } from "@/lib/telemetry/types";

export const DEFAULT_DEVICE_ID = "meteora-esp32-01";
const DEVICE_ID_REGEX = /^[A-Za-z0-9_-]{2,48}$/;

export function sanitizeDeviceId(raw: string | null | undefined): string {
  const trimmed = (raw || "").trim();
  return DEVICE_ID_REGEX.test(trimmed) ? trimmed : DEFAULT_DEVICE_ID;
}

export function getSupabaseServerEnv() {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  return { base, anonKey, serviceKey };
}

export function buildSupabaseServiceHeaders(
  serviceKey: string,
  extra?: Record<string, string>
): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: serviceKey,
    ...extra,
  };
  if (!serviceKey.startsWith("sb_secret_")) {
    headers.Authorization = `Bearer ${serviceKey}`;
  }
  return headers;
}

export async function verifyUserSession(
  req: NextRequest
): Promise<{ ok: true; accessToken: string } | { ok: false; status: number; error: string }> {
  const { base, anonKey } = getSupabaseServerEnv();
  const accessToken = req.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();

  if (!accessToken || !base || !anonKey) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  try {
    const authRes = await fetch(`${base}/auth/v1/user`, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
    });
    if (!authRes.ok) {
      return {
        ok: false,
        status: 401,
        error: "Sesi login tidak valid atau telah berakhir.",
      };
    }
    return { ok: true, accessToken };
  } catch {
    return {
      ok: false,
      status: 502,
      error: "Gagal memvalidasi sesi pengguna ke Supabase.",
    };
  }
}

export async function queryTelemetryRows(options: {
  accessToken: string;
  deviceId: string;
  eventType?: "data" | "heartbeat" | "all";
  fromIso?: string;
  toIso?: string;
  limit?: number;
}): Promise<{ rows: TelemetryRow[]; error?: string }> {
  const { base, anonKey, serviceKey } = getSupabaseServerEnv();
  if (!base || (!serviceKey && !anonKey)) {
    return { rows: [], error: "Konfigurasi Supabase server belum lengkap." };
  }

  const limit = Math.min(2000, Math.max(1, Math.floor(options.limit ?? 500)));
  const params = new URLSearchParams();
  params.set("select", "*");
  params.set("device_id", `eq.${sanitizeDeviceId(options.deviceId)}`);
  if (options.eventType && options.eventType !== "all") {
    params.set("event_type", `eq.${options.eventType}`);
  }
  params.set("order", "created_at.desc");
  params.set("limit", String(limit));

  let url = `${base}/rest/v1/meteora_telemetry?${params.toString()}`;
  if (options.fromIso) {
    url += `&created_at=gte.${encodeURIComponent(options.fromIso)}`;
  }
  if (options.toIso) {
    url += `&created_at=lte.${encodeURIComponent(options.toIso)}`;
  }

  const serviceHeaders = serviceKey
    ? buildSupabaseServiceHeaders(serviceKey)
    : null;
  const userHeaders = {
    apikey: anonKey,
    Authorization: `Bearer ${options.accessToken}`,
  };

  try {
    let res = await fetch(url, {
      headers: serviceHeaders ?? userHeaders,
      cache: "no-store",
    });
    let json = await res.json();

    if (!res.ok && serviceHeaders) {
      res = await fetch(url, { headers: userHeaders, cache: "no-store" });
      json = await res.json();
    }

    if (!res.ok) {
      return {
        rows: [],
        error: json?.message || "Gagal membaca telemetry dari Supabase.",
      };
    }

    return { rows: Array.isArray(json) ? (json as TelemetryRow[]) : [] };
  } catch {
    return { rows: [], error: "Tidak dapat menghubungi Supabase saat ini." };
  }
}
