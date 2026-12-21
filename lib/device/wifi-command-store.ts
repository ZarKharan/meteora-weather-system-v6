import { createClient } from "@supabase/supabase-js";
import { getSupabaseServerEnv, sanitizeDeviceId } from "@/lib/supabase/server-rest";

const CONTROL_BUCKET = "meteora-control";
const PENDING_TTL_MS = 15 * 60 * 1000;

export type WifiCommandAction = "connect" | "connect_preset" | "wifi_off";

export interface WifiCommandRecord {
  id: string;
  deviceId: string;
  action: WifiCommandAction;
  ssid?: string;
  password?: string;
  status: "pending" | "delivered";
  requestedBy: string;
  createdAt: string;
  deliveredAt?: string;
}

export const PRESET_WIFI_SSIDS = [
  "TelU-Connect",
  "TelU-Guest",
  "home",
  "V",
];

function getAdminClient() {
  const { base, serviceKey } = getSupabaseServerEnv();
  if (!base || !serviceKey) return null;
  return createClient(base, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function commandFilePath(deviceId: string): string {
  return `wifi-cmd-${sanitizeDeviceId(deviceId)}.json`;
}

async function ensureControlBucket() {
  const admin = getAdminClient();
  if (!admin) return null;
  const { data } = await admin.storage.getBucket(CONTROL_BUCKET);
  if (!data) {
    await admin.storage.createBucket(CONTROL_BUCKET, {
      public: false,
      fileSizeLimit: 32768,
    });
  }
  return admin;
}

export async function getWifiCommand(
  deviceId: string
): Promise<WifiCommandRecord | null> {
  const admin = getAdminClient();
  if (!admin) return null;
  try {
    const { data, error } = await admin.storage
      .from(CONTROL_BUCKET)
      .download(commandFilePath(deviceId));
    if (error || !data) return null;
    const text = await data.text();
    return JSON.parse(text) as WifiCommandRecord;
  } catch {
    return null;
  }
}

export async function saveWifiCommand(
  record: WifiCommandRecord
): Promise<{ ok: boolean; error?: string }> {
  try {
    const admin = await ensureControlBucket();
    if (!admin) {
      return { ok: false, error: "Konfigurasi Supabase server belum lengkap." };
    }
    const payload = Buffer.from(JSON.stringify(record), "utf8");
    const { error } = await admin.storage
      .from(CONTROL_BUCKET)
      .upload(commandFilePath(record.deviceId), payload, {
        contentType: "application/json",
        upsert: true,
      });
    if (error) {
      return { ok: false, error: error.message || "Gagal menyimpan perintah Wi-Fi." };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Gagal menyimpan perintah Wi-Fi ke server." };
  }
}

export async function consumePendingWifiCommand(deviceId: string): Promise<{
  id: string;
  action: WifiCommandAction;
  ssid?: string;
  password?: string;
} | null> {
  try {
    const current = await getWifiCommand(deviceId);
    if (!current || current.status !== "pending") return null;

    const ageMs = Date.now() - new Date(current.createdAt).getTime();
    if (!Number.isFinite(ageMs) || ageMs > PENDING_TTL_MS) {
      return null;
    }

    // Mark delivered (strip password once delivered for security)
    const delivered: WifiCommandRecord = {
      ...current,
      password: undefined,
      status: "delivered",
      deliveredAt: new Date().toISOString(),
    };
    await saveWifiCommand(delivered);

    return {
      id: current.id,
      action: current.action,
      ssid: current.ssid,
      password: current.password,
    };
  } catch {
    return null;
  }
}
