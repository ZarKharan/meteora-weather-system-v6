"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Eye, EyeOff, LockKeyhole, UserRound, CloudSun, ShieldCheck } from "lucide-react";
import { createBrowserSupabase } from "@/lib/supabase/client";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(""); setLoading(true);
    try {
      const lookup = await fetch(`/api/auth/username?username=${encodeURIComponent(username.trim().toLowerCase())}`);
      const result = await lookup.json();
      if (!lookup.ok) throw new Error(result.error || "Username tidak ditemukan.");
      const supabase = createBrowserSupabase();
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: result.email, password });
      if (signInError) throw signInError;
      window.location.href = "/dashboard";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login gagal. Periksa username dan password.");
      setLoading(false);
    }
  }

  return <main className="login-page"><div className="login-left"><Link href="/" className="login-back"><ArrowLeft size={16}/> Kembali ke beranda</Link><div className="login-brand"><Image src="/images/meteora-logo.png" alt="Logo METEORA" width={210} height={65}/><span>PORTABLE AIoT WEATHER STATION</span></div><div className="login-promo"><span className="eyebrow"><i className="eyebrow-dot"/> PLATFORM PENGAMATAN</span><h1>Data lingkungan,<br/><em>dalam satu pandangan.</em></h1><p>Masuk untuk menjelajahi dashboard METEORA, peta pengamatan, grafik historis, dan pratinjau prediksi.</p><div className="login-points"><span><ShieldCheck size={16}/> Akses akun</span><span><CloudSun size={16}/> Monitoring cuaca</span></div><div className="login-landscape-grid"><article className="landscape-rice"><span>Sawah & pertanian</span></article><article className="landscape-mountain"><span>Pegunungan</span></article><article className="landscape-home"><span>Halaman rumah</span></article><article className="landscape-road"><span>Pinggir jalan</span></article></div></div><div className="login-bottom">METEORA · PORTABLE AIoT WEATHER STATION</div></div><div className="login-right"><div className="login-card"><div className="login-card-icon"><LockKeyhole size={23}/></div><span className="login-eyebrow">SELAMAT DATANG</span><h2>Masuk ke platform</h2><p>Masuk menggunakan username dan kata sandi METEORA.</p><form onSubmit={submit}><label htmlFor="username">Username</label><div className="login-input"><UserRound size={17}/><input id="username" autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)} placeholder="Masukkan username" required minLength={4}/></div><label htmlFor="password">Password</label><div className="login-input"><LockKeyhole size={17}/><input id="password" type={show?"text":"password"} autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Masukkan password" required/><button type="button" className="show-password" onClick={()=>setShow(!show)} aria-label="Tampilkan password">{show?<EyeOff size={17}/>:<Eye size={17}/>}</button></div>{error&&<div className="login-error">{error}</div>}<button className="login-submit" disabled={loading}>{loading?"Memeriksa…":"Masuk ke Dashboard"} <span>→</span></button></form><div className="signup-prompt">Belum punya akun? <Link href="/register">Daftar sekarang</Link></div><div className="login-disclaimer">Akun dikelola oleh Supabase Authentication. Username digunakan untuk masuk, sedangkan email digunakan untuk verifikasi akun.</div></div><Link href="/" className="login-footer-link">← Kembali ke METEORA</Link></div></main>;
}
