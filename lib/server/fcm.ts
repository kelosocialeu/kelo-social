import "server-only";

import { getApps, initializeApp, cert, type App } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";
import { deletePushTokenIds, getPushTokensForDid } from "@/lib/server/supabase-push";

export type KeloPushData = {
  type: "follow" | "mention" | "reply" | "like" | "repost" | "quote" | "message" | "general";
  title: string;
  body: string;
  url: string;
  id: string;
};

function getFirebaseApp(): App {
  const existing = getApps().find((app) => app.name === "kelo-push-admin");
  if (existing) return existing;
  const configured = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!configured) throw new Error("Firebase Admin non configuré.");
  let account: Record<string, unknown>;
  try {
    const json = configured.startsWith("{")
      ? configured
      : Buffer.from(configured, "base64").toString("utf8");
    account = JSON.parse(json) as Record<string, unknown>;
  } catch {
    throw new Error("Configuration Firebase Admin invalide.");
  }
  if (
    account.project_id !== "kelo-social-53223" ||
    typeof account.client_email !== "string" ||
    typeof account.private_key !== "string"
  ) throw new Error("Configuration Firebase Admin incomplète.");
  return initializeApp({
    credential: cert({
      projectId: String(account.project_id),
      clientEmail: String(account.client_email),
      privateKey: String(account.private_key).replace(/\\n/g, "\n"),
    }),
  }, "kelo-push-admin");
}

const INVALID_TOKEN_CODES = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
]);

export async function sendPushToDid(did: string, data: KeloPushData) {
  const records = await getPushTokensForDid(did);
  if (!records.length) return { sent: 0, failed: 0 };

  const result = await getMessaging(getFirebaseApp()).sendEachForMulticast({
    tokens: records.map((record) => record.token),
    data: {
      type: data.type,
      title: data.title,
      body: data.body,
      url: data.url,
      id: data.id,
    },
    android: { priority: "high" },
  });

  const invalidIds = result.responses.flatMap((response, index) =>
    !response.success && response.error?.code && INVALID_TOKEN_CODES.has(response.error.code)
      ? [records[index].id]
      : []
  );
  await deletePushTokenIds(invalidIds);
  return { sent: result.successCount, failed: result.failureCount };
}
