"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  getDisplayPreferences,
} from "@/lib/display-preferences";

const FLAKE_COUNT = 28;

export default function ChristmasEffects() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");

    const updateVisibility = () => {
      const isReels = pathname === "/reels" || pathname.startsWith("/reels/");
      const preferences = getDisplayPreferences();
      const enabled = document.documentElement.classList.contains("kelo-christmas");
      setVisible(enabled && !preferences.reduceMotion && !media.matches && !isReels);
    };

    updateVisibility();
    window.addEventListener("kelo-display-preferences-changed", updateVisibility);
    media.addEventListener("change", updateVisibility);

    return () => {
      window.removeEventListener("kelo-display-preferences-changed", updateVisibility);
      media.removeEventListener("change", updateVisibility);
    };
  }, [pathname]);

  if (!visible) return null;

  return (
    <div className="kelo-christmas-effects" aria-hidden="true">
      {Array.from({ length: FLAKE_COUNT }, (_, index) => (
        <span className="kelo-snowflake" key={index} />
      ))}
    </div>
  );
}
