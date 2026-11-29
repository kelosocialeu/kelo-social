import "server-only";

import { createHash } from "node:crypto";
import { AtpAgent } from "@atproto/api";

export const TIKTOK_VIDEO_COLLECTION = "eu.kelosocial.reels.tiktokvideo";
export const TIKTOK_CREATOR_COLLECTION = "eu.kelosocial.reels.tiktokcreator";
export const TIKTOK_BLOCK_COLLECTION = "eu.kelosocial.reels.tiktokblock";
export const TIKTOK_LIKE_COLLECTION = "eu.kelosocial.reels.tiktoklike";

export type TikTokVideoRecord = {
  id: string;
  url: string;
  videoId: string;
  authorName: string;
  authorUrl: string;
  title: string;
  thumbnailUrl: string | null;
  source: "curated" | "community";
  status: "active" | "removed";
  createdAt: string;
  addedBy?: string;
};

export type TikTokCreatorRecord = {
  handle: string;
  profileUrl: string;
  displayName: string;
  avatarUrl?: string | null;
  bio?: string | null;
  isVerified?: boolean | null;
  profileDataStatus?: "authorization_required" | "authorized" | "unavailable";
  openId?: string;
  authorizedAt?: string;
  authorizationScopes?: string[];
  status: "selected" | "approved" | "blocked";
  createdAt: string;
  updatedAt?: string;
};

function isTikTokCreatorActive(creator: Pick<TikTokCreatorRecord, "status">) {
  return creator.status === "selected" || creator.status === "approved";
}

let adminAgent: AtpAgent | null = null;
let adminAgentPromise: Promise<AtpAgent> | null = null;

function adminRepoDid() {
  const value = process.env.KELO_ADMIN_ATPROTO_IDENTIFIER?.trim() || "kelosocial.eu";
  if (value.startsWith("did:")) return value;
  return value;
}

async function getAdminAgent() {
  // Keep one authenticated agent per process. Calling getSession() before every
  // repository operation causes needless PDS requests; concurrent list calls
  // can otherwise trigger repeated logins and HTTP 429 RateLimitExceeded.
  if (adminAgent) return adminAgent;
  if (!adminAgentPromise) {
    adminAgentPromise = (async () => {
      const service = process.env.KELO_ADMIN_PDS_URL?.trim() || "https://pds.kelosocial.eu";
      const identifier = process.env.KELO_ADMIN_ATPROTO_IDENTIFIER?.trim() || "kelosocial.eu";
      const password = process.env.KELO_ADMIN_ATPROTO_PASSWORD?.trim();
      if (!password) throw new Error("KELO_ADMIN_ATPROTO_PASSWORD est absent de la configuration serveur.");
      const agent = new AtpAgent({ service });
      await agent.login({ identifier, password });
      adminAgent = agent;
      return agent;
    })();
  }
  try {
    return await adminAgentPromise;
  } finally {
    adminAgentPromise = null;
  }
}

export async function normalizeTikTokVideoUrl(input: unknown): Promise<string> {
  if (typeof input !== "string" || input.length > 500) throw new Error("Lien TikTok invalide.");
  let url: URL;
  try { url = new URL(input.trim()); } catch { throw new Error("Collez un lien TikTok valide."); }
  const allowed = new Set(["www.tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com", "tiktok.com"]);
  if (url.protocol !== "https:" || url.username || url.password || url.port || !allowed.has(url.hostname.toLowerCase())) throw new Error("Seuls les liens HTTPS officiels de TikTok sont acceptés.");
  if (["vm.tiktok.com", "vt.tiktok.com"].includes(url.hostname.toLowerCase()) || url.pathname.startsWith("/t/")) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const response = await fetch(url, { method: "GET", redirect: "manual", headers: { Accept: "text/html" }, cache: "no-store", signal: AbortSignal.timeout(6000) });
      const location = response.headers.get("location");
      if (!location) break;
      const next = new URL(location, url);
      if (next.protocol !== "https:" || next.username || next.password || next.port || !allowed.has(next.hostname.toLowerCase())) throw new Error("Le lien court ne redirige pas vers TikTok.");
      url = next;
    }
  }
  const match = url.pathname.match(/^\/@[A-Za-z0-9._-]+\/video\/(\d+)/);
  if (!match || !["www.tiktok.com", "m.tiktok.com", "tiktok.com"].includes(url.hostname.toLowerCase())) throw new Error("Ce lien ne correspond pas à une vidéo TikTok publique.");
  const handle = url.pathname.split("/")[1].slice(1);
  return `https://www.tiktok.com/@${handle}/video/${match[1]}`;
}

export async function fetchTikTokOEmbed(input: unknown) {
  const url = await normalizeTikTokVideoUrl(input);
  const endpoint = new URL("https://www.tiktok.com/oembed");
  endpoint.searchParams.set("url", url);
  const response = await fetch(endpoint, { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(response.status === 404 ? "Cette vidéo TikTok est introuvable, privée ou supprimée." : "TikTok ne répond pas pour le moment.");
  const data = await response.json() as Record<string, unknown>;
  const videoId = typeof data.embed_product_id === "string" ? data.embed_product_id : url.match(/\/video\/(\d+)/)?.[1];
  if (!videoId || !/^\d{8,25}$/.test(videoId) || data.type !== "video") throw new Error("TikTok n’a pas retourné une vidéo intégrable.");
  const authorUrl = typeof data.author_url === "string" && data.author_url.startsWith("https://www.tiktok.com/@") ? data.author_url : "";
  if (!authorUrl) throw new Error("TikTok n’a pas confirmé le compte créateur de cette vidéo.");
  const authorName = typeof data.author_name === "string" ? data.author_name.slice(0, 120) : "Créateur TikTok";
  const title = typeof data.title === "string" ? data.title.slice(0, 300) : "";
  const thumbnailUrl = typeof data.thumbnail_url === "string" && data.thumbnail_url.startsWith("https://") ? data.thumbnail_url : null;
  return { url, videoId, authorName, authorUrl, title, thumbnailUrl };
}

function rkey(value: string) {
  return Buffer.from(value.toLowerCase()).toString("base64url").slice(0, 180);
}

/** Read public TikTok curation records without opening an admin PDS session. */
async function listPublicCollection<T>(collection: string): Promise<Array<{ uri: string; value: T }>> {
  const service = process.env.KELO_ADMIN_PDS_URL?.trim() || "https://pds.kelosocial.eu";
  const records: Array<{ uri: string; value: T }> = [];
  let cursor: string | undefined;

  do {
    const url = new URL("/xrpc/com.atproto.repo.listRecords", service);
    url.searchParams.set("repo", adminRepoDid());
    url.searchParams.set("collection", collection);
    url.searchParams.set("limit", "100");
    if (cursor) url.searchParams.set("cursor", cursor);

    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) {
      throw new Error(`Lecture publique PDS impossible pour ${collection} (${response.status}).`);
    }

    const page = await response.json() as {
      records?: Array<{ uri: string; value: T }>;
      cursor?: string;
    };
    records.push(...(page.records || []));
    cursor = page.cursor;
  } while (cursor && records.length < 1000);

  return records;
}

async function listCollection<T>(collection: string): Promise<Array<{ uri: string; value: T }>> {
  const agent = await getAdminAgent();
  const repo = await agent.api.com.atproto.repo.describeRepo({ repo: adminRepoDid() });
  let cursor: string | undefined;
  const records: Array<{ uri: string; value: T }> = [];
  do {
    const page = await agent.api.com.atproto.repo.listRecords({ repo: repo.data.did, collection, limit: 100, cursor });
    records.push(...page.data.records.map((item: any) => ({ uri: item.uri, value: item.value as T })));
    cursor = page.data.cursor;
  } while (cursor && records.length < 1000);
  return records;
}

async function putRecord(collection: string, key: string, value: Record<string, unknown>) {
  const agent = await getAdminAgent();
  const repo = await agent.api.com.atproto.repo.describeRepo({ repo: adminRepoDid() });
  await agent.api.com.atproto.repo.putRecord({ repo: repo.data.did, collection, rkey: key, record: { $type: collection, ...value }, validate: false });
}

async function deleteRecord(collection: string, key: string) {
  const agent = await getAdminAgent();
  const repo = await agent.api.com.atproto.repo.describeRepo({ repo: adminRepoDid() });
  await agent.api.com.atproto.repo.deleteRecord({ repo: repo.data.did, collection, rkey: key });
}

export async function listTikTokVideos() {
  const [videos, creators, blocks] = await Promise.all([
    listCollection<TikTokVideoRecord>(TIKTOK_VIDEO_COLLECTION),
    listCollection<TikTokCreatorRecord>(TIKTOK_CREATOR_COLLECTION),
    listCollection<{ handle: string }>(TIKTOK_BLOCK_COLLECTION),
  ]);
  const blocked = new Set(blocks.map((item) => String(item.value.handle || "").toLowerCase()));
  const selected = new Set(creators.filter((item) => isTikTokCreatorActive(item.value)).map((item) => String(item.value.handle || "").toLowerCase()));
  return videos.map((item) => item.value).filter((video) => {
    const handle = (video.authorUrl.match(/@([^/?]+)/)?.[1] || "").toLowerCase();
    if (video.status !== "active" || blocked.has(handle)) return false;
    return video.source === "curated" && selected.has(handle);
  }).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export async function getTikTokCreatorProfile(input: unknown) {
  if (typeof input !== "string" || !/^[A-Za-z0-9._-]{2,50}$/.test(input.replace(/^@/, ""))) return null;
  const handle = input.replace(/^@/, "").toLowerCase();

  // Le profil ne doit pas dépendre du chargement des vidéos. On lit les
  // données publiques du PDS, comme pour la recherche publique, sans session admin.
  const [creators, blocks] = await Promise.all([
    listPublicCollection<TikTokCreatorRecord>(TIKTOK_CREATOR_COLLECTION),
    listPublicCollection<{ handle: string }>(TIKTOK_BLOCK_COLLECTION),
  ]);
  const creator = creators.find((item) => item.value.handle.toLowerCase() === handle)?.value;
  const blocked = blocks.some((item) => item.value.handle.toLowerCase() === handle);
  if (!creator || !isTikTokCreatorActive(creator) || blocked) return null;

  // Les vidéos sont secondaires : une indisponibilité de cette collection
  // ne doit jamais empêcher l'ouverture de la fiche du créateur.
  const videos = await listPublicCollection<TikTokVideoRecord>(TIKTOK_VIDEO_COLLECTION).catch((error) => {
    console.warn("[tiktok] vidéos du profil temporairement indisponibles", error);
    return [];
  });
  const selectedVideos = videos
    .map((item) => item.value)
    .filter((video) => video.status === "active" && video.source === "curated" &&
      (video.authorUrl.match(/@([^/?]+)/)?.[1] || "").toLowerCase() === handle)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  return {
    creator: {
      handle: creator.handle,
      displayName: creator.displayName || creator.handle,
      profileUrl: creator.profileUrl,
      avatarUrl: creator.avatarUrl || null,
      bio: creator.bio || null,
      isVerified: typeof creator.isVerified === "boolean" ? creator.isVerified : null,
      profileDataStatus: creator.profileDataStatus || "authorization_required",
      platform: "TikTok" as const,
    },
    videos: selectedVideos,
  };
}

/** Search TikTok identities explicitly connected through Login Kit. They are not AT Protocol accounts. */
/** Search TikTok creators selected for Kelo Social, whether or not they have completed Login Kit. */
export async function searchAuthorizedTikTokCreators(query: string) {
  const normalized = query.trim().replace(/^@/, "").toLowerCase();
  if (normalized.length < 2) return [];
  const [records, blocks] = await Promise.all([
    listPublicCollection<TikTokCreatorRecord>(TIKTOK_CREATOR_COLLECTION),
    listPublicCollection<{ handle: string }>(TIKTOK_BLOCK_COLLECTION),
  ]);
  const blocked = new Set(blocks.map((item) => String(item.value.handle || "").toLowerCase()));
  return records
    .map((item) => item.value)
    .filter((creator) => isTikTokCreatorActive(creator) &&
      !blocked.has(creator.handle.toLowerCase()) &&
      (creator.handle.toLowerCase().includes(normalized) ||
       (creator.displayName || "").toLowerCase().includes(normalized)))
    .sort((a, b) => {
      const aHandle = a.handle.toLowerCase();
      const bHandle = b.handle.toLowerCase();
      const score = (handle: string) => handle === normalized ? 0 : handle.startsWith(normalized) ? 1 : 2;
      return score(aHandle) - score(bHandle);
    })
    .slice(0, 30)
    .map((creator) => ({
      did: `tiktok:${creator.handle.toLowerCase()}`,
      handle: creator.handle,
      displayName: creator.displayName || creator.handle,
      avatar: creator.avatarUrl || null,
      platform: "tiktok" as const,
      profileUrl: creator.profileUrl,
      profileDataStatus: creator.profileDataStatus || "authorization_required",
    }));
}

export async function getSelectedTikTokCreatorForCertification(input: string) {
  const handle = input.trim().replace(/^@/, "").toLowerCase();
  if (!handle) return null;
  const [creators, blocks] = await Promise.all([
    listPublicCollection<TikTokCreatorRecord>(TIKTOK_CREATOR_COLLECTION),
    listPublicCollection<{ handle: string }>(TIKTOK_BLOCK_COLLECTION),
  ]);
  if (blocks.some((item) => String(item.value.handle || "").toLowerCase() === handle)) return null;
  return creators.find((item) =>
    isTikTokCreatorActive(item.value) && item.value.handle.toLowerCase() === handle
  )?.value || null;
}

export async function isAuthorizedTikTokCreatorHandle(input: string) {
  const handle = input.trim().replace(/^@/, "").toLowerCase();
  if (!handle) return false;
  const records = await listPublicCollection<TikTokCreatorRecord>(TIKTOK_CREATOR_COLLECTION);
  // A curated TikTok identity is external to AT Protocol even before Login Kit authorization.
  return records.some((item) => item.value.handle.toLowerCase() === handle);
}

export async function listTikTokAdminData() {
  const [videos, creators, blocks] = await Promise.all([
    listCollection<TikTokVideoRecord>(TIKTOK_VIDEO_COLLECTION),
    listCollection<TikTokCreatorRecord>(TIKTOK_CREATOR_COLLECTION),
    listCollection<{ handle: string; createdAt: string }>(TIKTOK_BLOCK_COLLECTION),
  ]);
  return { videos: videos.map((x) => ({ ...x.value, rkey: x.uri.split("/").pop() })), creators: creators.map((x) => ({ ...x.value, rkey: x.uri.split("/").pop() })), blocks: blocks.map((x) => ({ ...x.value, rkey: x.uri.split("/").pop() })) };
}

export async function addTikTokVideo(input: unknown, source: "curated" | "community", addedBy?: string) {
  if (source !== "curated") throw new Error("Les vidéos TikTok doivent être sélectionnées par Kelo Modération.");
  const metadata = await fetchTikTokOEmbed(input);
  const handle = metadata.authorUrl.match(/@([^/?]+)/)?.[1]?.toLowerCase() || "";
  const blocked = (await listCollection<{ handle: string }>(TIKTOK_BLOCK_COLLECTION)).some((x) => String(x.value.handle).toLowerCase() === handle);
  if (blocked) throw new Error("Ce créateur est bloqué et ses vidéos ne peuvent pas apparaître dans les Réels.");
  if (source === "curated") {
    const selected = (await listCollection<TikTokCreatorRecord>(TIKTOK_CREATOR_COLLECTION)).some((x) => String(x.value.handle).toLowerCase() === handle);
    if (!selected) throw new Error("Ajoute d’abord ce créateur à la sélection Kelo avant d’ajouter sa vidéo.");
  }
  const record: TikTokVideoRecord = { ...metadata, id: metadata.videoId, source, status: "active", createdAt: new Date().toISOString(), ...(addedBy ? { addedBy } : {}) };
  await putRecord(TIKTOK_VIDEO_COLLECTION, metadata.videoId, record as unknown as Record<string, unknown>);

  // Le nom d’affichage vient des métadonnées officielles de la vidéo TikTok.
  // oEmbed ne fournit pas de photo de profil ni de bio fiables : on ne les invente pas.
  const creators = await listCollection<TikTokCreatorRecord>(TIKTOK_CREATOR_COLLECTION);
  const creator = creators.find((item) => item.value.handle.toLowerCase() === handle);
  if (creator) {
    await putRecord(TIKTOK_CREATOR_COLLECTION, rkey(handle), {
      ...creator.value,
      displayName: metadata.authorName || creator.value.displayName || handle,
      profileUrl: metadata.authorUrl,
      avatarUrl: creator.value.avatarUrl || null,
      bio: creator.value.bio || null,
      updatedAt: new Date().toISOString(),
    } as unknown as Record<string, unknown>);
  }
  return record;
}

function normalizeTikTokCreatorHandle(input: unknown) {
  if (typeof input !== "string" || input.length > 300) throw new Error("Compte TikTok invalide.");
  const raw = input.trim();
  let handle = raw.replace(/^@/, "");
  if (/^https:\/\//i.test(raw)) {
    const profile = new URL(raw);
    if (!["www.tiktok.com", "m.tiktok.com", "tiktok.com"].includes(profile.hostname.toLowerCase()) || profile.protocol !== "https:" || profile.username || profile.password || profile.port) throw new Error("Utilise un profil TikTok officiel.");
    handle = profile.pathname.split("/").filter(Boolean)[0]?.replace(/^@/, "") || "";
  }
  if (!handle || !/^[A-Za-z0-9._-]{2,50}$/.test(handle)) throw new Error("Indique un @compte TikTok valide.");
  return handle;
}


/** Persist a creator who has explicitly authorized Kelo Social through TikTok Login Kit. */
export async function saveAuthorizedTikTokCreator(input: {
  username?: string;
  profileUrl?: string | null;
  displayName?: string;
  avatarUrl?: string | null;
  bio?: string;
  isVerified?: boolean | null;
  openId: string;
  scopes: string[];
}) {
  const profileUrl = typeof input.profileUrl === "string" ? input.profileUrl : "";
  const existingRecords = await listCollection<TikTokCreatorRecord>(TIKTOK_CREATOR_COLLECTION);
  const existingByOpenId = existingRecords.find((item) => item.value.openId === input.openId)?.value;
  const handleInput = input.username?.trim() || profileUrl.match(/tiktok\.com\/@([^/?]+)/i)?.[1] || existingByOpenId?.handle || `tiktok-${createHash("sha256").update(input.openId).digest("hex").slice(0, 20)}`;
  const handle = normalizeTikTokCreatorHandle(handleInput);
  const existing = existingByOpenId || existingRecords.find((item) => item.value.handle.toLowerCase() === handle.toLowerCase())?.value;
  const record: TikTokCreatorRecord = {
    handle: handle.toLowerCase(),
    profileUrl: profileUrl.startsWith("https://www.tiktok.com/@") ? profileUrl : "https://www.tiktok.com/",
    displayName: String(input.displayName || handle).slice(0, 120),
    avatarUrl: typeof input.avatarUrl === "string" && input.avatarUrl.startsWith("https://") ? input.avatarUrl : null,
    bio: String(input.bio || "").slice(0, 300),
    isVerified: typeof input.isVerified === "boolean" ? input.isVerified : null,
    profileDataStatus: "authorized",
    openId: String(input.openId).slice(0, 160),
    authorizedAt: new Date().toISOString(),
    authorizationScopes: input.scopes.filter((scope) => typeof scope === "string").slice(0, 20),
    status: "selected",
    createdAt: existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await putRecord(TIKTOK_CREATOR_COLLECTION, rkey(record.handle), record as unknown as Record<string, unknown>);
  return record;
}

export async function upsertTikTokCreator(input: unknown, status: "selected" | "approved") {
  const handle = normalizeTikTokCreatorHandle(input);
  const existing = (await listCollection<TikTokCreatorRecord>(TIKTOK_CREATOR_COLLECTION))
    .find((item) => item.value.handle.toLowerCase() === handle.toLowerCase())?.value;
  // La sélection par la modération ne doit jamais écraser les données Login Kit
  // déjà autorisées (openId, scopes, avatar, bio et statut du profil).
  const record: TikTokCreatorRecord = {
    ...(existing || {}),
    handle: handle.toLowerCase(),
    profileUrl: existing?.profileUrl || `https://www.tiktok.com/@${handle}`,
    displayName: existing?.displayName || handle,
    avatarUrl: existing?.avatarUrl || null,
    bio: existing?.bio || null,
    isVerified: existing?.isVerified ?? null,
    profileDataStatus: existing?.profileDataStatus || "authorization_required",
    status,
    createdAt: existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await putRecord(TIKTOK_CREATOR_COLLECTION, rkey(handle), record as unknown as Record<string, unknown>);
  return record;
}

export async function upsertTikTokCreators(inputs: unknown[], status: "selected" | "approved") {
  if (!Array.isArray(inputs) || inputs.length === 0 || inputs.length > 50) {
    throw new Error("Ajoute entre 1 et 50 comptes à la fois.");
  }
  const normalized: string[] = [];
  const invalid: Array<{ input: string; error: string }> = [];
  for (const input of inputs) {
    try {
      const handle = normalizeTikTokCreatorHandle(input);
      if (!normalized.includes(handle.toLowerCase())) normalized.push(handle.toLowerCase());
    } catch (error) {
      invalid.push({ input: String(input).slice(0, 300), error: error instanceof Error ? error.message : "Compte invalide." });
    }
  }
  const agent = await getAdminAgent();
  const repo = await agent.api.com.atproto.repo.describeRepo({ repo: adminRepoDid() });
  const existingRecords = await listCollection<TikTokCreatorRecord>(TIKTOK_CREATOR_COLLECTION);
  const existingByHandle = new Map(existingRecords.map((item) => [item.value.handle.toLowerCase(), item.value]));
  const added: TikTokCreatorRecord[] = [];
  const failed: Array<{ handle: string; error: string }> = [...invalid.map((item) => ({ handle: item.input, error: item.error }))];
  for (const handle of normalized) {
    const existing = existingByHandle.get(handle);
    const record: TikTokCreatorRecord = {
      ...(existing || {}),
      handle,
      profileUrl: existing?.profileUrl || `https://www.tiktok.com/@${handle}`,
      displayName: existing?.displayName || handle,
      avatarUrl: existing?.avatarUrl || null,
      bio: existing?.bio || null,
      isVerified: existing?.isVerified ?? null,
      profileDataStatus: existing?.profileDataStatus || "authorization_required",
      status,
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    try {
      await agent.api.com.atproto.repo.putRecord({
        repo: repo.data.did,
        collection: TIKTOK_CREATOR_COLLECTION,
        rkey: rkey(handle),
        record: { $type: TIKTOK_CREATOR_COLLECTION, ...record },
        validate: false,
      });
      added.push(record);
    } catch (error) {
      failed.push({ handle, error: error instanceof Error ? error.message : "Écriture impossible." });
    }
  }
  return { added, failed, total: normalized.length, duplicatesRemoved: inputs.length - normalized.length - invalid.length };
}

export async function setTikTokCreatorBlock(input: unknown, blocked: boolean) {
  if (typeof input !== "string" || !/^[A-Za-z0-9._-]{2,50}$/.test(input.replace(/^@/, ""))) throw new Error("Compte TikTok invalide.");
  const handle = input.replace(/^@/, "").toLowerCase();
  if (blocked) await putRecord(TIKTOK_BLOCK_COLLECTION, rkey(handle), { handle, createdAt: new Date().toISOString() });
  else await deleteRecord(TIKTOK_BLOCK_COLLECTION, rkey(handle));
  if (blocked) {
    const videos = await listCollection<TikTokVideoRecord>(TIKTOK_VIDEO_COLLECTION);
    for (const item of videos) {
      if ((item.value.authorUrl.match(/@([^/?]+)/)?.[1] || "").toLowerCase() === handle) {
        const updated = { ...item.value, status: "removed" };
        await putRecord(TIKTOK_VIDEO_COLLECTION, item.value.videoId, updated as unknown as Record<string, unknown>);
      }
    }
  }
  return { handle, blocked };
}

export async function removeTikTokVideo(id: string) {
  if (!/^\d{8,25}$/.test(id)) throw new Error("Identifiant vidéo invalide.");
  await deleteRecord(TIKTOK_VIDEO_COLLECTION, id);
}

export async function removeTikTokCreator(input: unknown) {
  if (typeof input !== "string" || !/^[A-Za-z0-9._-]{2,50}$/.test(input.replace(/^@/, ""))) throw new Error("Compte TikTok invalide.");
  const handle = input.replace(/^@/, "").toLowerCase();
  const agent = await getAdminAgent();
  const repo = await agent.api.com.atproto.repo.describeRepo({ repo: adminRepoDid() });
  await agent.api.com.atproto.repo.deleteRecord({ repo: repo.data.did, collection: TIKTOK_CREATOR_COLLECTION, rkey: rkey(handle) });
  return { handle };
}

export async function getTikTokVideoLikeState(videoId: string, did: string) {
  if (!/^\d{8,25}$/.test(videoId) || !/^did:(?:plc|web):[^\s]+$/.test(did)) throw new Error("Vidéo ou identité invalide.");
  const [videos, likes] = await Promise.all([
    listTikTokVideos(),
    listCollection<{ videoId: string; did: string; createdAt: string }>(TIKTOK_LIKE_COLLECTION),
  ]);
  if (!videos.some((video) => video.videoId === videoId)) return { liked: false, likeCount: 0 };
  const matching = likes.filter((item) => item.value.videoId === videoId);
  return { liked: matching.some((item) => item.value.did === did), likeCount: matching.length };
}

export async function setTikTokVideoLike(videoId: string, did: string, liked: boolean) {
  if (!/^\d{8,25}$/.test(videoId) || !/^did:(?:plc|web):[^\s]+$/.test(did)) throw new Error("Vidéo ou identité invalide.");
  const videos = await listTikTokVideos();
  if (!videos.some((video) => video.videoId === videoId)) throw new Error("Cette vidéo n’est plus disponible dans les Réels.");
  const key = createHash("sha256").update(`${videoId}: ${did}`).digest("hex").slice(0, 32);
  const likes = await listCollection<{ videoId: string; did: string; createdAt: string }>(TIKTOK_LIKE_COLLECTION);
  const exists = likes.some((item) => item.value.videoId === videoId && item.value.did === did);
  if (liked && !exists) {
    await putRecord(TIKTOK_LIKE_COLLECTION, key, { videoId, did, createdAt: new Date().toISOString() });
  } else if (!liked && exists) {
    await deleteRecord(TIKTOK_LIKE_COLLECTION, key);
  }
  const next = await listCollection<{ videoId: string; did: string; createdAt: string }>(TIKTOK_LIKE_COLLECTION);
  return { liked, likeCount: next.filter((item) => item.value.videoId === videoId).length };
}

export async function checkTikTokVideoAvailability(videoId: string) {
  if (!/^\d{8,25}$/.test(videoId)) throw new Error("Identifiant vidéo invalide.");
  const videos = await listCollection<TikTokVideoRecord>(TIKTOK_VIDEO_COLLECTION);
  const existing = videos.find((item) => item.value.videoId === videoId);
  if (!existing || existing.value.status !== "active") return { removed: false, found: false };
  try {
    await fetchTikTokOEmbed(existing.value.url);
    return { removed: false, found: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (!/introuvable, privée ou supprimée|n’a pas retourné une vidéo intégrable/i.test(message)) {
      return { removed: false, found: true, retry: true };
    }
    await putRecord(TIKTOK_VIDEO_COLLECTION, videoId, { ...existing.value, status: "removed", removedAt: new Date().toISOString() } as unknown as Record<string, unknown>);
    return { removed: true, found: true };
  }
}

