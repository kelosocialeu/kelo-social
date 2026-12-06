import { NextResponse } from "next/server";
import { verifySession, sessionErrorStatus } from "@/lib/server/verify-session";
import { checkDidRateLimit } from "@/lib/server/did-rate-limit";
import { deletePushTokenForDid } from "@/lib/server/firebase-admin";

export const runtime = "nodejs";

function validFcmToken(value: unknown): value is string {
  return typeof value === "string" &&
    value.length >= 100 &&
    value.length <= 4096 &&
    /^[A-Za-z0-9:_-]+$/.test(value);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (!validFcmToken(body?.token)) {
      return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
    }

    const verified = await verifySession(body?.session);
    const rate = checkDidRateLimit("push-unregister", verified.did, 20, 5 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json({ error: "Trop de tentatives. Réessayez plus tard." }, {
        status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) },
      });
    }

    await deletePushTokenForDid(verified.did, body.token);
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: "Impossible de désinscrire cet appareil." },
      { status: sessionErrorStatus(error) }
    );
  }
}
