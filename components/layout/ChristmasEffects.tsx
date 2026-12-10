"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { CSSProperties } from "react";
import { getDisplayPreferences } from "@/lib/display-preferences";

const FLAKE_COUNT = 32;
const BULB_COUNT = 18;

function isChristmasEnabled(): boolean {
  const mode = getDisplayPreferences().christmasMode;
  if (mode === "on") return true;
  if (mode === "off") return false;
  const now = new Date();
  return (now.getMonth() === 11 && now.getDate() >= 1) ||
    (now.getMonth() === 0 && now.getDate() <= 6);
}

export default function ChristmasEffects() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [androidWebView, setAndroidWebView] = useState(false);

  useEffect(() => {
    const updateVisibility = () => {
      const isReels = pathname === "/reels" || pathname.startsWith("/reels/");
      // Dans l'application Kelo Social, le décor de Noël est forcé côté site :
      // les préférences localStorage du navigateur et de la WebView sont séparées.
      const androidBridge = (window as Window & { KeloAndroid?: { postMessage: (message: string) => void } }).KeloAndroid;
      const isAndroidApp = typeof androidBridge?.postMessage === "function";
      setAndroidWebView(isAndroidApp);
      setVisible(!isReels && (isAndroidApp || isChristmasEnabled()));
    };

    updateVisibility();
    window.addEventListener("kelo-display-preferences-changed", updateVisibility);
    window.addEventListener("kelo-display-preferences-applied", updateVisibility);
    window.addEventListener("storage", updateVisibility);
    window.addEventListener("pageshow", updateVisibility);

    return () => {
      window.removeEventListener("kelo-display-preferences-changed", updateVisibility);
      window.removeEventListener("kelo-display-preferences-applied", updateVisibility);
      window.removeEventListener("storage", updateVisibility);
      window.removeEventListener("pageshow", updateVisibility);
    };
  }, [pathname]);

  if (!visible || typeof document === "undefined") return null;

  return createPortal(
    <div
      className={`kelo-christmas-effects kelo-christmas-active${androidWebView ? " kelo-christmas-forced-webview" : ""}`}
      aria-hidden="true"
    >
      {Array.from({ length: FLAKE_COUNT }, (_, index) => (
        <span
          className="kelo-snowball"
          key={index}
          style={{
            left: `${(index / (FLAKE_COUNT - 1)) * 100}%`,
            animationDelay: `-${(index * 1.37) % 19}s`,
            animationDuration: `${12 + (index % 6) * 1.7}s`,
            "--kelo-drift": `${(index % 2 === 0 ? 1 : -1) * (8 + (index % 5) * 3)}px`,
            "--kelo-static-top": `${(index * 37) % 94}%`,
          } as CSSProperties}
        />
      ))}
      <div className="kelo-christmas-garland">
        <span className="kelo-garland-wire" />
        {Array.from({ length: BULB_COUNT }, (_, index) => (
          <span
            className={`kelo-garland-bulb kelo-garland-bulb-${index % 5}`}
            key={index}
            style={{ left: `${(index / (BULB_COUNT - 1)) * 100}%` }}
          />
        ))}
      </div>
    </div>,
    document.body,
  );
}
