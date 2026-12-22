import { NextResponse, type NextRequest } from "next/server";
import { isAdminAccount } from "@/lib/auth/roles";
import {
  buildSupabaseServiceHeaders,
  getSupabaseServerEnv,
  sanitizeDeviceId,
} from "@/lib/supabase/server-rest";
import {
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
      return { ok: false, status: 401, error: "Invalid session." };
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
    return { ok: false, status: 502, error: "Failed to verify session." };
  }
}

async function writeStandbyHeartbeat(deviceId: string) {
  const { base, serviceKey } = getSupabaseServerEnv();
  if (!base || !serviceKey) return;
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

export async function GET(req: NextRequest) {
  const deviceId = sanitizeDeviceId(
    new URL(req.url).searchParams.get("deviceId") || "Meteora_1"
  );

  // Fast 1-RTT device polling path (ESP32 in Eco-Standby or Battery mode)
  const expectedDeviceToken = process.env.DEVICE_API_TOKEN?.trim();
  const incomingDeviceToken = req.headers.get("x-device-token")?.trim();
  if (expectedDeviceToken && incomingDeviceToken === expectedDeviceToken) {
    const latest = await getWifiCommand(deviceId);
    if (!latest) {
      return NextResponse.json({ ok: true, wifi_cmd: null });
    }
    const ageMs = Date.now() - new Date(latest.createdAt).getTime();
    const isFreshPending =
      latest.status === "pending" && Number.isFinite(ageMs) && ageMs <= 10 * 60 * 1000;

    if (isFreshPending && latest.action !== "wifi_off") {
      return NextResponse.json({
        ok: true,
        wifi_cmd: {
          id: latest.id,
          action: latest.action,
          ssid: latest.ssid,
          password: latest.password,
        },
      });
    }

    if (latest.action === "wifi_off") {
      const lastHb = latest.lastStandbyHeartbeatAt
        ? new Date(latest.lastStandbyHeartbeatAt).getTime()
        : 0;
      const needsHb = Date.now() - lastHb >= 20_000;
      const needsDelivered = latest.status === "pending";
      if (needsHb) {
        await writeStandbyHeartbeat(deviceId);
      }
      if (needsHb || needsDelivered) {
        await saveWifiCommand({
          ...latest,
          status: "delivered",
          deliveredAt: latest.deliveredAt || new Date().toISOString(),
          lastStandbyHeartbeatAt: needsHb
            ? new Date().toISOString()
            : latest.lastStandbyHeartbeatAt,
        });
      }
      return NextResponse.json({
        ok: true,
        wifi_cmd: { id: latest.id, action: "wifi_off" },
      });
    }

    return NextResponse.json({ ok: true, wifi_cmd: null });
  }

  const auth = await authenticateCaller(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const cmd = await getWifiCommand(deviceId);
  const presets =
    cmd?.priority && cmd.priority.length > 0 ? cmd.priority : PRESET_WIFI_SSIDS;

  return NextResponse.json({
    deviceId,
    isAdmin: auth.isAdmin,
    presets,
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
    return NextResponse.json({ error: "Admin only." }, { status: 403 });
  }

  let body: {
    deviceId?: string;
    action?: string;
    ssid?: string;
    password?: string;
    priority?: string[];
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  const deviceId = sanitizeDeviceId(body.deviceId || "Meteora_1");
  const existing = await getWifiCommand(deviceId);
  const currentList =
    existing?.priority && existing.priority.length > 0
      ? existing.priority
      : [...PRESET_WIFI_SSIDS];

  // Reorder or Delete SSID list (top = #1 Auto-Connect priority)
  if (body.action === "set_priority") {
    const cleaned = Array.isArray(body.priority)
      ? body.priority
          .map((s) => (typeof s === "string" ? s.trim().slice(0, 32) : ""))
          .filter(Boolean)
      : [];
    if (cleaned.length === 0) {
      return NextResponse.json({ error: "At least 1 SSID required." }, { status: 400 });
    }
    const topSsid = cleaned[0];
    const shouldAutoConnectTop = existing?.action !== "wifi_off";
    const record: WifiCommandRecord = {
      id: `wf_${Date.now().toString(36)}`,
      deviceId,
      action: shouldAutoConnectTop ? "connect_preset" : "wifi_off",
      ssid: shouldAutoConnectTop ? topSsid : undefined,
      priority: cleaned,
      status: shouldAutoConnectTop ? "pending" : existing?.status || "delivered",
      requestedBy: auth.username || auth.email,
      createdAt: new Date().toISOString(),
    };
    const saved = await saveWifiCommand(record);
    if (!saved.ok) {
      return NextResponse.json({ error: saved.error || "Failed to save." }, { status: 500 });
    }
    return NextResponse.json({
      ok: true,
      presets: cleaned,
      command: {
        id: record.id,
        action: record.action,
        ssid: record.ssid || null,
        status: record.status,
        createdAt: record.createdAt,
      },
    });
  }

  const action =
    body.action === "connect" ||
    body.action === "connect_preset" ||
    body.action === "wifi_off"
      ? (body.action as WifiCommandAction)
      : null;

  if (!action) {
    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  }

  const ssid = typeof body.ssid === "string" ? body.ssid.trim().slice(0, 32) : "";
  const password =
    typeof body.password === "string" ? body.password.slice(0, 64) : "";

  if ((action === "connect" || action === "connect_preset") && !ssid) {
    return NextResponse.json({ error: "SSID is required." }, { status: 400 });
  }

  // Keep custom SSID in list (move newly connected SSID to list if not already present)
  let nextPriority = currentList;
  if (ssid && !currentList.some((x) => x.toLowerCase() === ssid.toLowerCase())) {
    nextPriority = [ssid, ...currentList];
  }

  const record: WifiCommandRecord = {
    id: `wf_${Date.now().toString(36)}`,
    deviceId,
    action,
    ssid: action === "wifi_off" ? undefined : ssid,
    password: action === "connect" ? password : undefined,
    priority: nextPriority,
    status: "pending",
    requestedBy: auth.username || auth.email,
    createdAt: new Date().toISOString(),
    lastStandbyHeartbeatAt:
      action === "wifi_off" ? new Date().toISOString() : undefined,
  };

  const saved = await saveWifiCommand(record);
  if (!saved.ok) {
    return NextResponse.json(
      { error: saved.error || "Failed to save Wi-Fi command." },
      { status: 500 }
    );
  }

  if (action === "wifi_off") {
    await writeStandbyHeartbeat(deviceId);
  }

  return NextResponse.json({
    ok: true,
    presets: nextPriority,
    command: {
      id: record.id,
      action: record.action,
      ssid: record.ssid || null,
      status: record.status,
      createdAt: record.createdAt,
    },
  });
}
