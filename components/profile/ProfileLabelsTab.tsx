"use client";

import { useEffect, useState } from "react";
import { getReadAgent } from "@/lib/atproto/read-agent";
import {
  getPreferences,
  setContentLabelVisibility,
  type LabelVisibility,
} from "@/lib/atproto/preferences";

type LabelerLabel = { val: string; severity?: string; blurs?: string; adultOnly?: boolean };

const VISIBILITY_OPTIONS: { value: LabelVisibility; label: string }[] = [
  { value: "show", label: "Éteint" },
  { value: "warn", label: "Avertir" },
  { value: "hide", label: "Cacher" },
];

function labelTitle(value: string) {
  const known: Record<string, string> = {
    spam: "Spam",
    harassment: "Harcèlement",
    hate: "Discours haineux",
    sexual: "Contenu sexuel",
    nudity: "Nudité",
    "graphic-media": "Contenu graphique",
    impersonation: "Usurpation d’identité",
    scam: "Arnaque",
    misinformation: "Désinformation",
  };
  return known[value] || value.replace(/[-_]/g, " ").replace(/^./, (s) => s.toUpperCase());
}

export default function ProfileLabelsTab({ did }: { did: string }) {
  const [labels, setLabels] = useState<LabelerLabel[]>([]);
  const [visibility, setVisibility] = useState<Record<string, LabelVisibility>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const agent = await getReadAgent();
        const api = agent.api.app.bsky.labeler as any;
        const response = await api.getServices({ dids: [did], detailed: true });
        const service = (response?.data?.views || []).find(
          (item: any) => item?.creator?.did?.toLowerCase() === did.toLowerCase()
        );
        if (!service) {
          if (!cancelled) setLabels([]);
          return;
        }
        const values: LabelerLabel[] = (service?.policies?.labelValues || [])
          .filter((item: unknown): item is string => typeof item === "string")
          .map((val: string) => ({ val }));
        if (!cancelled) {
          setLabels(values);
          const prefs = await getPreferences().catch(() => []);
          const labelPrefs = new Map(
            prefs
              .filter((pref: any) => pref?.$type === "app.bsky.actor.defs#contentLabelPref")
              .map((pref: any) => [pref.label, pref.visibility])
          );
          setVisibility(Object.fromEntries(values.map((item) => [
            item.val,
            (labelPrefs.get(item.val) as LabelVisibility) || "warn",
          ])));
        }
      } catch (e) {
        console.error("Impossible de charger les étiquettes du service de modération :", e);
        if (!cancelled) setError("Impossible de charger les étiquettes de ce service.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [did]);

  async function changeVisibility(label: string, next: LabelVisibility) {
    const previous = visibility[label] || "warn";
    setVisibility((current) => ({ ...current, [label]: next }));
    setSaving(label);
    setError(null);
    try {
      await setContentLabelVisibility(label, next);
    } catch (e) {
      setVisibility((current) => ({ ...current, [label]: previous }));
      setError("Impossible d’enregistrer ce réglage. Vérifiez votre connexion.");
    } finally {
      setSaving(null);
    }
  }

  if (loading) return <div className="p-6 text-sm text-kelo-muted">Chargement des étiquettes…</div>;
  if (error && labels.length === 0) return <p className="p-6 text-sm text-kelo-danger">{error}</p>;
  if (labels.length === 0) return <p className="p-6 text-sm text-kelo-muted">Ce compte ne publie aucune étiquette de modération disponible.</p>;

  return (
    <section className="p-4 sm:p-6">
      <p className="mb-5 text-sm leading-6 text-kelo-muted">
        Les étiquettes sont des annotations sur les comptes et le contenu. Choisissez comment Kelo Social affiche les contenus portant chaque étiquette de ce service.
      </p>
      {error && <p role="alert" className="mb-4 text-sm text-kelo-danger">{error}</p>}
      <div className="divide-y divide-kelo-border overflow-hidden rounded-2xl border border-kelo-border">
        {labels.map(({ val }) => (
          <div key={val} className="p-4 sm:p-5">
            <h3 className="font-semibold text-kelo-text">{labelTitle(val)}</h3>
            <p className="mt-1 text-sm text-kelo-muted">Étiquette publiée par ce service de modération.</p>
            <div className="mt-4 grid grid-cols-3 overflow-hidden rounded-xl border border-kelo-border" role="group" aria-label={`Affichage de l’étiquette ${labelTitle(val)}`}>
              {VISIBILITY_OPTIONS.map((option) => {
                const selected = (visibility[val] || "warn") === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    disabled={saving === val}
                    aria-pressed={selected}
                    onClick={() => void changeVisibility(val, option.value)}
                    className={`min-h-11 px-2 py-2 text-sm font-semibold transition disabled:opacity-60 ${selected ? "bg-slate-700 text-white" : "bg-white text-slate-600 hover:bg-slate-50"}`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-kelo-muted">Les réglages d’affichage sont enregistrés dans les préférences de votre compte AT Protocol.</p>
    </section>
  );
}
