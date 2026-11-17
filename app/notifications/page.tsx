"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bell, RefreshCw, Heart, Repeat2, UserPlus, MessageCircle, Quote, AtSign } from "lucide-react";

import Sidebar from "@/components/layout/Sidebar";
import Avatar from "@/components/feed/Avatar";
import AccountBadges from "@/components/ui/AccountBadges";
import InfiniteScrollSentinel from "@/components/feed/InfiniteScrollSentinel";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { useInfiniteFeed } from "@/hooks/useInfiniteFeed";
import { getNotifications, markNotificationsSeen } from "@/lib/atproto/notifications";
import { getKeloNotificationPreferences, shouldShowNotificationReason } from "@/lib/kelo-notification-preferences";

const NOTIFICATION_REFRESH_MS = 20_000;

const REASON_LABELS: Record<string, string> = {
  like: "a aimé votre publication",
  repost: "a reposté votre publication",
  follow: "s'est abonné·e à vous",
  mention: "vous a mentionné",
  reply: "a répondu à votre publication",
  quote: "a cité votre publication",
};

const REASON_META: Record<string, { label: string; icon: typeof Bell; tone: string }> = {
  like: { label: "J’aime", icon: Heart, tone: "text-rose-500 bg-rose-50" },
  repost: { label: "Repost", icon: Repeat2, tone: "text-emerald-600 bg-emerald-50" },
  follow: { label: "Abonnement", icon: UserPlus, tone: "text-blue-600 bg-blue-50" },
  mention: { label: "Mention", icon: AtSign, tone: "text-violet-600 bg-violet-50" },
  reply: { label: "Réponse", icon: MessageCircle, tone: "text-sky-600 bg-sky-50" },
  quote: { label: "Citation", icon: Quote, tone: "text-indigo-600 bg-indigo-50" },
};

function getNotificationHref(notification: any): string {
  if (notification.reason === "follow") return `/profile/${encodeURIComponent(notification.author?.handle || "")}`;
  const targetUri = notification.reason === "like" || notification.reason === "repost" ? notification.reasonSubject : notification.uri;
  return `/post?uri=${encodeURIComponent(targetUri || "")}`;
}

function formatNotificationDate(value?: string): string {
  if (!value) return "";
  try {
    return new Date(value).toLocaleString("fr-BE", { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return value;
  }
}

function getDayLabel(value?: string): string {
  if (!value) return "Autres notifications";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Autres notifications";
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Aujourd’hui";
  if (date.toDateString() === yesterday.toDateString()) return "Hier";
  return date.toLocaleDateString("fr-BE", { weekday: "long", day: "numeric", month: "long" });
}

export default function NotificationsPage() {
  const { checked, handle, did } = useRequireAuth();
  const [prefsVersion, setPrefsVersion] = useState(0);

  useEffect(() => {
    const update = () => setPrefsVersion((value) => value + 1);
    window.addEventListener("kelo-notification-preferences-changed", update);
    return () => window.removeEventListener("kelo-notification-preferences-changed", update);
  }, []);

  const notificationPrefs = useMemo(() => getKeloNotificationPreferences(did), [did, prefsVersion]);

  const fetchNotificationsPage = useCallback(async (cursor?: string) => {
    if (!checked) return { items: [], cursor: undefined };
    const response = await getNotifications(30, cursor);
    return { items: response.items, cursor: response.cursor };
  }, [checked]);

  const { items, loading, loadingMore, refreshing, hasMore, error, loadMore, refresh } =
    useInfiniteFeed(fetchNotificationsPage, [checked, did], {
      cacheKey: `notifications:${did || "me"}`,
      staleTimeMs: 15_000,
      getItemKey: (notification: any) => `${notification.uri}-${notification.indexedAt}`,
    });

  const visibleItems = useMemo(
    () => items.filter((notification: any) => shouldShowNotificationReason(notification.reason, notificationPrefs)),
    [items, notificationPrefs]
  );

  const groupedItems = useMemo(() => {
    const groups = new Map<string, any[]>();
    for (const item of visibleItems) {
      const label = getDayLabel(item.indexedAt);
      groups.set(label, [...(groups.get(label) || []), item]);
    }
    return Array.from(groups.entries());
  }, [visibleItems]);

  const unreadCount = useMemo(
    () => visibleItems.filter((item: any) => !item.isRead).length,
    [visibleItems]
  );

  useEffect(() => {
    if (!checked) return;
    markNotificationsSeen().catch((seenError) => console.error("Impossible de marquer les notifications comme lues :", seenError));
  }, [checked]);

  useEffect(() => {
    if (!checked) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, NOTIFICATION_REFRESH_MS);
    return () => window.clearInterval(interval);
  }, [checked, refresh]);

  const handleLogout = () => {
    localStorage.clear();
    window.location.href = "/login";
  };

  if (!checked) {
    return <div className="flex min-h-screen items-center justify-center bg-kelo-background font-sans text-sm text-kelo-muted">Vérification de votre session…</div>;
  }

  return (
    <div className="flex min-h-screen w-full bg-kelo-background font-sans text-kelo-text">
      <Sidebar handle={handle} onLogout={handleLogout} />

      <main className="min-h-screen min-w-0 flex-1 border-x border-kelo-border bg-[#fafbff] pb-20 shadow-kelo">
        <header className="sticky top-0 z-20 border-b border-kelo-border bg-white/90 backdrop-blur-xl">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-5 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-kelo-gradient text-white shadow-sm">
                <Bell className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-extrabold tracking-tight text-kelo-text sm:text-2xl">Notifications</h1>
                  {unreadCount > 0 && <span className="rounded-full bg-kelo-primary/10 px-2.5 py-1 text-xs font-bold text-kelo-primary">{unreadCount} nouvelle{unreadCount > 1 ? "s" : ""}</span>}
                </div>
                <p className="mt-1 text-xs text-kelo-muted sm:text-sm">Toutes les interactions avec votre compte, au même endroit.</p>
              </div>
            </div>
            <button type="button" onClick={() => refresh()} disabled={refreshing || loading} aria-label="Actualiser les notifications" className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-kelo-border bg-white px-3 text-sm font-semibold text-kelo-text transition hover:border-kelo-primary hover:text-kelo-primary disabled:opacity-50">
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Actualiser</span>
            </button>
          </div>
          <div className="mx-auto flex max-w-4xl items-center justify-between px-4 pb-3 text-xs text-kelo-muted sm:px-6">
            <span>{visibleItems.length} notification{visibleItems.length > 1 ? "s" : ""}</span>
            <span>Actualisation automatique</span>
          </div>
        </header>

        <div className="mx-auto max-w-4xl space-y-7 px-3 py-5 sm:px-6 sm:py-7">
          {error && <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

          {loading && visibleItems.length === 0 && (
            <div className="flex justify-center rounded-3xl border border-kelo-border bg-white py-14">
              <img src="https://kelosocial.sirv.com/logo.png" alt="Chargement" className="h-10 w-10 animate-spin object-contain" />
            </div>
          )}

          {!loading && visibleItems.length === 0 && !error && (
            <div className="rounded-3xl border border-dashed border-kelo-border bg-white px-6 py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-kelo-background text-kelo-primary"><Bell className="h-7 w-7" /></div>
              <h2 className="mt-4 text-lg font-extrabold">Vous êtes à jour</h2>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-kelo-muted">Les nouvelles interactions apparaîtront ici dès qu’elles seront disponibles.</p>
              <button type="button" onClick={() => refresh()} className="mt-5 rounded-full bg-kelo-gradient px-5 py-2.5 text-sm font-bold text-white">Actualiser</button>
            </div>
          )}

          {groupedItems.map(([day, dayItems]) => (
            <section key={day}>
              <h2 className="mb-3 px-1 text-xs font-extrabold uppercase tracking-[0.12em] text-kelo-muted">{day}</h2>
              <div className="overflow-hidden rounded-3xl border border-kelo-border bg-white shadow-sm">
                {dayItems.map((notification: any) => {
                  const meta = REASON_META[notification.reason] || { label: "Notification", icon: Bell, tone: "text-kelo-primary bg-kelo-background" };
                  const ReasonIcon = meta.icon;
                  const authorName = notification.author?.displayName || notification.author?.handle || "Utilisateur";
                  return (
                    <Link
                      key={`${notification.uri}-${notification.indexedAt}`}
                      href={getNotificationHref(notification)}
                      prefetch
                      className="group flex gap-3 border-b border-kelo-border/80 px-4 py-4 transition-colors last:border-b-0 hover:bg-[#f7f8ff] sm:gap-4 sm:px-5"
                    >
                      <div className="relative shrink-0">
                        <Avatar src={notification.author?.avatar} fallback={notification.author?.handle?.[0]?.toUpperCase() || "U"} size="md" />
                        <span className={`absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white ${meta.tone}`}>
                          <ReasonIcon className="h-3 w-3" />
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="max-w-full truncate text-sm font-bold text-kelo-text">{authorName}</span>
                          <AccountBadges actor={notification.author} identitySize="sm" certificationSize={15} gap="xs" />
                          {notification.author?.handle && <span className="max-w-full truncate text-xs font-medium text-kelo-primary">@{notification.author.handle}</span>}
                        </div>
                        <p className="mt-1 text-sm leading-relaxed text-kelo-muted">{REASON_LABELS[notification.reason] || notification.reason}</p>
                        {notification.record?.text && <p className="mt-2 line-clamp-3 whitespace-pre-wrap break-words rounded-xl bg-kelo-background/70 px-3 py-2 text-sm leading-relaxed text-kelo-text">{notification.record.text}</p>}
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${meta.tone}`}>{meta.label}</span>
                          <time className="text-xs text-kelo-muted">{formatNotificationDate(notification.indexedAt)}</time>
                        </div>
                      </div>
                      {!notification.isRead && <span aria-label="Notification non lue" className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-kelo-primary ring-4 ring-kelo-primary/10" />}
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}

          <InfiniteScrollSentinel onIntersect={loadMore} disabled={loadingMore || !hasMore} />
          {loadingMore && <p className="py-3 text-center text-xs text-kelo-muted">Chargement des notifications…</p>}
          {!hasMore && visibleItems.length > 0 && <p className="py-3 text-center text-xs text-kelo-muted">Vous êtes arrivé·e au bout de vos notifications.</p>}
        </div>
      </main>
    </div>
  );
}
