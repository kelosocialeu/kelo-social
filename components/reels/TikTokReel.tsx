"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ExternalLink, Volume2, VolumeX, Play, Heart } from "lucide-react";
import { getStoredSession } from "@/services/auth.service";

type TikTokVideo = {
  id: string;
  videoId: string;
  url: string;
  authorName: string;
  authorUrl: string;
  title: string;
  thumbnailUrl?: string | null;
};

export default function TikTokReel({ video }: { video: TikTokVideo }) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [keloLiked, setKeloLiked] = useState(false);
  const [keloLikeCount, setKeloLikeCount] = useState(0);
  const [likeBusy, setLikeBusy] = useState(false);
  const [likeError, setLikeError] = useState("");

  useEffect(() => {
    let active = true;
    const session = getStoredSession();
    if (!session) return;
    fetch("/api/reels/tiktok/like", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "state", videoId: video.videoId, session }),
      cache: "no-store",
    }).then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "État des J’aime indisponible.");
      if (active) { setKeloLiked(Boolean(data.liked)); setKeloLikeCount(Number(data.likeCount) || 0); }
    }).catch(() => {});
    return () => { active = false; };
  }, [video.videoId]);

  const toggleKeloLike = async () => {
    if (likeBusy) return;
    const session = getStoredSession();
    if (!session) { setLikeError("Connectez-vous pour aimer cette vidéo sur Kelo Social."); return; }
    setLikeBusy(true);
    setLikeError("");
    try {
      const response = await fetch("/api/reels/tiktok/like", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: keloLiked ? "unlike" : "like", videoId: video.videoId, session }),
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Impossible d’enregistrer le J’aime.");
      setKeloLiked(Boolean(data.liked));
      setKeloLikeCount(Number(data.likeCount) || 0);
    } catch (error) {
      setLikeError(error instanceof Error ? error.message : "Impossible d’enregistrer le J’aime.");
    } finally { setLikeBusy(false); }
  };

  const send = (type: "play" | "pause" | "mute" | "unMute") => {
    iframeRef.current?.contentWindow?.postMessage(
      { type, "x-tiktok-player": true },
      "https://www.tiktok.com"
    );
  };

  useEffect(() => {
    const node = sectionRef.current;
    if (!node) return;
    const loadObserver = new IntersectionObserver(([entry]) => {
      setLoaded(entry.isIntersecting);
    }, { rootMargin: "500px 0px", threshold: 0.01 });
    const visibilityObserver = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting && entry.intersectionRatio >= 0.65);
    }, { threshold: [0.65] });
    loadObserver.observe(node);
    visibilityObserver.observe(node);
    return () => { loadObserver.disconnect(); visibilityObserver.disconnect(); };
  }, []);

  useEffect(() => {
    if (!loaded) { setPlayerReady(false); return; }
    if (!playerReady) return;
    if (visible) {
      send(muted ? "mute" : "unMute");
      send("play");
    } else {
      send("pause");
    }
  }, [visible, loaded, muted, playerReady]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== "https://www.tiktok.com" || event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data;
      if (!data || data["x-tiktok-player"] !== true) return;
      if (data.type === "onPlayerReady") setPlayerReady(true);
      if (data.type === "onStateChange") setPlaying(data.value === 1);
      if (data.type === "onMute" && typeof data.value === "boolean") setMuted(data.value);
      if (data.type === "onPlayerError" || data.type === "onError") {
        setFailed(true);
        const errorCode = Number(data.value?.errorCode ?? data.errorCode ?? data.value);
        if (errorCode === 1001) {
          void fetch("/api/reels/tiktok/check", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ videoId: video.videoId }),
            keepalive: true,
          }).catch(() => {});
        }
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const playerUrl = `https://www.tiktok.com/player/v1/${encodeURIComponent(video.videoId)}?autoplay=0&controls=0&description=0&music_info=1&rel=0`;
  const creatorHandle = video.authorUrl.match(/@([^/?]+)/)?.[1];
  const creatorProfileUrl = creatorHandle ? `/reels/creator/${encodeURIComponent(creatorHandle)}` : null;

  return (
    <section ref={sectionRef} className="relative h-[100dvh] w-full snap-start overflow-hidden bg-black text-white">
      {loaded && !failed ? (
        <iframe
          ref={iframeRef}
          src={playerUrl}
          title={`Vidéo TikTok de ${video.authorName}`}
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
          loading="lazy"
          onLoad={() => { setMuted(true); }}
          className="pointer-events-none absolute inset-0 h-full w-full border-0 bg-black"
          style={{ colorScheme: "dark" }}
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-neutral-950">
          {video.thumbnailUrl ? <img src={video.thumbnailUrl} alt="" className="absolute inset-0 h-full w-full object-contain opacity-70" /> : null}
          <div className="relative rounded-2xl bg-black/70 px-5 py-4 text-center text-sm">
            {failed ? "Cette vidéo TikTok n’est plus disponible." : "Chargement de TikTok…"}
          </div>
        </div>
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/80" />
      <div className="absolute bottom-[max(28px,env(safe-area-inset-bottom))] left-0 right-0 z-20 flex items-end gap-4 px-4 pb-4 sm:px-6">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex items-center gap-2 text-sm font-extrabold">
            {creatorProfileUrl ? (
              <Link href={creatorProfileUrl} className="truncate underline decoration-white/40 underline-offset-4 hover:text-white/80">
                {video.authorName} · @{creatorHandle}
              </Link>
            ) : (
              <span className="truncate">{video.authorName}</span>
            )}
            <span className="inline-flex shrink-0 items-center rounded-full bg-pink-500/90 px-2.5 py-1 text-[10px] font-extrabold text-white shadow-sm dark:bg-fuchsia-500/90">Vidéo TikTok</span>
          </div>
          {video.title ? <p className="line-clamp-3 max-w-xl text-sm leading-5">{video.title}</p> : null}
          <p className="mt-1 text-[10px] text-white/55">J’aime Kelo Social uniquement · indépendants des J’aime TikTok</p>
          {likeError ? <p role="status" className="mt-2 text-xs text-pink-200">{likeError}</p> : null}
          <a href={video.authorUrl || video.url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-white/85 underline underline-offset-4">
            Voir sur TikTok <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
        <div className="flex flex-col items-center gap-3 pb-1">
          <button type="button" onClick={() => void toggleKeloLike()} disabled={likeBusy} aria-label={keloLiked ? "Retirer le J’aime Kelo Social" : "Aimer sur Kelo Social"} className={`flex flex-col items-center gap-1 disabled:opacity-50 ${keloLiked ? "text-pink-400" : "text-white"}`}>
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/50"><Heart className="h-6 w-6" fill={keloLiked ? "currentColor" : "none"} /></span>
            <span className="text-[11px] font-bold text-white">{keloLikeCount}</span>
            <span className="text-[9px] font-semibold text-white/70">Kelo</span>
          </button>
          <button type="button" onClick={() => { const next = !muted; setMuted(next); send(next ? "mute" : "unMute"); }} aria-label={muted ? "Activer le son" : "Couper le son"} className="flex h-12 w-12 items-center justify-center rounded-full bg-black/50">
            {muted ? <VolumeX className="h-6 w-6" /> : <Volume2 className="h-6 w-6" />}
          </button>
          <button type="button" onClick={() => { send(playing ? "pause" : "play"); setPlaying(!playing); }} aria-label={playing ? "Mettre en pause" : "Lire"} className="flex h-12 w-12 items-center justify-center rounded-full bg-black/50">
            {playing ? <span className="text-xl font-black">Ⅱ</span> : <Play className="h-6 w-6" fill="currentColor" />}
          </button>
        </div>
      </div>
    </section>
  );
}
