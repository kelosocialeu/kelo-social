"use client";

import { useState } from "react";
import { Link2, X } from "lucide-react";
import { getStoredSession } from "@/services/auth.service";

export default function TikTokSubmit({ onAdded }: { onAdded: (video: any) => void }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function submit() {
    setBusy(true); setError(""); setSuccess("");
    try {
      const session = getStoredSession();
      if (!session) throw new Error("Connectez-vous pour partager un lien TikTok.");
      const response = await fetch("/api/reels/tiktok", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ url, session }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Impossible d’ajouter cette vidéo.");
      onAdded(data.video);
      setSuccess("Vidéo ajoutée aux Réels.");
      setUrl("");
      window.setTimeout(() => { setOpen(false); setSuccess(""); }, 900);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Une erreur est survenue.");
    } finally { setBusy(false); }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="fixed bottom-[max(22px,env(safe-area-inset-bottom))] left-4 z-50 flex items-center gap-2 rounded-full border border-white/15 bg-black/65 px-4 py-3 text-xs font-bold text-white shadow-xl backdrop-blur-md md:bottom-7 md:left-[calc(18rem+1rem)]">
        <Link2 className="h-4 w-4" /> Ajouter un TikTok
      </button>
      {open ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Ajouter une vidéo TikTok" className="w-full max-w-md rounded-3xl border border-white/10 bg-neutral-950 p-6 text-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between"><h2 className="text-lg font-extrabold">Ajouter une vidéo TikTok</h2><button type="button" onClick={() => setOpen(false)} aria-label="Fermer"><X className="h-5 w-5" /></button></div>
            <p className="mb-3 text-sm text-white/65">Collez le lien public d’une vidéo TikTok. La vidéo reste hébergée et diffusée par TikTok.</p>
            <input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://www.tiktok.com/@…/video/…" className="w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm outline-none focus:border-blue-400" />
            {error ? <p className="mt-3 text-sm text-red-300">{error}</p> : null}
            {success ? <p className="mt-3 text-sm text-emerald-300">{success}</p> : null}
            <button type="button" disabled={busy || !url.trim()} onClick={() => void submit()} className="mt-4 w-full rounded-xl bg-white px-4 py-3 text-sm font-extrabold text-black disabled:opacity-50">{busy ? "Vérification TikTok…" : "Ajouter au fil Réels"}</button>
          </div>
        </div>
      ) : null}
    </>
  );
}
