"use client";

import { useCallback, useEffect, useState } from "react";
import { Flame, Search, Sparkles } from "lucide-react";
import Link from "next/link";
import Sidebar from "@/components/layout/Sidebar";
import Avatar from "@/components/feed/Avatar";
import AccountBadges from "@/components/ui/AccountBadges";
import Composer from "@/components/feed/Composer";
import PostCard from "@/components/feed/PostCard";
import FeedsRail from "@/components/feed/FeedsRail";
import InfiniteScrollSentinel from "@/components/feed/InfiniteScrollSentinel";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { useInfiniteFeed } from "@/hooks/useInfiniteFeed";
import { useBookmarks } from "@/hooks/useBookmarks";
import { useTranslation } from "@/components/providers/TranslationProvider";
import { getDiscoverFeed, getKeloAlgorithmFeed } from "@/lib/atproto/feed";
import { getFollowingTimeline } from "@/lib/atproto/timeline";
import { createPost, deleteOwnPost } from "@/lib/atproto/posts";
import { getStoredSession } from "@/services/auth.service";
import AlgorithmChoiceModal from "@/components/feed/AlgorithmChoiceModal";
import { getSavedKeloAlgorithm, isKeloAlgorithmLevel, saveKeloAlgorithm, type KeloAlgorithmLevel } from "@/lib/kelo-algorithm-preference";
import { rankKeloFeed } from "@/lib/kelo-algorithm";
import { searchNetworkPosts, searchNetworkActors } from "@/lib/atproto/search";

type Tab = "pourvous" | "decouvrir";

function formatFeed(feed: any[]) {
  return feed.map((item: any) => ({
    uri: item.post.uri,
    cid: item.post.cid,
    author: item.post.author,
    record: item.post.record,
    embed: item.post.embed,
    likeCount: item.post.likeCount || 0,
    repostCount: item.post.repostCount || 0,
    replyCount: item.post.replyCount || 0,
    viewer: item.post.viewer || {},
    repostedBy: item.reason?.$type === "app.bsky.feed.defs#reasonRepost" ? item.reason.by : null,
  }));
}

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

export default function FeedPage() {
  const { checked, handle } = useRequireAuth();
  const { t } = useTranslation();
  const [myDid, setMyDid] = useState<string | null>(null);
  const [postText, setPostText] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchPosts, setSearchPosts] = useState<any[] | null>(null);
  const [searchProfiles, setSearchProfiles] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<Tab>("pourvous");
  const [algorithmRevision, setAlgorithmRevision] = useState(0);
  const [algorithmLevel, setAlgorithmLevel] = useState<KeloAlgorithmLevel | null>(null);
  const [algorithmChecking, setAlgorithmChecking] = useState(true);
  const [savingAlgorithm, setSavingAlgorithm] = useState(false);
  const [loadingPost, setLoadingPost] = useState(false);
  const [activeReplyUri, setActiveReplyUri] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const { isBookmarked, toggleBookmark } = useBookmarks();

  useEffect(() => {
    const onAlgorithmChange = () => setAlgorithmRevision((value) => value + 1);
    const onFeedTabChange = (event: Event) => {
      const tab = (event as CustomEvent<Tab>).detail;
      if (tab === "pourvous" || tab === "decouvrir") setActiveTab(tab);
    };
    window.addEventListener("kelo-algorithm-changed", onAlgorithmChange);
    window.addEventListener("kelo-feed-tab-change", onFeedTabChange);
    return () => {
      window.removeEventListener("kelo-algorithm-changed", onAlgorithmChange);
      window.removeEventListener("kelo-feed-tab-change", onFeedTabChange);
    };
  }, []);

  useEffect(() => {
    if (!checked) return;
    const session = getStoredSession();
    if (session) setMyDid(session.did);
  }, [checked]);

  useEffect(() => {
    if (!checked) return;
    let cancelled = false;

    const loadAlgorithmChoice = async () => {
      setAlgorithmChecking(true);
      try {
        const saved = await getSavedKeloAlgorithm();
        if (cancelled) return;

        if (saved) {
          window.localStorage.setItem("kelo-algorithm-level", saved);
          setAlgorithmLevel(saved);
          return;
        }

        const local = window.localStorage.getItem("kelo-algorithm-level");
        if (isKeloAlgorithmLevel(local)) {
          setAlgorithmLevel(local);
          try {
            await saveKeloAlgorithm(local);
          } catch {
            // Keep the local choice usable if the remote record is temporarily unavailable.
          }
        } else {
          setAlgorithmLevel(null);
        }
      } catch (error) {
        console.warn("Kelo algorithm preference could not be loaded:", error);
        const local = window.localStorage.getItem("kelo-algorithm-level");
        setAlgorithmLevel(isKeloAlgorithmLevel(local) ? local : null);
      } finally {
        if (!cancelled) setAlgorithmChecking(false);
      }
    };

    void loadAlgorithmChoice();
    return () => {
      cancelled = true;
    };
  }, [checked]);

  const fetchFeedPage = useCallback(async (cursor?: string) => {
    if (!checked || !algorithmLevel) return { items: [], cursor: undefined };

    // Les deux fils privilégient les publications des dernières 48 heures.
    // Une date absente ou invalide ne permet pas de garantir la fraîcheur :
    // la publication est donc écartée.
    const filterRecentPosts = (items: any[]) => {
      const now = Date.now();
      const maxAgeMs = 48 * 60 * 60 * 1000;
      return items.filter((item: any) => {
        const createdAt = item?.post?.record?.createdAt;
        if (typeof createdAt !== "string") return false;
        const createdAtMs = Date.parse(createdAt);
        if (!Number.isFinite(createdAtMs) || createdAtMs > now) return false;
        return now - createdAtMs <= maxAgeMs;
      });
    };

    // Suivis : timeline personnelle avec vérification explicite des abonnements.
    // Découvrir : fil public de découverte, qui peut aussi inclure des comptes suivis.
    const source = activeTab === "decouvrir"
      ? await getDiscoverFeed(50, cursor)
      : await getFollowingTimeline(50, cursor);

    const recentItems = filterRecentPosts(source.items);
    const ranked = await rankKeloFeed(recentItems, cursor, myDid);
    return { items: formatFeed(ranked.items), cursor: source.cursor };
  }, [activeTab, checked, algorithmLevel, algorithmRevision, myDid]);

  const { items: posts, setItems: setPosts, loading, loadingMore, hasMore, error: feedError, loadMore } = useInfiniteFeed(
    fetchFeedPage,
    [activeTab, checked, algorithmLevel, algorithmRevision],
    { cacheKey: "home-" + activeTab + "-" + (algorithmLevel || "unset") + "-" + algorithmRevision }
  );

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchPosts(null);
      setSearchProfiles([]);
      setSearchError(null);
      return;
    }

    setSearching(true);
    setSearchError(null);
    const timeout = setTimeout(async () => {
      let postFailed = false;
      let actorFailed = false;

      try {
        const foundActors = await searchNetworkActors(trimmed);
        setSearchProfiles(foundActors);
      } catch (err) {
        console.error("Account search error:", err);
        actorFailed = true;
        setSearchProfiles([]);
      }

      try {
        const foundPosts = await searchNetworkPosts(trimmed);
        setSearchPosts(formatSearchPosts(foundPosts));
      } catch (err) {
        console.error("Post search error:", err);
        postFailed = true;
        setSearchPosts([]);
      } finally {
        if (postFailed && actorFailed) {
          setSearchError(t("common.error", "La recherche est temporairement indisponible. Réessayez dans un instant."));
        } else if (postFailed) {
          setSearchError(t("search.postsUnavailable", "Les publications ne sont temporairement pas disponibles. Les comptes restent consultables."));
        } else if (actorFailed) {
          setSearchError(t("search.accountsUnavailable", "Les comptes ne sont temporairement pas disponibles. Les publications restent consultables."));
        } else {
          setSearchError(null);
        }
        setSearching(false);
      }
    }, 400);
    return () => clearTimeout(timeout);
  }, [searchQuery, t]);

  const handleCreatePost = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!postText.trim()) return;
    setLoadingPost(true);
    try {
      const created = await createPost(postText);
      setPosts((previousPosts) => [{
        uri: created.uri,
        cid: created.cid,
        author: { handle, displayName: handle, did: myDid },
        record: { text: created.text, facets: created.facets, createdAt: new Date().toISOString() },
        likeCount: 0,
        repostCount: 0,
        replyCount: 0,
        viewer: {},
      }, ...previousPosts]);
      setPostText("");
    } catch (err) {
      console.error("Post error", err);
      alert(t("common.error", "Erreur lors de la publication sur le PDS."));
    } finally {
      setLoadingPost(false);
    }
  };

  const handleDeletePost = async (uri: string) => {
    if (!confirm(t("post.deleteConfirm", "Supprimer définitivement cette publication ?"))) return;
    try {
      await deleteOwnPost(uri);
      setPosts((previousPosts) => previousPosts.filter((post) => post.uri !== uri));
      if (searchPosts) setSearchPosts((previousPosts) => previousPosts ? previousPosts.filter((post) => post.uri !== uri) : previousPosts);
    } catch (err) {
      console.error("Delete error:", err);
      alert(t("common.error", "Impossible de supprimer cette publication."));
    }
  };

  const removeAuthorPosts = (authorDid?: string) => {
    if (!authorDid) return;
    setPosts((previousPosts) => previousPosts.filter((post) => post.author?.did !== authorDid));
    if (searchPosts) setSearchPosts((previousPosts) => previousPosts ? previousPosts.filter((post) => post.author?.did !== authorDid) : previousPosts);
  };

  const handleLogout = () => {
    localStorage.clear();
    window.location.href = "/login";
  };

  if (!checked) {
    return <div className="flex min-h-screen items-center justify-center bg-kelo-background font-sans text-kelo-muted">{t("common.loading", "Vérification de votre session...")}</div>;
  }

  if (algorithmChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-kelo-background">
        <div className="h-14 w-14 animate-spin">
          <img src="https://kelosocial.sirv.com/logo.png" alt={t("common.loading", "Chargement")} className="h-full w-full object-contain" />
        </div>
      </div>
    );
  }

  const isSearching = searchQuery.trim().length >= 2;

  const handleAlgorithmChoice = async (level: KeloAlgorithmLevel) => {
    setSavingAlgorithm(true);
    try {
      await saveKeloAlgorithm(level);
      window.localStorage.setItem("kelo-algorithm-level", level);
      setAlgorithmLevel(level);
      setAlgorithmRevision((value) => value + 1);
      window.dispatchEvent(new Event("kelo-algorithm-changed"));
    } catch (error) {
      console.error("Algorithm choice save error:", error);
      alert(t("common.error", "Impossible d’enregistrer votre choix. Réessayez dans un instant."));
    } finally {
      setSavingAlgorithm(false);
    }
  };
  const displayedPosts = isSearching ? searchPosts ?? [] : posts;

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-kelo-background font-sans text-kelo-text">
      <div className="flex min-h-screen w-full max-w-full overflow-x-hidden">
        <Sidebar handle={handle} onLogout={handleLogout} />

        <main className="min-h-screen w-screen max-w-[100vw] min-w-0 flex-none overflow-x-hidden border-x border-kelo-border bg-white pb-20 shadow-kelo md:w-auto md:max-w-none md:flex-1">
          <div className="w-full">
          <div className="sticky top-0 z-10 w-full max-w-full overflow-x-hidden border-b border-kelo-border bg-white/90 shadow-sm backdrop-blur-md">
            <div className="p-4">
              <h2 className="break-words text-xl font-extrabold text-kelo-text">
                {isSearching ? `${t("search.title", "Recherche")} « ${searchQuery} »` : t("feed.title", "Accueil")}
              </h2>
            </div>

            {!isSearching && (
              <div className="flex w-full min-w-0 border-t border-kelo-border text-sm">
                {([
                  ["pourvous", Flame, "Suivis"],
                  ["decouvrir", Sparkles, "Découvrir"],
                ] as [Tab, typeof Flame, string][]).map(([tab, Icon, label]) => (
                  <button key={tab} onClick={() => setActiveTab(tab)} className={`group relative min-w-0 flex-1 px-3 py-3 text-center font-bold transition-colors ${activeTab === tab ? "text-kelo-text" : "text-kelo-muted hover:bg-kelo-background"}`}>
                    <span className="inline-flex items-center justify-center gap-2"><Icon className="h-4 w-4" strokeWidth={1.8} />{label}</span>
                    {activeTab === tab && <span className="absolute bottom-0 left-1/4 right-1/4 h-0.5 rounded-full bg-kelo-primary" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {!isSearching && <Composer handle={handle} value={postText} onChange={setPostText} onSubmit={handleCreatePost} loading={loadingPost} />}

          <div className="w-full max-w-full divide-y divide-kelo-border overflow-x-hidden">
            {searching && isSearching && <p className="py-6 text-center text-sm text-kelo-muted">{t("common.loading", "Recherche en cours...")}</p>}
            {!searching && searchError && <p className="py-6 text-center text-sm text-kelo-danger">{searchError}</p>}
            {!isSearching && !loading && feedError && <p className="py-6 text-center text-sm text-kelo-danger">{feedError}</p>}

            {!searching && !searchError && displayedPosts.map((post: any, index: number) => {
              const isMine = !!myDid && post.author?.did === myDid;
              return <PostCard
                key={post.uri || index}
                post={post}
                isMine={isMine}
                isBookmarked={isBookmarked(post.uri)}
                replyOpen={activeReplyUri === post.uri}
                replyText={replyText}
                onToggleReply={() => setActiveReplyUri(activeReplyUri === post.uri ? null : post.uri)}
                onReplyTextChange={setReplyText}
                onSendReply={() => {
                  setPosts((previousPosts) =>
                    previousPosts.map((item) =>
                      item.uri === post.uri
                        ? { ...item, replyCount: (item.replyCount || 0) + 1 }
                        : item
                    )
                  );
                  alert(t("common.success", "Commentaire publié !"));
                  setReplyText("");
                  setActiveReplyUri(null);
                }}
                onBookmark={() => toggleBookmark(post)}
                onDelete={() => handleDeletePost(post.uri)}
                onBlocked={() => removeAuthorPosts(post.author?.did)}
                onMuted={() => removeAuthorPosts(post.author?.did)}
              />;
            })}

            {!isSearching && !loading && !feedError && displayedPosts.length === 0 && <p className="py-10 text-center text-sm text-kelo-muted">{t("feed.empty", "Aucune publication pour l'instant.")}</p>}
            {isSearching && !searching && !searchError && displayedPosts.length === 0 && <p className="py-10 text-center text-sm text-kelo-muted">{t("search.noResults", "Aucun résultat trouvé.")}</p>}

            {!isSearching && loading && (
              <div className="flex justify-center py-10">
                <div className="h-12 w-12 animate-spin">
                  <img src="https://kelosocial.sirv.com/logo.png" alt={t("common.loading", "Chargement")} className="h-full w-full object-contain" />
                </div>
              </div>
            )}

            {!isSearching && <InfiniteScrollSentinel onIntersect={loadMore} disabled={loadingMore || !hasMore} />}
          </div>
          </div>
        </main>

        <div className="hidden flex-shrink-0 xl:block xl:w-[300px] 2xl:w-[360px]" aria-hidden="true" />
        <aside className="fixed right-0 top-0 z-20 hidden h-screen overflow-y-auto border-l border-kelo-border bg-white p-4 xl:block xl:w-[300px] 2xl:w-[360px] 2xl:p-6">
          <div className="relative mb-6">
            <Search
              size={17}
              strokeWidth={1.8}
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-kelo-muted"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={t("search.placeholder", "Chercher @user ou mot-clé...")}
              className="w-full rounded-full bg-kelo-background py-3 pl-11 pr-4 text-sm text-kelo-text outline-none transition placeholder:text-kelo-muted focus:ring-2 focus:ring-kelo-primary"
            />
          </div>

          {isSearching && searchProfiles.length > 0 ? (
            <div className="rounded-2xl border border-kelo-border bg-kelo-background p-4">
              <h3 className="mb-3 text-sm font-bold text-kelo-text">{t("search.accounts", "Comptes")}</h3>
              <div className="flex flex-col gap-3">
                {searchProfiles.map((actor: any) => (
                  <Link key={actor.did} href={`/profile/${actor.handle}`} className="flex items-center gap-3 rounded-xl p-1 transition-colors hover:bg-white">
                    <Avatar src={actor.avatar} fallback={actor.handle[0].toUpperCase()} size="sm" />
                    <div className="min-w-0">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <p className="max-w-full truncate text-sm font-bold text-kelo-text">{actor.displayName || actor.handle}</p>
                        <AccountBadges actor={actor} identitySize="sm" certificationSize={15} gap="xs" />
                      </div>
                      <p className="truncate text-xs text-kelo-muted">@{actor.handle}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          ) : (
            <FeedsRail />
          )}
        </aside>
      </div>

      {!algorithmLevel && (
        <AlgorithmChoiceModal saving={savingAlgorithm} onChoose={handleAlgorithmChoice} />
      )}
    </div>
  );
}
