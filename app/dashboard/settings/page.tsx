"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Database,
  Moon,
  Palette,
  Radio,
  Save,
  ShieldCheck,
  Sun,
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
  const [theme, setTheme] = useState<"light" | "dark">("light");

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

    const t = localStorage.getItem("meteora-theme");
    if (t === "dark" || t === "light") setTheme(t);
    setForm(loadDashboardSettings());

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

  function changeTheme(next: "light" | "dark") {
    setTheme(next);
    document.documentElement.dataset.theme = next;
    localStorage.setItem("meteora-theme", next);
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

          <div className="theme-choice-row">
            <button
              type="button"
              className={`theme-choice light-choice ${theme === "light" ? "chosen" : ""}`}
              onClick={() => changeTheme("light")}
            >
              <Sun size={20} />
              <b>Mode Terang</b>
              <small>Putih bersih & hijau hutan</small>
              {theme === "light" && <Check size={16} />}
            </button>
            <button
              type="button"
              className={`theme-choice dark-choice ${theme === "dark" ? "chosen" : ""}`}
              onClick={() => changeTheme("dark")}
            >
              <Moon size={20} />
              <b>Mode Gelap</b>
              <small>Dark navy & kontras tinggi</small>
              {theme === "dark" && <Check size={16} />}
            </button>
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

      <div className="settings-save-row">
        <span>
          {saved
            ? "Pengaturan berhasil disimpan."
            : "Klik simpan untuk menerapkan perubahan."}
        </span>
        <button
          type="button"
          className="m-btn m-btn-primary"
          onClick={handleSave}
        >
          <Save size={15} /> {saved ? "Tersimpan" : "Simpan Pengaturan"}
        </button>
      </div>
    </DashboardShell>
  );
}
