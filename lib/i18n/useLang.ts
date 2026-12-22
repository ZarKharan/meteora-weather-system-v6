"use client";

export type AppLang = "id" | "en";

export function useLang(): {
  lang: AppLang;
  setLang: (next: AppLang) => void;
  toggleLang: () => void;
} {
  return {
    lang: "en",
    setLang: () => {},
    toggleLang: () => {},
  };
}
