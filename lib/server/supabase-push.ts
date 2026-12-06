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
