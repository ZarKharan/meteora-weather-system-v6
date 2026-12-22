"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, Database, Sparkles, X } from "lucide-react";
import AIChat from "@/components/AIChat";
import DataAssistant from "@/components/DataAssistant";

export type FloatingAiTab = "data" | "gemini";

interface FloatingAIAssistantProps {
  deviceId: string;
  telemetryContext?: string;
}

const OPEN_STORAGE_KEY = "meteora-ai-dock-open";
const TAB_STORAGE_KEY = "meteora-ai-dock-tab";

export function dispatchOpenFloatingAi(tab?: FloatingAiTab) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("meteora:open-ai", { detail: { tab } })
  );
}

export default function FloatingAIAssistant({
  deviceId,
  telemetryContext,
}: FloatingAIAssistantProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<FloatingAiTab>("data");
  const hydratedRef = useRef(false);

  // Restore last open/tab state within the same browser session without clobbering it on mount
  useEffect(() => {
    try {
      const savedTab = sessionStorage.getItem(TAB_STORAGE_KEY);
      if (savedTab === "data" || savedTab === "gemini") setTab(savedTab);
      const savedOpen = sessionStorage.getItem(OPEN_STORAGE_KEY);
      if (savedOpen === "1") setOpen(true);
    } catch {
      // ignore storage errors
    } finally {
      hydratedRef.current = true;
    }
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    try {
      sessionStorage.setItem(OPEN_STORAGE_KEY, open ? "1" : "0");
      sessionStorage.setItem(TAB_STORAGE_KEY, tab);
    } catch {
      // ignore storage errors
    }
  }, [open, tab]);

  // Listen for sidebar shortcuts from any dashboard page
  useEffect(() => {
    const onOpenEvent = (event: Event) => {
      const custom = event as CustomEvent<{ tab?: FloatingAiTab }>;
      if (custom.detail?.tab === "data" || custom.detail?.tab === "gemini") {
        setTab(custom.detail.tab);
      }
      setOpen(true);
    };
    window.addEventListener("meteora:open-ai", onOpenEvent);
    return () => window.removeEventListener("meteora:open-ai", onOpenEvent);
  }, []);

  return (
    <div className="m-floating-ai-root">
      {open && (
        <section
          className="m-floating-ai-panel"
          aria-label="Asisten AI METEORA"
        >
          <header className="m-floating-ai-head">
            <div className="m-floating-ai-title">
              <span className="m-floating-ai-icon">
                <Sparkles size={16} />
              </span>
              <div>
                <strong>METEORA AI Assistant</strong>
                <small>{deviceId} · Siap di semua halaman</small>
              </div>
            </div>
            <button
              type="button"
              className="m-floating-ai-close"
              onClick={() => setOpen(false)}
              aria-label="Tutup asisten AI"
            >
              <X size={16} />
            </button>
          </header>

          <div className="m-floating-ai-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "data"}
              className={tab === "data" ? "active" : ""}
              onClick={() => setTab("data")}
            >
              <Database size={14} />
              <span>AI Data Assistant</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "gemini"}
              className={tab === "gemini" ? "active" : ""}
              onClick={() => setTab("gemini")}
            >
              <Bot size={14} />
              <span>Gemini Live Chat</span>
            </button>
          </div>

          <div className="m-floating-ai-body">
            {tab === "data" ? (
              <DataAssistant deviceId={deviceId} />
            ) : (
              <AIChat deviceId={deviceId} telemetryContext={telemetryContext} />
            )}
          </div>
        </section>
      )}

      <button
        type="button"
        className={`m-floating-ai-fab ${open ? "is-open" : ""}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? "Tutup Chat AI METEORA" : "Buka Chat AI METEORA"}
      >
        {open ? (
          <X size={20} />
        ) : (
          <>
            <Sparkles size={18} />
            <span>Tanya AI</span>
          </>
        )}
      </button>
    </div>
  );
}
