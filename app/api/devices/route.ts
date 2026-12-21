import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isAdminAccount } from "@/lib/auth/roles";
import {
  buildSupabaseServiceHeaders,
  getSupabaseServerEnv,
  sanitizeDeviceId,
} from "@/lib/supabase/server-rest";
import {
  DEFAULT_DEVICE_ID,
  DEVICE_ONLINE_TIMEOUT_SEC,
} from "@/lib/telemetry/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CONTROL_BUCKET = "meteora-control";
const REGISTRY_FILE = "devices-registry.json";

interface RegisteredDevice {
  deviceId: string;
  name: string;
  location: string;
  notes: string;
  createdAt: string;
}

const DEFAULT_DEVICES: RegisteredDevice[] = [
  {
    deviceId: DEFAULT_DEVICE_ID,
    name: "METEORA Unit 1",
    location: "Purwokerto, Banyumas",
    notes: "Stasiun utama ESP32 + SHT31 + Anemometer + Wind Vane + GUVA + GPS",
    createdAt: "2026-11-25T00:00:00.000Z",
  },
];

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

function getAdminClient() {
  const { base, serviceKey } = getSupabaseServerEnv();
  if (!base || !serviceKey) return null;
  return createClient(base, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function loadRegistry(): Promise<RegisteredDevice[]> {
  const admin = getAdminClient();
  if (!admin) return DEFAULT_DEVICES;
  try {
    const { data, error } = await admin.storage
      .from(CONTROL_BUCKET)
      .download(REGISTRY_FILE);
    if (error || !data) return DEFAULT_DEVICES;
    const parsed = JSON.parse(await data.text()) as RegisteredDevice[];
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_DEVICES;
    return parsed;
  } catch {
    return DEFAULT_DEVICES;
  }
}

async function saveRegistry(devices: RegisteredDevice[]): Promise<{ ok: boolean; error?: string }> {
  const admin = getAdminClient();
  if (!admin) return { ok: false, error: "Konfigurasi Supabase server belum lengkap." };
  try {
    const { data: bucket } = await admin.storage.getBucket(CONTROL_BUCKET);
    if (!bucket) {
      await admin.storage.createBucket(CONTROL_BUCKET, {
        public: false,
        fileSizeLimit: 65536,
      });
    }
    const { error } = await admin.storage
      .from(CONTROL_BUCKET)
      .upload(REGISTRY_FILE, Buffer.from(JSON.stringify(devices), "utf8"), {
        contentType: "application/json",
        upsert: true,
      });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch {
    return { ok: false, error: "Gagal menyimpan daftar perangkat." };
  }
}

export async function GET(req: NextRequest) {
  const auth = await authenticateCaller(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const registry = await loadRegistry();
  const { base, serviceKey } = getSupabaseServerEnv();

  // Fetch recent telemetry rows to determine live status & auto-discover active device_ids
  const latestByDevice = new Map<
    string,
    {
      created_at: string;
      device_on: boolean;
      wifi_connected: boolean;
      wifi_ssid: string | null;
      battery_voltage: number | null;
    }
  >();

  if (base && serviceKey) {
    try {
      const res = await fetch(
        `${base}/rest/v1/meteora_telemetry?select=device_id,created_at,device_on,wifi_connected,wifi_ssid,battery_voltage&order=created_at.desc&limit=200`,
        {
          headers: buildSupabaseServiceHeaders(serviceKey),
          cache: "no-store",
        }
      );
      if (res.ok) {
        const rows = (await res.json()) as Array<{
          device_id: string;
          created_at: string;
          device_on: boolean;
          wifi_connected: boolean;
          wifi_ssid: string | null;
          battery_voltage: number | null;
        }>;
        for (const r of rows) {
          if (!r.device_id || latestByDevice.has(r.device_id)) continue;
          latestByDevice.set(r.device_id, {
            created_at: r.created_at,
            device_on: r.device_on,
            wifi_connected: r.wifi_connected,
            wifi_ssid: r.wifi_ssid ?? null,
            battery_voltage: r.battery_voltage ?? null,
          });
        }
      }
    } catch {
      // non-fatal
    }
  }

  const mergedMap = new Map<string, RegisteredDevice>();
  for (const d of registry) {
    mergedMap.set(d.deviceId, d);
  }
  latestByDevice.forEach((info, devId) => {
    if (!mergedMap.has(devId)) {
      mergedMap.set(devId, {
        deviceId: devId,
        name: devId,
        location: "Terdeteksi otomatis",
        notes: "Perangkat terdeteksi dari telemetry Supabase",
        createdAt: info.created_at,
      });
    }
  });

  const nowMs = Date.now();
  const devices: Array<
    RegisteredDevice & {
      online: boolean;
      wifiSsid: string | null;
      batteryVoltage: number | null;
      lastSeenAt: string | null;
    }
  > = [];

  mergedMap.forEach((d) => {
    const live = latestByDevice.get(d.deviceId);
    const ageSec = live
      ? (nowMs - new Date(live.created_at).getTime()) / 1000
      : null;
    const online = Boolean(
      live &&
        ageSec !== null &&
        ageSec <= DEVICE_ONLINE_TIMEOUT_SEC &&
        live.device_on !== false
    );
    devices.push({
      ...d,
      online,
      wifiSsid: live?.wifi_ssid ?? null,
      batteryVoltage: live?.battery_voltage ?? null,
      lastSeenAt: live?.created_at ?? null,
    });
  });

  return NextResponse.json({
    isAdmin: auth.isAdmin,
    devices,
  });
}

export async function POST(req: NextRequest) {
  const auth = await authenticateCaller(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  if (!auth.isAdmin) {
    return NextResponse.json(
      { error: "Penambahan perangkat khusus Administrator." },
      { status: 403 }
    );
  }

  let body: { deviceId?: string; name?: string; location?: string; notes?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 });
  }

  const rawId = (body.deviceId || "").trim();
  if (!/^[A-Za-z0-9_-]{2,48}$/.test(rawId)) {
    return NextResponse.json(
      { error: "Device ID harus 2–48 karakter (huruf, angka, _, -)." },
      { status: 400 }
    );
  }

  const deviceId = sanitizeDeviceId(rawId);
  const registry = await loadRegistry();
  if (registry.some((d) => d.deviceId.toLowerCase() === deviceId.toLowerCase())) {
    return NextResponse.json(
      { error: `Perangkat "${deviceId}" sudah terdaftar.` },
      { status: 409 }
    );
  }

  const nextDevice: RegisteredDevice = {
    deviceId,
    name: (body.name || deviceId).trim().slice(0, 64),
    location: (body.location || "Belum ditentukan").trim().slice(0, 80),
    notes: (body.notes || "").trim().slice(0, 160),
    createdAt: new Date().toISOString(),
  };

  const saved = await saveRegistry([...registry, nextDevice]);
  if (!saved.ok) {
    return NextResponse.json(
      { error: saved.error || "Gagal menyimpan perangkat baru." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, device: nextDevice }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = await authenticateCaller(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  if (!auth.isAdmin) {
    return NextResponse.json(
      { error: "Penghapusan perangkat khusus Administrator." },
      { status: 403 }
    );
  }

  const deviceId = (new URL(req.url).searchParams.get("deviceId") || "").trim();
  if (!deviceId || deviceId === DEFAULT_DEVICE_ID) {
    return NextResponse.json(
      { error: "Perangkat utama tidak dapat dihapus." },
      { status: 400 }
    );
  }

  const registry = await loadRegistry();
  const next = registry.filter(
    (d) => d.deviceId.toLowerCase() !== deviceId.toLowerCase()
  );
  const saved = await saveRegistry(next.length > 0 ? next : DEFAULT_DEVICES);
  if (!saved.ok) {
    return NextResponse.json(
      { error: saved.error || "Gagal menghapus perangkat." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, deviceId });
}
