import { NextResponse } from "next/server";
import { requireAdmin, sessionErrorStatus } from "@/lib/server/verify-session";
import { checkDidRateLimit } from "@/lib/server/did-rate-limit";
import { sendPushToDid } from "@/lib/server/fcm";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const admin = await requireAdmin(body?.session);
    const rate = checkDidRateLimit("push-test", admin.did, 3, 10 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json({ error: "Trop de tests. Réessayez plus tard." }, {
        status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) },
      });
    }

    const result = await sendPushToDid(admin.did, {
      type: "general",
      title: "Kelo Social",
      body: "Notification de test",
      url: "/notifications",
      id: `test-${Date.now()}`,
    });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return NextResponse.json(
      { error: "Impossible d’envoyer la notification de test." },
      { status: sessionErrorStatus(error) }
    );
  }
}
