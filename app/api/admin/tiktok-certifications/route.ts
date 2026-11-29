import { NextResponse } from "next/server";
import { requireAdmin, sessionErrorStatus } from "@/lib/server/verify-session";
import { listTikTokCertificationRequests, reviewTikTokCertificationRequest } from "@/lib/reels/tiktok";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const admin = await requireAdmin(body?.session);
    if (body?.action === "list") {
      const requests = await listTikTokCertificationRequests();
      return NextResponse.json({ requests }, { headers: { "Cache-Control": "no-store" } });
    }
    if (body?.action === "review") {
      const openId = typeof body?.openId === "string" ? body.openId : "";
      const status = body?.status;
      if (!openId || !["approved", "rejected"].includes(status)) {
        return NextResponse.json({ error: "Action de certification invalide." }, { status: 400 });
      }
      const requestRecord = await reviewTikTokCertificationRequest(openId, status, admin.handle || admin.did);
      return NextResponse.json({ request: requestRecord }, { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
  } catch (error) {
    const status = sessionErrorStatus(error) || 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Opération impossible." }, { status });
  }
}
