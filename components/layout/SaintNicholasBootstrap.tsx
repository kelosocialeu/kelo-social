"use client";

import { useEffect, useRef } from "react";
import { useAuthContext } from "@/components/providers/AuthProvider";
import { getSaintNicholasPreference } from "@/lib/atproto/seasonal-preferences";

const SEASONAL_LOGO = "https://kelosocial.sirv.com/ChatGPT%20Image%204%20sept.%202026%2C%2021_16_36.png";

function isSaintNicholasSeason() {
  const now = new Date();
  const month = now.getMonth();
  const day = now.getDate();
  return (month === 10 && day >= 15) || month === 11 && day <= 6;
}

function updateSeasonalLogos(enabled: boolean) {
  const logos = document.querySelectorAll<HTMLImageElement>(
    'img[data-kelo-original-src], img[src*="kelosocial.sirv.com/logo.png"]'
  );

  logos.forEach((logo) => {
    if (enabled) {
      if (!logo.dataset.keloOriginalSrc) logo.dataset.keloOriginalSrc = logo.getAttribute("src") || "";
      if (logo.getAttribute("src") !== SEASONAL_LOGO) logo.setAttribute("src", SEASONAL_LOGO);
    } else if (logo.dataset.keloOriginalSrc) {
      logo.setAttribute("src", logo.dataset.keloOriginalSrc);
      delete logo.dataset.keloOriginalSrc;
    }
  });
}

function applySaintNicholasTheme(enabled: boolean) {
  document.documentElement.classList.toggle("kelo-saint-nicholas", enabled);
  updateSeasonalLogos(enabled);
  window.dispatchEvent(new CustomEvent("kelo-saint-nicholas-changed", { detail: { enabled } }));
}

export default function SaintNicholasBootstrap() {
  const { did, checked } = useAuthContext();
  const preferenceChangeVersion = useRef(0);

  useEffect(() => {
    if (!checked) return;
    let cancelled = false;

    const refreshVersion = preferenceChangeVersion.current;
    const refresh = async () => {
      try {
        const contextResponse = await fetch("/api/seasonal-theme/context", { cache: "no-store" });
        const context = contextResponse.ok ? await contextResponse.json() : { eligible: false };
        let override: boolean | null = null;
        if (did) {
          try {
            override = await getSaintNicholasPreference();
          } catch (error) {
            console.warn("Préférence Saint-Nicolas AT Protocol indisponible :", error);
          }
        }
        if (cancelled || preferenceChangeVersion.current !== refreshVersion) return;
        const enabled = Boolean(did) && (override === false ? false : Boolean(context.eligible) && (override ?? isSaintNicholasSeason()));
        applySaintNicholasTheme(enabled);
      } catch (error) {
        console.warn("Détection du thème Saint-Nicolas indisponible :", error);
        if (!cancelled) applySaintNicholasTheme(false);
      }
    };

    void refresh();
    const handlePreferenceChange = (event: Event) => {
      preferenceChangeVersion.current += 1;
      const custom = event as CustomEvent<{ enabled?: boolean }>;
      if (typeof custom.detail?.enabled === "boolean") applySaintNicholasTheme(Boolean(did) && custom.detail.enabled);
    };
    window.addEventListener("kelo-saint-nicholas-preference", handlePreferenceChange);
    return () => {
      cancelled = true;
      window.removeEventListener("kelo-saint-nicholas-preference", handlePreferenceChange);
    };
  }, [did, checked]);

  useEffect(() => {
    const observer = new MutationObserver(() => {
      const enabled = document.documentElement.classList.contains("kelo-saint-nicholas");
      updateSeasonalLogos(enabled);
    });
    observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
    return () => observer.disconnect();
  }, []);

  return null;
}
