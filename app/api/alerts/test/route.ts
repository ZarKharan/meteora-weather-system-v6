import { NextRequest, NextResponse } from "next/server";
import {
  isTelegramConfigured,
  sendTelegramMessage,
} from "@/lib/alerts/telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ configured: isTelegramConfigured() });
}

export async function POST(req: NextRequest) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const accessToken = req.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();

  if (!accessToken || !base || !anonKey) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const authRes = await fetch(`${base}/auth/v1/user`, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
    });
    if (!authRes.ok) {
      return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
    }
  } catch {
    return NextResponse.json(
      { error: "Gagal memvalidasi sesi." },
      { status: 502 }
    );
  }

  const res = await sendTelegramMessage(
    "✅ <b>[METEORA] Tes Notifikasi Telegram Berhasil!</b>\nAlert otomatis aktif untuk baterai lemah (&lt;6.5V), UV sangat tinggi (≥8), angin kencang (≥10 m/s), dan suhu ekstrem (≥37°C)."
  );

  if (!res.ok) {
    return NextResponse.json(
      { ok: false, error: res.error || "Gagal mengirim pesan Telegram." },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true });
}
