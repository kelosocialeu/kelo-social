"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import Sidebar from "@/components/layout/Sidebar";
import Avatar from "@/components/feed/Avatar";
import Button from "@/components/ui/Button";
import AccountBadges from "@/components/ui/AccountBadges";
import PostCard from "@/components/feed/PostCard";
import InfiniteScrollSentinel from "@/components/feed/InfiniteScrollSentinel";
import FollowButton from "@/components/profile/FollowButton";
import ProfileMoreMenu from "@/components/profile/ProfileMoreMenu";
import ProfileConnectionsModal from "@/components/profile/ProfileConnectionsModal";
import ProfileLabelsTab from "@/components/profile/ProfileLabelsTab";
import TranslatedText from "@/components/content/TranslatedText";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { useBookmarks } from "@/hooks/useBookmarks";
import { useInfiniteFeed } from "@/hooks/useInfiniteFeed";
import { getActorProfile, getActorFeed } from "@/lib/atproto/profile";
import { isModerationLabelerAccount } from "@/lib/atproto/moderation";
import { getReadAgent } from "@/lib/atproto/read-agent";
import { deleteOwnPost } from "@/lib/atproto/posts";
import { getActorLists, ManagedList } from "@/lib/atproto/lists";
import { getActorStarterPacks, StarterPackView } from "@/lib/atproto/starter-packs";

const BASE_TABS = ["Posts", "Réponses", "Média", "Vidéos", "Posts aimés", "Fils d'actu"] as const;
const POST_TABS = ["Posts", "Réponses", "Média", "Vidéos", "Posts aimés"] as const;

type BaseTab = (typeof BASE_TABS)[number];
type PostTab = (typeof POST_TABS)[number];
type ProfileTab = BaseTab | "Listes" | "Kits de démarrage" | "Étiquettes";
type ConnectionsView = "followers" | "following" | null;

type ActorFeedGenerator = {
  uri: string;
  cid?: string;
  did?: string;
  displayName?: string;
  description?: string;
  avatar?: string;
  likeCount?: number;
  creator?: {
    did?: string;
    handle?: string;
    displayName?: string;
    avatar?: string;
  };
};

function formatFeed(feed: any[]) {
  return feed
    .filter((item: any) => item?.post?.uri)
    .map((item: any) => ({
      uri: item.post.uri,
      cid: item.post.cid,
      author: item.post.author,
      record: item.post.record,
      embed: item.post.embed,
      likeCount: item.post.likeCount || 0,
      repostCount: item.post.repostCount || 0,
      replyCount: item.post.replyCount || 0,
      viewer: item.post.viewer || {},
      repostedBy:
        item.reason?.$type === "app.bsky.feed.defs#reasonRepost"
          ? item.reason.by
          : null,
    }));
}

function isReply(item: any) {
  return Boolean(item?.post?.record?.reply);
}

function isMediaPost(item: any) {
  const type = item?.post?.embed?.$type;
  return (
    type === "app.bsky.embed.images#view" ||
    type === "app.bsky.embed.video#view"
  );
}

function isVideoPost(item: any) {
  return item?.post?.embed?.$type === "app.bsky.embed.video#view";
}

function getTabEmptyMessage(tab: PostTab, handle: string) {
  if (tab === "Réponses") return `@${handle} n’a encore publié aucune réponse.`;
  if (tab === "Média") return `@${handle} n’a encore publié aucun média.`;
  if (tab === "Vidéos") return `@${handle} n’a encore publié aucune vidéo.`;
  if (tab === "Posts aimés") return `Aucun post aimé n’est disponible pour @${handle}.`;
  return "Aucune publication pour l’instant.";
}

export default function ProfilePage() {
  const params = useParams();
  const targetHandle = decodeURIComponent((params?.handle as string) || "");

  const { checked, handle: myHandle } = useRequireAuth();
  const [profile, setProfile] = useState<any>(null);
  const [isModerationLabeler, setIsModerationLabeler] = useState(false);
  const [lists, setLists] = useState<ManagedList[]>([]);
  const [starterPacks, setStarterPacks] = useState<StarterPackView[]>([]);
  const [actorFeeds, setActorFeeds] = useState<ActorFeedGenerator[]>([]);
  const [loadingActorFeeds, setLoadingActorFeeds] = useState(false);
  const [actorFeedsError, setActorFeedsError] = useState<string | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ProfileTab>("Posts");
  const [activeReplyUri, setActiveReplyUri] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [postSearchQuery, setPostSearchQuery] = useState("");
  const [connectionsView, setConnectionsView] = useState<ConnectionsView>(null);
  const { isBookmarked, toggleBookmark } = useBookmarks();

  const isOwnProfile = checked && myHandle?.toLowerCase() === targetHandle.toLowerCase();
  const activePostTab: PostTab = POST_TABS.includes(activeTab as PostTab)
    ? (activeTab as PostTab)
    : "Posts";

  useEffect(() => {
    if (!checked || !targetHandle) return;

    const handleCertificationChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ did?: string; handle?: string }>).detail;
      if (!detail?.did || detail.did.toLowerCase() !== profile?.did?.toLowerCase()) return;
      void getActorProfile(targetHandle).then(setProfile).catch(() => {});
    };

    window.addEventListener("kelo:certification-changed", handleCertificationChanged);
    return () => window.removeEventListener("kelo:certification-changed", handleCertificationChanged);
  }, [checked, targetHandle, profile?.did]);

  useEffect(() => {
    if (!checked || !targetHandle) return;

    async function loadProfileData() {
      setLoadingProfile(true);
      setLoadError(null);

      try {
        const [profileData, listData, starterPackData] = await Promise.all([
          getActorProfile(targetHandle),
          getActorLists(targetHandle, 50).catch(() => ({
            items: [],
            cursor: undefined,
          })),
          getActorStarterPacks(targetHandle, 50).catch(() => ({
            items: [],
            cursor: undefined,
          })),
        ]);

        setProfile(profileData);
        setLists(listData.items);
        setStarterPacks(starterPackData.items);
      } catch (err) {
        console.error("Erreur lors de la récupération du profil :", err);
        setLoadError("Ce profil est introuvable.");
      } finally {
        setLoadingProfile(false);
      }
    }

    loadProfileData();
  }, [checked, targetHandle]);

  useEffect(() => {
    if (!checked || !targetHandle || activeTab !== "Fils d'actu") return;

    let cancelled = false;

    async function loadActorFeeds() {
      setLoadingActorFeeds(true);
      setActorFeedsError(null);

      try {
        const agent = await getReadAgent();
        const response = await (agent.api.app.bsky.feed as any).getActorFeeds({
          actor: targetHandle,
          limit: 100,
        });

        if (!cancelled) {
          setActorFeeds(Array.isArray(response?.data?.feeds) ? response.data.feeds : []);
        }
      } catch (error) {
        console.error("Impossible de charger les fils d’actu du profil :", error);
        if (!cancelled) {
          setActorFeeds([]);
          setActorFeedsError("Impossible de charger les fils d’actu de ce profil.");
        }
      } finally {
        if (!cancelled) setLoadingActorFeeds(false);
      }
    }

    loadActorFeeds();
    return () => {
      cancelled = true;
    };
  }, [activeTab, checked, targetHandle]);

  const fetchProfileContent = useCallback(
    async (cursor?: string) => {
      if (!checked || !targetHandle || !POST_TABS.includes(activeTab as PostTab)) {
        return { items: [], cursor: undefined };
      }

      if (activeTab === "Posts") {
        // "Posts" = publications de l’auteur + republications.
        // Les réponses sont explicitement exclues au niveau AT Protocol.
        const response = await getActorFeed(
          targetHandle,
          30,
          cursor,
          "posts_no_replies"
        );
        return {
          items: formatFeed(response.items),
          cursor: response.cursor,
        };
      }

      const agent = await getReadAgent();

      if (activeTab === "Posts aimés") {
        const response = await (agent.api.app.bsky.feed as any).getActorLikes({
          actor: targetHandle,
          limit: 30,
          cursor,
        });
        return {
          items: formatFeed(response?.data?.feed || []),
          cursor: response?.data?.cursor,
        };
      }

      const filter =
        activeTab === "Réponses"
          ? "posts_with_replies"
          : activeTab === "Vidéos"
            ? "posts_with_video"
            : "posts_with_media";

      const response = await (agent.api.app.bsky.feed as any).getAuthorFeed({
        actor: targetHandle,
        limit: 50,
        cursor,
        filter,
      });

      const rawFeed = response?.data?.feed || [];

      if (activeTab === "Réponses") {
        const parentUris = Array.from(
          new Set<string>(
            rawFeed
              .filter(isReply)
              .map((item: any) => item?.post?.record?.reply?.parent?.uri)
              .filter((value: unknown): value is string => typeof value === "string")
          )
        );

        let parents = new Map<string, any>();
        if (parentUris.length > 0) {
          try {
            const parentResponse = await agent.api.app.bsky.feed.getPosts({ uris: parentUris });
            parents = new Map(parentResponse.data.posts.map((post: any) => [post.uri, post]));
          } catch (error) {
            console.warn("Impossible de charger les publications parentes des réponses :", error);
          }
        }

        const repliesWithParents = rawFeed
          .filter(isReply)
          .map((item: any) => {
            const formatted = formatFeed([item])[0];
            const parentUri = item?.post?.record?.reply?.parent?.uri;
            return formatted ? { ...formatted, parentPost: parents.get(parentUri) || null } : null;
          })
          .filter(Boolean);

        return {
          items: repliesWithParents,
          cursor: response?.data?.cursor,
        };
      }
      const filteredFeed = rawFeed.filter((item: any) => !isReply(item)).filter(
        activeTab === "Vidéos" ? isVideoPost : isMediaPost
      );

      return {
        items: formatFeed(filteredFeed),
        cursor: response?.data?.cursor,
      };
    },
    [activeTab, checked, targetHandle]
  );

  const {
    items: posts,
    setItems: setPosts,
    loading: loadingPosts,
    loadingMore,
    hasMore,
    error: postsError,
    loadMore,
  } = useInfiniteFeed(
    fetchProfileContent,
    [checked, targetHandle, activePostTab],
    {
      getItemKey: (post: any) => post.uri,
      cacheKey: `profile:v2:${checked ? "ready" : "pending"}:${targetHandle}:${activePostTab}`,
    }
  );

  const handleLogout = () => {
    localStorage.clear();
    window.location.href = "/login";
  };

  const handleDelete = async (uri: string) => {
    if (!confirm("Supprimer définitivement cette publication ?")) return;
    try {
      await deleteOwnPost(uri);
      setPosts((prev) => prev.filter((p) => p.uri !== uri));
    } catch (err) {
      console.error(err);
      alert("Impossible de supprimer cette publication.");
    }
  };

  const handleModeration = () => {
    setPosts([]);
  };

  const displayedPosts = postSearchQuery.trim() && activeTab === "Posts"
    ? posts.filter((p) =>
        (p.record?.text || "")
          .toLowerCase()
          .includes(postSearchQuery.trim().toLowerCase())
      )
    : posts;

  const visibleTabs = useMemo<ProfileTab[]>(() => {
    const tabs: ProfileTab[] = isModerationLabeler
      ? ["Étiquettes", ...BASE_TABS]
      : [...BASE_TABS];
    if (lists.length > 0) tabs.push("Listes");
    if (starterPacks.length > 0) tabs.push("Kits de démarrage");

    return tabs;
  }, [isModerationLabeler, lists.length, starterPacks.length]);

  useEffect(() => {
    if (!profile?.did) {
      setIsModerationLabeler(false);
      return;
    }
    let cancelled = false;
    async function detectModerationLabeler() {
      const isLabeler = await isModerationLabelerAccount(profile.did);
      if (!cancelled) setIsModerationLabeler(isLabeler);
    }
    void detectModerationLabeler();
    return () => { cancelled = true; };
  }, [profile?.did]);

  useEffect(() => {
    if (isModerationLabeler) setActiveTab("Étiquettes");
  }, [isModerationLabeler, profile?.did]);

  useEffect(() => {
    if (!visibleTabs.includes(activeTab)) {
      setActiveTab("Posts");
    }
  }, [activeTab, visibleTabs]);

  useEffect(() => {
    setActiveReplyUri(null);
    setReplyText("");
    setPostSearchQuery("");
  }, [activeTab]);

  if (!checked || loadingProfile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-kelo-background font-sans text-kelo-muted">
        Chargement du profil...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex min-h-screen w-full bg-kelo-background font-sans text-kelo-text">
        <Sidebar handle={myHandle} onLogout={handleLogout} />
        <main className="flex min-h-screen min-w-0 flex-1 items-center justify-center border-x border-kelo-border bg-white shadow-kelo">
          <p className="text-sm text-kelo-muted">{loadError}</p>
        </main>
      </div>
    );
  }

  const renderPostList = () => (
    <div className="divide-y divide-kelo-border">
      {displayedPosts.map((post) => {
        const postIsMine = Boolean(
          myHandle && post?.author?.handle?.toLowerCase() === myHandle.toLowerCase()
        );

        if (activeTab === "Réponses") {
          const parent = post.parentPost;
          return (
            <div key={post.uri} className="relative border-b border-kelo-border p-4 sm:p-5">
              {parent && (
                <div className="relative ml-2 pl-7">
                  <div className="absolute left-2 top-0 bottom-0 w-px bg-kelo-border" aria-hidden="true" />
                  <div className="absolute left-2 bottom-0 h-6 w-5 rounded-bl-2xl border-b border-l border-kelo-border" aria-hidden="true" />
                  <div className="rounded-2xl border border-kelo-border/80 bg-kelo-background/45 p-3">
                    <p className="mb-2 text-xs font-bold text-kelo-muted">En réponse à @{parent.author?.handle}</p>
                    <PostCard post={{
                      uri: parent.uri,
                      cid: parent.cid,
                      author: parent.author,
                      record: parent.record,
                      embed: parent.embed,
                      likeCount: parent.likeCount || 0,
                      repostCount: parent.repostCount || 0,
                      replyCount: parent.replyCount || 0,
                      viewer: parent.viewer || {},
                    }} disableThreadLink />
                  </div>
                </div>
              )}
              <div className="relative mt-1 ml-2 pl-7">
                <div className="absolute left-2 top-0 h-7 w-5 rounded-tl-2xl border-l border-t border-kelo-border" aria-hidden="true" />
                <PostCard
                  post={post}
                  isMine={postIsMine}
                  isBookmarked={isBookmarked(post.uri)}
                  replyOpen={activeReplyUri === post.uri}
                  replyText={replyText}
                  onToggleReply={() => setActiveReplyUri(activeReplyUri === post.uri ? null : post.uri)}
                  onReplyTextChange={setReplyText}
                  onSendReply={() => {
                    setReplyText("");
                    setActiveReplyUri(null);
                  }}
                  onBookmark={() => toggleBookmark(post)}
                  onDelete={() => handleDelete(post.uri)}
                  onBlocked={handleModeration}
                  onMuted={handleModeration}
                />
              </div>
            </div>
          );
        }

        return (
          <PostCard
            key={post.uri}
            post={post}
            isMine={postIsMine}
            isBookmarked={isBookmarked(post.uri)}
            replyOpen={activeReplyUri === post.uri}
            replyText={replyText}
            onToggleReply={() => setActiveReplyUri(activeReplyUri === post.uri ? null : post.uri)}
            onReplyTextChange={setReplyText}
            onSendReply={() => {
              setReplyText("");
              setActiveReplyUri(null);
            }}
            onBookmark={() => toggleBookmark(post)}
            onDelete={() => handleDelete(post.uri)}
            onBlocked={handleModeration}
            onMuted={handleModeration}
          />
        );
      })}

      {loadingPosts && (
        <div className="flex justify-center py-10">
          <img
            src="https://kelosocial.sirv.com/logo.png"
            alt="Chargement"
            className="h-10 w-10 animate-spin object-contain"
          />
        </div>
      )}

      {!loadingPosts && postsError && (
        <p className="px-4 py-8 text-center text-sm text-kelo-danger">
          {postsError}
        </p>
      )}

      {!loadingPosts && !postsError && displayedPosts.length === 0 && (
        <p className="py-10 text-center text-sm text-kelo-muted">
          {activeTab === "Posts" && postSearchQuery.trim()
            ? "Aucune publication ne correspond à cette recherche."
            : getTabEmptyMessage(activePostTab, targetHandle)}
        </p>
      )}

      {!(activeTab === "Posts" && postSearchQuery.trim()) && (
        <InfiniteScrollSentinel
          onIntersect={loadMore}
          disabled={loadingMore || !hasMore}
        />
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen w-full bg-kelo-background font-sans text-kelo-text">
      <Sidebar handle={myHandle} onLogout={handleLogout} />

      <main className="min-h-screen min-w-0 flex-1 border-x border-kelo-border bg-white pb-20 shadow-kelo">
        <div className="relative h-40 overflow-hidden bg-kelo-gradient sm:h-48 lg:h-56 xl:h-64">
          {profile?.banner ? (
            <img src={profile.banner} alt="Bannière" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center">
              <span className="text-6xl font-extrabold text-white/90">
                {(profile?.displayName || targetHandle || "Kelo").split(" ")[0]}
              </span>
            </div>
          )}
        </div>

        <div className="px-4 sm:px-6 lg:px-8">
          <div className="-mt-10 flex flex-col gap-3 sm:-mt-12 sm:flex-row sm:items-end sm:justify-between">
            <div className="inline-block rounded-full border-4 border-white shadow-md">
              <Avatar
                src={profile?.avatar}
                fallback={(targetHandle[0] || "K").toUpperCase()}
                size="lg"
                gradient
                shape={isModerationLabeler ? "square" : "circle"}
              />
            </div>

            <div className="mb-2 flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
              {isOwnProfile ? (
                <Button variant="secondary" className="w-auto px-6">
                  Modifier le profil
                </Button>
              ) : (
                profile?.did && (
                  <>
                    <FollowButton
                      did={profile.did}
                      initialFollowingUri={profile?.viewer?.following ?? null}
                      initialFollowedByUri={profile?.viewer?.followedBy ?? null}
                    />
                    <ProfileMoreMenu
                      did={profile.did}
                      handle={targetHandle}
                      displayName={profile?.displayName}
                      avatar={profile?.avatar}
                      onBlocked={handleModeration}
                      onMuted={handleModeration}
                    />
                  </>
                )
              )}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-extrabold text-kelo-text">
              {profile?.displayName || targetHandle}
            </h1>

            <AccountBadges
              actor={profile}
              identitySize="md"
              certificationSize={28}
              gap="sm"
            />
          </div>

          <p className="font-semibold text-kelo-primary">@{targetHandle}</p>

          {profile?.description && (
            <TranslatedText text={profile.description} className="mt-3 text-kelo-text" />
          )}

          {Array.isArray(profile?.keloLinks) && profile.keloLinks.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {profile.keloLinks.map((link: { label: string; url: string; kind?: "website" | "payment" | "donation"; gradient?: string }, index: number) => {
                let hostname = "";
                try { hostname = new URL(link.url).hostname; } catch { /* URL déjà validée lors de l’enregistrement */ }
                const gradients: Record<string, string> = {
                  "blue-purple": "linear-gradient(120deg,#2563eb,#8b5cf6)",
                  "pink-orange": "linear-gradient(120deg,#ec4899,#f97316)",
                  "green-blue": "linear-gradient(120deg,#10b981,#0ea5e9)",
                  "gold-pink": "linear-gradient(120deg,#f59e0b,#ec4899)",
                  "violet-cyan": "linear-gradient(120deg,#8b5cf6,#06b6d4)",
                };
                const highlighted = link.kind === "payment" || link.kind === "donation";
                return (
                  <a key={`${link.url}-${index}`} href={link.url} target="_blank" rel="noopener noreferrer" onClick={(event) => event.stopPropagation()} className={`inline-flex max-w-full items-center gap-2 rounded-full border px-3 py-2 text-sm font-semibold transition ${highlighted ? "border-transparent text-white shadow-sm" : "border-kelo-border bg-kelo-background text-kelo-primary hover:border-kelo-primary hover:bg-kelo-primary/5"}`} style={highlighted ? { backgroundImage: gradients[link.gradient || "blue-purple"] || gradients["blue-purple"] } : undefined}>
                    {hostname && <img src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64`} alt="" width={18} height={18} loading="lazy" className="h-[18px] w-[18px] shrink-0 rounded-sm bg-white object-contain" />}
                    <span className="truncate">{link.label}</span>
                    {link.kind === "payment" && <span className="text-[10px] font-extrabold uppercase tracking-wide">Paiement</span>}
                    {link.kind === "donation" && <span className="text-[10px] font-extrabold uppercase tracking-wide">Don</span>}
                    <span aria-hidden="true" className="text-xs">↗</span>
                  </a>
                );
              })}
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <button
              type="button"
              onClick={() => setConnectionsView("followers")}
              className="rounded-md text-left transition hover:text-kelo-primary focus:outline-none focus:ring-2 focus:ring-kelo-primary/20"
            >
              <strong className="text-kelo-text">{profile?.followersCount ?? 0}</strong>{" "}
              <span className="text-kelo-muted">abonné·e·s</span>
            </button>

            <button
              type="button"
              onClick={() => setConnectionsView("following")}
              className="rounded-md text-left transition hover:text-kelo-primary focus:outline-none focus:ring-2 focus:ring-kelo-primary/20"
            >
              <strong className="text-kelo-text">{profile?.followsCount ?? 0}</strong>{" "}
              <span className="text-kelo-muted">abonnements</span>
            </button>

            <span>
              <strong className="text-kelo-text">{profile?.postsCount ?? 0}</strong>{" "}
              <span className="text-kelo-muted">posts</span>
            </span>
          </div>

          <div className="mt-6 flex gap-6 overflow-x-auto border-b border-kelo-border text-sm font-bold text-kelo-muted">
            {visibleTabs.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`whitespace-nowrap border-b-2 pb-3 transition-colors ${
                  activeTab === tab
                    ? "border-kelo-primary text-kelo-text"
                    : "border-transparent hover:text-kelo-text"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {activeTab === "Posts" && (
            <div className="py-3">
              <input
                type="text"
                value={postSearchQuery}
                onChange={(e) => setPostSearchQuery(e.target.value)}
                placeholder={`🔍 Chercher dans les posts de @${targetHandle}...`}
                className="w-full rounded-full bg-kelo-background px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-kelo-primary"
              />
            </div>
          )}
        </div>

        {POST_TABS.includes(activeTab as PostTab) && renderPostList()}

        {activeTab === "Étiquettes" && isModerationLabeler && profile?.did && (
          <ProfileLabelsTab did={profile.did} />
        )}

        {activeTab === "Fils d'actu" && (
          <div className="p-4 sm:p-5 lg:p-6">
            {loadingActorFeeds && (
              <div className="flex justify-center py-10">
                <img
                  src="https://kelosocial.sirv.com/logo.png"
                  alt="Chargement"
                  className="h-10 w-10 animate-spin object-contain"
                />
              </div>
            )}

            {!loadingActorFeeds && actorFeedsError && (
              <p className="py-10 text-center text-sm text-kelo-danger">
                {actorFeedsError}
              </p>
            )}

            {!loadingActorFeeds && !actorFeedsError && actorFeeds.length === 0 && (
              <p className="py-10 text-center text-sm text-kelo-muted">
                @{targetHandle} n’a encore créé aucun fil d’actu.
              </p>
            )}

            {!loadingActorFeeds && actorFeeds.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
                {actorFeeds.map((feed) => (
                  <Link
                    key={feed.uri}
                    href={`/feeds/view?uri=${encodeURIComponent(feed.uri)}`}
                    className="flex min-w-0 gap-3 rounded-2xl border border-kelo-border p-4 transition hover:bg-kelo-background/60"
                  >
                    {feed.avatar ? (
                      <img
                        src={feed.avatar}
                        alt=""
                        className="h-14 w-14 shrink-0 rounded-2xl object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-kelo-gradient text-xl font-extrabold text-white">
                        {(feed.displayName || "F").charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-extrabold">
                        {feed.displayName || "Fil d’actu"}
                      </h3>
                      {feed.description && (
                        <p className="mt-1 line-clamp-2 text-xs text-kelo-muted">
                          {feed.description}
                        </p>
                      )}
                      <p className="mt-2 truncate text-xs text-kelo-muted">
                        par @{feed.creator?.handle || targetHandle}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "Listes" && (
          <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5 lg:p-6 2xl:grid-cols-3">
            {lists.map((list) => (
              <Link
                key={list.uri}
                href={`/lists/${encodeURIComponent(list.uri)}`}
                className="flex min-w-0 items-start gap-3 rounded-2xl border border-kelo-border p-4 transition hover:bg-kelo-background/60"
              >
                {list.avatar ? (
                  <img
                    src={list.avatar}
                    alt=""
                    className="h-14 w-14 rounded-2xl object-cover"
                  />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-kelo-gradient font-bold text-white">
                    {(list.name || "L").charAt(0).toUpperCase()}
                  </div>
                )}

                <div className="min-w-0">
                  <h3 className="truncate text-sm font-extrabold">{list.name}</h3>
                  {list.description && (
                    <p className="mt-1 line-clamp-2 text-xs text-kelo-muted">
                      {list.description}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-kelo-muted">
                    {list.listItemCount ?? 0} membre
                    {(list.listItemCount ?? 0) > 1 ? "s" : ""}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}

        {activeTab === "Kits de démarrage" && (
          <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5 lg:p-6 2xl:grid-cols-3">
            {starterPacks.map((pack) => (
              <Link
                key={pack.uri}
                href={`/starter-packs/${encodeURIComponent(pack.uri)}`}
                className="overflow-hidden rounded-2xl border border-kelo-border transition hover:bg-kelo-background/60"
              >
                {pack.list?.avatar ? (
                  <img
                    src={pack.list.avatar}
                    alt=""
                    className="h-36 w-full object-cover"
                  />
                ) : (
                  <div className="flex h-36 items-center justify-center bg-kelo-gradient text-4xl text-white">
                    🚀
                  </div>
                )}

                <div className="p-4">
                  <h3 className="truncate text-sm font-extrabold">
                    {pack.record?.name || pack.list?.name || "Kit"}
                  </h3>
                  {(pack.record?.description || pack.list?.description) && (
                    <p className="mt-1 line-clamp-2 text-xs text-kelo-muted">
                      {pack.record?.description || pack.list?.description}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-kelo-muted">
                    {pack.list?.listItemCount ?? 0} membre
                    {(pack.list?.listItemCount ?? 0) > 1 ? "s" : ""}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>

      <ProfileConnectionsModal
        actor={profile?.did || targetHandle}
        type={connectionsView || "followers"}
        open={connectionsView !== null}
        onClose={() => setConnectionsView(null)}
      />
    </div>
  );
}
