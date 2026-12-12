import { NextResponse } from "next/server";
import { verifySession, isAdminDid } from "@/lib/server/verify-session";
import { checkDidRateLimit } from "@/lib/server/did-rate-limit";
import { ADMIN_PREAUTH_COOKIE, ADMIN_SESSION_COOKIE, adminCookieOptions, createAdminToken, hasAdminPreauth, verifyAdminTotp } from "@/lib/server/admin-auth";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const identity = await verifySession(body?.session);
    if (!isAdminDid(identity.did) || !(await hasAdminPreauth(identity.did))) return NextResponse.json({ error: "Étape mot de passe expirée. Recommencez." }, { status: 403 });
    const limit = checkDidRateLimit("admin-totp", identity.did, 8, 5 * 60_000);
    if (!limit.allowed) return NextResponse.json({ error: "Trop de codes incorrects. Réessayez plus tard." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
    if (!verifyAdminTotp(body?.code)) return NextResponse.json({ error: "Code Google Authenticator incorrect." }, { status: 401 });
    const response = NextResponse.json({ ok: true });
    response.cookies.set(ADMIN_SESSION_COOKIE, createAdminToken("session", identity.did), { ...adminCookieOptions, maxAge: 8 * 60 * 60 });
    response.cookies.set(ADMIN_PREAUTH_COOKIE, "", { ...adminCookieOptions, maxAge: 0 });
    return response;
  } catch {
    return NextResponse.json({ error: "Impossible de valider la double authentification." }, { status: 401 });
  }
}
