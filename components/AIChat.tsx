"use client";

import { FormEvent, useState } from "react";
import { Bot, LoaderCircle, Send } from "lucide-react";

type Message = {
  role: "user" | "assistant";
  content: string;
};

interface AIChatProps {
  telemetryContext?: string;
}

export default function AIChat({ telemetryContext }: AIChatProps) {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content:
        "Halo. Saya asisten teknis METEORA. Saya dapat membantu menjelaskan pembacaan sensor aktual yang tersedia di dashboard, status perangkat, serta spesifikasi sensor. Jika data belum tersedia, saya tidak akan mengarang angka.",
    },
  ]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;

    const next: Message[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setBusy(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: next.slice(-10),
          telemetryContext: telemetryContext || "",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Layanan AI belum dapat dihubungi.");
      }
      setMessages((old) => [
        ...old,
        { role: "assistant", content: data.reply },
      ]);
    } catch (err) {
      setMessages((old) => [
        ...old,
        {
          role: "assistant",
          content:
            err instanceof Error
              ? err.message
              : "Terjadi kesalahan saat menghubungi layanan AI.",
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="m-ai-box" aria-label="Asisten Teknis METEORA">
      <div className="m-ai-messages">
        {messages.map((m, i) => (
          <div key={i} className={`m-ai-msg ${m.role}`}>
            {m.role === "assistant" && (
              <span className="m-ai-badge">
                <Bot size={13} /> METEORA AI
              </span>
            )}
            <p>{m.content}</p>
          </div>
        ))}
        {busy && (
          <div className="m-ai-msg assistant">
            <span className="m-ai-badge">
              <LoaderCircle className="spin" size={13} /> Memproses…
            </span>
          </div>
        )}
      </div>

      <form onSubmit={send} className="m-ai-form">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Tanyakan interpretasi data sensor aktual, kalibrasi, atau status perangkat…"
          aria-label="Pertanyaan untuk Asisten METEORA"
        />
        <button
          type="submit"
          className="m-btn m-btn-primary"
          disabled={busy || !input.trim()}
          aria-label="Kirim pesan"
        >
          <Send size={15} />
          <span>Kirim</span>
        </button>
      </form>

      <p className="m-ai-footnote">
        Asisten hanya merujuk pada telemetry aktual yang diterima dari Supabase.
        Penjelasan AI bukan pengganti verifikasi kalibrasi atau prakiraan cuaca
        resmi.
      </p>
    </div>
  );
}
