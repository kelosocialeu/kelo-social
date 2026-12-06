import "server-only";

import { getMessaging } from "firebase-admin/messaging";
import {
  deletePushTokenRefs,
  getPushTokensForDid,
} from "@/lib/server/firebase-admin";

export type KeloPushData = {
  type: "follow" | "mention" | "reply" | "like" | "repost" | "quote" | "message" | "general";
  title: string;
  body: string;
  url: string;
  id: string;
};

const INVALID_TOKEN_CODES = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-argument",
]);

export async function sendPushToDid(did: string, data: KeloPushData) {
  const records = await getPushTokensForDid(did);
  if (!records.length) return { sent: 0, failed: 0 };

  const result = await getMessaging().sendEachForMulticast({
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

  const invalidRefs = result.responses.flatMap((response, index) =>
    !response.success && response.error?.code && INVALID_TOKEN_CODES.has(response.error.code)
      ? [{ ref: records[index].ref }]
      : []
  );
  await deletePushTokenRefs(invalidRefs);

  return { sent: result.successCount, failed: result.failureCount };
}
