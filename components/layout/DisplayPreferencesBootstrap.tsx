"use client";

import { useEffect } from "react";
import {
  applyDisplayPreferences,
  getDisplayPreferences,
} from "@/lib/display-preferences";

export default function DisplayPreferencesBootstrap() {
  useEffect(() => {
    const apply = () => applyDisplayPreferences(getDisplayPreferences());
    apply();

    // Réévalue le mode Noël automatique, y compris si l'application reste ouverte à minuit.
    const refreshInterval = window.setInterval(apply, 60_000);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") apply();
    };
    document.addEventListener("visibilitychange", handleVisibility);

    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    const handleMedia = () => {
      if (getDisplayPreferences().theme === "system") apply();
    };

    window.addEventListener("kelo-display-preferences-changed", apply);
    media?.addEventListener?.("change", handleMedia);

    return () => {
      window.removeEventListener("kelo-display-preferences-changed", apply);
      window.clearInterval(refreshInterval);
      document.removeEventListener("visibilitychange", handleVisibility);
      media?.removeEventListener?.("change", handleMedia);
    };
  }, []);

  return null;
}
