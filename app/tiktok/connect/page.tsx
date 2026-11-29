"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, Loader2, ShieldCheck, Video, XCircle } from "lucide-react";

type TikTokState = {
  connected: boolean;
  profile?: {
    openId: string;
    username?: string | null;
    displayName: string;
    avatarUrl: string | null;
    bio: string;
    profileUrl: string | null;
    isVerified: boolean | null;
  };
  videos?: Array<{ id: string; title: string; embed_link?: string; share_url?: string }>;
  scopes?: string[];
  connectedAt?: string;
};

const errors: Record<string, string> = {
  not_configured: "La connexion TikTok n'est pas encore configurée sur le serveur.",
  authorization_denied: "L'autorisation TikTok a été refusée ou annulée.",
  invalid_callback: "La réponse de TikTok est incomplète. Recommence la connexion.",
  state_mismatch: "La vérification de sécurité a échoué. Recommence la connexion.",
  token_exchange: "TikTok n'a pas accepté l'échange du code d'autorisation.",
  profile_unavailable: "TikTok n'a pas retourné les informations du profil. Vérifie les permissions.",
  moderation_sync: "La connexion TikTok a réussi, mais Kelo n'a pas pu enregistrer le compte dans Kelo Modération. Réessaie dans quelques instants.",
  connection_failed: "La connexion TikTok a échoué. Réessaie dans quelques instants.",
};

export default function TikTokConnectPage() {
  const [state, setState] = useState<TikTokState>({ connected: false });
  const [loading, setLoading] = useState(true);
  const [disconnecting, setDisconnecting] = useState(false);
  const [error, setError] = useState("");

  async function loadStatus() {
    try {
      const response = await fetch("/api/auth/tiktok/status", { cache: "no-store" });
      const data = await response.json();
      setState(data);
    } catch {
      setError("Impossible de vérifier la connexion TikTok.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadStatus();
    const params = new URLSearchParams(window.location.search);
    const code = params.get("error");
    if (code) setError(errors[code] || "Une erreur TikTok est survenue.");
    if (params.get("connected") === "1") window.history.replaceState({}, "", "/tiktok/connect");
  }, []);

  async function disconnect() {
    setDisconnecting(true);
    try {
      await fetch("/api/auth/tiktok/disconnect", { method: "POST" });
      setState({ connected: false });
      setError("");
    } finally {
      setDisconnecting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f7fa] px-4 py-10 text-[#17171d] dark:bg-[#101014] dark:text-white">
      <div className="mx-auto max-w-2xl">
        <a href="/" className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-[#6b65d8]">← Retour à Kelo Social</a>
        <section className="overflow-hidden rounded-3xl border border-black/5 bg-white shadow-xl shadow-black/5 dark:border-white/10 dark:bg-[#1b1b22]">
          <div className="bg-gradient-to-r from-[#2563ff] to-[#8b5cff] px-7 py-8 text-white">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-white/80"><span className="rounded-full bg-white/15 px-3 py-1">Kelo Social × TikTok</span></div>
            <h1 className="text-3xl font-bold tracking-tight">Connecter TikTok</h1>
            <p className="mt-2 max-w-lg text-sm leading-6 text-white/85">Autorise Kelo Social à afficher les informations de ton profil et, si la permission est disponible, tes vidéos publiques TikTok.</p>
          </div>
          <div className="space-y-6 p-6 sm:p-8">
            {error && <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"><XCircle className="mt-0.5 h-5 w-5 shrink-0"/><span>{error}</span></div>}
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-gray-500"><Loader2 className="h-5 w-5 animate-spin"/> Vérification de la connexion…</div>
            ) : state.connected && state.profile ? (
              <>
                <div className="flex items-center gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
                  {state.profile.avatarUrl ? <img src={state.profile.avatarUrl} alt="" className="h-16 w-16 rounded-full object-cover"/> : <div className="grid h-16 w-16 place-items-center rounded-full bg-gray-200 text-xl font-bold text-gray-600">{state.profile.displayName.slice(0,1)}</div>}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 font-bold">{state.profile.displayName}{state.profile.isVerified === true && <ShieldCheck className="h-4 w-4 text-sky-500" aria-label="Compte vérifié"/>}</div>
                    <p className="truncate text-xs text-gray-500">Compte TikTok autorisé</p>
                    {state.profile.profileUrl && <a className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#6258d5]" href={state.profile.profileUrl} target="_blank" rel="noreferrer">Voir le profil <ExternalLink className="h-3 w-3"/></a>}
                  </div>
                  <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600"/>
                </div>
                {state.profile.bio && <p className="text-sm leading-6 text-gray-600 dark:text-gray-300">{state.profile.bio}</p>}
                <div className="rounded-2xl border border-black/5 p-4 dark:border-white/10">
                  <div className="mb-3 flex items-center gap-2 font-semibold"><Video className="h-4 w-4"/> Vidéos publiques autorisées</div>
                  {state.videos?.length ? <div className="space-y-3">{state.videos.map((video) => <div key={video.id} className="flex items-center justify-between gap-3 rounded-xl bg-gray-50 p-3 dark:bg-white/5"><span className="min-w-0 truncate text-sm">{video.title}</span><a className="shrink-0 text-xs font-semibold text-[#6258d5]" href={video.share_url || video.embed_link || `https://www.tiktok.com/@/video/${video.id}`} target="_blank" rel="noreferrer">Voir sur TikTok ↗</a></div>)}</div> : <p className="text-sm text-gray-500">Aucune vidéo retournée. La permission video.list doit être accordée et autorisée par TikTok.</p>}
                </div>
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">Ce compte est connecté à TikTok. Les certifications Kelo et le statut de certificateur de confiance sont réservés aux comptes AT Protocol.</div>
                <div className="text-xs text-gray-500">Permissions accordées : {state.scopes?.join(", ") || "non communiquées"}</div>
                <button onClick={disconnect} disabled={disconnecting} className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm font-semibold hover:bg-gray-50 disabled:opacity-50 dark:border-white/10 dark:hover:bg-white/5">{disconnecting ? "Déconnexion…" : "Déconnecter ce compte de la session de démonstration"}</button>
              </>
            ) : (
              <>
                <div className="space-y-3 text-sm text-gray-600 dark:text-gray-300">
                  <p className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500"/> Connexion sécurisée via la page officielle TikTok.</p>
                  <p className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500"/> Aucun mot de passe TikTok n'est demandé à Kelo Social.</p>
                  <p className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500"/> Les données affichées dépendent des permissions réellement accordées.</p>
                </div>
                <a href="/api/auth/tiktok/start" className="flex w-full items-center justify-center rounded-xl bg-black px-5 py-4 text-sm font-bold text-white transition hover:bg-[#25252b]">Continuer avec TikTok <ExternalLink className="ml-2 h-4 w-4"/></a>
                <p className="text-center text-xs leading-5 text-gray-500">Page de démonstration de l'intégration TikTok de Kelo Social. La session de démonstration expire automatiquement après 30 minutes.</p>
              </>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
