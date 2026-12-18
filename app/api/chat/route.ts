import { NextRequest, NextResponse } from "next/server";
import {
  queryTelemetryRows,
  sanitizeDeviceId,
  verifyUserSession,
} from "@/lib/supabase/server-rest";
import {
  buildDeterministicPredictiveReply,
  buildPredictiveReport,
} from "@/lib/telemetry/predictive-model";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface AiModelOption {
  id: string;
  label: string;
  tier: "utama" | "alternatif" | "ringan";
  description: string;
}

/**
 * Centralized, verified AI model whitelist (no per-request dynamic discovery).
 */
const AI_MODEL_OPTIONS: ReadonlyArray<AiModelOption> = [
  {
    id: "gemini-3-flash-preview",
    label: "Gemini 3 Flash Preview + Prediksi Telemetry",
    tier: "utama",
    description: "Model Gemini 3 Flash terbaru dengan konteks prediksi cuaca & data Supabase real-time.",
  },
  {
    id: "meteora-predictor-v1",
    label: "METEORA Predictive AI (Prediksi Cuaca Lokal)",
    tier: "utama",
    description: "Model prediksi cuaca & daya baterai lokal berbasis tren Supabase & titik embun Magnus (tanpa kuota eksternal).",
  },
  {
    id: "gemini-3.1-pro-preview",
    label: "Gemini 3.1 Pro Preview (Alternatif)",
    tier: "alternatif",
    description: "Penalaran mendalam generasi Gemini 3 dengan konteks prediksi METEORA.",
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

const LOCAL_PREDICTOR_MODEL_ID = "meteora-predictor-v1";
const ALLOWED_MODEL_IDS = new Set(AI_MODEL_OPTIONS.map((m) => m.id));
const DEFAULT_MODEL_ID = "gemini-3-flash-preview";

interface IncomingMessage {
  role: "user" | "assistant";
  content: string;
}

export async function GET() {
  const hasExternalKey = Boolean(
    process.env.GEMINI_API_KEY?.trim() ||
      process.env.AI_API_KEY?.trim() ||
      process.env.GROQ_API_KEY?.trim()
  );
  return NextResponse.json({
    configured: true,
    externalAiConfigured: hasExternalKey,
    provider: process.env.GEMINI_API_KEY?.trim()
      ? "gemini"
      : hasExternalKey
      ? "openai-compatible"
      : "meteora-predictor",
    defaultModel: hasExternalKey ? DEFAULT_MODEL_ID : LOCAL_PREDICTOR_MODEL_ID,
    models: AI_MODEL_OPTIONS,
  });
}

export async function POST(req: NextRequest) {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const fallbackKey = (process.env.AI_API_KEY || process.env.GROQ_API_KEY)?.trim();

  let body: {
    messages?: unknown;
    telemetryContext?: unknown;
    model?: unknown;
    device_id?: unknown;
  };
  try {
    body = (await req.json()) as {
      messages?: unknown;
      telemetryContext?: unknown;
      model?: unknown;
      device_id?: unknown;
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
      : geminiKey || fallbackKey
      ? DEFAULT_MODEL_ID
      : LOCAL_PREDICTOR_MODEL_ID;

  const deviceId = sanitizeDeviceId(
    typeof body.device_id === "string" ? body.device_id : undefined
  );

  // Pull real live + 48h historical telemetry from Supabase when user session token is provided
  let predictiveContext = "";
  let predictiveReport: ReturnType<typeof buildPredictiveReport> | null = null;
  const authHeader = req.headers.get("authorization");
  if (authHeader) {
    const session = await verifyUserSession(req);
    if (session.ok) {
      const from48hIso = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
      const [dataRes, latestAllRes] = await Promise.all([
        queryTelemetryRows({
          accessToken: session.accessToken,
          deviceId,
          eventType: "data",
          fromIso: from48hIso,
          limit: 1200,
        }),
        queryTelemetryRows({
          accessToken: session.accessToken,
          deviceId,
          eventType: "all",
          limit: 5,
        }),
      ]);

      if (!dataRes.error) {
        predictiveReport = buildPredictiveReport(
          deviceId,
          dataRes.rows,
          latestAllRes.rows
        );
        predictiveContext = predictiveReport.promptContext;
      }
    }
  }

  const lastUserQuestion =
    [...safeMessages].reverse().find((m) => m.role === "user")?.content || "";

  // Handle METEORA local predictive AI model directly from Supabase telemetry
  if (requestedModel === LOCAL_PREDICTOR_MODEL_ID) {
    if (!predictiveReport) {
      const fallbackText =
        typeof body.telemetryContext === "string" && body.telemetryContext.trim()
          ? `Model METEORA Predictive AI membutuhkan sesi login aktif agar dapat menganalisis tren historis Supabase.\n\nRingkasan telemetry yang diteruskan:\n${body.telemetryContext.trim()}`
          : "Sesi login diperlukan untuk menjalankan analisis tren historis Supabase pada METEORA Predictive AI. Silakan masuk ulang atau pastikan halaman terautentikasi.";
      return NextResponse.json({
        reply: fallbackText,
        model: LOCAL_PREDICTOR_MODEL_ID,
      });
    }

    const reply = buildDeterministicPredictiveReply(
      lastUserQuestion,
      predictiveReport
    );
    return NextResponse.json({ reply, model: LOCAL_PREDICTOR_MODEL_ID });
  }

  if (!geminiKey && !fallbackKey) {
    if (predictiveReport) {
      return NextResponse.json({
        reply:
          buildDeterministicPredictiveReply(lastUserQuestion, predictiveReport) +
          "\n\n(Mode fallback METEORA Predictive AI aktif karena GEMINI_API_KEY belum dikonfigurasi.)",
        model: LOCAL_PREDICTOR_MODEL_ID,
      });
    }
    return NextResponse.json(
      {
        error:
          "GEMINI_API_KEY belum dikonfigurasi di server. Gunakan model 'METEORA Predictive AI (Prediksi Cuaca Lokal)' atau AI Data Assistant.",
      },
      { status: 503 }
    );
  }

  const passedContext =
    typeof body.telemetryContext === "string" && body.telemetryContext.trim()
      ? body.telemetryContext.trim().slice(0, 2000)
      : "";

  const combinedContext = predictiveContext || passedContext;
  const contextSummary = combinedContext
    ? `\n\nDATA TELEMETRY & ANALISIS PREDIKTIF SUPABASE AKTUAL:\n${combinedContext}`
    : "\n\nSTATUS DATA: Konteks telemetry tidak disertakan atau belum tersedia di Supabase.";

  const systemInstruction = [
    "Kamu adalah asisten cerdas dan analis cuaca METEORA AIoT Weather Station berbahasa Indonesia.",
    "Aturan ketat:",
    "1. Jawab ringkas, terstruktur, akurat, dan mudah dipahami.",
    "2. Selalu gunakan DATA TELEMETRY & ANALISIS PREDIKTIF SUPABASE AKTUAL di bawah sebagai dasar jawaban saat pengguna bertanya tentang cuaca, hujan, suhu, angin, UV, GPS, atau baterai.",
    "3. Jika pengguna bertanya pertanyaan prediktif (misal: 'hujan berapa jam lagi datang?', 'cuaca 3 jam ke depan', 'kapan baterai habis?', 'apakah aman keluar sekarang?'), gunakan angka aktual (suhu, RH, titik embun Td, selisih T−Td, laju ΔRH/jam, ΔT/jam, angin, UV, baterai, dan ringkasan prakiraan METEORA) untuk memberikan estimasi rentang waktu atau kecenderungan yang realistis.",
    "4. Bedakan dengan jelas antara (a) angka terukur sensor SHT31/Anemometer/Wind Vane/GUVA/GPS/Baterai, dan (b) estimasi model/tren meteorologis. Ingatkan secara singkat bahwa METEORA belum memiliki sensor curah hujan/barometer fisik.",
    "5. Jangan pernah mengarang angka jika parameter pada data aktual bernilai 'tidak tersedia' atau belum ada data sama sekali — jelaskan secara jujur parameter apa yang kurang.",
    "6. Hardware METEORA: ESP32 Dev Module, SHT31 (suhu & RH), Cup Anemometer, Wind Vane, GUVA-S12SD (UV), GPS u-blox NEO, dan pemantau baterai 2S Li-Ion (GPIO 36).",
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
