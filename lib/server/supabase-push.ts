import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type PushTokenRow = {
  id: string;
  did: string;
  token: string;
  platform: "android";
  created_at: string;
  last_seen_at: string;
};

let client: SupabaseClient | null = null;

export function getPushSupabase(): SupabaseClient {
  if (client) return client;
  const url = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRoleKey) throw new Error("Supabase push non configuré.");
  client = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { "X-Client-Info": "kelo-social-push-server" } },
  });
  return client;
}

export async function upsertPushToken(did: string, token: string, platform: "android") {
  const db = getPushSupabase();
  const { error: upsertError } = await db.from("push_tokens").upsert(
    { did, token, platform, last_seen_at: new Date().toISOString() },
    { onConflict: "token" }
  );
  if (upsertError) throw new Error("Impossible d’enregistrer le token push.");

  const { data, error: listError } = await db
    .from("push_tokens")
    .select("id,created_at")
    .eq("did", did)
    .order("created_at", { ascending: true });
  if (listError) throw new Error("Impossible de vérifier les appareils push.");

  const excess = (data || []).slice(0, Math.max(0, (data || []).length - 5));
  if (excess.length) {
    const { error: deleteError } = await db
      .from("push_tokens")
      .delete()
      .in("id", excess.map((row) => row.id));
    if (deleteError) throw new Error("Impossible de limiter les appareils push.");
  }
}

export async function deletePushTokenForDid(did: string, token: string) {
  const { error } = await getPushSupabase()
    .from("push_tokens")
    .delete()
    .eq("did", did)
    .eq("token", token);
  if (error) throw new Error("Impossible de désinscrire cet appareil.");
}

export async function getPushTokensForDid(did: string) {
  const { data, error } = await getPushSupabase()
    .from("push_tokens")
    .select("id,token")
    .eq("did", did);
  if (error) throw new Error("Impossible de récupérer les appareils push.");
  return (data || []) as Pick<PushTokenRow, "id" | "token">[];
}

export async function deletePushTokenIds(ids: string[]) {
  if (!ids.length) return;
  const { error } = await getPushSupabase().from("push_tokens").delete().in("id", ids);
  if (error) throw new Error("Impossible de supprimer les tokens push invalides.");
}

export async function getPushNotificationCursor(did: string) {
  const { data, error } = await getPushSupabase()
    .from("push_notification_cursors")
    .select("last_indexed_at")
    .eq("did", did)
    .maybeSingle();
  if (error) throw new Error("Impossible de lire le curseur des notifications.");
  return data?.last_indexed_at as string | undefined;
}

export async function setPushNotificationCursor(did: string, indexedAt: string) {
  const { error } = await getPushSupabase()
    .from("push_notification_cursors")
    .upsert({ did, last_indexed_at: indexedAt, updated_at: new Date().toISOString() }, { onConflict: "did" });
  if (error) throw new Error("Impossible de mettre à jour le curseur des notifications.");
}

export async function isPushPreferenceEnabled(did: string, type: string) {
  const columns: Record<string, string> = {
    follow: "follow_enabled", mention: "mention_enabled", reply: "reply_enabled",
    like: "like_enabled", repost: "repost_enabled", quote: "quote_enabled",
    message: "message_enabled", general: "general_enabled",
  };
  const column = columns[type] || "general_enabled";
  const { data, error } = await getPushSupabase()
    .from("notification_preferences")
    .select(column)
    .eq("did", did)
    .maybeSingle();
  if (error) throw new Error("Impossible de lire les préférences de notification.");
  return data ? data[column] !== false : true;
}

export async function claimPushNotification(input: {
  dedupeKey: string; recipientDid: string; actorDid?: string;
  type: string; subjectUri?: string; targetUrl: string;
}) {
  const { data, error } = await getPushSupabase()
    .from("push_notification_queue")
    .insert({
      dedupe_key: input.dedupeKey,
      recipient_did: input.recipientDid,
      actor_did: input.actorDid || null,
      type: input.type,
      subject_uri: input.subjectUri || null,
      target_url: input.targetUrl,
      status: "processing",
      locked_at: new Date().toISOString(),
    })
    .select("id")
    .maybeSingle();
  if (error?.code === "23505") return null;
  if (error || !data) throw new Error("Impossible de réserver la notification.");
  return data.id as string;
}

export async function finishPushNotification(id: string, success: boolean, errorCode?: string) {
  const { error } = await getPushSupabase()
    .from("push_notification_queue")
    .update({
      status: success ? "sent" : "failed",
      attempts: 1,
      sent_at: success ? new Date().toISOString() : null,
      last_error_code: errorCode || null,
      locked_at: null,
    })
    .eq("id", id);
  if (error) throw new Error("Impossible de finaliser la notification.");
}

/** Delete the queue row only when it belongs to the authenticated recipient. */
export async function deletePushNotificationForDid(id: string, did: string) {
  const { data, error } = await getPushSupabase()
    .from("push_notification_queue")
    .delete()
    .eq("id", id)
    .eq("recipient_did", did)
    .select("id")
    .maybeSingle();
  if (error) throw new Error("Impossible de supprimer la notification acquittée.");
  return Boolean(data);
}
