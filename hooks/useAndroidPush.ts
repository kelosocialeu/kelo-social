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

type BridgeMessage =
  | { type: "fcm-token"; token: string }
  | { type: "permission-denied" }
  | { type: "fcm-token-error" }
  | { type: "fcm-token-deleted" };

async function sendTokenToServer(session: AtpSession, token: string) {
  try {
    await fetch("/api/push/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session, token, platform: "android" }),
      cache: "no-store",
    });
  } catch {
    // L'inscription push ne doit jamais perturber la navigation.
  }
}

async function removeTokenFromServer(session: AtpSession) {
  // Le serveur ne reçoit pas le token depuis la page : Android le supprime
  // localement après la désinscription. La suppression distante est faite
  // lorsque le token est encore disponible (voir le message de pont).
  try {
    await fetch("/api/push/unregister", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session, token: "" }),
      cache: "no-store",
      keepalive: true,
    });
  } catch {
    // Une déconnexion ne doit pas être bloquée par le réseau.
  }
}

export default function AndroidPushBootstrap() {
  const { checked, session } = useAuthContext();
  const previousSession = useRef<AtpSession | null>(null);

  useEffect(() => {
    if (!checked) return;
    const bridge = window.KeloAndroid;
    if (!bridge) return;

    if (!session) {
      const oldSession = previousSession.current;
      previousSession.current = null;
      if (!oldSession) return;

      let deleted = false;
      bridge.onmessage = (event) => {
        let message: BridgeMessage | null = null;
        try {
          message = JSON.parse(String(event.data)) as BridgeMessage;
        } catch {
          return;
        }
        if (message?.type === "fcm-token-deleted") deleted = true;
      };
      void (async () => {
        // Demande d'abord le token à Android pour pouvoir le retirer côté serveur.
        bridge.postMessage("push:token-for-unregister");
        await new Promise<void>((resolve) => {
          const previousHandler = bridge.onmessage;
          const timeout = window.setTimeout(resolve, 1200);
          bridge.onmessage = (event) => {
            previousHandler?.(event);
            try {
              const message = JSON.parse(String(event.data)) as BridgeMessage;
              if (message.type === "fcm-token") {
                window.clearTimeout(timeout);
                void fetch("/api/push/unregister", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ session: oldSession, token: message.token }),
                  cache: "no-store",
                  keepalive: true,
                }).finally(resolve);
              }
            } catch {
              // Réponse de pont non pertinente.
            }
          };
        });
        if (!deleted) bridge.postMessage("push:unregister");
        bridge.onmessage = null;
      })();
      return;
    }

    previousSession.current = session;
    bridge.onmessage = (event) => {
      let message: BridgeMessage;
      try {
        message = JSON.parse(String(event.data)) as BridgeMessage;
      } catch {
        return;
      }
      if (message.type === "fcm-token" && typeof message.token === "string") {
        void sendTokenToServer(session, message.token);
      }
      // permission-denied et fcm-token-error sont volontairement silencieux.
    };
    bridge.postMessage("push:register");
    return () => {
      // Ne pas effacer un handler installé par un effet plus récent.
      bridge.onmessage = null;
    };
  }, [checked, session]);

  return null;
}
