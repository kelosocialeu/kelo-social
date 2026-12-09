"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import {
  applyDisplayPreferences,
  getDisplayPreferences,
} from "@/lib/display-preferences";

const FLAKE_COUNT = 32;
const BULB_COUNT = 18;

export default function ChristmasEffects() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const updateVisibility = () => {
      const isReels = pathname === "/reels" || pathname.startsWith("/reels/");
      const preferences = getDisplayPreferences();
      applyDisplayPreferences(preferences);
      setVisible(!isReels && document.documentElement.classList.contains("kelo-christmas"));
    };

    updateVisibility();
    window.addEventListener("kelo-display-preferences-changed", updateVisibility);
    window.addEventListener("kelo-display-preferences-applied", updateVisibility);
    window.addEventListener("storage", updateVisibility);

    return () => {
      window.removeEventListener("kelo-display-preferences-changed", updateVisibility);
      window.removeEventListener("kelo-display-preferences-applied", updateVisibility);
      window.removeEventListener("storage", updateVisibility);
    };
  }, [pathname]);

  if (!visible) return null;

  return (
    <div className="kelo-christmas-effects" aria-hidden="true">
      {Array.from({ length: FLAKE_COUNT }, (_, index) => (
        <span
          className="kelo-snowball"
          key={index}
          style={{
            left: `${(index / (FLAKE_COUNT - 1)) * 100}%`,
            animationDelay: `-${(index * 1.37) % 19}s`,
            animationDuration: `${12 + (index % 6) * 1.7}s`,
            "--kelo-drift": `${(index % 2 === 0 ? 1 : -1) * (8 + (index % 5) * 3)}px`,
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
    </div>
  );
}
