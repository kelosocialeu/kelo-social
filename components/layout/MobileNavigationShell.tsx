"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

import MobileBottomNav from "@/components/layout/MobileBottomNav";
import MobileDrawer from "@/components/layout/MobileDrawer";
import MobileHeader from "@/components/layout/MobileHeader";
import GlobalPostComposer from "@/components/feed/GlobalPostComposer";
import { useAuthContext } from "@/components/providers/AuthProvider";

interface MobileNavigationShellProps {
  children: React.ReactNode;
}

const PUBLIC_ROUTES = [
  "/",
  "/login",
  "/signup",
  "/register",
  "/forgot-password",
  "/kelo-id/callback",
];

function matchesRoute(pathname: string, route: string): boolean {
  if (route === "/") return pathname === "/";
  return pathname === route || pathname.startsWith(`${route}/`);
}

export default function MobileNavigationShell({ children }: MobileNavigationShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { session, checked, handle, logout } = useAuthContext();
  const [menuOpen, setMenuOpen] = useState(false);
  const [composerRequest, setComposerRequest] = useState(0);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);



  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  const isConversation = pathname.startsWith("/messages/");
  const isReels = pathname === "/reels" || pathname.startsWith("/reels/");
  const isPublicRoute = PUBLIC_ROUTES.some((route) => matchesRoute(pathname, route));
  const shouldShowNavigation = checked && !!session && !isPublicRoute && !isConversation && !isReels && !isAdminRoute;

  const handleCreatePost = () => {
    setMenuOpen(false);
    setComposerRequest((request) => request + 1);
  };

  const handleLogout = () => {
    logout();
    router.replace("/login");
  };

  return (
    <>
      <div
        className={
          shouldShowNavigation
            ? "min-h-[100dvh] pb-[calc(6rem+env(safe-area-inset-bottom))] pt-[calc(56px+env(safe-area-inset-top))] md:pb-0 md:pt-0"
            : "min-h-[100dvh]"
        }
      >
        {children}
      </div>

      {checked && session && !isPublicRoute && !isReels && !isAdminRoute && <GlobalPostComposer openRequest={composerRequest} />}

      {shouldShowNavigation && (
        <>
          <MobileHeader onOpenMenu={() => setMenuOpen(true)} />
          <MobileDrawer
            open={menuOpen}
            handle={handle}
            onClose={() => setMenuOpen(false)}
            onLogout={handleLogout}
            onCreatePost={handleCreatePost}
          />
          <MobileBottomNav
            handle={handle}
            hidden={menuOpen}
            onCreatePost={handleCreatePost}
          />
        </>
      )}
    </>
  );
}
