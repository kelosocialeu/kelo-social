"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FileImage, Film, Image as ImageIcon, Laugh, LoaderCircle, Search, ShieldAlert, X } from "lucide-react";

import CurrentUserAvatar from "@/components/feed/CurrentUserAvatar";
import VideoRecorderDialog from "@/components/feed/VideoRecorderDialog";
import KeloEmojiPicker from "@/components/ui/KeloEmojiPicker";
import VerificationRequiredDialog from "@/components/verification/VerificationRequiredDialog";
import { useIdentityVerification } from "@/hooks/useIdentityVerification";
import { createPost, MAX_POST_IMAGES, POST_CHARACTER_LIMIT, type PostContentLabel } from "@/lib/atproto/posts";
import { getActiveMention, insertMention, searchMentionActors, type MentionActor } from "@/lib/atproto/mentions";

export const OPEN_GLOBAL_COMPOSER_EVENT = "kelo-open-composer";

function characterCount(value: string): number {
  return Array.from(value).length;
}

type GifResult = {
  id: string;
  title: string;
  previewUrl: string;
  downloadUrl: string;
};

function revokePreviews(urls: string[]) {
  urls.forEach((url) => URL.revokeObjectURL(url));
}

export default function GlobalPostComposer({ openRequest = 0 }: { openRequest?: number }) {
  const { checked, verified, dialogOpen, requireVerification, closeDialog } = useIdentityVerification();
  const [open, setOpen] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [contentLabel, setContentLabel] = useState<"" | PostContentLabel>("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [composerMode, setComposerMode] = useState<"post" | "reel">("post");
  const [videoRecorderOpen, setVideoRecorderOpen] = useState(false);
  const [gifBankOpen, setGifBankOpen] = useState(false);
  const [gifQuery, setGifQuery] = useState("");
  const [gifResults, setGifResults] = useState<GifResult[]>([]);
  const [gifLoading, setGifLoading] = useState(false);
  const [gifError, setGifError] = useState("");
  const [mentionActors, setMentionActors] = useState<MentionActor[]>([]);
  const [mentionRange, setMentionRange] = useState<{ start: number; end: number } | null>(null);
  const mentionAbortRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const gifInputRef = useRef<HTMLInputElement>(null);


  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    if (!gifBankOpen) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setGifLoading(true);
      setGifError("");
      try {
        const apiKey = process.env.NEXT_PUBLIC_GIPHY_API_KEY;
        if (!apiKey) throw new Error("La banque de GIF doit être configurée par l’administrateur.");
        const query = gifQuery.trim().slice(0, 50);
        const endpoint = query.length >= 2 ? "search" : "trending";
        const params = new URLSearchParams({
          api_key: apiKey,
          limit: "24",
          rating: "pg-13",
          lang: "fr",
        });
        if (endpoint === "search") params.set("q", query);
        const response = await fetch(`https://api.giphy.com/v1/gifs/${endpoint}?${params.toString()}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        const payload = await response.json();
        if (!response.ok) throw new Error("La banque de GIF est temporairement indisponible.");
        const gifs = (Array.isArray(payload.data) ? payload.data : []).flatMap((gif: any) => {
          const previewUrl = gif.images?.fixed_width?.url || gif.images?.preview_gif?.url;
          const downloadUrl = gif.images?.original?.url || gif.images?.fixed_width?.url;
          if (!gif.id || !previewUrl || !downloadUrl) return [];
          return [{ id: String(gif.id), title: String(gif.title || gif.alt_text || "GIF").slice(0, 160), previewUrl, downloadUrl }];
        });
        if (!controller.signal.aborted) setGifResults(gifs);
      } catch (error) {
        if (!controller.signal.aborted) {
          setGifResults([]);
          setGifError(error instanceof Error ? error.message : "Impossible de charger les GIF.");
        }
      } finally {
        if (!controller.signal.aborted) setGifLoading(false);
      }
    }, gifQuery.trim().length >= 2 ? 300 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [gifBankOpen, gifQuery]);

  useEffect(() => {
    const caret = textareaRef.current?.selectionStart ?? text.length;
    const active = getActiveMention(text, caret);
    if (!active || !open) {
      mentionAbortRef.current?.abort();
      setMentionActors([]);
      setMentionRange(null);
      return;
    }
    const controller = new AbortController();
    mentionAbortRef.current?.abort();
    mentionAbortRef.current = controller;
    const timer = window.setTimeout(() => {
      void searchMentionActors(active.query, controller.signal)
        .then((actors) => {
          if (!controller.signal.aborted) {
            setMentionActors(actors);
            setMentionRange({ start: active.start, end: active.end });
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) setMentionActors([]);
        });
    }, 120);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [text, open]);

  function selectMention(actor: MentionActor) {
    if (!mentionRange) return;
    const result = insertMention(text, mentionRange.start, mentionRange.end, actor.handle);
    setText(result.text);
    setMentionActors([]);
    setMentionRange(null);
    window.setTimeout(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(result.caret, result.caret);
    }, 0);
  }

  const count = useMemo(() => characterCount(text), [text]);
  const overLimit = count > POST_CHARACTER_LIMIT;
  const hasVideo = files.some((file) => file.type.startsWith("video/"));

  useEffect(() => {
    if (openRequest <= 0) return;
    setComposerMode("post");
    setOpen(true);
  }, [openRequest]);

  useEffect(() => {
    const showComposer = (event: Event) => {
      const detail = event instanceof CustomEvent ? event.detail : undefined;
      const incomingFile = detail?.file instanceof File ? detail.file : null;
      const mode = detail?.mode === "reel" ? "reel" : "post";
      setComposerMode(mode);
      setOpen(true);
      if (incomingFile) applyFiles([incomingFile]);
    };
    window.addEventListener(OPEN_GLOBAL_COMPOSER_EVENT, showComposer);
    return () => window.removeEventListener(OPEN_GLOBAL_COMPOSER_EVENT, showComposer);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  useEffect(() => () => revokePreviews(previews), [previews]);

  function resetComposer() {
    revokePreviews(previews);
    setText(""); setFiles([]); setPreviews([]); setContentLabel(""); setEmojiOpen(false); setError(""); setComposerMode("post"); setVideoRecorderOpen(false);
  }

  function closeComposer() {
    if (loading) return;
    setOpen(false);
    resetComposer();
  }

  function applyFiles(selected: File[]) {
    setError("");
    const selectedVideos = selected.filter((file) => file.type.startsWith("video/"));
    const selectedImages = selected.filter((file) => file.type.startsWith("image/"));
    if (selectedVideos.length > 0) {
      if (selectedVideos.length > 1) { setError("Une seule vidéo est autorisée par publication."); return; }
      revokePreviews(previews); setFiles([selectedVideos[0]]); setPreviews([URL.createObjectURL(selectedVideos[0])]); return;
    }
    if (hasVideo) { setError("Retirez la vidéo avant d’ajouter une image ou un GIF."); return; }
    const nextFiles = [...files, ...selectedImages].slice(0, MAX_POST_IMAGES);
    if (files.length + selectedImages.length > MAX_POST_IMAGES) setError(`${MAX_POST_IMAGES} images ou GIF maximum par publication.`);
    revokePreviews(previews); setFiles(nextFiles); setPreviews(nextFiles.map((file) => URL.createObjectURL(file)));
  }

  function removeFile(index: number) {
    const nextFiles = files.filter((_, itemIndex) => itemIndex !== index);
    revokePreviews(previews); setFiles(nextFiles); setPreviews(nextFiles.map((file) => URL.createObjectURL(file)));
  }

  function insertEmoji(emoji: string) {
    const textarea = textareaRef.current;
    const start = textarea?.selectionStart ?? text.length;
    const end = textarea?.selectionEnd ?? text.length;
    const nextText = `${text.slice(0, start)}${emoji}${text.slice(end)}`;
    if (characterCount(nextText) > POST_CHARACTER_LIMIT) return;
    setText(nextText);
    window.setTimeout(() => {
      textarea?.focus();
      const cursor = start + emoji.length;
      textarea?.setSelectionRange(cursor, cursor);
    }, 0);
  }


  async function selectGif(gif: GifResult) {
    setGifLoading(true);
    setGifError("");
    try {
      const response = await fetch(`/api/gifs/image?url=${encodeURIComponent(gif.downloadUrl)}`, {
        cache: "no-store",
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error === "GIF_TOO_LARGE" || payload?.error === "GIF_TOO_LARGE_OR_EMPTY"
          ? "Ce GIF dépasse la limite de 10 Mo."
          : "Impossible d’ajouter ce GIF. Essayez-en un autre.");
      }
      const blob = await response.blob();
      const safeName = (gif.title || "kelo-gif").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 60) || "kelo-gif";
      const file = new File([blob], `${safeName}.gif`, { type: "image/gif" });
      applyFiles([file]);
      setGifBankOpen(false);
      setGifQuery("");
    } catch (error) {
      setGifError(error instanceof Error ? error.message : "Impossible d’ajouter ce GIF.");
    } finally {
      setGifLoading(false);
    }
  }

  async function publish() {
    if (!requireVerification()) return;
    if (overLimit || (!text.trim() && files.length === 0)) return;
    setLoading(true); setError("");
    try {
      const post = await createPost(text, { files, labels: contentLabel ? [contentLabel] : [] });
      window.dispatchEvent(new CustomEvent("kelo-post-created", { detail: post }));
      setOpen(false); resetComposer();
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : "Publication impossible.");
    } finally { setLoading(false); }
  }

  if (!open || !portalReady) return <VerificationRequiredDialog open={dialogOpen} onClose={closeDialog} />;

  return createPortal((
    <>
      <div className="fixed inset-0 z-[80] bg-black/55 backdrop-blur-sm" style={{ position: "fixed", inset: 0, zIndex: 2147483000 }} onClick={closeComposer} />
      <section role="dialog" aria-modal="true" aria-label={composerMode === "reel" ? "Publier un Réel" : "Écrire une publication"} style={{ position: "fixed", left: "0", right: "0", bottom: "0", zIndex: 2147483001, display: "flex", flexDirection: "column", height: "92vh", maxHeight: "calc(100vh - 8px)", minHeight: "min(420px, 70vh)", boxSizing: "border-box", backgroundColor: "#ffffff", color: "#151515", overflow: "hidden" }} className="rounded-t-3xl shadow-2xl md:left-1/2 md:top-1/2 md:bottom-auto md:h-[min(80dvh,760px)] md:w-[min(680px,calc(100%-2rem))] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-3xl">
        <header className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-kelo-border bg-white/95 px-4 py-3 backdrop-blur">
          <button type="button" onClick={closeComposer} className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-kelo-background" aria-label="Fermer"><X className="h-5 w-5" /></button>
          <h2 className="font-extrabold text-kelo-text">{composerMode === "reel" ? "Publier un Réel" : "Écrire un post"}</h2><span className="h-10 w-10" aria-hidden="true" />
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="flex gap-3 p-4 pb-4">
          <CurrentUserAvatar />
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-3">
              <div className="relative min-w-0 flex-1">
                <textarea ref={textareaRef} value={text} maxLength={POST_CHARACTER_LIMIT} onChange={(event) => setText(event.target.value)} placeholder={composerMode === "reel" ? "Ajouter une légende..." : "Quoi de neuf ?"} rows={6} className="min-h-36 w-full resize-none bg-transparent text-lg leading-relaxed text-kelo-text placeholder-kelo-muted focus:outline-none" />
                {mentionActors.length > 0 && mentionRange && (
                  <div className="absolute left-0 right-0 top-full z-50 mt-2 max-h-64 overflow-y-auto rounded-2xl border border-kelo-border bg-white p-1.5 shadow-xl">
                    {mentionActors.map((actor) => (
                      <button key={actor.did} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => selectMention(actor)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-kelo-background">
                        {actor.avatar ? <img src={actor.avatar} alt="" className="h-9 w-9 rounded-full object-cover" /> : <span className="flex h-9 w-9 items-center justify-center rounded-full bg-kelo-gradient text-sm font-bold text-white">{(actor.displayName || actor.handle).charAt(0).toUpperCase()}</span>}
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-bold text-kelo-text">{actor.displayName || actor.handle}</span>
                          <span className="block truncate text-xs text-kelo-muted">@{actor.handle}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <span className={`mt-1 flex-shrink-0 text-sm font-bold ${overLimit ? "text-kelo-danger" : count >= POST_CHARACTER_LIMIT - 30 ? "text-amber-600" : "text-kelo-muted"}`}>{count}/{POST_CHARACTER_LIMIT}</span>
            </div>
            {previews.length > 0 && <div className={`mt-3 grid gap-2 overflow-hidden rounded-2xl ${previews.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>{previews.map((preview, index) => <div key={preview} className="relative overflow-hidden rounded-2xl bg-black">{files[index]?.type.startsWith("video/") ? <video src={preview} controls playsInline className="max-h-[55dvh] w-full object-contain" /> : <img src={preview} alt="Aperçu du média" className="max-h-80 w-full object-cover" />}<button type="button" onClick={() => removeFile(index)} className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white" aria-label="Retirer le média"><X className="h-4 w-4" /></button></div>)}</div>}
            <div className="mt-3 rounded-2xl border border-kelo-border bg-kelo-background/70 p-3">
              <label className="flex items-center gap-2 text-sm font-bold text-kelo-text"><ShieldAlert className="h-4 w-4 text-kelo-primary" />Avertissement de contenu</label>
              <select value={contentLabel} onChange={(event) => setContentLabel(event.target.value as "" | PostContentLabel)} className="mt-2 w-full rounded-xl border border-kelo-border bg-white px-3 py-2 text-sm text-kelo-text focus:outline-none focus:ring-2 focus:ring-kelo-primary"><option value="">Aucun avertissement</option><option value="nudity">Nudité</option><option value="sexual">Contenu suggestif</option><option value="graphic-media">Actualité crue / contenu graphique</option></select>
              <p className="mt-1 text-xs text-kelo-muted">Le lecteur verra un avertissement ou le contenu sera masqué selon ses propres réglages de modération.</p>
            </div>
            {error && <p className="mt-3 rounded-2xl bg-red-50 p-3 text-sm font-semibold text-kelo-danger">{error}</p>}
            <div className="sticky bottom-0 z-20 relative mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-kelo-border bg-white/95 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur">
              <div className="flex items-center gap-1">
                <input ref={imageInputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(event) => { applyFiles(Array.from(event.target.files || [])); event.target.value = ""; }} />
                <input ref={gifInputRef} type="file" accept="image/gif" className="hidden" onChange={(event) => { applyFiles(Array.from(event.target.files || [])); event.target.value = ""; }} />
                <button type="button" onClick={() => imageInputRef.current?.click()} className="flex h-10 w-10 items-center justify-center rounded-full text-kelo-primary hover:bg-kelo-background" title="Ajouter une photo" aria-label="Ajouter une photo"><ImageIcon className="h-5 w-5" /></button>
                <button type="button" onClick={() => setVideoRecorderOpen(true)} className="flex h-10 w-10 items-center justify-center rounded-full text-kelo-primary hover:bg-kelo-background" title="Filmer ou ajouter une vidéo" aria-label="Filmer ou ajouter une vidéo"><Film className="h-5 w-5" /></button>
                <button type="button" onClick={() => { setGifBankOpen(true); setGifQuery(""); setGifError(""); }} className="flex h-10 items-center gap-1 rounded-full px-2 text-xs font-bold text-kelo-primary hover:bg-kelo-background" title="Rechercher un GIF" aria-label="Rechercher un GIF"><FileImage className="h-5 w-5" /> GIF</button>
                <button type="button" onClick={() => setEmojiOpen((value) => !value)} className="flex h-10 w-10 items-center justify-center rounded-full text-kelo-primary hover:bg-kelo-background" title="Tous les émojis" aria-label="Tous les émojis"><Laugh className="h-5 w-5" /></button>
                {emojiOpen && <div className="absolute bottom-14 left-0 z-30"><KeloEmojiPicker onSelect={insertEmoji} /></div>}
              </div>
              <button type="button" onClick={publish} disabled={loading || overLimit || (!text.trim() && files.length === 0) || !verified || !checked} className="ml-auto rounded-full bg-kelo-gradient px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">{loading ? "Publication..." : composerMode === "reel" ? "Publier le Réel" : "Publier"}</button>
            </div>
          </div>
        </div>
        </div>
      </section>
      {gifBankOpen && (
        <div className="fixed inset-0 z-[110] flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={() => setGifBankOpen(false)}>
          <section role="dialog" aria-modal="true" aria-label="Banque de GIF" onClick={(event) => event.stopPropagation()} className="flex h-[88dvh] max-h-[88dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-kelo-border bg-white shadow-2xl sm:h-[min(88dvh,760px)] sm:rounded-3xl">
            <header className="flex items-center justify-between border-b border-kelo-border px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-kelo-primary/10 text-kelo-primary"><FileImage className="h-5 w-5" /></span>
                <div>
                  <h3 className="font-extrabold text-kelo-text">Banque de GIF</h3>
                  <p className="text-xs text-kelo-muted">Recherchez et ajoutez un GIF à votre post</p>
                </div>
              </div>
              <button type="button" onClick={() => setGifBankOpen(false)} aria-label="Fermer la banque de GIF" className="flex h-9 w-9 items-center justify-center rounded-full text-kelo-muted hover:bg-kelo-background"><X className="h-5 w-5" /></button>
            </header>
            <div className="border-b border-kelo-border p-3">
              <div className="flex items-center gap-2 rounded-2xl border border-kelo-border bg-kelo-background px-3">
                <Search className="h-4 w-4 flex-shrink-0 text-kelo-muted" />
                <input autoFocus value={gifQuery} onChange={(event) => setGifQuery(event.target.value)} placeholder="Rechercher un GIF…" className="h-11 min-w-0 flex-1 bg-transparent text-sm text-kelo-text outline-none placeholder:text-kelo-muted" />
                {gifQuery && <button type="button" onClick={() => setGifQuery("")} className="text-xs font-semibold text-kelo-muted">Effacer</button>}
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {gifLoading && gifResults.length === 0 && <div className="flex items-center justify-center gap-2 py-10 text-sm text-kelo-muted"><LoaderCircle className="h-5 w-5 animate-spin" />Chargement des GIF…</div>}
              {gifError && <div className="rounded-2xl bg-red-50 p-4 text-sm text-red-700"><p>{gifError}</p>{gifError.includes("configurée") && <p className="mt-2 text-xs">L’administrateur doit ajouter la clé API GIPHY dans les variables d’environnement de Kelo Social sur Render.</p>}</div>}
              {!gifLoading && !gifError && gifResults.length === 0 && <p className="py-10 text-center text-sm text-kelo-muted">Aucun GIF trouvé. Essayez une autre recherche.</p>}
              {gifResults.length > 0 && <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">{gifResults.map((gif) => (
                <button key={gif.id} type="button" disabled={gifLoading} onClick={() => void selectGif(gif)} title={gif.title} className="group relative aspect-square overflow-hidden rounded-xl bg-kelo-background focus:outline-none focus:ring-2 focus:ring-kelo-primary disabled:opacity-60">
                  <img src={gif.previewUrl} alt={gif.title} loading="lazy" className="h-full w-full object-cover transition-transform group-hover:scale-105" />
                  <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/75 to-transparent px-2 pb-2 pt-5 text-left text-xs font-semibold text-white">{gif.title}</span>
                </button>
              ))}</div>}
              {gifLoading && gifResults.length > 0 && <p className="py-3 text-center text-xs text-kelo-muted">Mise à jour…</p>}
            </div>
            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-kelo-border px-4 py-3">
              <button type="button" onClick={() => { setGifBankOpen(false); gifInputRef.current?.click(); }} className="rounded-full border border-kelo-border px-3 py-2 text-xs font-bold text-kelo-text hover:bg-kelo-background">Importer un GIF depuis mon appareil</button>
              <span className="text-[11px] text-kelo-muted">Powered by GIPHY</span>
            </footer>
          </section>
        </div>
      )}
      <VideoRecorderDialog open={videoRecorderOpen} onClose={() => setVideoRecorderOpen(false)} onVideoSelected={(file) => { applyFiles([file]); setVideoRecorderOpen(false); }} />
      <VerificationRequiredDialog open={dialogOpen} onClose={closeDialog} />
    </>), document.body);
}
