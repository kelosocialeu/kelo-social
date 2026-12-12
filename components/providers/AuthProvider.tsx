"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  getStoredSession,
  restoreStoredSession,
  logout as logoutService,
} from "@/services/auth.service";

import type { AtpSession } from "@/types/auth";

interface AuthContextValue {
  session: AtpSession | null;
  checked: boolean;
  handle: string;
  did: string;
  refreshSession: () => void;
  logout: () => void;
}

const AuthContext =
  createContext<AuthContextValue | null>(null);

export function AuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [session, setSession] =
    useState<AtpSession | null>(null);

  const [checked, setChecked] =
    useState(false);

  const refreshSession = () => {
    const storedSession = getStoredSession();
    setSession(storedSession);
    setChecked(true);
  };

  const logout = () => {
    logoutService();
    setSession(null);
    setChecked(true);
  };

  useEffect(() => {
    /*
     * La session AT Protocol est persistée dans localStorage. Au démarrage,
     * on la restaure immédiatement sans effectuer de validation réseau.
     *
     * Une validation réseau ici pouvait déconnecter l'utilisateur à tort
     * lors d'un simple timeout, d'une panne temporaire du PDS ou d'un souci
     * CORS. La session sera validée/renouvelée au moment où une requête
     * authentifiée aura réellement besoin de l'agent AT Protocol.
     */
    refreshSession();
    let active = true;
    // Renouvelle silencieusement les jetons AT Protocol au démarrage.
    // Le stockage local garde la session au-delà des redémarrages et des 60 jours.
    void restoreStoredSession().then((restored) => {
      if (active && restored && getStoredSession()?.did === restored.did) setSession(restored);
    }).catch(() => {});

    const handleStorage = () => {
      refreshSession();
    };

    window.addEventListener(
      "storage",
      handleStorage
    );

    window.addEventListener(
      "kelo-session-changed",
      handleStorage as EventListener
    );

    return () => {
      active = false;
      window.removeEventListener(
        "storage",
        handleStorage
      );

      window.removeEventListener(
        "kelo-session-changed",
        handleStorage as EventListener
      );
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      checked,
      handle: session?.handle || "",
      did: session?.did || "",
      refreshSession,
      logout,
    }),
    [session, checked]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuthContext() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuthContext doit être utilisé dans AuthProvider."
    );
  }

  return context;
}
