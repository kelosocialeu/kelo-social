"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home, Search, Bell, MessageCircle, Hash, ListChecks, Rocket, Bookmark,
  User, Settings, ShieldCheck, BadgeCheck, PenSquare, LogOut, Newspaper, Clapperboard, Gamepad2, Heart, ChevronLeft, ChevronRight,
} from "lucide-react";

import AccountSwitcher from "@/components/layout/AccountSwitcher";
import Logo from "@/components/ui/Logo";
import { OPEN_GLOBAL_COMPOSER_EVENT } from "@/components/feed/GlobalPostComposer";
import { useAdminRole } from "@/hooks/useAdminRole";
import { useUnreadNotifications } from "@/hooks/useUnreadNotifications";
import { useTranslation } from "@/components/providers/TranslationProvider";

interface SidebarProps { handle: string; onLogout: () => void; }

const NAV_ITEMS = [
  { href: "/feed", key: "nav.home", fallback: "Accueil", icon: Home },
  { href: "/reels", key: "nav.reels", fallback: "Réels", icon: Clapperboard },
  { href: "/games", key: "nav.games", fallback: "Jeux", icon: Gamepad2 },
  { href: "/donation", key: "nav.donation", fallback: "Faire un don", icon: Heart },
  { href: "/search", key: "nav.explore", fallback: "Explorer", icon: Search },
  { href: "/journal", key: "nav.journal", fallback: "Journal", icon: Newspaper },
  { href: "/notifications", key: "nav.notifications", fallback: "Notifications", icon: Bell },
  { href: "/messages", key: "nav.messages", fallback: "Discussions", icon: MessageCircle },
  { href: "/feeds", key: "nav.feeds", fallback: "Fils d'actu", icon: Hash },
  { href: "/lists", key: "nav.lists", fallback: "Listes", icon: ListChecks },
  { href: "/starter-packs", key: "nav.starterPacks", fallback: "Kits de démarrage", icon: Rocket },
  { href: "/bookmarks", key: "nav.bookmarks", fallback: "Conservés", icon: Bookmark },
  { href: "/profile", key: "nav.profile", fallback: "Profil", icon: User },
  { href: "/settings", key: "nav.settings", fallback: "Paramètres", icon: Settings },
];

function isRouteActive(pathname: string, href: string): boolean {
  if (href === "/feed") return pathname === "/feed";
  if (href === "/games") return pathname === "/games" || pathname.startsWith("/games/");
  if (href === "/profile") return pathname === "/profile" || pathname.startsWith("/profile/");
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function Sidebar({ handle, onLogout }: SidebarProps) {
  const pathname = usePathname();
  const { isAdminIdentity, isTrustedVerifier, canCertify } = useAdminRole();
  const { count: unreadNotifications } = useUnreadNotifications();
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useState(false);
  const openComposer = () => window.dispatchEvent(new Event(OPEN_GLOBAL_COMPOSER_EVENT));

  useEffect(() => { setCollapsed(window.localStorage.getItem("kelo-sidebar-collapsed") === "true"); }, []);
  const toggleCollapsed = () => setCollapsed((current) => { const next = !current; window.localStorage.setItem("kelo-sidebar-collapsed", String(next)); return next; });


  const sidebarContent = (
    <aside className={`fixed inset-y-0 left-0 z-30 hidden h-screen flex-col justify-between border-r border-kelo-border bg-white transition-[width] duration-200 md:flex ${collapsed ? "w-20 p-3" : "w-72 p-6"}`}>
      <div className="min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className={`group relative mb-5 flex min-h-10 items-center ${collapsed ? "justify-center" : "gap-2 px-2"}`}>
          <Logo className="h-9 w-auto"/>
          {!collapsed && <><span className="text-lg font-extrabold text-kelo-text">Kelo</span><button type="button" onClick={toggleCollapsed} aria-label="Rétracter la barre de navigation" title="Rétracter la navigation" className="ml-auto flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl text-kelo-secondary transition hover:bg-kelo-background"><ChevronLeft className="h-5 w-5"/></button></>}
          {collapsed && <button type="button" onClick={toggleCollapsed} aria-label="Développer la barre de navigation" title="Survoler le logo puis cliquer pour développer la navigation" className="absolute inset-0 flex items-center justify-center rounded-xl bg-white/90 text-kelo-primary opacity-0 shadow-sm transition-opacity duration-150 hover:opacity-100 focus-visible:opacity-100 group-hover:opacity-100"><ChevronRight className="h-5 w-5"/></button>}
        </div>
        <nav className="flex flex-col gap-1 text-base font-semibold text-kelo-text">
          {NAV_ITEMS.map(({ href, key, fallback, icon: Icon }) => {
            const active = isRouteActive(pathname, href);
            return <Link key={href} href={href} aria-current={active ? "page" : undefined} prefetch={false} title={collapsed ? t(key, fallback) : undefined} aria-label={collapsed ? t(key, fallback) : undefined} className={`flex touch-manipulation items-center rounded-2xl p-3 transition-colors ${collapsed ? "w-14 justify-center" : "gap-4"} ${active ? "bg-kelo-gradient text-white" : "hover:bg-kelo-background"}`}>
              <Icon className="h-5 w-5 flex-shrink-0"/>{!collapsed && <span className="min-w-0 flex-1 truncate">{t(key, fallback)}</span>}
              {href === "/notifications" && unreadNotifications > 0 && <span aria-label={t("nav.unreadNotifications", `${unreadNotifications} notification(s) non lue(s)`, { count: unreadNotifications })} className={`flex min-w-6 items-center justify-center rounded-full px-2 py-0.5 text-xs font-extrabold ${active ? "bg-white text-kelo-primary" : "bg-kelo-gradient text-white"}`}>{unreadNotifications > 99 ? "99+" : unreadNotifications}</span>}
            </Link>;
          })}

          {isAdminIdentity && <>
            <Link href="/admin/login" title={collapsed ? t("nav.admin", "Panneau Admin") : undefined} className={`flex touch-manipulation items-center rounded-2xl p-3 ${collapsed ? "w-14 justify-center" : "gap-4"} ${(pathname === "/admin" || pathname.startsWith("/admin/")) ? "bg-kelo-gradient text-white" : "text-kelo-secondary hover:bg-kelo-background"}`}><ShieldCheck className="h-5 w-5"/>{!collapsed && t("nav.admin", "Panneau Admin")}</Link>
          </>}

          {!isAdminIdentity && (isTrustedVerifier || canCertify) && <Link href="/verifier" title={collapsed ? t("nav.verifier", "Panneau certificateur") : undefined} className={`flex touch-manipulation items-center rounded-2xl p-3 ${collapsed ? "w-14 justify-center" : "gap-4"} ${isRouteActive(pathname, "/verifier") ? "bg-kelo-gradient text-white" : "text-kelo-secondary hover:bg-kelo-background"}`}><BadgeCheck className="h-5 w-5"/>{!collapsed && t("nav.verifier", "Panneau certificateur")}</Link>}
        </nav>
      </div>

      <div className="border-t border-kelo-border pt-4">
        <button type="button" onClick={openComposer} aria-label={t("nav.writePost", "Écrire un post")} title={collapsed ? t("nav.writePost", "Écrire un post") : undefined} className={`mb-4 flex touch-manipulation items-center justify-center rounded-full bg-kelo-gradient py-3 font-bold text-white ${collapsed ? "h-12 w-12" : "w-full gap-2"}`}><PenSquare className="h-4 w-4"/>{!collapsed && t("nav.writePost", "Écrire un post")}</button>
        <div className={`mb-3 ${collapsed ? "flex justify-center" : ""}`}><AccountSwitcher compact={collapsed} /></div>
        <button type="button" onClick={onLogout} aria-label={t("nav.logout", "Déconnexion")} title={collapsed ? t("nav.logout", "Déconnexion") : undefined} className={`flex touch-manipulation items-center justify-center rounded-xl bg-kelo-background py-2.5 text-sm font-bold text-kelo-text ${collapsed ? "h-11 w-12" : "w-full gap-2"}`}><LogOut className="h-4 w-4"/>{!collapsed && t("nav.logout", "Déconnexion")}</button>
      </div>
    </aside>
  );

  return <><div aria-hidden="true" className={`hidden flex-shrink-0 transition-[width] duration-200 md:block ${collapsed ? "w-20" : "w-72"}`}/>{sidebarContent}</>;
}
