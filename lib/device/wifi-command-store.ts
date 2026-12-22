import { createClient } from "@supabase/supabase-js";
import { getSupabaseServerEnv, sanitizeDeviceId } from "@/lib/supabase/server-rest";

const CONTROL_BUCKET = "meteora-control";
const PENDING_TTL_MS = 10 * 60 * 1000;

export type WifiCommandAction = "connect" | "connect_preset" | "wifi_off";

export interface WifiCommandRecord {
  id: string;
  deviceId: string;
  action: WifiCommandAction;
  ssid?: string;
  password?: string;
  priority?: string[];
  status: "pending" | "delivered";
  requestedBy: string;
  createdAt: string;
  deliveredAt?: string;
  lastStandbyHeartbeatAt?: string;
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
    const admin = getAdminClient();
    if (!admin) {
      return { ok: false, error: "Konfigurasi Supabase server belum lengkap." };
    }
    const payload = Buffer.from(JSON.stringify(record), "utf8");
    let { error } = await admin.storage
      .from(CONTROL_BUCKET)
      .upload(commandFilePath(record.deviceId), payload, {
        contentType: "application/json",
        upsert: true,
      });

    // Only create bucket on first-ever run (avoids extra getBucket RTT on every write)
    if (error && error.message?.toLowerCase().includes("bucket")) {
      await admin.storage.createBucket(CONTROL_BUCKET, {
        public: false,
        fileSizeLimit: 32768,
      });
      const retry = await admin.storage
        .from(CONTROL_BUCKET)
        .upload(commandFilePath(record.deviceId), payload, {
          contentType: "application/json",
          upsert: true,
        });
      error = retry.error;
    }

    if (error) {
      return { ok: false, error: error.message || "Gagal menyimpan perintah Wi-Fi." };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Gagal menyimpan perintah Wi-Fi ke server." };
  }
}

/**
 * Ultra-fast 1-RTT read of pending command (no blocking write during device poll).
 * Device deduplicates by `id` and confirms delivery once telemetry arrives on the target SSID.
 */
export async function peekPendingWifiCommand(deviceId: string): Promise<{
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

export async function consumePendingWifiCommand(deviceId: string): Promise<{
  id: string;
  action: WifiCommandAction;
  ssid?: string;
  password?: string;
} | null> {
  return peekPendingWifiCommand(deviceId);
}

export async function markWifiCommandDelivered(
  deviceId: string,
  connectedSsid?: string | null
): Promise<void> {
  try {
    const current = await getWifiCommand(deviceId);
    if (!current || current.status !== "pending") return;
    if (
      (current.action === "connect" || current.action === "connect_preset") &&
      current.ssid &&
      connectedSsid &&
      current.ssid.toLowerCase() !== connectedSsid.toLowerCase()
    ) {
      return;
    }
    await saveWifiCommand({
      ...current,
      password: undefined,
      status: "delivered",
      deliveredAt: new Date().toISOString(),
    });
  } catch {
    // non-fatal
  }
}
