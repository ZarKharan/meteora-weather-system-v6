import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const username = new URL(request.url).searchParams.get("username")?.trim().toLowerCase();
  if (!username || !/^[a-z0-9_]{4,24}$/.test(username)) {
    return NextResponse.json({ error: "Format username tidak valid." }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return NextResponse.json({ error: "Konfigurasi autentikasi server belum lengkap." }, { status: 500 });
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await admin
    .from("meteora_profiles")
    .select("email")
    .eq("username", username)
    .maybeSingle();

  if (error) return NextResponse.json({ error: "Gagal memeriksa username." }, { status: 500 });
  if (!data?.email) return NextResponse.json({ error: "Username tidak ditemukan." }, { status: 404 });
  return NextResponse.json({ email: data.email });
}
