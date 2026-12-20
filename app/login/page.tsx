"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  UserRound,
} from "lucide-react";
import { createBrowserSupabase } from "@/lib/supabase/client";

export default function LoginPage() {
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
      setError(
        "Username harus 4–24 karakter (huruf kecil, angka, atau underscore)."
      );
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
    <main className="m-splash-login m-register-glass">
      <div className="v3-login-ambient" aria-hidden="true" />

      <header className="m-splash-header">
        <Link href="/" className="m-splash-back">
          <ArrowLeft size={15} /> Beranda
        </Link>
      </header>

      <div className="m-splash-stage">
        <div
          className={`login-card v3-login-card m-login-minimal ${
            authSuccess ? "is-success" : ""
          }`}
        >
          {/* Centered Crisp METEORA Emblem + Wordmark (Replaces Lock Icon) */}
          <div className="m-login-brand-center">
            {authSuccess ? (
              <div className="m-login-ok-ring">
                <CheckCircle2 size={30} />
              </div>
            ) : (
              <img
                src="/icon.svg"
                alt="Logo METEORA"
                width={54}
                height={54}
                className="m-login-emblem"
              />
            )}
            <h2>{authSuccess ? "Membuka Dashboard…" : "METEORA"}</h2>
            <p className="m-login-sub">
              {authSuccess
                ? "Sesi terverifikasi."
                : "Masuk ke dashboard pemantauan cuaca"}
            </p>
          </div>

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
              />
              <button
                type="button"
                className="show-password"
                onClick={() => setShow(!show)}
                aria-label={
                  show ? "Sembunyikan password" : "Tampilkan password"
                }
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
            >
              <span className="v3-login-btn-inner">
                {loading && !authSuccess && (
                  <LoaderCircle size={15} className="spin" />
                )}
                {authSuccess
                  ? "Berhasil masuk"
                  : loading
                  ? "Memverifikasi…"
                  : "Masuk"}
              </span>
              <span>→</span>
            </button>
          </form>

          <div className="signup-prompt">
            Belum punya akun? <Link href="/register">Daftar</Link>
          </div>
        </div>
      </div>
    </main>
  );
}
