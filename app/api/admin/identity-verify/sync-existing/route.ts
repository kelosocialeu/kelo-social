import { NextResponse } from "next/server";
import { requireAdmin, createVerifiedSessionAgent } from "@/lib/server/verify-session";
import { callKeloId } from "@/lib/server/kelo-id-verification";

const COLLECTION = "eu.kelosocial.identityverification";
// Les vérifications d'identité sont lues dans le dépôt du compte admin Kelo Social.


export async function POST(request: Request) {
  try {
    const { session } = await request.json();
    const identity = await requireAdmin(session);
    const agent = await createVerifiedSessionAgent(session, identity);
    const repoDid = identity.did;
    const synced: Array<{ did: string; handle: string }> = [];
    const failed: Array<{ did: string; handle: string; error: string }> = [];
    let scanned = 0;
    let cursor: string | undefined;

    do {
      const page = await agent.api.com.atproto.repo.listRecords({
        repo: repoDid,
        collection: COLLECTION,
        limit: 100,
        cursor,
      });

      for (const item of page.data.records) {
        const record = item.value as Record<string, unknown>;
        // Only migrate records explicitly issued manually by Kelo Social.
        if (record.source !== "kelo-verify" || record.assignmentMode !== "manual") continue;
        if (typeof record.subjectDid !== "string" || typeof record.subjectHandle !== "string") continue;

        scanned += 1;
        const result = await callKeloId("/api/integrations/kelo-social/team-verification", {
          method: "POST",
          body: JSON.stringify({
            did: record.subjectDid,
            handle: record.subjectHandle,
            action: "approve",
            verificationType:
              typeof record.verificationType === "string" ? record.verificationType : "human",
          }),
        });

        if (result.ok) {
          synced.push({ did: record.subjectDid, handle: record.subjectHandle });
        } else {
          const data = await result.json().catch(() => ({}));
          failed.push({
            did: record.subjectDid,
            handle: record.subjectHandle,
            error: data.error || "Synchronisation refusée.",
          });
        }
      }

      cursor = page.data.cursor;
    } while (cursor);

    return NextResponse.json({
      success: failed.length === 0,
      scanned,
      synced,
      failed,
    });
  } catch (error) {
    console.error("[identity verification backfill]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Synchronisation historique impossible." },
      { status: 500 },
    );
  }
}
