import { NextResponse } from "next/server";
import { AtpAgent } from "@atproto/api";
import { followCertifiedProfile } from "@/lib/atproto/admin-follows";
import { requireAdmin, createVerifiedSessionAgent, sessionErrorStatus } from "@/lib/server/verify-session";

const COLLECTION = "eu.kelosocial.certification";
const PDS_URL = "https://pds.kelosocial.eu";
function norm(v: string) { return v.trim(); }

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const identity = await requireAdmin(body?.session);
    const agent = await createVerifiedSessionAgent(body?.session, identity);
    const repoDid = identity.did;

    let cursor: string | undefined;
    let certified = 0;
    let followed = 0;
    let alreadyFollowing = 0;

    do {
      const response = await agent.api.com.atproto.repo.listRecords({
        repo: repoDid,
        collection: COLLECTION,
        limit: 100,
        cursor,
      });

      for (const item of response.data.records) {
        const value = item.value as Record<string, unknown>;
        if (value.status !== "certified" || norm(String(value.issuerDid || "")) !== repoDid) continue;

        const subjectDid = norm(String(value.subjectDid || ""));
        if (!subjectDid || subjectDid === repoDid) continue;

        certified++;
        const action = await followCertifiedProfile(agent, repoDid, subjectDid);
        if (action === "followed") followed++;
        if (action === "already-following") alreadyFollowing++;
      }

      cursor = response.data.cursor;
    } while (cursor);

    return NextResponse.json({ success: true, certified, followed, alreadyFollowing });
  } catch (error) {
    console.error("[admin/certification-follows]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Impossible de synchroniser les abonnements." },
      { status: sessionErrorStatus(error) }
    );
  }
}
