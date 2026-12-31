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
  Mail,
  UserRound,
} from "lucide-react";
import { createBrowserSupabase } from "@/lib/supabase/client";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    const normalizedUsername = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{4,24}$/.test(normalizedUsername)) {
      setError(
        "Username harus 4–24 karakter, hanya huruf kecil, angka, dan underscore."
      );
      setLoading(false);
      return;
    }
    if (password.length < 8) {
      setError("Kata sandi minimal 8 karakter.");
      setLoading(false);
      return;
    }
    try {
      const supabase = createBrowserSupabase();
      const redirectBase =
        typeof window !== "undefined" &&
        window.location.origin &&
        !window.location.origin.includes("localhost")
          ? window.location.origin
          : "https://meteora-weather-system-v6.vercel.app";
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          emailRedirectTo: `${redirectBase}/login`,
          data: { username: normalizedUsername, full_name: name.trim() },
        },
      });
      if (signUpError) throw signUpError;
      if (data.session) {
        window.location.href = "/dashboard";
      } else {
        setMessage(
          "Pendaftaran berhasil. Periksa email untuk konfirmasi akun, lalu masuk menggunakan username dan password."
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Pendaftaran gagal. Periksa kembali data dan konfigurasi Supabase."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="m-splash-login m-register-glass">
      <div className="v3-login-ambient" aria-hidden="true" />

      <header className="m-splash-header">
        <Link href="/login" className="m-splash-back">
          <ArrowLeft size={15} /> Kembali ke login
        </Link>
      </header>

      <div className="m-splash-stage">
        <div className="login-card v3-login-card m-login-minimal">
          <div className="m-login-brand-center">
            {message ? (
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
            <h2>{message ? "Pendaftaran Berhasil" : "METEORA"}</h2>
            <p className="m-login-sub">
              {message
                ? "Silakan verifikasi email Anda."
                : "Buat akun baru untuk akses dashboard"}
            </p>
          </div>

          {message ? (
            <div className="register-success">
              <p>{message}</p>
              <Link className="login-submit" href="/login">
                <span>Ke halaman login</span>
                <span>→</span>
              </Link>
            </div>
          ) : (
            <form onSubmit={submit} className="register-form">
              <label htmlFor="reg-name">Nama lengkap</label>
              <div className="login-input">
                <UserRound size={17} />
                <input
                  id="reg-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder="Nama lengkap"
                  disabled={loading}
                />
              </div>

              <label htmlFor="reg-email">Email</label>
              <div className="login-input">
                <Mail size={17} />
                <input
                  id="reg-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="nama@email.com"
                  disabled={loading}
                />
              </div>

              <label htmlFor="reg-user">Username</label>
              <div className="login-input">
                <UserRound size={17} />
                <input
                  id="reg-user"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  minLength={4}
                  maxLength={24}
                  placeholder="4–24 karakter (a-z, 0-9, _)"
                  disabled={loading}
                />
              </div>

              <label htmlFor="reg-pass">Kata sandi</label>
              <div className="login-input">
                <LockKeyhole size={17} />
                <input
                  id="reg-pass"
                  type={showPass ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  placeholder="Minimal 8 karakter"
                  disabled={loading}
                />
                <button
                  type="button"
                  className="show-password"
                  onClick={() => setShowPass(!showPass)}
                  aria-label={
                    showPass ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
                  }
                >
                  {showPass ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>

              {error && (
                <div className="login-error" role="alert">
                  {error}
                </div>
              )}

              <button className="login-submit" disabled={loading} type="submit">
                <span className="v3-login-btn-inner">
                  {loading && <LoaderCircle size={15} className="spin" />}
                  {loading ? "Mendaftarkan…" : "Daftarkan akun"}
                </span>
                <span>→</span>
              </button>

              <div className="signup-prompt">
                Sudah punya akun? <Link href="/login">Masuk sekarang</Link>
              </div>
              <div className="login-disclaimer">
                Akun disimpan di Supabase Authentication. Email digunakan untuk
                konfirmasi dan pemulihan akun.
              </div>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
