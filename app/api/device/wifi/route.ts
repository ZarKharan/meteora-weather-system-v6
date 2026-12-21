import { NextResponse, type NextRequest } from "next/server";
import { isAdminAccount } from "@/lib/auth/roles";
import {
  buildSupabaseServiceHeaders,
  getSupabaseServerEnv,
  sanitizeDeviceId,
} from "@/lib/supabase/server-rest";
import {
  consumePendingWifiCommand,
  getWifiCommand,
  PRESET_WIFI_SSIDS,
  saveWifiCommand,
  type WifiCommandAction,
  type WifiCommandRecord,
} from "@/lib/device/wifi-command-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function authenticateCaller(req: NextRequest): Promise<
  | { ok: true; email: string; username: string; isAdmin: boolean }
  | { ok: false; status: number; error: string }
> {
  const { base, anonKey } = getSupabaseServerEnv();
  const accessToken = req.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();

  if (!accessToken || !base || !anonKey) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  try {
    const res = await fetch(`${base}/auth/v1/user`, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
    });
    if (!res.ok) {
      return { ok: false, status: 401, error: "Sesi login tidak valid." };
    }
    const user = (await res.json()) as {
      email?: string;
      user_metadata?: { username?: string };
    };
    const email = user.email || "";
    const username = user.user_metadata?.username || "";
    return {
      ok: true,
      email,
      username,
      isAdmin: isAdminAccount({ username, email }),
    };
  } catch {
    return { ok: false, status: 502, error: "Gagal memvalidasi sesi pengguna." };
  }
}

export async function GET(req: NextRequest) {
  const deviceId = sanitizeDeviceId(
    new URL(req.url).searchParams.get("deviceId") || "Meteora_1"
  );

  // Fast device polling path (ESP32 in Eco-Standby Disconnect mode checks every 4s)
  const expectedDeviceToken = process.env.DEVICE_API_TOKEN?.trim();
  const incomingDeviceToken = req.headers.get("x-device-token")?.trim();
  if (expectedDeviceToken && incomingDeviceToken === expectedDeviceToken) {
    const pending = await consumePendingWifiCommand(deviceId);
    if (pending) {
      return NextResponse.json({ ok: true, wifi_cmd: pending });
    }
    const latest = await getWifiCommand(deviceId);
    return NextResponse.json({
      ok: true,
      wifi_cmd: latest?.action === "wifi_off" ? { id: latest.id, action: "wifi_off" } : null,
    });
  }

  const auth = await authenticateCaller(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const cmd = await getWifiCommand(deviceId);

  return NextResponse.json({
    deviceId,
    isAdmin: auth.isAdmin,
    presets: PRESET_WIFI_SSIDS,
    command: cmd
      ? {
          id: cmd.id,
          action: cmd.action,
          ssid: cmd.ssid || null,
          status: cmd.status,
          createdAt: cmd.createdAt,
          deliveredAt: cmd.deliveredAt || null,
        }
      : null,
  });
}

export async function POST(req: NextRequest) {
  const auth = await authenticateCaller(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  if (!auth.isAdmin) {
    return NextResponse.json(
      { error: "Kontrol Wi-Fi perangkat hanya tersedia untuk Administrator." },
      { status: 403 }
    );
  }

  let body: {
    deviceId?: string;
    action?: string;
    ssid?: string;
    password?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 });
  }

  const deviceId = sanitizeDeviceId(body.deviceId || "Meteora_1");
  const action =
    body.action === "connect" ||
    body.action === "connect_preset" ||
    body.action === "wifi_off"
      ? (body.action as WifiCommandAction)
      : null;

  if (!action) {
    return NextResponse.json({ error: "Aksi Wi-Fi tidak valid." }, { status: 400 });
  }

  const ssid = typeof body.ssid === "string" ? body.ssid.trim().slice(0, 32) : "";
  const password =
    typeof body.password === "string" ? body.password.slice(0, 64) : "";

  if ((action === "connect" || action === "connect_preset") && !ssid) {
    return NextResponse.json(
      { error: "Nama jaringan (SSID) wajib diisi." },
      { status: 400 }
    );
  }

  const record: WifiCommandRecord = {
    id: `wf_${Date.now().toString(36)}`,
    deviceId,
    action,
    ssid: action === "wifi_off" ? undefined : ssid,
    password: action === "connect" ? password : undefined,
    status: "pending",
    requestedBy: auth.username || auth.email,
    createdAt: new Date().toISOString(),
  };

  const saved = await saveWifiCommand(record);
  if (!saved.ok) {
    return NextResponse.json(
      { error: saved.error || "Gagal menyimpan perintah Wi-Fi." },
      { status: 500 }
    );
  }

  // On Disconnect, immediately record an offline heartbeat so Dashboard & Realtime
  // switch to Offline/Wi-Fi Off instantly and remain Offline on page refresh.
  if (action === "wifi_off") {
    const { base, serviceKey } = getSupabaseServerEnv();
    if (base && serviceKey) {
      try {
        await fetch(`${base}/rest/v1/meteora_telemetry`, {
          method: "POST",
          headers: buildSupabaseServiceHeaders(serviceKey, {
            "Content-Type": "application/json",
            Prefer: "return=minimal",
          }),
          body: JSON.stringify({
            device_id: deviceId,
            event_type: "heartbeat",
            wifi_connected: false,
            device_on: false,
          }),
          cache: "no-store",
        });
      } catch {
        // non-fatal
      }
    }
  }

  return NextResponse.json({
    ok: true,
    command: {
      id: record.id,
      action: record.action,
      ssid: record.ssid || null,
      status: record.status,
      createdAt: record.createdAt,
    },
  });
}
