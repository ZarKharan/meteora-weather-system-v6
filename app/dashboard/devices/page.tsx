"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BatteryCharging,
  Check,
  LoaderCircle,
  MapPin,
  Plus,
  Radio,
  RefreshCw,
  Trash2,
  Wifi,
  X,
} from "lucide-react";
import DashboardShell from "@/components/DashboardShell";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { DEFAULT_DEVICE_ID } from "@/lib/telemetry/constants";
import {
  formatTimestamp,
  loadDashboardSettings,
  saveDashboardSettings,
} from "@/lib/telemetry/utils";

interface DeviceItem {
  deviceId: string;
  name: string;
  location: string;
  notes: string;
  createdAt: string;
  online: boolean;
  wifiSsid: string | null;
  batteryVoltage: number | null;
  lastSeenAt: string | null;
}

export default function DevicesPage() {
  const router = useRouter();
  const [devices, setDevices] = useState<DeviceItem[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState(DEFAULT_DEVICE_ID);
  const [isAdmin, setIsAdmin] = useState(false);
  const [accessToken, setAccessToken] = useState("");
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deviceIdInput, setDeviceIdInput] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [locationInput, setLocationInput] = useState("");
  const [notesInput, setNotesInput] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const fetchDevices = useCallback(async (token: string) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/devices", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const json = (await res.json()) as {
        devices?: DeviceItem[];
        isAdmin?: boolean;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Gagal memuat perangkat.");
      setDevices(json.devices ?? []);
      setIsAdmin(Boolean(json.isAdmin));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat daftar perangkat."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const saved = loadDashboardSettings();
    setActiveDeviceId(saved.deviceId || DEFAULT_DEVICE_ID);

    let alive = true;
    createBrowserSupabase()
      .auth.getSession()
      .then(({ data }) => {
        if (!alive) return;
        const token = data.session?.access_token;
        if (!token) {
          window.location.replace("/login");
          return;
        }
        setAccessToken(token);
        void fetchDevices(token);
      })
      .catch(() => {
        if (alive) window.location.replace("/login");
      });

    return () => {
      alive = false;
    };
  }, [fetchDevices]);

  function selectDevice(devId: string) {
    const current = loadDashboardSettings();
    saveDashboardSettings({ ...current, deviceId: devId });
    setActiveDeviceId(devId);
    setNotice(`Perangkat aktif diubah ke ${devId}. Membuka Dashboard…`);
    window.setTimeout(() => {
      router.push("/dashboard");
    }, 350);
  }

  async function handleAddDevice(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken || submitting) return;
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/devices", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          deviceId: deviceIdInput.trim(),
          name: nameInput.trim(),
          location: locationInput.trim(),
          notes: notesInput.trim(),
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) throw new Error(json.error || "Gagal menambah perangkat.");
      setDeviceIdInput("");
      setNameInput("");
      setLocationInput("");
      setNotesInput("");
      setShowAdd(false);
      setNotice("Perangkat baru berhasil ditambahkan.");
      await fetchDevices(accessToken);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menambah perangkat baru."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteDevice(devId: string) {
    if (!accessToken || !confirm(`Hapus perangkat "${devId}" dari daftar?`)) return;
    setError("");
    setNotice("");
    try {
      const res = await fetch(
        `/api/devices?deviceId=${encodeURIComponent(devId)}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) throw new Error(json.error || "Gagal menghapus perangkat.");
      if (activeDeviceId === devId) {
        const current = loadDashboardSettings();
        saveDashboardSettings({ ...current, deviceId: DEFAULT_DEVICE_ID });
        setActiveDeviceId(DEFAULT_DEVICE_ID);
      }
      setNotice(`Perangkat ${devId} dihapus.`);
      await fetchDevices(accessToken);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menghapus perangkat."
      );
    }
  }

  return (
    <DashboardShell
      title="Daftar Perangkat"
      subtitle="Kelola stasiun cuaca METEORA dan tambahkan unit baru untuk ekspansi jaringan sensor."
      actions={
        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            className="m-btn m-btn-secondary"
            disabled={loading || !accessToken}
            onClick={() => {
              if (accessToken) void fetchDevices(accessToken);
            }}
          >
            <RefreshCw size={14} className={loading ? "spin" : ""} /> Muat Ulang
          </button>
          {isAdmin && (
            <button
              type="button"
              className="m-btn m-btn-primary"
              onClick={() => {
                setShowAdd(true);
                setError("");
                setNotice("");
              }}
            >
              <Plus size={14} /> Add Device
            </button>
          )}
        </div>
      }
    >
      {notice && <div className="users-notice">{notice}</div>}
      {error && (
        <div className="m-alert m-alert-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <section className="m-panel" style={{ padding: 32, textAlign: "center" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <LoaderCircle size={16} className="spin" /> Memuat daftar perangkat…
          </span>
        </section>
      ) : (
        <div className="m-devices-grid">
          {devices.map((dev) => {
            const isSelected = dev.deviceId === activeDeviceId;
            return (
              <article
                key={dev.deviceId}
                className={`m-panel m-device-card ${isSelected ? "is-selected" : ""}`}
              >
                <div className="m-device-head">
                  <div className="m-device-title">
                    <span className={`m-status-dot ${dev.online ? "online" : "offline"}`} />
                    <div>
                      <h3>{dev.name}</h3>
                      <code>{dev.deviceId}</code>
                    </div>
                  </div>
                  <span className={`m-badge ${dev.online ? "good" : "neutral"}`}>
                    {dev.online ? "Live" : "Offline"}
                  </span>
                </div>

                <div className="m-device-meta">
                  <span>
                    <MapPin size={13} /> {dev.location || "—"}
                  </span>
                  <span>
                    <Wifi size={13} /> {dev.online && dev.wifiSsid ? dev.wifiSsid : "Wi-Fi Off"}
                  </span>
                  <span>
                    <BatteryCharging size={13} />{" "}
                    {dev.batteryVoltage !== null
                      ? `${dev.batteryVoltage.toFixed(2)} V`
                      : "—"}
                  </span>
                </div>

                {dev.notes && <p className="m-device-notes">{dev.notes}</p>}

                <div className="m-device-foot">
                  <small>
                    {dev.lastSeenAt
                      ? `Terakhir: ${formatTimestamp(dev.lastSeenAt)}`
                      : "Belum ada telemetry"}
                  </small>
                  <div className="m-device-actions">
                    <button
                      type="button"
                      className={`m-btn ${isSelected ? "m-btn-secondary" : "m-btn-primary"}`}
                      onClick={() => selectDevice(dev.deviceId)}
                    >
                      {isSelected ? (
                        <>
                          <Check size={13} /> Aktif
                        </>
                      ) : (
                        <>
                          <Radio size={13} /> Pantau
                        </>
                      )}
                    </button>
                    {isAdmin && dev.deviceId !== DEFAULT_DEVICE_ID && (
                      <button
                        type="button"
                        className="icon-action danger"
                        aria-label={`Hapus ${dev.deviceId}`}
                        onClick={() => void handleDeleteDevice(dev.deviceId)}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {showAdd && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowAdd(false);
          }}
        >
          <form className="staff-modal" onSubmit={handleAddDevice}>
            <div className="modal-heading">
              <div>
                <span className="stat-icon blue">
                  <Radio size={18} />
                </span>
                <h2>Add Device</h2>
                <p>Daftarkan unit ESP32 METEORA baru untuk dipantau di dashboard.</p>
              </div>
              <button
                type="button"
                className="icon-action"
                onClick={() => setShowAdd(false)}
              >
                <X size={18} />
              </button>
            </div>
            <label>
              Device ID (samakan dengan #define DEVICE_ID di firmware)
              <input
                value={deviceIdInput}
                onChange={(e) => setDeviceIdInput(e.target.value)}
                placeholder="contoh: Meteora_2"
                pattern="[A-Za-z0-9_-]{2,48}"
                required
                disabled={submitting}
              />
            </label>
            <label>
              Nama Perangkat
              <input
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="contoh: METEORA Unit 2 (Rooftop)"
                required
                disabled={submitting}
              />
            </label>
            <label>
              Lokasi Penempatan
              <input
                value={locationInput}
                onChange={(e) => setLocationInput(e.target.value)}
                placeholder="contoh: Gedung IoT Telkom University"
                disabled={submitting}
              />
            </label>
            <label>
              Catatan (opsional)
              <input
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                placeholder="contoh: Sensor lengkap + baterai 2S"
                disabled={submitting}
              />
            </label>
            <div className="modal-actions">
              <button
                type="button"
                className="m-btn m-btn-secondary"
                onClick={() => setShowAdd(false)}
              >
                Batal
              </button>
              <button
                type="submit"
                className="m-btn m-btn-primary"
                disabled={submitting}
              >
                {submitting ? (
                  <LoaderCircle size={14} className="spin" />
                ) : (
                  <Check size={14} />
                )}{" "}
                Simpan Perangkat
              </button>
            </div>
          </form>
        </div>
      )}
    </DashboardShell>
  );
}
