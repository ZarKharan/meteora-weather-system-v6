"use client";

import { useCallback, useEffect, useState } from "react";

export type AppLang = "id" | "en";

const LANG_STORAGE_KEY = "meteora-lang";
const LANG_EVENT = "meteora-lang-change";

function detectInitialLang(): AppLang {
  if (typeof window === "undefined") return "id";
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === "id" || saved === "en") return saved;
  } catch {
    // ignore storage errors
  }
  const navLang = (
    window.navigator.language ||
    window.navigator.languages?.[0] ||
    "id"
  ).toLowerCase();
  return navLang.startsWith("id") || navLang.startsWith("ms") ? "id" : "en";
}

export function useLang(): {
  lang: AppLang;
  setLang: (next: AppLang) => void;
  toggleLang: () => void;
} {
  const [lang, setLangState] = useState<AppLang>("id");

  useEffect(() => {
    const initial = detectInitialLang();
    setLangState(initial);
    if (typeof document !== "undefined") {
      document.documentElement.lang = initial;
    }

    const onSync = (e: Event) => {
      const custom = e as CustomEvent<AppLang>;
      if (custom.detail === "id" || custom.detail === "en") {
        setLangState(custom.detail);
      }
    };
    window.addEventListener(LANG_EVENT, onSync);
    return () => window.removeEventListener(LANG_EVENT, onSync);
  }, []);

  const setLang = useCallback((next: AppLang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    if (typeof document !== "undefined") {
      document.documentElement.lang = next;
    }
    window.dispatchEvent(new CustomEvent<AppLang>(LANG_EVENT, { detail: next }));
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === "id" ? "en" : "id");
  }, [lang, setLang]);

  return { lang, setLang, toggleLang };
}
