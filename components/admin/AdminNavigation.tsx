"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, BadgeCheck, Bot, LayoutDashboard, LogOut, Newspaper, ShieldCheck } from "lucide-react";

const SECTIONS = [
  { href: "/admin", label: "Vue générale", icon: LayoutDashboard },
  { href: "/admin/certifiers", label: "Certificateurs", icon: BadgeCheck },
  { href: "/admin/trust-discovery", label: "Découverte", icon: Bot },
  { href: "/admin/journal", label: "Journal", icon: Newspaper },
];

export default function AdminNavigation() {
  const pathname = usePathname();
  const router = useRouter();

  if (pathname === "/admin/login" || pathname.startsWith("/admin/login/")) return null;

  const logout = async () => {
    try {
      await fetch("/api/admin/auth/logout", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
      });
    } finally {
      router.replace("/feed");
      router.refresh();
    }
  };

  const goBack = () => {
    if (pathname !== "/admin") router.push("/admin");
    else router.push("/feed");
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/15 bg-gradient-to-r from-[#172554] via-[#253b86] to-[#633bd6] text-white shadow-[0_8px_30px_rgba(30,41,90,0.18)]">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-lg font-black ring-1 ring-white/20">K</div>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold tracking-wide">KELO SOCIAL</p>
              <p className="text-[11px] font-medium text-white/65">Espace administration sécurisé</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" onClick={goBack} className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold transition hover:bg-white/20 sm:px-4 sm:text-sm">
              <ArrowLeft className="h-4 w-4" />
              <span>{pathname === "/admin" ? "Retour au feed" : "Retour"}</span>
            </button>
            <button type="button" onClick={logout} className="inline-flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-xs font-extrabold text-rose-700 shadow-sm transition hover:bg-rose-50 sm:px-4 sm:text-sm">
              <LogOut className="h-4 w-4" />
              <span>Déconnexion</span>
            </button>
          </div>
        </div>

        <nav aria-label="Sections d’administration" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {SECTIONS.map(({ href, label, icon: Icon }) => {
            const active = href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition sm:px-4 sm:text-sm ${active ? "bg-white text-[#243b83] shadow-md" : "text-white/80 hover:bg-white/10 hover:text-white"}`}>
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            );
          })}
          <span className="ml-auto hidden shrink-0 items-center gap-1 self-center pr-1 text-[10px] font-semibold uppercase tracking-wider text-white/45 sm:inline-flex">
            <ShieldCheck className="h-3.5 w-3.5" /> Accès protégé
          </span>
        </nav>
      </div>
    </header>
  );
}
