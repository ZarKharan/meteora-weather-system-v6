"use client";

import { useEffect, useState } from "react";
import {
  Database,
  Palette,
  Radio,
  Save,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import DashboardShell from "@/components/DashboardShell";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { isAdminAccount } from "@/lib/auth/roles";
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
  const [roleChecked, setRoleChecked] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [form, setForm] = useState<DashboardSettings>(DEFAULT_SETTINGS);
  const [saved, setSaved] = useState(false);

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
        const uname =
          typeof data.user.user_metadata?.username === "string"
            ? data.user.user_metadata.username
            : "";
        setIsAdmin(isAdminAccount({ username: uname, email: data.user.email }));
        setRoleChecked(true);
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

    return () => {
      alive = false;
    };
  }, []);

  if (roleChecked && !isAdmin) {
    return (
      <DashboardShell
        title="Pengaturan"
        subtitle="Halaman ini hanya tersedia untuk Administrator METEORA."
      >
        <section className="m-panel" style={{ padding: 28, textAlign: "center" }}>
          <ShieldCheck size={32} style={{ margin: "0 auto 12px", opacity: 0.7 }} />
          <h3 style={{ margin: "0 0 8px" }}>Akses Khusus Administrator</h3>
          <p style={{ margin: "0 0 18px", opacity: 0.78 }}>
            Akun Staf dapat mengakses seluruh halaman monitoring, grafik, peta, dan laporan.
          </p>
          <Link href="/dashboard" className="m-btn m-btn-primary">
            Kembali ke Dashboard
          </Link>
        </section>
      </DashboardShell>
    );
  }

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
