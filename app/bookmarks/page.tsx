"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Bookmark, Clapperboard, ExternalLink, LoaderCircle, Play, Trash2 } from "lucide-react";
import Sidebar from "@/components/layout/Sidebar";
import Avatar from "@/components/feed/Avatar";
import AccountBadges from "@/components/ui/AccountBadges";
import PostCard from "@/components/feed/PostCard";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { useBookmarks } from "@/hooks/useBookmarks";
import { getStoredSession, getAuthenticatedAgent } from "@/services/auth.service";
import { deleteOwnPost } from "@/lib/atproto/posts";
import { deleteReelBookmark, listReelBookmarks } from "@/lib/atproto/bookmarks";

export default function BookmarksPage() {
  const { checked, handle } = useRequireAuth();
  const { bookmarks, isBookmarked, toggleBookmark } = useBookmarks();
  const [myDid, setMyDid] = useState<string | null>(null);
  const [tab, setTab] = useState<"posts" | "reels">("posts");
  const [reels, setReels] = useState<any[]>([]);
  const [loadingReels, setLoadingReels] = useState(false);
  const [reelError, setReelError] = useState("");

  const loadReels = useCallback(async () => {
    setLoadingReels(true);
    setReelError("");
    try {
      const refs = await listReelBookmarks();
      if (!refs.length) { setReels([]); return; }
      const { agent } = await getAuthenticatedAgent();
      const result = await agent.api.app.bsky.feed.getPosts({ uris: refs.map((item) => item.uri) });
      const order = new Map(refs.map((item, index) => [item.uri, index]));
      setReels(result.data.posts.filter((post: any) => {
        const embed = post.embed;
        return embed?.$type === "app.bsky.embed.video#view" ||
          (embed?.$type === "app.bsky.embed.recordWithMedia#view" && embed.media?.$type === "app.bsky.embed.video#view");
      }).sort((a: any, b: any) => (order.get(a.uri) ?? 999) - (order.get(b.uri) ?? 999)));
    } catch (error: any) {
      console.error("Chargement des Réels conservés impossible :", error);
      setReelError(error?.message || "Impossible de charger les Réels conservés.");
    } finally {
      setLoadingReels(false);
    }
  }, []);

  useEffect(() => {
    if (!checked) return;
    const session = getStoredSession();
    if (session) setMyDid(session.did);
  }, [checked]);

  useEffect(() => { if (checked && tab === "reels") void loadReels(); }, [checked, tab, loadReels]);

  const handleLogout = () => {
    localStorage.clear();
    window.location.href = "/login";
  };

  const handleDelete = async (uri: string) => {
    if (!confirm("Supprimer définitivement cette publication ?")) return;
    try {
      await deleteOwnPost(uri);
    } catch (error) {
      console.error(error);
      alert("Impossible de supprimer cette publication.");
    }
  };

  const removeReel = async (uri: string) => {
    try {
      await deleteReelBookmark(uri);
      setReels((current) => current.filter((post) => post.uri !== uri));
    } catch (error: any) {
      setReelError(error?.message || "Impossible de retirer ce Réel.");
    }
  };

  if (!checked) {
    return <div className="flex min-h-screen items-center justify-center bg-kelo-background font-sans text-kelo-muted">Vérification de votre session...</div>;
  }

  return (
    <div className="flex min-h-screen w-full bg-kelo-background font-sans text-kelo-text">
      <Sidebar handle={handle} onLogout={handleLogout} />
      <main className="min-h-screen min-w-0 flex-1 border-x border-kelo-border bg-white pb-20 shadow-kelo">
        <header className="sticky top-0 z-10 border-b border-kelo-border bg-white/90 backdrop-blur-md">
          <div className="px-4 py-4 sm:px-5 lg:px-6">
            <div className="flex items-center gap-3">
              <Link href="/feed" aria-label="Retour à l’accueil" className="rounded-full p-2 hover:bg-kelo-background"><ArrowLeft className="h-5 w-5" /></Link>
              <div className="min-w-0 flex-1">
                <h1 className="text-xl font-extrabold sm:text-2xl">Enregistrements</h1>
                <p className="mt-1 text-xs text-kelo-muted sm:text-sm">Retrouvez vos publications et vos Réels conservés.</p>
              </div>
            </div>
            <div className="mt-4 flex gap-2" role="tablist" aria-label="Type d’enregistrements">
              <button role="tab" aria-selected={tab === "posts"} onClick={() => setTab("posts")} className={`rounded-full px-4 py-2 text-sm font-bold ${tab === "posts" ? "bg-kelo-gradient text-white" : "bg-kelo-background text-kelo-text"}`}>Publications</button>
              <button role="tab" aria-selected={tab === "reels"} onClick={() => setTab("reels")} className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold ${tab === "reels" ? "bg-kelo-gradient text-white" : "bg-kelo-background text-kelo-text"}`}><Clapperboard className="h-4 w-4" /> Réels</button>
            </div>
          </div>
        </header>

        {tab === "posts" ? (
          <>
            {bookmarks.length > 0 && <div className="px-4 pt-4 text-xs font-semibold text-kelo-muted">{bookmarks.length} publication{bookmarks.length > 1 ? "s" : ""}</div>}
            <div className="divide-y divide-kelo-border">
              {bookmarks.length > 0 ? bookmarks.map((post: any) => (
                <PostCard key={post.uri} post={post} isMine={!!myDid && post.author?.did === myDid} isBookmarked={isBookmarked(post.uri)} onBookmark={() => toggleBookmark(post)} onDelete={() => handleDelete(post.uri)} />
              )) : (
                <div className="flex min-h-[calc(100vh-180px)] items-start justify-center px-6 py-12 sm:items-center">
                  <div className="max-w-md text-center"><div className="text-4xl" aria-hidden="true">🔖</div><h2 className="mt-4 text-lg font-bold">Aucune publication conservée</h2><p className="mt-2 text-sm leading-relaxed text-kelo-muted">Utilisez l’icône de conservation sous une publication pour la retrouver ici.</p></div>
                </div>
              )}
            </div>
          </>
        ) : (
          <section className="p-4 sm:p-6">
            {loadingReels ? <div className="flex items-center justify-center gap-2 py-12 text-sm text-kelo-muted"><LoaderCircle className="h-5 w-5 animate-spin" /> Chargement des Réels…</div> : reelError ? <div className="rounded-2xl bg-red-50 p-4 text-sm text-red-700">{reelError}<button onClick={() => void loadReels()} className="ml-3 font-bold underline">Réessayer</button></div> : reels.length === 0 ? (
              <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center"><Bookmark className="h-10 w-10 text-kelo-primary" /><h2 className="mt-4 text-lg font-extrabold">Aucun Réel enregistré</h2><p className="mt-2 text-sm text-kelo-muted">Appuyez sur le marque-page dans le fil des Réels. Ils seront conservés dans votre dépôt AT Protocol et accessibles depuis vos appareils connectés.</p><Link href="/reels" className="mt-5 rounded-full bg-kelo-gradient px-5 py-2.5 text-sm font-bold text-white">Découvrir les Réels</Link></div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {reels.map((post: any) => {
                  const embed = post.embed?.$type === "app.bsky.embed.recordWithMedia#view" ? post.embed.media : post.embed;
                  return <article key={post.uri} className="overflow-hidden rounded-2xl border border-kelo-border bg-white shadow-sm">
                    <Link href={`/post?uri=${encodeURIComponent(post.uri)}`} className="relative block aspect-[9/16] max-h-[520px] bg-black">
                      {embed?.thumbnail ? <img src={embed.thumbnail} alt="" className="h-full w-full object-contain" /> : <div className="flex h-full items-center justify-center text-white"><Play className="h-12 w-12" /></div>}
                      <span className="absolute bottom-3 left-3 rounded-full bg-black/60 px-3 py-1 text-xs font-bold text-white"><Play className="mr-1 inline h-3 w-3" /> Ouvrir le Réel</span>
                    </Link>
                    <div className="p-4">
                      <div className="flex items-center gap-2"><Avatar src={post.author?.avatar} fallback={(post.author?.handle || "K")[0].toUpperCase()} size="sm" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{post.author?.displayName || post.author?.handle}</p><p className="truncate text-xs text-kelo-muted">@{post.author?.handle}</p></div><AccountBadges actor={post.author} identitySize="sm" certificationSize={16} gap="xs" /></div>
                      {post.record?.text && <p className="mt-3 line-clamp-3 whitespace-pre-wrap text-sm">{post.record.text}</p>}
                      <div className="mt-4 flex items-center justify-between gap-2"><Link href={`/post?uri=${encodeURIComponent(post.uri)}`} className="inline-flex items-center gap-2 text-sm font-bold text-kelo-primary"><ExternalLink className="h-4 w-4" /> Voir la publication</Link><button onClick={() => void removeReel(post.uri)} className="rounded-full p-2 text-red-600 hover:bg-red-50" aria-label="Retirer des enregistrements"><Trash2 className="h-4 w-4" /></button></div>
                    </div>
                  </article>;
                })}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
