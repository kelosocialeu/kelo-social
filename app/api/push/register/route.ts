import { NextResponse } from "next/server";
import { verifySession, sessionErrorStatus } from "@/lib/server/verify-session";
import { checkDidRateLimit } from "@/lib/server/did-rate-limit";
import { checkRequestRateLimit } from "@/lib/server/request-rate-limit";
import { upsertPushToken } from "@/lib/server/firebase-admin";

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
    if (body?.platform !== "android" || !validFcmToken(body?.token)) {
      return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
    }

    const verified = await verifySession(body?.session);
    const didRate = checkDidRateLimit("push-register", verified.did, 12, 5 * 60 * 1000);
    if (!didRate.allowed) {
      return NextResponse.json({ error: "Trop de tentatives. Réessayez plus tard." }, {
        status: 429, headers: { "Retry-After": String(didRate.retryAfterSeconds) },
      });
    }
    const ipRate = checkRequestRateLimit(request, "push-register-ip", "all", 30, 5 * 60 * 1000);
    if (!ipRate.allowed) {
      return NextResponse.json({ error: "Trop de tentatives. Réessayez plus tard." }, {
        status: 429, headers: { "Retry-After": String(ipRate.retryAfterSeconds) },
      });
    }

    await upsertPushToken(verified.did, body.token, "android");
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: "Impossible d’enregistrer cet appareil." },
      { status: sessionErrorStatus(error) }
    );
  }
}
