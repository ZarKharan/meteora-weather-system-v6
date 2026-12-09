import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

interface IncomingMessage {
  role: "user" | "assistant";
  content: string;
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.AI_API_KEY || process.env.GROQ_API_KEY;
  const endpoint = (
    process.env.AI_BASE_URL || "https://api.groq.com/openai/v1"
  ).replace(/\/$/, "");
  const model =
    process.env.AI_MODEL || process.env.GROQ_MODEL || "llama-3.1-8b-instant";

  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "Asisten AI belum dikonfigurasi. Tambahkan AI_API_KEY, AI_BASE_URL, dan AI_MODEL pada environment variables server.",
      },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as {
      messages?: unknown;
      telemetryContext?: unknown;
    };

    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const safeMessages: IncomingMessage[] = rawMessages
      .filter(
        (m): m is IncomingMessage =>
          Boolean(m) &&
          typeof m === "object" &&
          ((m as IncomingMessage).role === "user" ||
            (m as IncomingMessage).role === "assistant") &&
          typeof (m as IncomingMessage).content === "string"
      )
      .slice(-10)
      .map((m) => ({
        role: m.role,
        content: m.content.slice(0, 2500),
      }));

    if (!safeMessages.length) {
      return NextResponse.json(
        { error: "Masukkan pertanyaan terlebih dahulu." },
        { status: 400 }
      );
    }

    const contextSummary =
      typeof body.telemetryContext === "string" && body.telemetryContext.trim()
        ? `\n\nDATA TELEMETRY AKTUAL DARI SUPABASE SAAT INI:\n${body.telemetryContext.trim().slice(0, 1800)}`
        : "\n\nSTATUS DATA: Belum ada data telemetry sensor aktual yang diterima dari perangkat.";

    const systemPrompt = [
      "Kamu adalah asisten teknis METEORA AIoT Weather Station berbahasa Indonesia.",
      "Aturan ketat:",
      "1. Jawab ringkas, akurat, objektif, dan teknis.",
      "2. Jangan pernah mengarang, menebak, atau menginterpolasi angka sensor jika data tidak tersedia atau bernilai null.",
      "3. Bedakan secara jelas antara: (a) hasil pengukuran aktual sensor, (b) klasifikasi cuaca berbasis aturan (rule-based), dan (c) penjelasan umum atau ketidakpastian.",
      "4. Jika perangkat offline atau belum ada data sensor, nyatakan dengan jujur bahwa data aktual belum tersedia.",
      "5. Sensor METEORA terdiri dari: SHT31 (suhu & RH), Cup Anemometer (kecepatan angin), Wind Vane (arah angin), GUVA-S12SD (radiasi UV), dan GPS u-blox NEO-M8N/NEO-M10 pada ESP32 Dev Module.",
      contextSummary,
    ].join("\n");

    const response = await fetch(`${endpoint}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_tokens: 700,
        messages: [{ role: "system", content: systemPrompt }, ...safeMessages],
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      return NextResponse.json(
        {
          error:
            data?.error?.message ||
            "Provider AI menolak permintaan. Periksa endpoint, model, dan API key.",
        },
        { status: response.status === 429 ? 429 : 502 }
      );
    }

    const reply = data?.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) {
      return NextResponse.json(
        { error: "Provider AI tidak mengembalikan jawaban." },
        { status: 502 }
      );
    }

    return NextResponse.json({ reply: reply.trim() });
  } catch {
    return NextResponse.json(
      { error: "Koneksi ke layanan AI gagal. Coba beberapa saat lagi." },
      { status: 500 }
    );
  }
}
