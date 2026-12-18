"use client";

import { useEffect } from "react";

/**
 * Automatically synchronizes METEORA's light/dark theme with the user's OS/browser preference
 * (`prefers-color-scheme: dark`) in real time, without requiring a manual theme toggle button.
 */
export default function ThemeToggle() {
  useEffect(() => {
    try {
      localStorage.removeItem("meteora-theme");
    } catch {
      // ignore storage errors
    }

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = (isDark: boolean) => {
      document.documentElement.dataset.theme = isDark ? "dark" : "light";
    };

    applyTheme(media.matches);

    const onChange = (event: MediaQueryListEvent) => {
      applyTheme(event.matches);
    };

    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    }

    media.addListener(onChange);
    return () => media.removeListener(onChange);
  }, []);

  return null;
}
