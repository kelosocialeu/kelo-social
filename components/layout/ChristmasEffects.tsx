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

function isAndroidDevice(): boolean {
  const w = window as AndroidWindow;
  return Boolean(w.KeloAndroid) || /Android/i.test(navigator.userAgent);
}

const overlayStyle: CSSProperties = {
  position: "fixed",
  inset: 0,
  zIndex: 2147483647,
  width: "100vw",
  height: "100vh",
  pointerEvents: "none",
  visibility: "visible",
  opacity: 1,
  overflow: "hidden",
  isolation: "isolate",
};

export default function ChristmasEffects() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [androidDevice, setAndroidDevice] = useState(false);

  useEffect(() => {
    const updateVisibility = () => {
      const isReels = pathname === "/reels" || pathname.startsWith("/reels/");
      const isAndroid = isAndroidDevice();
      setAndroidDevice(isAndroid);
      setVisible(!isReels && (isAndroid || isChristmasEnabled()));
    };

    updateVisibility();
    const bridgeCheck = window.setInterval(updateVisibility, 1000);
    const stopBridgeCheck = window.setTimeout(() => window.clearInterval(bridgeCheck), 10000);

    window.addEventListener("kelo-display-preferences-changed", updateVisibility);
    window.addEventListener("kelo-display-preferences-applied", updateVisibility);
    window.addEventListener("storage", updateVisibility);
    window.addEventListener("pageshow", updateVisibility);
    document.addEventListener("visibilitychange", updateVisibility);

    return () => {
      window.clearInterval(bridgeCheck);
      window.clearTimeout(stopBridgeCheck);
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
      className="kelo-christmas-effects kelo-christmas-active kelo-christmas-forced-webview"
      aria-hidden="true"
      style={overlayStyle}
      data-kelo-christmas="active"
      data-kelo-android={androidDevice ? "true" : "false"}
    >
      <style>{`
        @keyframes keloChristmasSnowfall {
          0% { transform: translate3d(0,-2vh,0); opacity: 0; }
          12% { opacity: .96; }
          86% { opacity: .92; }
          100% { transform: translate3d(var(--kelo-drift,10px),105vh,0); opacity: 0; }
        }
        @keyframes keloChristmasGlow {
          0%,100% { filter: brightness(.9); }
          50% { filter: brightness(1.35); }
        }
      `}</style>
      {Array.from({ length: FLAKE_COUNT }, (_, index) => (
        <span
          className="kelo-snowball"
          key={index}
          style={{
            position: "absolute",
            display: "block",
            top: "-12px",
            left: `${(index / (FLAKE_COUNT - 1)) * 100}%`,
            width: index % 7 === 0 ? "10px" : "7px",
            height: index % 7 === 0 ? "10px" : "7px",
            borderRadius: "50%",
            background: "radial-gradient(circle at 32% 28%, #fff 0%, #fff 45%, #dcecff 100%)",
            boxShadow: "0 0 7px rgba(255,255,255,.98), 0 0 14px rgba(135,180,235,.65)",
            opacity: 1,
            visibility: "visible",
            animationName: "keloChristmasSnowfall",
            animationTimingFunction: "linear",
            animationIterationCount: "infinite",
            animationDelay: `-${(index * 1.37) % 19}s`,
            animationDuration: `${12 + (index % 6) * 1.7}s`,
            ["--kelo-drift" as string]: `${(index % 2 === 0 ? 1 : -1) * (8 + (index % 5) * 3)}px`,
          } as CSSProperties}
        />
      ))}
      <div
        className="kelo-christmas-garland"
        style={{
          position: "fixed",
          zIndex: 2,
          top: "calc(env(safe-area-inset-top, 0px) + 54px)",
          left: 0,
          right: 0,
          height: "24px",
          pointerEvents: "none",
          visibility: "visible",
          opacity: 1,
        }}
      >
        <span
          className="kelo-garland-wire"
          style={{
            position: "absolute",
            left: "-2%",
            top: "-17px",
            width: "104%",
            height: "34px",
            borderBottom: "2px solid rgba(36,112,72,.9)",
            borderRadius: "0 0 50% 50% / 0 0 100% 100%",
          }}
        />
        {Array.from({ length: BULB_COUNT }, (_, index) => {
          const colors = ["#f8d66d", "#e85b65", "#65d5a0", "#83baff", "#d9a2ff"];
          const color = colors[index % colors.length];
          return (
            <span
              className="kelo-garland-bulb"
              key={index}
              style={{
                position: "absolute",
                top: "5px",
                left: `${(index / (BULB_COUNT - 1)) * 100}%`,
                width: "9px",
                height: "12px",
                marginLeft: "-4px",
                border: "1px solid rgba(255,255,255,.85)",
                borderRadius: "48% 48% 55% 55%",
                background: color,
                boxShadow: `0 0 7px ${color}, 0 0 14px ${color}`,
                animation: "keloChristmasGlow 2s ease-in-out infinite",
                animationDelay: `${index * 0.12}s`,
              }}
            />
          );
        })}
      </div>
    </div>,
    document.body,
  );
}
