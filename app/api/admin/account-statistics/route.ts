import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, sessionErrorStatus } from "@/lib/server/verify-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_PDS = "https://pds.kelosocial.eu";
const MAX_PAGES = 10_000;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const session = await requireAdmin(body?.session);
    const configuredPds = process.env.KELO_PDS_URL?.trim() || process.env.NEXT_PUBLIC_KELO_PDS_URL?.trim() || DEFAULT_PDS;
    const pdsUrl = new URL(configuredPds);
    if (pdsUrl.protocol !== "https:" && pdsUrl.hostname !== "localhost") {
      return NextResponse.json({ error: "URL du PDS invalide." }, { status: 500 });
    }

    let cursor: string | undefined;
    const seenCursors = new Set<string>();
    let totalAccounts = 0;
    let pages = 0;

    do {
      if (++pages > MAX_PAGES) {
        throw new Error("La pagination du PDS a dépassé la limite de sécurité.");
      }
      const url = new URL("/xrpc/com.atproto.sync.listRepos", pdsUrl);
      url.searchParams.set("limit", "1000");
      if (cursor) url.searchParams.set("cursor", cursor);

      const response = await fetch(url, {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(20_000),
      });
      if (!response.ok) {
        throw new Error(`Le PDS a répondu avec le statut ${response.status}.`);
      }
      const data = await response.json() as {
        repos?: Array<{ did?: string }>;
        cursor?: string;
      };
      for (const repo of data.repos || []) {
        if (typeof repo.did === "string" && /^did:(plc|web):[^\s]+$/.test(repo.did)) {
          totalAccounts += 1;
        }
      }
      cursor = typeof data.cursor === "string" && data.cursor ? data.cursor : undefined;
      if (cursor) {
        if (seenCursors.has(cursor)) throw new Error("Le PDS a renvoyé un curseur de pagination répétitif.");
        seenCursors.add(cursor);
      }
    } while (cursor);

    return NextResponse.json({
      success: true,
      totalAccounts,
      source: "pds-repositories",
      pds: pdsUrl.origin,
      checkedAt: new Date().toISOString(),
      requestedBy: session.did,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const status = sessionErrorStatus(error);
    const message = status === 401 || status === 403
      ? (error instanceof Error ? error.message : "Accès administrateur refusé.")
      : (error instanceof Error ? error.message : "Impossible de compter les comptes du PDS.");
    return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
  }
}
