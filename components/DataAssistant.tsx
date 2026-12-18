"use client";

import { FormEvent, useEffect, useState } from "react";
import { Database, LoaderCircle, Send, Trash2 } from "lucide-react";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { formatTimestamp } from "@/lib/telemetry/utils";

interface TraceMeta {
  device_id: string;
  source: string;
  latest_timestamp: string | null;
  analysis_period: string;
  records_used: number;
  parameters: string[];
  data_availability: "live" | "stale" | "partial" | "empty";
}

interface DataMessage {
  role: "user" | "assistant";
  content: string;
  trace?: TraceMeta;
}

const QUICK_QUESTIONS = [
  "Berdasarkan data sekarang, hujan berapa jam lagi datang?",
  "Berapa status baterai dan estimasi ketahanannya?",
  "Berapa suhu terakhir yang dibaca METEORA?",
  "Berapa frekuensi anemometer sekarang?",
  "Kapan terakhir perangkat mengirim data?",
  "Apakah sensor GPS sudah mendapatkan fix?",
  "Bagaimana perubahan suhu selama 24 jam?",
  "Bandingkan kondisi cuaca hari ini dengan kemarin",
];

const DATA_ASSISTANT_SESSION_KEY = "meteora-data-assistant-history-v1";
const INITIAL_DATA_MESSAGES: DataMessage[] = [
  {
    role: "assistant",
    content:
      "Halo. Saya AI Data Assistant METEORA (tanpa Gemini API key). Seluruh jawaban diambil langsung dari query terverifikasi pada tabel Supabase public.meteora_telemetry. Pilih pertanyaan cepat di bawah atau ketik pertanyaan Anda.",
  },
];

export default function DataAssistant({ deviceId }: { deviceId: string }) {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<DataMessage[]>(INITIAL_DATA_MESSAGES);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(DATA_ASSISTANT_SESSION_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as DataMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) setMessages(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        DATA_ASSISTANT_SESSION_KEY,
        JSON.stringify(messages.slice(-20))
      );
    } catch {
      // ignore storage errors
    }
  }, [messages]);

  async function ask(questionText: string) {
    const text = questionText.trim();
    if (!text || busy) return;

    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setInput("");
    setBusy(true);

    try {
      const {
        data: { session },
      } = await createBrowserSupabase().auth.getSession();
      if (!session) {
        throw new Error("Sesi login tidak aktif. Silakan masuk kembali.");
      }

      const res = await fetch("/api/assistant/data", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ question: text, device_id: deviceId }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal menganalisis data telemetry.");
      }

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.answer,
          trace: data.trace,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            err instanceof Error
              ? err.message
              : "Terjadi kesalahan saat membaca data METEORA.",
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void ask(input);
  }

  const availLabel = (a: TraceMeta["data_availability"]) => {
    switch (a) {
      case "live":
        return "Live";
      case "stale":
        return "Historis (Offline)";
      case "partial":
        return "Parsial";
      default:
        return "Kosong";
    }
  };

  return (
    <div className="v3-assistant-wrap">
      <div className="v3-chip-row">
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            className="v3-quick-chip"
            disabled={busy}
            onClick={() => void ask(q)}
          >
            {q}
          </button>
        ))}
      </div>

      <div className="m-ai-messages v3-chat-scroll">
        {messages.map((m, i) => (
          <div key={i} className={`m-ai-msg ${m.role}`}>
            {m.role === "assistant" && (
              <span className="m-ai-badge">
                <Database size={12} /> METEORA Data Engine
              </span>
            )}
            <p>{m.content}</p>
            {m.trace && (
              <div className="v3-trace-box">
                <span>
                  Sumber: <b>{m.trace.source}</b> ({m.trace.device_id})
                </span>
                <span>
                  Periode: <b>{m.trace.analysis_period}</b> · Record:{" "}
                  <b>{m.trace.records_used}</b>
                </span>
                <span>
                  Status: <b>{availLabel(m.trace.data_availability)}</b> ·
                  Update:{" "}
                  <b>
                    {m.trace.latest_timestamp
                      ? formatTimestamp(m.trace.latest_timestamp)
                      : "Belum ada"}
                  </b>
                </span>
              </div>
            )}
          </div>
        ))}
        {busy && (
          <div className="m-ai-msg assistant">
            <span className="m-ai-badge">
              <LoaderCircle className="spin" size={12} /> Mengambil &
              menganalisis data Supabase…
            </span>
          </div>
        )}
      </div>

      <form onSubmit={onSubmit} className="m-ai-form">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Tanya data sensor (mis. Berapa frekuensi anemometer sekarang?)"
          aria-label="Pertanyaan AI Data Assistant"
        />
        <button
          type="button"
          className="m-btn m-btn-secondary"
          title="Bersihkan riwayat"
          onClick={() =>
            setMessages([
              {
                role: "assistant",
                content:
                  "Riwayat dibersihkan. Silakan ajukan pertanyaan baru mengenai data sensor METEORA.",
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
        >
          <Send size={14} />
          <span>Tanya</span>
        </button>
      </form>
    </div>
  );
}
