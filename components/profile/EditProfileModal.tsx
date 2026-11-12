"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  PROFILE_BIO_LIMIT,
  PROFILE_DISPLAY_NAME_LIMIT,
  updateOwnProfile,
} from "@/lib/atproto/profile-update";

interface MentionActor {
  did: string;
  handle: string;
  displayName?: string;
  avatar?: string;
}

type ActiveMention = { query: string; start: number; end: number };

function getActiveMention(text: string, caret: number): ActiveMention | null {
  const before = text.slice(0, caret);
  const match = before.match(/(?:^|\s)@([a-zA-Z0-9._-]*)$/);
  if (!match) return null;
  const query = match[1] || "";
  const start = caret - query.length - 1;
  return { query, start, end: caret };
}

async function searchMentionActors(query: string, signal: AbortSignal): Promise<MentionActor[]> {
  if (!query.trim()) return [];
  const response = await fetch(
    "https://public.api.bsky.app/xrpc/app.bsky.actor.searchActors?q=" + encodeURIComponent(query) + "&limit=8",
    { signal, headers: { Accept: "application/json" } }
  );
  if (!response.ok) return [];
  const data = await response.json();
  return Array.isArray(data?.actors)
    ? data.actors.map((actor: any) => ({
        did: String(actor.did || ""),
        handle: String(actor.handle || ""),
        displayName: actor.displayName ? String(actor.displayName) : undefined,
        avatar: actor.avatar ? String(actor.avatar) : undefined,
      })).filter((actor: MentionActor) => actor.did && actor.handle)
    : [];
}

function insertMention(text: string, start: number, end: number, handle: string) {
  const value = text.slice(0, start) + "@" + handle + " " + text.slice(end);
  return { text: value, caret: start + handle.length + 2 };
}

interface EditProfileModalProps {
  open: boolean;
  profile: any;
  onClose: () => void;
  onSaved: (profile: any) => void;
}

function countCharacters(value: string): number {
  return Array.from(value).length;
}

export default function EditProfileModal({
  open,
  profile,
  onClose,
  onSaved,
}: EditProfileModalProps) {
  const [displayName, setDisplayName] = useState("");
  const [description, setDescription] = useState("");
  const [links, setLinks] = useState<Array<{ label: string; url: string; kind: "website" | "payment" | "donation"; gradient: "blue-purple" | "pink-orange" | "green-blue" | "gold-pink" | "violet-cyan" }>>([]);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [mentionActors, setMentionActors] = useState<MentionActor[]>([]);
  const [mentionRange, setMentionRange] = useState<{ start: number; end: number } | null>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const mentionAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    setDisplayName(profile?.displayName || "");
    setDescription(profile?.description || "");
    setLinks(Array.isArray(profile?.keloLinks) ? profile.keloLinks.map((link: any) => ({ label: link.label || "", url: link.url || "", kind: link.kind || "website", gradient: link.gradient || "blue-purple" })) : []);
    setAvatarFile(null);
    setBannerFile(null);
    setError("");
  }, [open, profile]);

  const avatarPreview = useMemo(
    () => (avatarFile ? URL.createObjectURL(avatarFile) : profile?.avatar || ""),
    [avatarFile, profile?.avatar]
  );

  const bannerPreview = useMemo(
    () => (bannerFile ? URL.createObjectURL(bannerFile) : profile?.banner || ""),
    [bannerFile, profile?.banner]
  );

  useEffect(() => {
    return () => {
      if (avatarFile && avatarPreview.startsWith("blob:")) URL.revokeObjectURL(avatarPreview);
    };
  }, [avatarFile, avatarPreview]);

  useEffect(() => {
    return () => {
      if (bannerFile && bannerPreview.startsWith("blob:")) URL.revokeObjectURL(bannerPreview);
    };
  }, [bannerFile, bannerPreview]);


  useEffect(() => {
    const caret = descriptionRef.current?.selectionStart ?? description.length;
    const active = getActiveMention(description, caret);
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
  }, [description, open]);

  function selectMention(actor: MentionActor) {
    if (!mentionRange) return;
    const result = insertMention(description, mentionRange.start, mentionRange.end, actor.handle);
    setDescription(result.text);
    setMentionActors([]);
    setMentionRange(null);
    window.setTimeout(() => {
      descriptionRef.current?.focus();
      descriptionRef.current?.setSelectionRange(result.caret, result.caret);
    }, 0);
  }

  if (!open) return null;

  const displayCount = countCharacters(displayName);
  const bioCount = countCharacters(description);
  const invalid =
    displayCount > PROFILE_DISPLAY_NAME_LIMIT ||
    bioCount > PROFILE_BIO_LIMIT;

  async function handleSave() {
    if (saving || invalid) return;
    setSaving(true);
    setError("");

    try {
      const updated = await updateOwnProfile({
        displayName,
        description,
        links,
        avatar: avatarFile,
        banner: bannerFile,
      });

      onSaved({
        ...profile,
        ...updated,
        displayName: updated?.displayName ?? displayName.trim(),
        description: updated?.description ?? description.trim(),
        avatar: updated?.avatar || avatarPreview || profile?.avatar,
        banner: updated?.banner || bannerPreview || profile?.banner,
      });
      onClose();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Impossible de modifier le profil."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target && !saving) onClose();
      }}
    >
      <section className="max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:max-w-xl sm:rounded-3xl">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-kelo-border bg-white/95 px-5 py-4 backdrop-blur">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-full px-3 py-2 text-sm font-bold text-kelo-muted transition hover:bg-kelo-background"
          >
            Annuler
          </button>
          <h2 className="text-lg font-extrabold">Modifier le profil</h2>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || invalid}
            className="rounded-full bg-kelo-primary px-4 py-2 text-sm font-extrabold text-white transition disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Enregistrement..." : "Enregistrer"}
          </button>
        </header>

        <div className="space-y-5 p-5">
          <div>
            <label className="mb-2 block text-sm font-bold">Photo de couverture</label>
            <label className="relative flex h-40 cursor-pointer items-center justify-center overflow-hidden rounded-2xl bg-kelo-gradient">
              {bannerPreview ? (
                <img src={bannerPreview} alt="Aperçu de la couverture" className="h-full w-full object-cover" />
              ) : (
                <span className="font-bold text-white">Ajouter une couverture</span>
              )}
              <span className="absolute rounded-full bg-black/55 px-3 py-2 text-xs font-bold text-white">
                Changer la photo
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(event) => setBannerFile(event.target.files?.[0] || null)}
              />
            </label>
          </div>

          <div>
            <label className="mb-2 block text-sm font-bold">Photo de profil</label>
            <label className="relative inline-flex h-28 w-28 cursor-pointer items-center justify-center overflow-hidden rounded-full border-4 border-white bg-kelo-gradient shadow-md">
              {avatarPreview ? (
                <img src={avatarPreview} alt="Aperçu du profil" className="h-full w-full object-cover" />
              ) : (
                <span className="text-3xl font-extrabold text-white">
                  {(displayName || profile?.handle || "K").charAt(0).toUpperCase()}
                </span>
              )}
              <span className="absolute inset-x-0 bottom-0 bg-black/55 py-2 text-center text-[11px] font-bold text-white">
                Modifier
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(event) => setAvatarFile(event.target.files?.[0] || null)}
              />
            </label>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <label htmlFor="profile-display-name" className="text-sm font-bold">
                Nom d’affichage
              </label>
              <span className={`text-xs ${displayCount > PROFILE_DISPLAY_NAME_LIMIT ? "text-kelo-danger" : "text-kelo-muted"}`}>
                {displayCount}/{PROFILE_DISPLAY_NAME_LIMIT}
              </span>
            </div>
            <input
              id="profile-display-name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              className="w-full rounded-2xl border border-kelo-border px-4 py-3 outline-none transition focus:border-kelo-primary focus:ring-2 focus:ring-kelo-primary/15"
              placeholder="Votre nom"
            />
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <label htmlFor="profile-description" className="text-sm font-bold">
                Bio
              </label>
              <span className={`text-xs ${bioCount > PROFILE_BIO_LIMIT ? "text-kelo-danger" : "text-kelo-muted"}`}>
                {bioCount}/{PROFILE_BIO_LIMIT}
              </span>
            </div>
            <div className="relative">
              <textarea
                id="profile-description"
                ref={descriptionRef}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={6}
                className="w-full resize-none rounded-2xl border border-kelo-border px-4 py-3 outline-none transition focus:border-kelo-primary focus:ring-2 focus:ring-kelo-primary/15"
                placeholder="Parlez de vous..."
              />
              {mentionActors.length > 0 && mentionRange && (
                <div className="absolute left-0 right-0 top-full z-[120] mt-2 max-h-64 overflow-y-auto rounded-2xl border border-kelo-border bg-white p-1.5 shadow-xl">
                  {mentionActors.map((actor) => (
                    <button
                      key={actor.did}
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => selectMention(actor)}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-kelo-background"
                    >
                      {actor.avatar ? (
                        <img src={actor.avatar} alt="" className="h-9 w-9 rounded-full object-cover" />
                      ) : (
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-kelo-gradient text-sm font-bold text-white">
                          {(actor.displayName || actor.handle).charAt(0).toUpperCase()}
                        </span>
                      )}
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold text-kelo-text">{actor.displayName || actor.handle}</span>
                        <span className="block truncate text-xs text-kelo-muted">@{actor.handle}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <label className="text-sm font-bold">Liens du profil</label>
              <span className="text-xs text-kelo-muted">{links.length}/5</span>
            </div>
            <p className="mb-3 text-xs text-kelo-muted">Ces liens sont synchronisés sur votre compte AT Protocol et apparaissent sous votre biographie.</p>
            <div className="space-y-3">
              {links.map((link, index) => (
                <div key={index} className="rounded-2xl border border-kelo-border p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-kelo-muted">Lien {index + 1}</span>
                    <button type="button" onClick={() => setLinks((current) => current.filter((_, i) => i !== index))} className="text-xs font-bold text-kelo-danger">Supprimer</button>
                  </div>
                  <input value={link.label} onChange={(event) => setLinks((current) => current.map((item, i) => i === index ? { ...item, label: event.target.value } : item))} maxLength={40} placeholder="Nom du lien (ex. Site web)" className="mb-2 w-full rounded-xl border border-kelo-border px-3 py-2 text-sm outline-none focus:border-kelo-primary" />
                  <input value={link.url} onChange={(event) => setLinks((current) => current.map((item, i) => i === index ? { ...item, url: event.target.value } : item))} type="url" placeholder="https://exemple.com" className="w-full rounded-xl border border-kelo-border px-3 py-2 text-sm outline-none focus:border-kelo-primary" />
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <select value={link.kind} onChange={(event) => setLinks((current) => current.map((item, i) => i === index ? { ...item, kind: event.target.value as typeof item.kind } : item))} className="w-full rounded-xl border border-kelo-border bg-white px-3 py-2 text-sm">
                      <option value="website">Lien classique</option>
                      <option value="payment">Paiement</option>
                      <option value="donation">Don / soutien</option>
                    </select>
                    <select value={link.gradient} onChange={(event) => setLinks((current) => current.map((item, i) => i === index ? { ...item, gradient: event.target.value as typeof item.gradient } : item))} className="w-full rounded-xl border border-kelo-border bg-white px-3 py-2 text-sm">
                      <option value="blue-purple">Bleu → violet</option>
                      <option value="pink-orange">Rose → orange</option>
                      <option value="green-blue">Vert → bleu</option>
                      <option value="gold-pink">Doré → rose</option>
                      <option value="violet-cyan">Violet → cyan</option>
                    </select>
                  </div>
                  <div className="mt-2 h-2 rounded-full" style={{ backgroundImage: ({ "blue-purple": "linear-gradient(90deg,#2563eb,#8b5cf6)", "pink-orange": "linear-gradient(90deg,#ec4899,#f97316)", "green-blue": "linear-gradient(90deg,#10b981,#0ea5e9)", "gold-pink": "linear-gradient(90deg,#f59e0b,#ec4899)", "violet-cyan": "linear-gradient(90deg,#8b5cf6,#06b6d4)" } as Record<string,string>)[link.gradient] }} />
                </div>
              ))}
            </div>
            {links.length < 5 && <button type="button" onClick={() => setLinks((current) => [...current, { label: "", url: "", kind: "website", gradient: "blue-purple" }])} className="mt-3 rounded-full border border-kelo-primary px-4 py-2 text-sm font-bold text-kelo-primary transition hover:bg-kelo-primary/5">+ Ajouter un lien</button>}
          </div>

          {error && (
            <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-semibold text-kelo-danger">
              {error}
            </p>
          )}

          <p className="text-xs leading-relaxed text-kelo-muted">
            Les modifications sont enregistrées directement sur votre profil AT Protocol et restent donc liées à votre compte, quel que soit l’appareil utilisé.
          </p>
        </div>
      </section>
    </div>
  );
}
