import { NextResponse } from "next/server";
import { verifySession, isAdminDid } from "@/lib/server/verify-session";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const identity = await verifySession(body);
    const isAdmin = isAdminDid(identity.did);
    if (!isAdmin) console.warn("[admin/verify] Accès refusé", { verifiedDid: identity.did });
    return NextResponse.json({ isAdmin });
  } catch (error) {
    console.error(
      "[admin/verify] Erreur de validation de session",
      error
    );

    return NextResponse.json({ isAdmin: false }, { status: 200 });
  }
}
