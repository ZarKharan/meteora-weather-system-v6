"use client";

import { useEffect, useState } from "react";
import {
  Bell,
  Database,
  Palette,
  Radio,
  Save,
  Send,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import DashboardShell from "@/components/DashboardShell";
import { createBrowserSupabase } from "@/lib/supabase/client";
import {
  DEFAULT_SETTINGS,
  REFRESH_INTERVAL_OPTIONS,
} from "@/lib/telemetry/constants";
import type { DashboardSettings } from "@/lib/telemetry/types";
import {
  loadDashboardSettings,
  saveDashboardSettings,
} from "@/lib/telemetry/utils";

export default function SettingsPage() {
  const [displayName, setDisplayName] = useState("Pengguna METEORA");
  const [email, setEmail] = useState("");
  const [form, setForm] = useState<DashboardSettings>(DEFAULT_SETTINGS);
  const [saved, setSaved] = useState(false);
  const [tgConfigured, setTgConfigured] = useState<boolean | null>(null);
  const [tgTesting, setTgTesting] = useState(false);
  const [tgMsg, setTgMsg] = useState("");

  useEffect(() => {
    let alive = true;
    createBrowserSupabase()
      .auth.getUser()
      .then(({ data }) => {
        if (!alive) return;
        if (!data.user) {
          window.location.replace("/login");
          return;
        }
        setEmail(data.user.email || "");
        setDisplayName(
          String(
            data.user.user_metadata?.full_name ||
              data.user.user_metadata?.username ||
              "Pengguna METEORA"
          )
        );
      })
      .catch(() => {
        if (alive) window.location.replace("/login");
      });

    setForm(loadDashboardSettings());

    fetch("/api/alerts/test")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive && d && typeof d.configured === "boolean") {
          setTgConfigured(d.configured);
        }
      })
      .catch(() => {});

    return () => {
      alive = false;
    };
  }, []);

  function handleSave() {
    const clean: DashboardSettings = {
      ...form,
      deviceId: form.deviceId.trim() || DEFAULT_SETTINGS.deviceId,
    };
    setForm(clean);
    saveDashboardSettings(clean);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2000);
  }

  async function handleTestTelegram() {
    setTgTesting(true);
    setTgMsg("");
    try {
      const { data } = await createBrowserSupabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        setTgMsg("Sesi login tidak ditemukan.");
        return;
      }
      const res = await fetch("/api/alerts/test", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.ok) {
        setTgMsg("Pesan tes berhasil terkirim ke Telegram!");
      } else {
        setTgMsg(json.error || "Gagal mengirim pesan tes Telegram.");
      }
    } catch {
      setTgMsg("Gagal menghubungi server.");
    } finally {
      setTgTesting(false);
    }
  }

  return (
    <DashboardShell
      title="Pengaturan Sistem"
      subtitle="Konfigurasi perangkat target, interval penyegaran telemetry, kalibrasi tampilan, dan preferensi akun."
    >
      <div className="settings-grid">
        <section className="settings-card">
          <div className="settings-card-title">
            <span>
              <Radio size={18} />
            </span>
            <div>
              <h3>Konfigurasi Perangkat & Telemetry</h3>
              <p>Menentukan perangkat yang dipantau di seluruh dashboard.</p>
            </div>
          </div>

          <label>
            Device ID Target
            <input
              value={form.deviceId}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, deviceId: e.target.value }))
              }
              placeholder="METEORA-001"
            />
          </label>

          <label>
            Interval Penyegaran Otomatis
            <select
              value={form.refreshIntervalMs}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  refreshIntervalMs: Number(e.target.value),
                }))
              }
            >
              {REFRESH_INTERVAL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label>
            Catatan Kalibrasi Anemometer
            <input
              value={form.windCalibrationNote}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  windCalibrationNote: e.target.value,
                }))
              }
              placeholder="Contoh: Faktor 0.667 m/s per Hz (verified)"
            />
          </label>

          <label className="setting-switch-row">
            <span>
              <b>Sensor UV GUVA-S12SD sudah terkalibrasi</b>
              <small>
                Aktifkan hanya jika firmware telah menerapkan formula kalibrasi
                UV Index terverifikasi.
              </small>
            </span>
            <input
              type="checkbox"
              checked={form.uvCalibrated}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, uvCalibrated: e.target.checked }))
              }
            />
          </label>
        </section>

        <section className="settings-card">
          <div className="settings-card-title">
            <span>
              <Palette size={18} />
            </span>
            <div>
              <h3>Tampilan & Preferensi</h3>
              <p>Tema antarmuka dan kepadatan tata letak.</p>
            </div>
          </div>

          <div className="m-alert m-alert-info" style={{ marginBottom: 12 }}>
            Tema antarmuka aktif secara <strong>otomatis mengikuti mode perangkat</strong>{" "}
            (Dark / Light) pada OS atau browser Anda.
          </div>

          <label className="setting-switch-row" style={{ marginTop: 14 }}>
            <span>
              <b>Notifikasi status perangkat</b>
              <small>Tampilkan peringatan ketika perangkat offline.</small>
            </span>
            <input
              type="checkbox"
              checked={form.notifications}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  notifications: e.target.checked,
                }))
              }
            />
          </label>

          <label className="setting-switch-row">
            <span>
              <b>Tampilan ringkas</b>
              <small>Mengurangi jarak antar panel.</small>
            </span>
            <input
              type="checkbox"
              checked={form.compact}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, compact: e.target.checked }))
              }
            />
          </label>
        </section>

        <section className="settings-card">
          <div className="settings-card-title">
            <span>
              <UserRound size={18} />
            </span>
            <div>
              <h3>Profil Akun</h3>
              <p>Informasi dari sesi Supabase Auth yang aktif.</p>
            </div>
          </div>
          <label>
            Nama Tampilan
            <input value={displayName} readOnly />
          </label>
          <label>
            Email Akun
            <input value={email} readOnly />
          </label>
        </section>

        <section className="settings-card">
          <div className="settings-card-title">
            <span>
              <ShieldCheck size={18} />
            </span>
            <div>
              <h3>Keamanan & Arsitektur Data</h3>
              <p>Status penyimpanan preferensi dan autentikasi.</p>
            </div>
          </div>
          <div className="setting-info-row">
            <Database size={17} />
            <span>
              <b>Telemetry Sensor</b>
              <small>
                Disimpan terpusat pada Supabase (<code>public.meteora_telemetry</code>).
              </small>
            </span>
          </div>
          <div className="setting-info-row">
            <ShieldCheck size={17} />
            <span>
              <b>Autentikasi & RLS</b>
              <small>
                Supabase Auth untuk pengguna; <code>x-device-token</code>{" "}
                terpisah khusus ESP32.
              </small>
            </span>
          </div>
        </section>

        <section className="m-panel">
          <div className="m-panel-head">
            <div className="m-panel-title-icon">
              <span className="m-icon-badge">
                <Bell size={16} />
              </span>
              <div>
                <h2>Notifikasi Alert Telegram</h2>
                <p>
                  Status:{" "}
                  <strong>
                    {tgConfigured === null
                      ? "Memeriksa…"
                      : tgConfigured
                      ? "Aktif (Siap Kirim)"
                      : "Belum Dikonfigurasi"}
                  </strong>
                </p>
              </div>
            </div>
          </div>

          <div className="m-form-stack">
            <p style={{ fontSize: 13, color: "var(--m-text-muted)", margin: 0 }}>
              Peringatan otomatis dikirim ke Telegram saat baterai 2S &lt; 6.5V,
              UV ≥ 8, angin ≥ 10 m/s, atau suhu ≥ 37°C (jeda 15 menit per alert).
              Set <code>TELEGRAM_BOT_TOKEN</code> &amp;{" "}
              <code>TELEGRAM_CHAT_ID</code> di Vercel Environment Variables.
            </p>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                className="m-btn m-btn-secondary"
                onClick={() => void handleTestTelegram()}
                disabled={tgTesting}
              >
                <Send size={14} />{" "}
                {tgTesting ? "Mengirim…" : "Kirim Tes Telegram"}
              </button>
              {tgMsg && (
                <span style={{ fontSize: 12.5, color: "var(--m-text)" }}>
                  {tgMsg}
                </span>
              )}
            </div>
          </div>
        </section>
      </div>

      <div className="settings-save-row" style={{ justifyContent: "flex-start", gap: 14, paddingBottom: 24 }}>
        <button
          type="button"
          className="m-btn m-btn-primary"
          onClick={handleSave}
        >
          <Save size={15} /> {saved ? "Tersimpan" : "Simpan Pengaturan"}
        </button>
        <span>
          {saved
            ? "Pengaturan berhasil disimpan."
            : "Klik simpan untuk menerapkan perubahan."}
        </span>
      </div>
    </DashboardShell>
  );
}
