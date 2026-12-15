import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface AiModelOption {
  id: string;
  label: string;
  tier: "utama" | "alternatif" | "ringan";
  description: string;
}

/**
 * Centralized, verified Gemini model whitelist (no per-request dynamic discovery).
 */
const AI_MODEL_OPTIONS: ReadonlyArray<AiModelOption> = [
  {
    id: "gemini-3-flash-preview",
    label: "Gemini 3 Flash Preview (Rekomendasi)",
    tier: "utama",
    description: "Model Gemini 3 Flash terbaru yang terverifikasi pada API key.",
  },
  {
    id: "gemini-3.1-pro-preview",
    label: "Gemini 3.1 Pro Preview (Alternatif)",
    tier: "alternatif",
    description: "Penalaran mendalam generasi Gemini 3.",
  },
  {
    id: "gemini-2.5-flash",
    label: "Gemini 2.5 Flash (Stabil)",
    tier: "utama",
    description: "Seimbang antara kecepatan dan ketepatan analisis teknis.",
  },
  {
    id: "gemini-2.5-flash-lite",
    label: "Gemini 2.5 Flash-Lite (Ringan)",
    tier: "ringan",
    description: "Respons paling cepat dan hemat kuota.",
  },
];

const ALLOWED_MODEL_IDS = new Set(AI_MODEL_OPTIONS.map((m) => m.id));
const DEFAULT_MODEL_ID = "gemini-3-flash-preview";

interface IncomingMessage {
  role: "user" | "assistant";
  content: string;
}

export async function GET() {
  const configured = Boolean(
    process.env.GEMINI_API_KEY?.trim() ||
      process.env.AI_API_KEY?.trim() ||
      process.env.GROQ_API_KEY?.trim()
  );
  return NextResponse.json({
    configured,
    provider: process.env.GEMINI_API_KEY?.trim() ? "gemini" : "openai-compatible",
    defaultModel: DEFAULT_MODEL_ID,
    models: AI_MODEL_OPTIONS,
  });
}

export async function POST(req: NextRequest) {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const fallbackKey = (process.env.AI_API_KEY || process.env.GROQ_API_KEY)?.trim();

  if (!geminiKey && !fallbackKey) {
    return NextResponse.json(
      {
        error:
          "Gemini Live Chat belum dikonfigurasi. Tambahkan GEMINI_API_KEY di Environment Variables server. Gunakan AI Data Assistant untuk bertanya langsung ke database METEORA tanpa API key.",
      },
      { status: 503 }
    );
  }

  let body: {
    messages?: unknown;
    telemetryContext?: unknown;
    model?: unknown;
  };
  try {
    body = (await req.json()) as {
      messages?: unknown;
      telemetryContext?: unknown;
      model?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Body JSON tidak valid." }, { status: 400 });
  }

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
    .slice(-12)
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

  const requestedModel =
    typeof body.model === "string" && ALLOWED_MODEL_IDS.has(body.model.trim())
      ? body.model.trim()
      : DEFAULT_MODEL_ID;

  const contextSummary =
    typeof body.telemetryContext === "string" && body.telemetryContext.trim()
      ? `\n\nDATA TELEMETRY AKTUAL DARI SUPABASE SAAT INI:\n${body.telemetryContext.trim().slice(0, 2000)}`
      : "\n\nSTATUS DATA: Konteks telemetry tidak disertakan atau belum tersedia.";

  const systemInstruction = [
    "Kamu adalah asisten teknis METEORA AIoT Weather Station berbahasa Indonesia.",
    "Aturan ketat:",
    "1. Jawab ringkas, akurat, objektif, dan praktis.",
    "2. Jangan pernah mengarang, menebak, atau menginterpolasi angka sensor jika data tidak tersedia atau bernilai null.",
    "3. Bedakan secara jelas antara: (a) pengukuran aktual sensor Supabase, (b) estimasi/klasifikasi berbasis aturan, dan (c) penjelasan teknis umum.",
    "4. Jika perangkat offline atau data tidak tersedia, nyatakan secara jujur.",
    "5. Hardware METEORA: ESP32 Dev Module, SHT31 (suhu & RH), Cup Anemometer, Wind Vane, GUVA-S12SD (UV), dan GPS u-blox NEO-M8N/M10.",
    contextSummary,
  ].join("\n");

  try {
    if (geminiKey) {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(requestedModel)}:generateContent?key=${encodeURIComponent(geminiKey)}`;

      const contents = safeMessages.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));

      const res = await fetch(geminiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents,
          generationConfig: {
            temperature: 0.35,
            maxOutputTokens: 900,
          },
        }),
        cache: "no-store",
      });

      const data = await res.json();
      if (!res.ok) {
        return NextResponse.json(
          {
            error:
              data?.error?.message ||
              `Gemini API mengembalikan status ${res.status}. Coba pilih model lain (mis. Gemini 2.5 Flash-Lite).`,
          },
          { status: res.status === 429 ? 429 : 502 }
        );
      }

      const parts = data?.candidates?.[0]?.content?.parts;
      const reply = Array.isArray(parts)
        ? parts
            .map((p: { text?: string }) => (typeof p?.text === "string" ? p.text : ""))
            .join("")
            .trim()
        : "";

      if (!reply) {
        return NextResponse.json(
          { error: "Gemini tidak mengembalikan teks jawaban." },
          { status: 502 }
        );
      }

      return NextResponse.json({ reply, model: requestedModel });
    }

    // OpenAI-compatible fallback if GEMINI_API_KEY is absent but AI_API_KEY is configured
    const endpoint = (
      process.env.AI_BASE_URL || "https://api.groq.com/openai/v1"
    ).replace(/\/$/, "");
    const model =
      process.env.AI_MODEL || process.env.GROQ_MODEL || "llama-3.1-8b-instant";

    const r = await fetch(`${endpoint}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${fallbackKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.35,
        max_tokens: 700,
        messages: [
          { role: "system", content: systemInstruction },
          ...safeMessages,
        ],
      }),
      cache: "no-store",
    });

    const data = await r.json();
    if (!r.ok) {
      return NextResponse.json(
        { error: data?.error?.message || "Provider AI menolak permintaan." },
        { status: r.status === 429 ? 429 : 502 }
      );
    }

    const reply = data?.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) {
      return NextResponse.json(
        { error: "Provider AI tidak memberikan jawaban." },
        { status: 502 }
      );
    }

    return NextResponse.json({ reply: reply.trim(), model });
  } catch {
    return NextResponse.json(
      { error: "Koneksi ke layanan Gemini Live Chat gagal. Coba beberapa saat lagi." },
      { status: 500 }
    );
  }
}
