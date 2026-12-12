import { NextResponse } from "next/server";
import { verifySession, isAdminDid } from "@/lib/server/verify-session";
import { hasAdminSession } from "@/lib/server/admin-auth";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const identity = await verifySession(body);
    const isAdminIdentity = isAdminDid(identity.did);
    const isAdmin = isAdminIdentity && await hasAdminSession(identity.did);
    if (!isAdminIdentity) console.warn("[admin/verify] Accès refusé", { verifiedDid: identity.did });
    return NextResponse.json({ isAdmin, isAdminIdentity });
  } catch (error) {
    console.error(
      "[admin/verify] Erreur de validation de session",
      error
    );

    return NextResponse.json({ isAdmin: false, isAdminIdentity: false }, { status: 200 });
  }
}
