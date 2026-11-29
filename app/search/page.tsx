"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Search } from "lucide-react";

import Sidebar from "@/components/layout/Sidebar";
import Avatar from "@/components/feed/Avatar";
import AccountBadges from "@/components/ui/AccountBadges";
import PostCard from "@/components/feed/PostCard";

import { useRequireAuth } from "@/hooks/useRequireAuth";
import { useBookmarks } from "@/hooks/useBookmarks";
import { getStoredSession } from "@/services/auth.service";
import { areModerationLabelerAccounts } from "@/lib/atproto/moderation";
import {
  searchNetworkActorsPage,
  searchNetworkPostsPage,
} from "@/lib/atproto/search";

function formatSearchPosts(results: any[]) {
  return results.map((post: any) => ({
    uri: post.uri,
    cid: post.cid,
    author: post.author,
    record: post.record,
    embed: post.embed,
    likeCount: post.likeCount || 0,
    repostCount: post.repostCount || 0,
    replyCount: post.replyCount || 0,
    viewer: post.viewer || {},
  }));
}

function appendUnique<T>(current: T[], incoming: T[], getKey: (item: T) => string) {
  const seen = new Set(current.map(getKey));
  return [...current, ...incoming.filter((item) => !seen.has(getKey(item)))];
}

function SearchContent() {
  const searchParams = useSearchParams();
  const { checked, handle } = useRequireAuth();
  const [myDid, setMyDid] = useState<string | null>(null);
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [tab, setTab] = useState<"posts" | "accounts">("posts");
  const [searching, setSearching] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);
  const [actorError, setActorError] = useState<string | null>(null);
  const [posts, setPosts] = useState<any[]>([]);
  const [actors, setActors] = useState<any[]>([]);
  const [tiktokCreators, setTikTokCreators] = useState<any[]>([]);
  const [moderationActorDids, setModerationActorDids] = useState<Set<string>>(new Set());
  const [checkedActorDids, setCheckedActorDids] = useState<Set<string>>(new Set());
  const [postCursor, setPostCursor] = useState<string | undefined>();
  const [actorCursor, setActorCursor] = useState<string | undefined>();
  const { isBookmarked, toggleBookmark } = useBookmarks();

  useEffect(() => {
    if (!checked) return;
    const session = getStoredSession();
    if (session) setMyDid(session.did);
  }, [checked]);

  const activeQueryRef = useRef(query.trim());
  activeQueryRef.current = query.trim();

  useEffect(() => {
    const trimmed = query.trim();
    const controller = new AbortController();
    let cancelled = false;

    setLoadingMore(false);
    if (trimmed.length < 2) {
      setPosts([]);
      setActors([]);
      setTikTokCreators([]);
      setPostCursor(undefined);
      setActorCursor(undefined);
      setPostError(null);
      setActorError(null);
      setSearching(false);
      return () => controller.abort();
    }

    setSearching(true);
    setPostError(null);
    setActorError(null);
    setPostCursor(undefined);
    setActorCursor(undefined);

    const timeout = window.setTimeout(async () => {
      const [postResult, actorResult] = await Promise.allSettled([
        searchNetworkPostsPage(trimmed, 50, undefined, controller.signal),
        searchNetworkActorsPage(trimmed, 50, undefined, controller.signal),
      ]);

      if (cancelled || controller.signal.aborted) return;

      if (postResult.status === "fulfilled") {
        setPosts(formatSearchPosts(postResult.value.items));
        setPostCursor(postResult.value.cursor);
      } else {
        console.error("Erreur recherche publications :", postResult.reason);
        setPosts([]);
        setPostCursor(undefined);
        setPostError("La recherche de publications est temporairement indisponible.");
      }

      if (actorResult.status === "fulfilled") {
        setActors(actorResult.value.items);
        setActorCursor(actorResult.value.cursor);
      } else {
        console.error("Erreur recherche comptes :", actorResult.reason);
        setActors([]);
        setActorCursor(undefined);
        setActorError("La recherche de comptes est temporairement indisponible.");
      }

      setSearching(false);
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    const trimmed = query.trim();
    let cancelled = false;
    if (trimmed.length < 2) { setTikTokCreators([]); return; }
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      fetch(`/api/reels/tiktok/creators/search?q=${encodeURIComponent(trimmed)}`, { cache: "no-store", signal: controller.signal })
        .then((response) => response.ok ? response.json() : Promise.reject(new Error("Recherche TikTok indisponible")))
        .then((data) => { if (!cancelled) setTikTokCreators(Array.isArray(data.items) ? data.items : []); })
        .catch((error) => { if (!cancelled && error?.name !== "AbortError") { console.error(error); setTikTokCreators([]); } });
    }, 350);
    return () => { cancelled = true; window.clearTimeout(timeout); controller.abort(); };
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    const candidates = actors
      .map((actor: any) => actor?.did)
      .filter((did: string | undefined) => !!did && !checkedActorDids.has(did));

    if (candidates.length === 0) return;

    void areModerationLabelerAccounts(candidates).then((labelerDids) => {
      if (cancelled) return;
      setCheckedActorDids((current) => new Set([...current, ...candidates]));
      setModerationActorDids((current) => new Set([...current, ...labelerDids]));
    }).catch((error) => {
      console.error("Impossible de vérifier les comptes de modération :", error);
    });

    return () => { cancelled = true; };
  }, [actors, checkedActorDids]);

  const loadMorePosts = async () => {
    const requestedQuery = query.trim();
    if (!postCursor || loadingMore || requestedQuery.length < 2) return;
    setLoadingMore(true);
    setPostError(null);
    try {
      const page = await searchNetworkPostsPage(requestedQuery, 50, postCursor);
      if (activeQueryRef.current !== requestedQuery) return;
      const formatted = formatSearchPosts(page.items);
      setPosts((current) => appendUnique(current, formatted, (post: any) => post.uri));
      setPostCursor(page.cursor);
    } catch (loadError) {
      if (activeQueryRef.current !== requestedQuery) return;
      console.error(loadError);
      setPostError("Impossible de charger davantage de publications.");
    } finally {
      if (activeQueryRef.current === requestedQuery) setLoadingMore(false);
    }
  };

  const loadMoreActors = async () => {
    const requestedQuery = query.trim();
    if (!actorCursor || loadingMore || requestedQuery.length < 2) return;
    setLoadingMore(true);
    setActorError(null);
    try {
      const page = await searchNetworkActorsPage(requestedQuery, 50, actorCursor);
      if (activeQueryRef.current !== requestedQuery) return;
      setActors((current) => appendUnique(current, page.items, (actor: any) => actor.did));
      setActorCursor(page.cursor);
    } catch (loadError) {
      if (activeQueryRef.current !== requestedQuery) return;
      console.error(loadError);
      setActorError("Impossible de charger davantage de comptes.");
    } finally {
      if (activeQueryRef.current === requestedQuery) setLoadingMore(false);
    }
  };

  const handleLogout = () => {
    localStorage.clear();
    window.location.href = "/login";
  };

  if (!checked) {
    return <div className="flex min-h-screen items-center justify-center bg-kelo-background font-sans text-kelo-muted">Vérification de votre session...</div>;
  }

  const hasQuery = query.trim().length >= 2;
  const currentError = tab === "posts" ? postError : actorError;

  return (
    <div className="flex min-h-screen w-full bg-kelo-background font-sans text-kelo-text">
      <Sidebar handle={handle} onLogout={handleLogout} />
      <main className="min-h-screen min-w-0 flex-1 border-x border-kelo-border bg-white pb-20 shadow-kelo">
        <div className="sticky top-0 z-10 border-b border-kelo-border bg-white/90 backdrop-blur-md">
          <div className="p-3 sm:p-4 lg:p-5">
            <div className="relative">
              <Search
                size={17}
                strokeWidth={1.8}
                aria-hidden="true"
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-kelo-muted"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Chercher @user, mot-clé ou #hashtag sur tout le réseau fédéré..."
                autoFocus
                className="w-full rounded-full bg-kelo-background py-3 pl-11 pr-4 text-sm text-kelo-text outline-none transition placeholder:text-kelo-muted focus:ring-2 focus:ring-kelo-primary sm:pl-12 sm:pr-5"
              />
            </div>
          </div>

          {hasQuery && (
            <div className="flex w-full border-t border-kelo-border text-sm">
              <button type="button" onClick={() => setTab("posts")} className={`flex-1 py-3 text-center font-bold transition-colors ${tab === "posts" ? "border-b-4 border-kelo-primary text-kelo-text" : "text-kelo-muted hover:bg-kelo-background"}`}>Publications{posts.length ? ` (${posts.length}+)` : ""}</button>
              <button type="button" onClick={() => setTab("accounts")} className={`flex-1 py-3 text-center font-bold transition-colors ${tab === "accounts" ? "border-b-4 border-kelo-primary text-kelo-text" : "text-kelo-muted hover:bg-kelo-background"}`}>Comptes{actors.length + tiktokCreators.length ? ` (${actors.length + tiktokCreators.length}+)` : ""}</button>
            </div>
          )}
        </div>

        {!hasQuery && <div className="flex min-h-[calc(100vh-90px)] items-start justify-center px-6 py-10 sm:items-center"><div className="max-w-xl text-center"><p className="text-sm text-kelo-muted sm:text-base">Cherchez un mot-clé, un hashtag ou un handle pour explorer tout le réseau fédéré.</p></div></div>}
        {hasQuery && searching && <p className="py-10 text-center text-sm text-kelo-muted">Recherche en cours...</p>}
        {hasQuery && !searching && currentError && <p className="py-5 text-center text-sm text-kelo-danger">{currentError}</p>}

        {hasQuery && !searching && tab === "posts" && (
          <div>
            <div className="divide-y divide-kelo-border">
              {posts.length > 0 ? posts.map((post: any) => (
                <PostCard key={post.uri} post={post} isMine={!!myDid && post.author?.did === myDid} isBookmarked={isBookmarked(post.uri)} onBookmark={() => toggleBookmark(post)} />
              )) : !postError ? <p className="py-10 text-center text-sm text-kelo-muted">Aucune publication trouvée pour cette recherche.</p> : null}
            </div>
            {postCursor && posts.length > 0 && <div className="p-4 text-center"><button type="button" onClick={loadMorePosts} disabled={loadingMore} className="rounded-full bg-kelo-gradient px-6 py-3 text-sm font-bold text-white disabled:opacity-50">{loadingMore ? "Chargement..." : "Charger plus de publications"}</button></div>}
          </div>
        )}

        {hasQuery && !searching && tab === "accounts" && (
          <div>
            <div className="divide-y divide-kelo-border">
              {actors.length > 0 || tiktokCreators.length > 0 ? <>
                {actors.map((actor: any) => (
                <Link key={actor.did} href={`/profile/${actor.handle}`} className="flex items-start gap-3 p-4 transition-colors hover:bg-kelo-background/60 sm:px-5 lg:px-6">
                  <Avatar src={actor.avatar} fallback={actor.handle?.[0]?.toUpperCase() || "U"} shape={actor.associated?.labeler === true || actor.did === "did:plc:ar7c4by46qjdydhdevvrndac" || moderationActorDids.has(actor.did) ? "square" : "circle"} />
                  <div className="min-w-0 flex-grow">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <p className="max-w-full truncate text-sm font-bold text-kelo-text">{actor.displayName || actor.handle}</p>
                      <AccountBadges actor={actor} identitySize="sm" certificationSize={16} gap="xs" />
                    </div>
                    <p className="truncate text-xs text-kelo-muted">@{actor.handle}</p>
                    {actor.description && <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-kelo-muted">{actor.description}</p>}
                  </div>
                </Link>
                ))}
                {tiktokCreators.map((creator: any) => (
                  <Link key={`tiktok:${creator.handle}`} href={`/reels/creator/${encodeURIComponent(creator.handle)}`} className="flex items-start gap-3 p-4 transition-colors hover:bg-kelo-background/60 sm:px-5 lg:px-6">
                    <Avatar src={creator.avatarUrl || undefined} fallback={creator.handle?.[0]?.toUpperCase() || "T"} />
                    <div className="min-w-0 flex-grow">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <p className="max-w-full truncate text-sm font-bold text-kelo-text">{creator.displayName || creator.handle}</p>
                        <span className="inline-flex items-center rounded-full bg-pink-100 px-2.5 py-1 text-[10px] font-bold text-pink-700 dark:bg-fuchsia-500/20 dark:text-fuchsia-300">Vidéo TikTok</span>
                      </div>
                      <p className="truncate text-xs text-kelo-muted">@{creator.handle}</p>
                      {creator.bio && <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-kelo-muted">{creator.bio}</p>}
                    </div>
                  </Link>
                ))}
              </> : !actorError ? <p className="py-10 text-center text-sm text-kelo-muted">Aucun compte trouvé.</p> : null}
            </div>
            {actorCursor && actors.length > 0 && <div className="p-4 text-center"><button type="button" onClick={loadMoreActors} disabled={loadingMore} className="rounded-full bg-kelo-gradient px-6 py-3 text-sm font-bold text-white disabled:opacity-50">{loadingMore ? "Chargement..." : "Charger plus de comptes"}</button></div>}
          </div>
        )}
      </main>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-kelo-background font-sans text-kelo-muted">Chargement...</div>}>
      <SearchContent />
    </Suspense>
  );
}
