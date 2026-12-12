import { NextResponse } from "next/server";
import { verifySession, isAdminDid } from "@/lib/server/verify-session";
import { checkDidRateLimit } from "@/lib/server/did-rate-limit";
import { ADMIN_PREAUTH_COOKIE, adminCookieOptions, createAdminToken, verifyAdminPassword } from "@/lib/server/admin-auth";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const identity = await verifySession(body?.session);
    if (!isAdminDid(identity.did)) return NextResponse.json({ error: "Accès réservé à l’administrateur." }, { status: 403 });
    const configuredPassword = process.env.ADMIN_PASSWORD || "";
    if (configuredPassword.length < 16 || !process.env.ADMIN_TOTP_SECRET || !process.env.ADMIN_SESSION_SECRET) {
      return NextResponse.json({ error: "Configuration de sécurité incomplète. Le mot de passe doit contenir au moins 16 caractères." }, { status: 503 });
    }
    const limit = checkDidRateLimit("admin-password", identity.did, 5, 15 * 60_000);
    if (!limit.allowed) return NextResponse.json({ error: "Trop de tentatives. Réessayez plus tard." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
    if (!verifyAdminPassword(body?.password)) return NextResponse.json({ error: "Mot de passe incorrect." }, { status: 401 });
    const response = NextResponse.json({ ok: true, next: "totp" });
    response.cookies.set(ADMIN_PREAUTH_COOKIE, createAdminToken("preauth", identity.did), { ...adminCookieOptions, maxAge: 300 });
    return response;
  } catch {
    return NextResponse.json({ error: "Session invalide. Reconnectez-vous." }, { status: 401 });
  }
}
