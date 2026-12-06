"use client";

import { useEffect, useRef } from "react";
import { useAuthContext } from "@/components/providers/AuthProvider";
import type { AtpSession } from "@/types/auth";

type KeloAndroidBridge = {
  postMessage: (message: string) => void;
  onmessage: ((event: MessageEvent<string>) => void) | null;
};

declare global {
  interface Window {
    KeloAndroid?: KeloAndroidBridge;
  }
}

type BridgeMessage = {
  type?: string;
  token?: string;
};

export default function AndroidPushBootstrap() {
  const { checked, session } = useAuthContext();
  const previousSession = useRef<AtpSession | null>(null);
  const currentToken = useRef<string | null>(null);

  useEffect(() => {
    if (!checked) return;
    const bridge = window.KeloAndroid;
    if (!bridge) return;

    if (!session) {
      const oldSession = previousSession.current;
      const token = currentToken.current;
      previousSession.current = null;
      currentToken.current = null;
      if (!oldSession) return;

      // Efface immédiatement la session Android chiffrée à la déconnexion.
      try {
        bridge.postMessage(JSON.stringify({ type: "session:clear" }));
      } catch {
        // La déconnexion du site ne doit pas dépendre du pont natif.
      }

      // Après la déconnexion, une réponse tardive du pont doit supprimer
      // le token côté serveur, jamais le réenregistrer.
      bridge.onmessage = (event) => {
        try {
          const message = JSON.parse(String(event.data)) as BridgeMessage;
          if (message.type === "fcm-token" && typeof message.token === "string") {
            void fetch("/api/push/unregister", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ session: oldSession, token: message.token }),
              cache: "no-store",
              keepalive: true,
            }).catch(() => undefined);
          }
        } catch {
          // Ignore les messages natifs sans rapport avec le token.
        }
      };

      void (async () => {
        if (token) {
          try {
            await fetch("/api/push/unregister", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ session: oldSession, token }),
              cache: "no-store",
              keepalive: true,
            });
          } catch {
            // La déconnexion ne doit pas être bloquée par le réseau.
          }
        }
        try {
          bridge.postMessage("push:unregister");
        } catch {
          // Le pont peut être indisponible pendant la fermeture de la WebView.
        }
      })();
      return;
    }

    previousSession.current = session;

    // Copie la session uniquement dans le coffre Android chiffré (Keystore).
    try {
      bridge.postMessage(JSON.stringify({ type: "session:store", session }));
    } catch {
      // La navigation reste indépendante de la sauvegarde native.
    }

    bridge.onmessage = (event) => {
      let message: BridgeMessage;
      try {
        message = JSON.parse(String(event.data)) as BridgeMessage;
      } catch {
        return;
      }

      if (message.type === "fcm-token" && typeof message.token === "string") {
        currentToken.current = message.token;
        void fetch("/api/push/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ session, token: message.token, platform: "android" }),
          cache: "no-store",
        }).catch(() => {
          // L'inscription push ne doit jamais perturber la navigation.
        });
      }
    };

    try {
      bridge.postMessage("push:register");
    } catch {
      // Aucun impact visible si le pont natif est momentanément indisponible.
    }

    // Synchronisation immédiate et périodique lorsque l'application est ouverte.
    const syncNotifications = () => {
      if (document.visibilityState !== "visible") return;
      void fetch("/api/push/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session }),
        cache: "no-store",
      }).catch(() => undefined);
    };
    syncNotifications();
    const interval = window.setInterval(syncNotifications, 30_000);
    document.addEventListener("visibilitychange", syncNotifications);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", syncNotifications);
    };
  }, [checked, session]);

  return null;
}
