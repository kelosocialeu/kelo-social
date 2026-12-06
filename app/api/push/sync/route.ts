import { NextResponse } from "next/server";
import { createVerifiedSessionAgent, sessionErrorStatus, verifySession } from "@/lib/server/verify-session";
import { checkDidRateLimit } from "@/lib/server/did-rate-limit";
import { sendPushToDid, type KeloPushData } from "@/lib/server/fcm";
import {
  claimPushNotification,
  finishPushNotification,
  getPushNotificationCursor,
  setPushNotificationCursor,
  isPushPreferenceEnabled,
} from "@/lib/server/supabase-push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COPY: Record<"follow" | "mention" | "reply" | "like" | "repost" | "quote", (name: string) => string> = {
  follow: (name) => `${name} s’est abonné·e à vous`,
  mention: (name) => `${name} vous a mentionné`,
  reply: (name) => `${name} a répondu à votre publication`,
  like: (name) => `${name} aime votre publication`,
  repost: (name) => `${name} a reposté votre publication`,
  quote: (name) => `${name} a cité votre publication`,
};

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const verified = await verifySession(body?.session);
    const rate = checkDidRateLimit("push-sync", verified.did, 12, 5 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json({ error: "Synchronisation trop fréquente." }, {
        status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) },
      });
    }

    const agent = await createVerifiedSessionAgent(body.session, verified);
    const response = await agent.api.app.bsky.notification.listNotifications({ limit: 50 });
    const notifications = response.data.notifications || [];
    const newest = notifications[0]?.indexedAt;

    if (!newest) return NextResponse.json({ success: true, sent: 0, initialized: false });

    const cursor = await getPushNotificationCursor(verified.did);
    if (!cursor) {
      await setPushNotificationCursor(verified.did, newest);
      return NextResponse.json({ success: true, sent: 0, initialized: true });
    }

    const fresh = notifications
      .filter((item) => item.indexedAt && new Date(item.indexedAt).getTime() > new Date(cursor).getTime())
      .sort((a, b) => new Date(a.indexedAt).getTime() - new Date(b.indexedAt).getTime());

    let sent = 0;
    for (const item of fresh) {
      const type = item.reason;
      if (typeof type !== "string" || !Object.prototype.hasOwnProperty.call(COPY, type)) continue;
      const pushType = type as keyof typeof COPY;
      const copy = COPY[pushType];
      if (!(await isPushPreferenceEnabled(verified.did, type))) continue;

      const actor = item.author?.displayName || item.author?.handle || "Une personne";
      const targetUrl = type === "follow" && item.author?.handle
        ? `/profile/${encodeURIComponent(item.author.handle)}`
        : "/notifications";
      const queueId = await claimPushNotification({
        dedupeKey: `${verified.did}:${item.uri}:${type}:${item.indexedAt}`,
        recipientDid: verified.did,
        actorDid: item.author?.did,
        type,
        subjectUri: item.uri,
        targetUrl,
      });
      if (!queueId) continue;

      const push: KeloPushData = {
        type: pushType,
        title: "Kelo Social",
        body: copy(actor),
        url: targetUrl,
        id: queueId,
      };
      try {
        const result = await sendPushToDid(verified.did, push);
        await finishPushNotification(queueId, result.sent > 0 && result.failed === 0, result.failed ? "fcm_delivery_failed" : result.sent === 0 ? "no_registered_device" : undefined);
        if (result.sent > 0) sent += result.sent;
      } catch {
        await finishPushNotification(queueId, false, "push_delivery_error").catch(() => undefined);
      }
    }

    await setPushNotificationCursor(verified.did, newest);
    return NextResponse.json({ success: true, discovered: fresh.length, sent });
  } catch (error) {
    return NextResponse.json(
      { error: "Impossible de synchroniser les notifications." },
      { status: sessionErrorStatus(error) }
    );
  }
}
