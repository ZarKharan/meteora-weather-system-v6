"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CloudSun,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { createBrowserSupabase } from "@/lib/supabase/client";
import Meteora3DStation from "@/components/Meteora3DStation";

export default function LoginPage() {
  const [showLogin, setShowLogin] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [authSuccess, setAuthSuccess] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const cleanUsername = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{4,24}$/.test(cleanUsername)) {
      setError("Username harus 4–24 karakter (huruf kecil, angka, atau underscore).");
      return;
    }
    if (password.length < 6) {
      setError("Masukkan kata sandi yang valid.");
      return;
    }

    setLoading(true);
    try {
      const lookup = await fetch(
        `/api/auth/username?username=${encodeURIComponent(cleanUsername)}`
      );
      const result = await lookup.json();
      if (!lookup.ok) {
        throw new Error(result.error || "Username tidak ditemukan.");
      }

      const supabase = createBrowserSupabase();
      const { data, error: signInError } =
        await supabase.auth.signInWithPassword({
          email: result.email,
          password,
        });

      if (signInError || !data.session) {
        throw signInError || new Error("Autentikasi gagal.");
      }

      setAuthSuccess(true);
      window.setTimeout(() => {
        window.location.href = "/dashboard";
      }, 450);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Login gagal. Periksa username dan password Anda."
      );
      setLoading(false);
      setAuthSuccess(false);
    }
  }

  return (
    <main className={`m-splash-login ${showLogin ? "is-form-open" : ""}`}>
      <div className="v3-login-ambient" aria-hidden="true" />

      {/* Top Navigation Overlay */}
      <header className="m-splash-header">
        <Link href="/" className="m-splash-back">
          <ArrowLeft size={15} /> Beranda
        </Link>
        <div className="m-splash-logo-pill">
          <Image
            src="/images/meteora-logo.png"
            alt="Logo METEORA"
            width={136}
            height={42}
            priority
          />
        </div>
      </header>

      <div className="m-splash-stage">
        {/* Fullscreen 3D Hardware Showcase (glides smoothly left when Masuk is clicked) */}
        <section className="m-splash-hero" aria-label="Visualisasi 3D Alat METEORA">
          <div className="m-splash-station-wrap">
            <Meteora3DStation />
          </div>

          <div className="m-splash-copy">
            <span className="eyebrow">
              <i className="eyebrow-dot" /> KELOMPOK 5 · TELKOM UNIVERSITY PURWOKERTO
            </span>
            <h1>
              METEORA <em>Portable AIoT Weather Station</em>
            </h1>
            <p className="m-splash-sub">
              Pemantauan cuaca real-time berbasis ESP32, sensor suhu, kelembapan,
              angin, UV, dan GPS terintegrasi AI.
            </p>

            {!showLogin && (
              <div className="m-splash-cta-row">
                <button
                  type="button"
                  className="m-splash-enter-btn"
                  onClick={() => setShowLogin(true)}
                >
                  <span>Masuk</span>
                  <ArrowRight size={18} />
                </button>
              </div>
            )}

            <div className="login-points m-splash-badges">
              <span>
                <ShieldCheck size={15} /> Supabase Auth
              </span>
              <span>
                <CloudSun size={15} /> Realtime AIoT Telemetry
              </span>
            </div>
          </div>
        </section>

        {/* Smooth Sliding Frosted-Glass Login Panel */}
        <section
          className="m-splash-form-panel"
          aria-hidden={!showLogin}
        >
          <div className={`login-card v3-login-card ${authSuccess ? "is-success" : ""}`}>
            <button
              type="button"
              className="m-splash-back-3d"
              onClick={() => setShowLogin(false)}
            >
              <ArrowLeft size={14} /> Kembali ke tampilan alat 3D
            </button>

            <div className="login-card-icon">
              {authSuccess ? (
                <CheckCircle2 size={24} />
              ) : (
                <LockKeyhole size={23} />
              )}
            </div>
            <span className="login-eyebrow">
              {authSuccess ? "AUTENTIKASI BERHASIL" : "AKSES PLATFORM"}
            </span>
            <h2>{authSuccess ? "Membuka Dashboard…" : "Masuk ke METEORA"}</h2>
            <p>
              {authSuccess
                ? "Sesi Supabase terverifikasi. Mengalihkan ke ruang pemantauan."
                : "Masuk sebagai admin atau operator menggunakan username dan kata sandi."}
            </p>

            <form onSubmit={submit} noValidate>
              <label htmlFor="username">Username</label>
              <div className="login-input">
                <UserRound size={17} />
                <input
                  id="username"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username"
                  required
                  minLength={4}
                  disabled={loading || authSuccess}
                  tabIndex={showLogin ? 0 : -1}
                />
              </div>

              <label htmlFor="password">Password</label>
              <div className="login-input">
                <LockKeyhole size={17} />
                <input
                  id="password"
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  required
                  disabled={loading || authSuccess}
                  tabIndex={showLogin ? 0 : -1}
                />
                <button
                  type="button"
                  className="show-password"
                  onClick={() => setShow(!show)}
                  aria-label={show ? "Sembunyikan password" : "Tampilkan password"}
                  tabIndex={showLogin ? 0 : -1}
                >
                  {show ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>

              {error && (
                <div className="login-error" role="alert">
                  {error}
                </div>
              )}

              <button
                className="login-submit"
                disabled={loading || authSuccess}
                type="submit"
                tabIndex={showLogin ? 0 : -1}
              >
                <span className="v3-login-btn-inner">
                  {loading && !authSuccess && (
                    <LoaderCircle size={15} className="spin" />
                  )}
                  {authSuccess
                    ? "Berhasil masuk"
                    : loading
                    ? "Memverifikasi sesi Supabase…"
                    : "Masuk ke Dashboard"}
                </span>
                <span>→</span>
              </button>
            </form>

            <div className="signup-prompt">
              Belum punya akun? <Link href="/register">Daftar sekarang</Link>
            </div>
            <div className="login-disclaimer">
              Autentikasi dikelola penuh oleh Supabase Authentication. Akses
              dashboard dilindungi verifikasi sesi aktif.
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
