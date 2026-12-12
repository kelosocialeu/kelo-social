import { NextResponse } from "next/server";
import { AtpAgent } from "@atproto/api";
import { isAdminDid, verifySession, sessionErrorStatus } from "@/lib/server/verify-session";
import { hasAdminSession } from "@/lib/server/admin-auth";

const CERTIFICATION_COLLECTION = "eu.kelosocial.certification";
const CERTIFICATION_REPO_IDENTIFIER = process.env.KELO_ADMIN_ATPROTO_IDENTIFIER?.trim() || process.env.CERTIFICATION_REPO_IDENTIFIER?.trim() || "kelosocial.eu";
const CERTIFICATION_REPO_PDS_URL = process.env.KELO_ADMIN_PDS_URL?.trim() || process.env.CERTIFICATION_REPO_PDS_URL?.trim() || "https://pds.kelosocial.eu";
function normalizeDid(value: string): string { return value.trim().toLowerCase(); }
async function isTrustedVerifier(did: string): Promise<boolean> {
  const agent = new AtpAgent({ service: CERTIFICATION_REPO_PDS_URL });
  try {
    const response = await agent.api.com.atproto.repo.getRecord({ repo: CERTIFICATION_REPO_IDENTIFIER, collection: CERTIFICATION_COLLECTION, rkey: normalizeDid(did) });
    const value = response.data.value as Record<string, unknown> | undefined;
    return value?.status === "trusted-verifier";
  } catch { return false; }
}
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const identity = await verifySession(body);
    const verifiedDid = identity.did;
    const verifiedHandle = identity.handle;
    const adminIdentity = isAdminDid(verifiedDid);
    const admin = adminIdentity && await hasAdminSession(verifiedDid);
    const trustedVerifier = admin ? false : await isTrustedVerifier(verifiedDid);
    return NextResponse.json({ checked: true, did: verifiedDid, handle: verifiedHandle, isAdmin: admin, isAdminIdentity: adminIdentity, isTrustedVerifier: trustedVerifier, canCertify: adminIdentity || trustedVerifier, canManageTrustedVerifiers: admin, canManageIdentity: admin, canViewGlobalCertificationHistory: admin });
  } catch (error) {
    console.error("[admin/role] Erreur :", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur interne du serveur.", checked: true, isAdmin: false, isAdminIdentity: false, isTrustedVerifier: false }, { status: sessionErrorStatus(error) });
  }
}
