"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { CSSProperties } from "react";
import { getDisplayPreferences } from "@/lib/display-preferences";

const FLAKE_COUNT = 32;
const BULB_COUNT = 18;

type AndroidWindow = Window & {
  KeloAndroid?: { postMessage?: (message: string) => void };
};

function isChristmasEnabled(): boolean {
  const mode = getDisplayPreferences().christmasMode;
  if (mode === "on") return true;
  if (mode === "off") return false;
  const now = new Date();
  return (now.getMonth() === 11 && now.getDate() >= 1) ||
    (now.getMonth() === 0 && now.getDate() <= 6);
}

function isKeloAndroidWebView(): boolean {
  const w = window as AndroidWindow;
  // Le pont est l'identifiant le plus fiable. Le marqueur "wv" couvre
  // également le tout premier rendu, avant que le pont soit prêt.
  return Boolean(w.KeloAndroid) || /;\s*wv\)/i.test(navigator.userAgent);
}

export default function ChristmasEffects() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [androidWebView, setAndroidWebView] = useState(false);

  useEffect(() => {
    let attempts = 0;
    let bridgeCheck: number | undefined;

    const updateVisibility = () => {
      const isReels = pathname === "/reels" || pathname.startsWith("/reels/");
      const isAndroidApp = isKeloAndroidWebView();
      setAndroidWebView(isAndroidApp);
      // Le décor est forcé dans l'application Android, indépendamment
      // du localStorage isolé de la WebView.
      setVisible(!isReels && (isAndroidApp || isChristmasEnabled()));
    };

    updateVisibility();

    // Le bridge Android peut devenir disponible juste après le montage React.
    bridgeCheck = window.setInterval(() => {
      attempts += 1;
      if (isKeloAndroidWebView()) {
        updateVisibility();
        if (bridgeCheck !== undefined) window.clearInterval(bridgeCheck);
      } else if (attempts >= 40 && bridgeCheck !== undefined) {
        window.clearInterval(bridgeCheck);
      }
    }, 250);

    window.addEventListener("kelo-display-preferences-changed", updateVisibility);
    window.addEventListener("kelo-display-preferences-applied", updateVisibility);
    window.addEventListener("storage", updateVisibility);
    window.addEventListener("pageshow", updateVisibility);
    document.addEventListener("visibilitychange", updateVisibility);

    return () => {
      if (bridgeCheck !== undefined) window.clearInterval(bridgeCheck);
      window.removeEventListener("kelo-display-preferences-changed", updateVisibility);
      window.removeEventListener("kelo-display-preferences-applied", updateVisibility);
      window.removeEventListener("storage", updateVisibility);
      window.removeEventListener("pageshow", updateVisibility);
      document.removeEventListener("visibilitychange", updateVisibility);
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
