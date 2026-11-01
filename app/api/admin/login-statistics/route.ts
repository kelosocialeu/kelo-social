import { NextRequest, NextResponse } from "next/server";
import { AtpAgent } from "@atproto/api";
import { requireAdmin, sessionErrorStatus } from "@/lib/server/verify-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COLLECTION = "eu.kelosocial.loginactivity";
const RETENTION_DAYS = 180;
const MAX_PAGES = 500;
const PAGE_SIZE = 100;

const REPO_IDENTIFIER =
  process.env.KELO_ADMIN_ATPROTO_IDENTIFIER?.trim() ||
  process.env.CERTIFICATION_REPO_IDENTIFIER?.trim() ||
  "kelosocial.eu";
const REPO_PDS_URL =
  process.env.KELO_ADMIN_PDS_URL?.trim() ||
  process.env.CERTIFICATION_REPO_PDS_URL?.trim() ||
  process.env.KELO_PDS_URL?.trim() ||
  "https://pds.kelosocial.eu";
const REPO_APP_PASSWORD =
  process.env.KELO_ADMIN_ATPROTO_PASSWORD?.trim() ||
  process.env.CERTIFICATION_REPO_APP_PASSWORD?.trim() ||
  "";

type LoginRecord = {
  subjectDid?: unknown;
  subjectHandle?: unknown;
  method?: unknown;
  connectedAt?: unknown;
};

async function getCentralRepo() {
  if (!REPO_APP_PASSWORD) throw new Error("Configuration du dépôt de statistiques manquante.");
  const agent = new AtpAgent({ service: REPO_PDS_URL });
  await agent.login({ identifier: REPO_IDENTIFIER, password: REPO_APP_PASSWORD });
  if (!agent.session?.did) throw new Error("Dépôt central indisponible.");
  return { agent, repoDid: agent.session.did };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    await requireAdmin(body?.session);
    const { agent, repoDid } = await getCentralRepo();
    const cutoff = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
    const users = new Map<string, { did: string; handle: string; lastConnectedAt: string; methods: Set<string> }>();
    const seenCursors = new Set<string>();
    let cursor: string | undefined;
    let pages = 0;
    let truncated = false;

    do {
      if (++pages > MAX_PAGES) { truncated = true; break; }
      const page = await agent.api.com.atproto.repo.listRecords({
        repo: repoDid,
        collection: COLLECTION,
        limit: PAGE_SIZE,
        ...(cursor ? { cursor } : {}),
      });
      for (const item of page.data.records || []) {
        const value = item.value as LoginRecord;
        const did = typeof value?.subjectDid === "string" ? value.subjectDid.trim().toLowerCase() : "";
        const handle = typeof value?.subjectHandle === "string" ? value.subjectHandle.trim().replace(/^@/, "") : "";
        const method = value?.method;
        const connectedAt = typeof value?.connectedAt === "string" ? value.connectedAt : "";
        const timestamp = Date.parse(connectedAt);
        if (!/^did:(plc|web):[^\s]+$/.test(did) || !handle || !Number.isFinite(timestamp)) continue;

        if (timestamp < cutoff) {
          // Purge effective des événements expirés pendant le parcours.
          try {
            const rkey = item.uri.split("/").pop();
            if (rkey) await agent.api.com.atproto.repo.deleteRecord({ repo: repoDid, collection: COLLECTION, rkey });
          } catch (purgeError) {
            console.warn("[login-statistics] Purge d'un événement expiré impossible :", purgeError);
          }
          continue;
        }
        if (method !== "password" && method !== "qr-kelo-id") continue;
        const current = users.get(did) || { did, handle, lastConnectedAt: connectedAt, methods: new Set<string>() };
        current.methods.add(method);
        if (timestamp >= Date.parse(current.lastConnectedAt)) {
          current.handle = handle;
          current.lastConnectedAt = connectedAt;
        }
        users.set(did, current);
      }
      cursor = typeof page.data.cursor === "string" && page.data.cursor ? page.data.cursor : undefined;
      if (cursor) {
        if (seenCursors.has(cursor)) throw new Error("Pagination interrompue : curseur répétitif.");
        seenCursors.add(cursor);
      }
    } while (cursor);

    const list = [...users.values()]
      .map((user) => ({ did: user.did, handle: user.handle, lastConnectedAt: user.lastConnectedAt, methods: [...user.methods].sort() }))
      .sort((a, b) => Date.parse(b.lastConnectedAt) - Date.parse(a.lastConnectedAt));

    return NextResponse.json({
      success: true,
      totalUsers: list.length,
      passwordUsers: list.filter((user) => user.methods.includes("password")).length,
      qrUsers: list.filter((user) => user.methods.includes("qr-kelo-id")).length,
      users: list,
      retentionDays: RETENTION_DAYS,
      truncated,
      checkedAt: new Date().toISOString(),
    }, { headers: { "Cache-Control": "no-store, private", Pragma: "no-cache" } });
  } catch (error) {
    const status = sessionErrorStatus(error);
    const message = status === 401 || status === 403
      ? (error instanceof Error ? error.message : "Accès administrateur refusé.")
      : (error instanceof Error ? error.message : "Impossible de charger les statistiques d’utilisation.");
    return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store, private", Pragma: "no-cache" } });
  }
}
