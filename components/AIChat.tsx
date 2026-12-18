"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  Bot,
  Check,
  Copy,
  LoaderCircle,
  Send,
  Trash2,
} from "lucide-react";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { DEFAULT_DEVICE_ID } from "@/lib/telemetry/constants";

type Message = {
  role: "user" | "assistant";
  content: string;
  model?: string;
};

interface ModelOption {
  id: string;
  label: string;
  tier: string;
  description: string;
}

interface AIChatProps {
  deviceId?: string;
  telemetryContext?: string;
}

const DEFAULT_MODELS: ModelOption[] = [
  {
    id: "gemini-3-flash-preview",
    label: "Gemini 3 Flash Preview + Prediksi Telemetry",
    tier: "utama",
    description: "Model Gemini 3 Flash terbaru dengan konteks prediksi Supabase.",
  },
  {
    id: "meteora-predictor-v1",
    label: "METEORA Predictive AI (Prediksi Cuaca Lokal)",
    tier: "utama",
    description: "Prediksi hujan, suhu 3 jam, & baterai langsung dari Supabase.",
  },
  {
    id: "gemini-3.1-pro-preview",
    label: "Gemini 3.1 Pro Preview (Alternatif)",
    tier: "alternatif",
    description: "Penalaran mendalam Gemini 3.",
  },
  {
    id: "gemini-2.5-flash",
    label: "Gemini 2.5 Flash (Stabil)",
    tier: "utama",
    description: "Seimbang dan stabil.",
  },
  {
    id: "gemini-2.5-flash-lite",
    label: "Gemini 2.5 Flash-Lite (Ringan)",
    tier: "ringan",
    description: "Respons paling cepat.",
  },
];

const PREDICTIVE_PROMPTS = [
  "Berdasarkan data sekarang, hujan berapa jam lagi datang?",
  "Prediksi kondisi cuaca & suhu 3 jam ke depan",
  "Berapa lama lagi baterai perangkat bertahan?",
  "Analisis tren angin, UV, dan kenyamanan udara saat ini",
];

const CHAT_SESSION_KEY = "meteora-gemini-chat-history-v1";
const INITIAL_GEMINI_MESSAGES: Message[] = [
  {
    role: "assistant",
    content:
      "Halo. Saya Live Chat AI METEORA (terhubung langsung ke telemetry & tren Supabase). Anda bisa memilih model Gemini atau METEORA Predictive AI untuk memprediksi potensi hujan, cuaca 3 jam ke depan, atau sisa daya baterai.",
  },
];

export default function AIChat({ deviceId = DEFAULT_DEVICE_ID, telemetryContext }: AIChatProps) {
  const [models, setModels] = useState<ModelOption[]>(DEFAULT_MODELS);
  const [selectedModel, setSelectedModel] = useState("gemini-3-flash-preview");
  const [includeContext, setIncludeContext] = useState(true);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>(INITIAL_GEMINI_MESSAGES);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(CHAT_SESSION_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Message[];
        if (Array.isArray(parsed) && parsed.length > 0) setMessages(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        CHAT_SESSION_KEY,
        JSON.stringify(messages.slice(-24))
      );
    } catch {
      // ignore storage errors
    }
  }, [messages]);

  useEffect(() => {
    let alive = true;
    fetch("/api/chat", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!alive) return;
        if (Array.isArray(j.models) && j.models.length > 0) {
          setModels(j.models as ModelOption[]);
        }
        if (typeof j.defaultModel === "string") {
          setSelectedModel(j.defaultModel);
        }
      })
      .catch(() => {
        // fallback to DEFAULT_MODELS
      });
    return () => {
      alive = false;
    };
  }, []);

  async function sendQuestion(rawText: string) {
    const text = rawText.trim();
    if (!text || busy) return;

    const next: Message[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setBusy(true);

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (includeContext || selectedModel === "meteora-predictor-v1") {
        try {
          const {
            data: { session },
          } = await createBrowserSupabase().auth.getSession();
          if (session?.access_token) {
            headers.Authorization = `Bearer ${session.access_token}`;
          }
        } catch {
          // proceed with passed telemetryContext if browser session lookup fails
        }
      }

      const res = await fetch("/api/chat", {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: selectedModel,
          device_id: deviceId,
          messages: next.slice(-10).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          telemetryContext: includeContext ? telemetryContext || "" : "",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Layanan AI belum dapat dihubungi.");
      }
      setMessages((old) => [
        ...old,
        {
          role: "assistant",
          content: data.reply,
          model: data.model || selectedModel,
        },
      ]);
    } catch (err) {
      setMessages((old) => [
        ...old,
        {
          role: "assistant",
          content:
            err instanceof Error
              ? err.message
              : "Terjadi kesalahan saat menghubungi Live Chat AI.",
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  function send(e: FormEvent) {
    e.preventDefault();
    void sendQuestion(input);
  }

  async function copyReply(idx: number, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      window.setTimeout(() => setCopiedIdx(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className="m-ai-box" aria-label="Gemini Live Chat METEORA">
      <div className="v3-gemini-bar">
        <label className="v3-model-select">
          <span>Model Gemini</span>
          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            disabled={busy}
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>

        <label className="v3-ctx-toggle">
          <input
            type="checkbox"
            checked={includeContext}
            onChange={(e) => setIncludeContext(e.target.checked)}
          />
          <span>Sertakan data & prediksi Supabase</span>
        </label>
      </div>

      <div className="v3-chip-row">
        {PREDICTIVE_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            className="v3-quick-chip"
            disabled={busy}
            onClick={() => void sendQuestion(q)}
          >
            {q}
          </button>
        ))}
      </div>

      <div className="m-ai-messages v3-chat-scroll">
        {messages.map((m, i) => (
          <div key={i} className={`m-ai-msg ${m.role}`}>
            {m.role === "assistant" && (
              <div className="v3-msg-top">
                <span className="m-ai-badge">
                  <Bot size={12} /> {m.model || "Gemini Live"}
                </span>
                <button
                  type="button"
                  className="v3-copy-mini"
                  onClick={() => void copyReply(i, m.content)}
                  aria-label="Salin jawaban"
                >
                  {copiedIdx === i ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copiedIdx === i ? "Tersalin" : "Salin"}</span>
                </button>
              </div>
            )}
            <p>{m.content}</p>
          </div>
        ))}
        {busy && (
          <div className="m-ai-msg assistant">
            <span className="m-ai-badge">
              <LoaderCircle className="spin" size={12} /> Memproses ({selectedModel})…
            </span>
          </div>
        )}
      </div>

      <form onSubmit={send} className="m-ai-form">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Tanyakan kalibrasi sensor, analisis tren, atau teknis ESP32…"
          aria-label="Pertanyaan untuk Gemini Live Chat"
        />
        <button
          type="button"
          className="m-btn m-btn-secondary"
          title="Bersihkan percakapan"
          onClick={() =>
            setMessages([
              {
                role: "assistant",
                content:
                  "Percakapan dibersihkan. Silakan ajukan pertanyaan baru.",
              },
            ])
          }
        >
          <Trash2 size={14} />
        </button>
        <button
          type="submit"
          className="m-btn m-btn-primary"
          disabled={busy || !input.trim()}
          aria-label="Kirim pesan"
        >
          <Send size={14} />
          <span>Kirim</span>
        </button>
      </form>

      <p className="m-ai-footnote">
        Layanan ini terpisah dari AI Data Assistant. API key Gemini disimpan
        eksklusif di server dan tidak pernah dikirim ke browser.
      </p>
    </div>
  );
}
