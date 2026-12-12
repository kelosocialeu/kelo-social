import { NextResponse } from "next/server";
import { verifySession, isAdminDid } from "@/lib/server/verify-session";
import { hasAdminPreauth } from "@/lib/server/admin-auth";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const identity = await verifySession(body?.session);
    if (!isAdminDid(identity.did) || !(await hasAdminPreauth(identity.did))) return NextResponse.json({ error: "Étape mot de passe expirée. Recommencez." }, { status: 403 });
    // Le secret TOTP est déjà associé au téléphone administrateur.
    // Ne jamais réexposer le QR après la configuration initiale.
    return NextResponse.json({ enrolled: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Impossible de préparer Google Authenticator." }, { status: 400 });
  }
}
