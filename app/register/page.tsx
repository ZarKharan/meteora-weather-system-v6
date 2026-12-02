"use client";
import Link from "next/link";
import { useState } from "react";
import { CloudSun, UserRound, Mail, LockKeyhole, ArrowLeft } from "lucide-react";
import { createBrowserSupabase } from "@/lib/supabase/client";

export default function RegisterPage() {
  const [name,setName]=useState(""); const [email,setEmail]=useState("");
  const [username,setUsername]=useState(""); const [password,setPassword]=useState("");
  const [error,setError]=useState(""); const [message,setMessage]=useState("");
  const [loading,setLoading]=useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(""); setMessage(""); setLoading(true);
    const normalizedUsername=username.trim().toLowerCase();
    if (!/^[a-z0-9_]{4,24}$/.test(normalizedUsername)) {
      setError("Username harus 4–24 karakter, hanya huruf kecil, angka, dan underscore."); setLoading(false); return;
    }
    if (password.length < 8) { setError("Kata sandi minimal 8 karakter."); setLoading(false); return; }
    try {
      const supabase=createBrowserSupabase();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(), password,
        options: { data: { username: normalizedUsername, full_name: name.trim() } }
      });
      if (signUpError) throw signUpError;
      if (data.session) {
        window.location.href="/dashboard";
      } else {
        setMessage("Pendaftaran berhasil. Periksa email untuk konfirmasi akun, lalu masuk menggunakan username dan password.");
      }
    } catch(err) {
      setError(err instanceof Error ? err.message : "Pendaftaran gagal. Periksa kembali data dan konfigurasi Supabase.");
    } finally { setLoading(false); }
  }

  return <main className="register-page"><div className="register-card"><Link href="/login" className="login-back"><ArrowLeft size={16}/> Kembali ke login</Link><div className="register-icon"><CloudSun size={28}/></div><span className="login-eyebrow">GABUNG METEORA</span><h1>Buat akun baru</h1><p>Daftarkan akun untuk masuk ke ruang pemantauan METEORA.</p>{message?<div className="register-success"><b>Pendaftaran berhasil.</b><p>{message}</p><Link className="login-submit" href="/login">Ke halaman login →</Link></div>:<form onSubmit={submit} className="register-form"><label>Nama lengkap</label><div className="login-input"><UserRound size={17}/><input value={name} onChange={e=>setName(e.target.value)} required placeholder="Nama lengkap"/></div><label>Email</label><div className="login-input"><Mail size={17}/><input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="nama@email.com"/></div><label>Username</label><div className="login-input"><UserRound size={17}/><input value={username} onChange={e=>setUsername(e.target.value)} required minLength={4} maxLength={24} placeholder="4–24 karakter (a-z, 0-9, _)"/></div><label>Kata sandi</label><div className="login-input"><LockKeyhole size={17}/><input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={8} placeholder="Minimal 8 karakter"/></div>{error&&<div className="login-error">{error}</div>}<button className="login-submit" disabled={loading}>{loading?"Mendaftarkan…":"Daftarkan akun →"}</button><small className="register-note">Akun disimpan di Supabase Authentication. Email digunakan untuk konfirmasi dan pemulihan akun.</small></form>}</div></main>;
}
