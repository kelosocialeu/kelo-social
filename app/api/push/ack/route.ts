import { NextResponse } from "next/server";
import { checkDidRateLimit } from "@/lib/server/did-rate-limit";
import { sessionErrorStatus, verifySession } from "@/lib/server/verify-session";
import { deletePushNotificationForDid } from "@/lib/server/supabase-push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const verified = await verifySession(body?.session);
    const rate = checkDidRateLimit("push-ack", verified.did, 60, 5 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json({ error: "Trop de confirmations." }, {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      });
    }

    const id = typeof body?.id === "string" ? body.id.trim() : "";
    if (!UUID.test(id)) {
      return NextResponse.json({ error: "Identifiant de notification invalide." }, { status: 400 });
    }

    const deleted = await deletePushNotificationForDid(id, verified.did);
    return NextResponse.json({ success: true, processed: true, deleted });
  } catch (error) {
    return NextResponse.json(
      { error: "Impossible de confirmer cette notification." },
      { status: sessionErrorStatus(error) }
    );
  }
}
