"use client";

import type { CSSProperties } from "react";
import { usePathname } from "next/navigation";
import { useAuthContext } from "@/components/providers/AuthProvider";

const FLAKE_COUNT = 32;
const BULB_COUNT = 18;

export default function ChristmasEffects() {
  const { session, checked } = useAuthContext();
  const pathname = usePathname();
  const publicRoute = ["/", "/login", "/signup", "/register", "/forgot-password", "/kelo-id/callback"].some((route) => route === "/" ? pathname === "/" : pathname === route || pathname.startsWith(`${route}/`));
  if (!checked || !session || publicRoute) return null;

  // Le décor est rendu côté serveur : il ne dépend ni de l'hydratation React,
  // ni du stockage local, ni de la détection de la WebView Android.
  const now = new Date();
  const isChristmasPeriod =
    (now.getMonth() === 11 && now.getDate() >= 1) ||
    (now.getMonth() === 0 && now.getDate() <= 6);

  if (!isChristmasPeriod) return null;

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
  };

  return (
    <div
      className="kelo-christmas-effects kelo-christmas-active"
      aria-hidden="true"
      data-kelo-christmas="server-rendered"
      style={overlayStyle}
    >
      {Array.from({ length: FLAKE_COUNT }, (_, index) => (
        <span
          className="kelo-snowball"
          key={index}
          style={{
            left: `${(index / (FLAKE_COUNT - 1)) * 100}%`,
            animationDelay: `-${(index * 1.37) % 19}s`,
            animationDuration: `${12 + (index % 6) * 1.7}s`,
            ["--kelo-drift" as string]: `${(index % 2 === 0 ? 1 : -1) * (8 + (index % 5) * 3)}px`,
          } as CSSProperties}
        />
      ))}
      <div className="kelo-christmas-garland">
        <span className="kelo-garland-wire" />
        {Array.from({ length: BULB_COUNT }, (_, index) => (
          <span
            className={`kelo-garland-bulb kelo-garland-bulb-${index % 5}`}
            key={index}
            style={{
              left: `${(index / (BULB_COUNT - 1)) * 100}%`,
              animation: "keloChristmasGlow 2s ease-in-out infinite",
              animationDelay: `${index * 0.12}s`,
            }}
          />
        ))}
      </div>
      <style>{`
        @keyframes keloChristmasGlow {
          0%,100% { filter: brightness(.9); }
          50% { filter: brightness(1.35); }
        }
      `}</style>
    </div>
  );
}
