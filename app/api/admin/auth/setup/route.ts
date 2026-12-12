import { NextResponse } from "next/server";
import { verifySession, isAdminDid } from "@/lib/server/verify-session";
import { hasAdminPreauth, createAdminTotpQr } from "@/lib/server/admin-auth";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const identity = await verifySession(body?.session);
    if (!isAdminDid(identity.did) || !(await hasAdminPreauth(identity.did))) return NextResponse.json({ error: "Étape mot de passe expirée. Recommencez." }, { status: 403 });
    const qr = await createAdminTotpQr(identity.handle);
    return NextResponse.json({ qr });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Impossible de préparer Google Authenticator." }, { status: 400 });
  }
}
