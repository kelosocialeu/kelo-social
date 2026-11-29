"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, ExternalLink, Music2, Play, Video } from "lucide-react";

type CreatorProfile = {
  creator: {
    handle: string;
    displayName: string;
    profileUrl: string;
    avatarUrl: string | null;
    bio: string | null;
    isVerified?: boolean | null;
    profileDataStatus?: string;
    keloCertificationStatus?: "pending" | "approved" | "rejected" | null;
    platform: "TikTok";
  };
  videos: Array<{
    videoId: string;
    url: string;
    title: string;
    thumbnailUrl: string | null;
    createdAt: string;
  }>;
};

export default function TikTokCreatorProfilePage() {
  const params = useParams<{ handle: string }>();
  const handle = typeof params.handle === "string" ? params.handle : "";
  const [profile, setProfile] = useState<CreatorProfile | null>(null);
  const [selectedVideo, setSelectedVideo] = useState<CreatorProfile["videos"][number] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!handle) return;
    let active = true;
    setLoading(true);
    fetch(`/api/reels/tiktok/creator/${encodeURIComponent(handle)}`, { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Profil indisponible.");
        return data as CreatorProfile;
      })
      .then((data) => { if (active) setProfile(data); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Profil indisponible."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [handle]);

  if (loading) {
    return <main className="min-h-screen bg-neutral-950 px-5 py-16 text-center text-white/70">Chargement du profil TikTok…</main>;
  }

  if (error || !profile) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-neutral-950 px-5 text-center text-white">
        <p className="text-sm text-white/70">{error || "Ce profil n’est pas disponible."}</p>
        <Link href="/reels" className="rounded-full bg-white px-5 py-2.5 text-sm font-bold text-black">Retour aux Réels</Link>
      </main>
    );
  }

  const { creator, videos } = profile;
  const initials = (creator.displayName || creator.handle).trim().slice(0, 1).toUpperCase() || "T";

  return (
    <main className="min-h-screen bg-neutral-950 text-white">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-white/10 bg-neutral-950/90 px-4 py-3 backdrop-blur-xl sm:px-8">
        <Link href="/reels" className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-white/80 hover:bg-white/10">
          <ArrowLeft className="h-4 w-4" /> Retour aux Réels
        </Link>
        <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-bold text-white/75">Profil TikTok</span>
      </header>

      <section className="mx-auto max-w-4xl px-5 pb-8 pt-10 sm:px-8 sm:pt-14">
        <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:items-start sm:text-left">
          <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-gradient-to-br from-neutral-700 to-neutral-900 text-4xl font-black shadow-xl">
            {creator.avatarUrl ? (
              <img src={creator.avatarUrl} alt={`Photo de profil de ${creator.displayName}`} className="h-full w-full object-cover" />
            ) : (
              <span>{initials}</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white/70">
              <Music2 className="h-3.5 w-3.5" /> Créateur TikTok externe
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <h1 className="break-words text-2xl font-black sm:text-3xl">{creator.displayName}</h1>
              {creator.isVerified === true ? <span className="rounded-full bg-sky-400/15 px-2.5 py-1 text-[10px] font-bold text-sky-300">✓ Certifié TikTok</span> : creator.isVerified === false ? <span className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold text-white/65">Non certifié TikTok</span> : <span className="rounded-full bg-amber-400/10 px-2.5 py-1 text-[10px] font-bold text-amber-200">Certification TikTok non vérifiée</span>}
              {creator.keloCertificationStatus === "approved" ? <span className="rounded-full bg-gradient-to-r from-[#2563ff] to-[#8b5cff] px-2.5 py-1 text-[10px] font-bold text-white">✓ Certifié Kelo Social</span> : creator.keloCertificationStatus === "pending" ? <span className="rounded-full bg-amber-400/15 px-2.5 py-1 text-[10px] font-bold text-amber-200">Demande Kelo en cours</span> : null}
            </div>
            <p className="mt-1 text-sm text-white/60">@{creator.handle}</p>
            <p className="mt-4 max-w-2xl whitespace-pre-wrap text-sm leading-6 text-white/75">
              {creator.bio || "Biographie TikTok indisponible pour le moment."}
            </p>
            <p className="mt-4 max-w-2xl rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-xs leading-5 text-white/60">Profil TikTok externe en consultation. Les interactions Kelo Social (J’aime, commentaires, abonnements et publications) ne sont pas disponibles pour ce compte.</p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3 sm:justify-start">
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-white/70">
                {videos.length} vidéo{videos.length > 1 ? "s" : ""} sélectionnée{videos.length > 1 ? "s" : ""} par Kelo Modération
              </span>
              <a href={creator.profileUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-bold text-black hover:bg-white/90">
                Profil TikTok <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-4xl border-t border-white/10 px-3 py-6 sm:px-8">
        <div className="mb-5 flex items-center justify-center gap-2 text-sm font-bold text-white/80">
          <Video className="h-4 w-4" /> Vidéos sélectionnées
        </div>
        {videos.length ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
            {videos.map((video) => (
              <button key={video.videoId} type="button" onClick={() => setSelectedVideo(video)} className="group relative aspect-[3/4] overflow-hidden rounded-xl bg-neutral-900 text-left">
                {video.thumbnailUrl ? (
                  <img src={video.thumbnailUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-white/30"><Music2 className="h-10 w-10" /></div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-black/10" />
                <span className="absolute left-3 top-3 rounded-full bg-black/55 px-2 py-1 text-[10px] font-bold">TikTok</span>
                <span className="absolute bottom-3 left-3 right-3 line-clamp-3 text-xs font-semibold leading-5 text-white">
                  {video.title || "Voir la vidéo"}
                </span>
                <span className="absolute bottom-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-black shadow-lg">
                  <Play className="ml-0.5 h-4 w-4" fill="currentColor" />
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-white/15 px-5 py-12 text-center text-sm text-white/50">
            Aucune vidéo sélectionnée pour ce créateur.
          </div>
        )}
      </section>

      {selectedVideo ? (
        <div role="dialog" aria-modal="true" aria-label="Lecture de la vidéo TikTok" className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-3 backdrop-blur-sm" onClick={() => setSelectedVideo(null)}>
          <div className="relative h-[min(82vh,760px)] w-full max-w-[430px] overflow-hidden rounded-2xl bg-black shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <button type="button" onClick={() => setSelectedVideo(null)} aria-label="Fermer" className="absolute right-3 top-3 z-10 rounded-full bg-black/70 px-3 py-2 text-sm font-bold text-white">✕</button>
            <iframe
              src={`https://www.tiktok.com/player/v1/${encodeURIComponent(selectedVideo.videoId)}?autoplay=1&controls=1&description=0&music_info=1`}
              title={`Vidéo TikTok de ${creator.displayName}`}
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
              allowFullScreen
              className="h-full w-full border-0"
            />
            {selectedVideo.title ? <p className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/90 to-transparent px-4 pb-4 pt-10 text-sm text-white">{selectedVideo.title}</p> : null}
          </div>
        </div>
      ) : null}
    </main>
  );
}
