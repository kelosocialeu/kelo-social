import { getAuthenticatedAgent } from "@/services/auth.service";

export interface ReelBookmark {
  uri: string;
  cid: string;
}

const COLLECTION = "app.bsky.bookmark";
let cachedBookmarks: { did: string; promise: Promise<Array<{ uri: string; cid: string; rkey: string; createdAt?: string }>> } | null = null;

/** Enregistre un Réel dans le dépôt AT Protocol du compte connecté. */
export async function createReelBookmark(subject: ReelBookmark): Promise<void> {
  if (!subject.uri?.startsWith("at://") || !subject.cid) {
    throw new Error("Référence du Réel invalide.");
  }
  const { agent, session } = await getAuthenticatedAgent();
  const existing = await listReelBookmarks();
  if (existing.some((item) => item.uri === subject.uri)) return;
  await agent.com.atproto.repo.createRecord({
    repo: session.did,
    collection: COLLECTION,
    record: {
      $type: COLLECTION,
      subject: { $type: "com.atproto.repo.strongRef", uri: subject.uri, cid: subject.cid },
      createdAt: new Date().toISOString(),
    },
  });
  cachedBookmarks = null;
}

/** Supprime le marque-page AT Protocol correspondant à l’URI du Réel. */
export async function deleteReelBookmark(uri: string): Promise<void> {
  const { agent, session } = await getAuthenticatedAgent();
  const response = await agent.com.atproto.repo.listRecords({
    repo: session.did,
    collection: COLLECTION,
    limit: 100,
  });
  const record = response.data.records.find((item: any) => item.value?.subject?.uri === uri);
  if (!record) return;
  const rkey = record.uri.split("/").pop();
  if (!rkey) throw new Error("Clé d’enregistrement introuvable.");
  await agent.com.atproto.repo.deleteRecord({ repo: session.did, collection: COLLECTION, rkey });
  cachedBookmarks = null;
}

/** Récupère les Réels enregistrés dans le dépôt du compte AT Protocol. */
export async function listReelBookmarks(): Promise<Array<{ uri: string; cid: string; rkey: string; createdAt?: string }>> {
  const { agent, session } = await getAuthenticatedAgent();
  if (cachedBookmarks?.did === session.did) return cachedBookmarks.promise;
  const promise = (async () => {
    const response = await agent.com.atproto.repo.listRecords({
      repo: session.did,
      collection: COLLECTION,
      limit: 100,
    });
    return response.data.records.flatMap((record: any) => {
      const subject = record.value?.subject;
      const rkey = record.uri.split("/").pop();
      return subject?.uri?.startsWith("at://") && subject?.cid && rkey
        ? [{ uri: subject.uri, cid: subject.cid, rkey, createdAt: record.value?.createdAt }]
        : [];
    });
  })();
  cachedBookmarks = { did: session.did, promise };
  try { return await promise; } catch (error) { cachedBookmarks = null; throw error; }
}
