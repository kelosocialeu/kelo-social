"use client";

import { useEffect, useState } from "react";
import { Gift, LoaderCircle, Sparkles } from "lucide-react";
import { useAuthContext } from "@/components/providers/AuthProvider";
import { getSaintNicholasPreference, setSaintNicholasPreference } from "@/lib/atproto/seasonal-preferences";

function isSaintNicholasSeason() {
  const now = new Date();
  return (now.getMonth() === 10 && now.getDate() >= 15) || now.getMonth() === 11 && now.getDate() <= 6;
}

export default function SaintNicholasSection() {
  const { did, checked } = useAuthContext();
  const [countryName, setCountryName] = useState("");
  const [eligible, setEligible] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!checked || !did) return;
    let cancelled = false;
    void (async () => {
      try {
        const [contextResponse, preference] = await Promise.all([
          fetch("/api/seasonal-theme/context", { cache: "no-store" }),
          getSaintNicholasPreference(),
        ]);
        const context = contextResponse.ok ? await contextResponse.json() : { eligible: false };
        if (cancelled) return;
        setEligible(Boolean(context.eligible));
        setCountryName(context.countryName || "");
        setEnabled(preference === false ? false : Boolean(context.eligible) && (preference ?? isSaintNicholasSeason()));
      } catch {
        if (!cancelled) setError("Impossible de charger votre préférence depuis votre compte AT Protocol.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [did, checked]);

  const changeEnabled = async (next: boolean) => {
    setSaving(true);
    setError("");
    try {
      await setSaintNicholasPreference(next);
      setEnabled(next);
      window.dispatchEvent(new CustomEvent("kelo-saint-nicholas-preference", { detail: { enabled: eligible && next } }));
    } catch (saveError) {
      console.error("Enregistrement du thème Saint-Nicolas impossible :", saveError);
      setError("La préférence n’a pas pu être enregistrée sur votre PDS. Réessayez.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="border-t border-kelo-border pt-6">
      <div className="flex items-center gap-2">
        <Gift className="h-5 w-5 text-kelo-primary" />
        <h3 className="text-base font-extrabold text-kelo-text">Thème de la Saint-Nicolas</h3>
      </div>
      <p className="mt-1 text-sm leading-6 text-kelo-muted">
        Une ambiance festive avec le logo spécial Kelo Social. Le thème est proposé automatiquement du 15 novembre au 6 décembre dans les pays où la Saint-Nicolas est célébrée. Vous pouvez le désactiver à tout moment.
      </p>

      <div className="mt-4 overflow-hidden rounded-2xl border border-kelo-border bg-kelo-background/50">
        <div className="flex items-center gap-4 p-4">
          <img
            src="https://kelosocial.sirv.com/ChatGPT%20Image%204%20sept.%202026%2C%2021_16_36.png"
            alt="Logo spécial de Kelo Social pour la Saint-Nicolas"
            className="h-16 w-16 shrink-0 rounded-xl bg-white object-contain p-1"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-extrabold text-kelo-text">Décoration de saison</p>
            <p className="mt-1 text-xs leading-5 text-kelo-muted">
              {loading ? "Détection de votre pays…" : eligible ? `Disponible dans votre pays${countryName ? ` : ${countryName}` : ""}.` : "Ce thème n’est pas proposé dans le pays détecté."}
            </p>
          </div>
          <Sparkles className="h-5 w-5 shrink-0 text-kelo-primary" />
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-kelo-border bg-white/70 p-4">
          <div className="min-w-0">
            <p className="text-sm font-bold text-kelo-text">Activer le thème</p>
            <p className="mt-1 text-xs leading-5 text-kelo-muted">Votre choix est enregistré sur votre compte AT Protocol et vous suit sur vos appareils. La désactivation reste possible même si le pays détecté change.</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            disabled={loading || saving}
            onClick={() => void changeEnabled(!enabled)}
            className={`relative h-7 w-12 shrink-0 rounded-full transition ${enabled ? "bg-kelo-primary" : "bg-gray-300"} disabled:cursor-not-allowed disabled:opacity-50`}
          >
            <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${enabled ? "left-6" : "left-1"}`} />
            {saving && <LoaderCircle className="absolute -right-6 top-1 h-5 w-5 animate-spin text-kelo-primary" />}
          </button>
        </div>
      </div>
      {error && <p className="mt-3 text-sm font-medium text-red-600" role="alert">{error}</p>}
      <p className="mt-3 text-xs leading-5 text-kelo-muted">
        Le pays est déterminé à partir de l’adresse IP au niveau du pays uniquement. L’adresse IP n’est pas enregistrée dans cette préférence. Un VPN ou un proxy peut modifier le pays détecté.
      </p>
    </section>
  );
}
