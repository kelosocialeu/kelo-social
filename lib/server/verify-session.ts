import "server-only";

import { AtpAgent } from "@atproto/api";
import { extractPdsUrl, resolveDidDocument } from "@/lib/atproto/discovery";
import { assertPublicHostname } from "@/lib/server/safe-host";
import { hasAdminSession } from "@/lib/server/admin-auth";

export interface VerifiedSession {
  did: string;
  handle: string;
  pdsUrl: string;
}

interface SessionCredentials {
  accessJwt: string;
  refreshJwt?: string;
  handle: string;
  did: string;
}

export class SessionVerificationError extends Error {
  constructor(message: string, readonly status = 401) {
    super(message);
    this.name = "SessionVerificationError";
  }
}

function normalizeDid(value: string): string {
  // DID identifiers are case-sensitive; do not lowercase the method-specific ID.
  return value.trim();
}

function normalizeHandle(value: string): string {
  return value.trim().replace(/^@/, "").toLowerCase();
}

function parseSession(value: unknown): SessionCredentials {
  if (!value || typeof value !== "object") throw new SessionVerificationError("Session invalide.");
  const session = value as Partial<SessionCredentials>;
  if (
    typeof session.accessJwt !== "string" || !session.accessJwt.trim() ||
    typeof session.did !== "string" || !/^did:(?:plc|web):[^\s]+$/i.test(session.did.trim()) ||
    typeof session.handle !== "string" || !session.handle.trim()
  ) throw new SessionVerificationError("Session invalide ou incomplète.");
  return {
    accessJwt: session.accessJwt,
    refreshJwt: typeof session.refreshJwt === "string" ? session.refreshJwt : "",
    handle: session.handle,
    did: normalizeDid(session.did),
  };
}

// Administrateur principal Kelo Social : identité AT Protocol vérifiée.
// Le DID est volontairement déclaré côté serveur, jamais dans le bundle client.
const BUILTIN_ADMIN_DIDS = new Set<string>([
  "did:plc:imrzw2qx5suox3y5pmcz5z57",
]);
const BUILTIN_ADMIN_PDS_URL = "https://pds.kelosocial.eu";

function configuredAdminDids(): Set<string> {
  return new Set([
    ...BUILTIN_ADMIN_DIDS,
    ...(process.env.ADMIN_DIDS || "").split(",").map(normalizeDid).filter(Boolean),
  ]);
}

if (process.env.ADMIN_HANDLES?.trim()) {
  console.warn("[security] ADMIN_HANDLES est obsolète et ignoré pour l’autorisation admin. Configurez ADMIN_DIDS.");
}

export function isAdminDid(did: string): boolean {
  return configuredAdminDids().has(normalizeDid(did));
}

/** Ignore totalement pdsUrl fourni par le client. */
export async function verifySession(value: unknown): Promise<VerifiedSession> {
  const session = parseSession(value);
  let document;
  try {
    if (session.did.startsWith("did:web:")) {
      const hostPart = session.did.slice("did:web:".length).split(":")[0];
      const host = decodeURIComponent(hostPart);
      await assertPublicHostname(host);
    }
    document = await resolveDidDocument(session.did);
  } catch {
    throw new SessionVerificationError("Impossible de résoudre le document DID de la session.");
  }
  if (document.id !== session.did) {
    throw new SessionVerificationError("Le document DID ne correspond pas à la session.");
  }

  let pdsUrl: string;
  try {
    pdsUrl = extractPdsUrl(document);
  } catch {
    throw new SessionVerificationError("Aucun PDS officiel valide n’est déclaré pour ce DID.");
  }

  if (isAdminDid(session.did) && pdsUrl !== BUILTIN_ADMIN_PDS_URL) {
    throw new SessionVerificationError("Le compte administrateur doit être authentifié auprès du PDS officiel Kelo Social.");
  }

  const agent = new AtpAgent({ service: pdsUrl });
  try {
    await agent.resumeSession({
      accessJwt: session.accessJwt,
      refreshJwt: session.refreshJwt || "",
      active: true,
      handle: session.handle,
      did: session.did,
    });
    const response = await agent.api.com.atproto.server.getSession();
    const verifiedDid = response.data.did || "";
    const verifiedHandle = normalizeHandle(response.data.handle || "");
    if (verifiedDid !== session.did) {
      throw new SessionVerificationError("Le PDS officiel a retourné un DID différent de celui de la session.");
    }
    if (!verifiedHandle) throw new SessionVerificationError("Le PDS officiel n’a retourné aucun handle valide.");
    return { did: verifiedDid, handle: verifiedHandle, pdsUrl };
  } catch (error) {
    if (error instanceof SessionVerificationError) throw error;
    throw new SessionVerificationError("La session n’est pas valide auprès du PDS officiel.");
  }
}

export async function requireAdmin(value: unknown): Promise<VerifiedSession> {
  const session = await verifySession(value);
  if (!isAdminDid(session.did)) throw new SessionVerificationError("Accès réservé aux administrateurs.", 403);
  if (!(await hasAdminSession(session.did))) throw new SessionVerificationError("Validation administrateur supplémentaire requise.", 403);
  return session;
}

export async function createVerifiedSessionAgent(value: unknown, verified: VerifiedSession): Promise<AtpAgent> {
  const session = parseSession(value);
  if (session.did !== verified.did) throw new SessionVerificationError("La session ne correspond pas à l’identité vérifiée.");
  const agent = new AtpAgent({ service: verified.pdsUrl });
  await agent.resumeSession({
    accessJwt: session.accessJwt,
    refreshJwt: session.refreshJwt || "",
    active: true,
    handle: verified.handle,
    did: verified.did,
  });
  return agent;
}

export function sessionErrorStatus(error: unknown): number {
  return error instanceof SessionVerificationError ? error.status : 500;
}
