import { NextResponse } from "next/server";
import { AtpAgent } from "@atproto/api";

import { CERTIFICATION_SUPPRESSION_COLLECTION } from "@/lib/atproto/certification-suppressions";
import { followCertifiedProfile } from "@/lib/atproto/admin-follows";
import { isAdminDid, verifySession, createVerifiedSessionAgent, sessionErrorStatus } from "@/lib/server/verify-session";
import { getSelectedTikTokCreatorForCertification } from "@/lib/reels/tiktok";
import { hasAdminSession } from "@/lib/server/admin-auth";

const CERTIFICATION_COLLECTION = "eu.kelosocial.certification";

// Configuration actuelle : le dépôt de certification est le compte
// administrateur AT Protocol de Kelo Social. Les anciennes variables restent
// uniquement en secours afin d'éviter une régression sur une ancienne
// configuration de déploiement.
const CERTIFICATION_REPO_IDENTIFIER =
  process.env.KELO_ADMIN_ATPROTO_IDENTIFIER?.trim() ||
  process.env.CERTIFICATION_REPO_IDENTIFIER?.trim() ||
  "kelosocial.eu";
const CERTIFICATION_REPO_PDS_URL = "https://pds.kelosocial.eu";
const CERTIFICATION_REPO_APP_PASSWORD =
  process.env.KELO_ADMIN_ATPROTO_PASSWORD?.trim() ||
  process.env.CERTIFICATION_REPO_APP_PASSWORD?.trim() ||
  "";

type CertificationStatus = "certified" | "trusted-verifier" | "none";

interface StoredCertificationRecord {
  subjectDid: string;
  subjectHandle: string;
  status: Exclude<CertificationStatus, "none">;
  issuedAt: string;
  issuerDid?: string;
  issuerHandle?: string;
}

interface RequestSession {
  accessJwt: string;
  refreshJwt?: string;
  pdsUrl?: string;
  handle: string;
  did: string;
}

function normalizeHandle(value: string): string {
  return value.trim().replace(/^@/, "").toLowerCase();
}

function normalizeDid(value: string): string {
  return value.trim().toLowerCase();
}

function isValidDid(value: string): boolean {
  return /^did:[a-z0-9]+:[^\s]+$/i.test(value.trim());
}

function isPrivateIpv4(hostname: string) {
  const parts = hostname.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b] = parts;
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

function assertSafePdsService(value: string) {
  const url = new URL(value);
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (url.protocol !== "https:") throw new Error("Le PDS doit utiliser HTTPS.");
  if (url.username || url.password) throw new Error("URL de PDS invalide.");
  if (url.port && url.port !== "443") throw new Error("Port de PDS non autorisé.");
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname === "::1" ||
    hostname.startsWith("fc") ||
    hostname.startsWith("fd") ||
    hostname.startsWith("fe80:") ||
    isPrivateIpv4(hostname)
  ) {
    throw new Error("Adresse de PDS privée ou locale interdite.");
  }
  return url.origin;
}

function isValidStatus(value: unknown): value is CertificationStatus {
  return value === "certified" || value === "trusted-verifier" || value === "none";
}

function isValidSession(value: unknown): value is RequestSession {
  if (!value || typeof value !== "object") return false;
  const session = value as Partial<RequestSession>;
  return typeof session.accessJwt === "string" && !!session.accessJwt && typeof session.handle === "string" && !!session.handle && typeof session.did === "string" && !!session.did;
}

function parseStoredCertification(value: unknown): StoredCertificationRecord | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (typeof record.subjectDid !== "string" || typeof record.subjectHandle !== "string" || (record.status !== "certified" && record.status !== "trusted-verifier") || typeof record.issuedAt !== "string") return null;
  return {
    subjectDid: record.subjectDid,
    subjectHandle: normalizeHandle(record.subjectHandle),
    status: record.status,
    issuedAt: record.issuedAt,
    issuerDid: typeof record.issuerDid === "string" && record.issuerDid.trim() ? normalizeDid(record.issuerDid) : undefined,
    issuerHandle: typeof record.issuerHandle === "string" && record.issuerHandle.trim() ? normalizeHandle(record.issuerHandle) : undefined,
  };
}

function roundRecordKey(subjectDid: string, issuerDid: string): string {
  return `${normalizeDid(subjectDid)}~${normalizeDid(issuerDid)}`;
}

async function authenticateCertificationRepo(requester: { agent: AtpAgent; did: string; handle: string }, requesterIsAdmin: boolean) {
  // Pour l’administrateur principal, utiliser directement la session AT Protocol
  // déjà authentifiée évite de dépendre d’un ancien app-password Render.
  // Les certificateurs de confiance continuent d’utiliser le compte central.
  if (requesterIsAdmin) {
    return {
      agent: requester.agent,
      repoDid: requester.did,
      repoHandle: requester.handle,
    };
  }

  if (!CERTIFICATION_REPO_APP_PASSWORD) {
    throw new Error(
      "Configuration du dépôt de certification incomplète : mot de passe administrateur manquant."
    );
  }

  const service = assertSafePdsService(CERTIFICATION_REPO_PDS_URL);
  const agent = new AtpAgent({ service });
  await agent.login({ identifier: CERTIFICATION_REPO_IDENTIFIER, password: CERTIFICATION_REPO_APP_PASSWORD });
  if (!agent.session?.did) throw new Error("Impossible d’authentifier le dépôt central de certification.");
  return { agent, repoDid: normalizeDid(agent.session.did), repoHandle: normalizeHandle(agent.session.handle || CERTIFICATION_REPO_IDENTIFIER) };
}

async function getRecordByKey(agent: AtpAgent, repo: string, rkey: string): Promise<StoredCertificationRecord | null> {
  try {
    const response = await agent.api.com.atproto.repo.getRecord({ repo, collection: CERTIFICATION_COLLECTION, rkey });
    return parseStoredCertification(response.data.value);
  } catch { return null; }
}

async function requesterIsTrustedVerifier(agent: AtpAgent, repo: string, requesterDid: string): Promise<boolean> {
  const record = await getRecordByKey(agent, repo, normalizeDid(requesterDid));
  return record?.status === "trusted-verifier";
}

async function hideCertificationLocally(agent: AtpAgent, repo: string, subjectDid: string, subjectHandle: string, requesterDid: string, requesterHandle: string) {
  const hiddenAt = new Date().toISOString();
  await agent.api.com.atproto.repo.putRecord({ repo, collection: CERTIFICATION_SUPPRESSION_COLLECTION, rkey: subjectDid, record: { $type: CERTIFICATION_SUPPRESSION_COLLECTION, subjectDid, subjectHandle, hiddenAt, hiddenByDid: requesterDid, hiddenByHandle: requesterHandle }, validate: false });
  return hiddenAt;
}

async function makeCertificationVisibleLocally(agent: AtpAgent, repo: string, subjectDid: string) {
  try { await agent.api.com.atproto.repo.deleteRecord({ repo, collection: CERTIFICATION_SUPPRESSION_COLLECTION, rkey: subjectDid }); } catch {}
}

function publicErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : "";

  if (message.includes("Configuration du dépôt de certification")) return message;
  if (message.includes("Session AT Protocol incohérente")) return message;
  if (message.includes("Le PDS doit utiliser HTTPS")) return message;
  if (message.includes("Adresse de PDS privée ou locale interdite")) return message;
  if (/authentication|auth|password|login|credential/i.test(message)) {
    return "Impossible d’authentifier le dépôt central de certification. Vérifiez le compte administrateur configuré sur Vercel.";
  }
  if (/fetch|network|timeout|ECONN|ENOTFOUND|unreachable/i.test(message)) {
    return "Le dépôt central de certification est temporairement inaccessible.";
  }

  return "Erreur interne du serveur.";
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const session = body?.session;
    const rawTargetHandle = typeof body?.targetHandle === "string" ? body.targetHandle : "";
    const rawTargetDid = typeof body?.targetDid === "string" ? body.targetDid : "";
    const targetPlatform = body?.targetPlatform === "tiktok" ? "tiktok" : "atproto";
    const status = body?.status;

    if (!isValidSession(session)) return NextResponse.json({ error: "Session invalide ou incomplète. Reconnectez-vous." }, { status: 401 });
    if (!rawTargetHandle.trim()) return NextResponse.json({ error: "Handle du compte cible manquant." }, { status: 400 });
    if (!isValidStatus(status)) return NextResponse.json({ error: "Statut de certification invalide." }, { status: 400 });

    const verifiedRequester = await verifySession(session);
    const requesterAgent = await createVerifiedSessionAgent(session, verifiedRequester);
    const requester = { ...verifiedRequester, agent: requesterAgent };
    if (!requester.did || !requester.handle) return NextResponse.json({ error: "Impossible de vérifier l’identité du compte connecté." }, { status: 401 });

    const requesterIsAdmin = isAdminDid(requester.did) && await hasAdminSession(requester.did);
    const certificationRepo = await authenticateCertificationRepo(requester, requesterIsAdmin);
    const requesterHasFlower = await requesterIsTrustedVerifier(certificationRepo.agent, certificationRepo.repoDid, requester.did);

    if (!requesterIsAdmin && !requesterHasFlower) return NextResponse.json({ error: "Accès refusé : vous n’êtes ni administrateur Kelo Social ni certificateur de confiance." }, { status: 403 });
    if (status === "trusted-verifier" && !requesterIsAdmin) return NextResponse.json({ error: "Seul l’administrateur principal Kelo Social peut attribuer une fleur." }, { status: 403 });

    const targetHandle = normalizeHandle(rawTargetHandle);
    if (targetHandle.length > 253 || !/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(targetHandle)) return NextResponse.json({ error: "Handle cible invalide." }, { status: 400 });

    let subjectDid = normalizeDid(rawTargetDid);
    let subjectPlatform: "atproto" | "tiktok" = "atproto";
    let subjectId = subjectDid;

    if (targetPlatform === "tiktok") {
      const creator = await getSelectedTikTokCreatorForCertification(targetHandle);
      if (!creator) {
        return NextResponse.json({ error: "Ce compte TikTok n’est pas dans la sélection active de Kelo Modération ou il est bloqué." }, { status: 404 });
      }
      if (status === "trusted-verifier") {
        return NextResponse.json({ error: "Un compte TikTok peut recevoir la certification Kelo Social, mais ne peut pas devenir certificateur de confiance : cette fonction exige une identité Kelo/AT Protocol connectée." }, { status: 400 });
      }
      subjectPlatform = "tiktok";
      subjectId = creator.handle.toLowerCase();
      subjectDid = `tiktok:${subjectId}`;
    } else {
      if (await getSelectedTikTokCreatorForCertification(targetHandle)) {
        return NextResponse.json({ error: "Ce nom correspond à un compte TikTok. Sélectionnez le résultat portant le badge TikTok pour gérer sa certification." }, { status: 400 });
      }
      if (!subjectDid || !isValidDid(subjectDid)) {
        // Résoudre les handles via le PDS officiel Kelo Social, jamais via
        // le PDS découvert sur une session ou un ancien fournisseur.
        const resolver = new AtpAgent({ service: CERTIFICATION_REPO_PDS_URL });
        const resolved = await resolver.api.com.atproto.identity.resolveHandle({ handle: targetHandle });
        subjectDid = resolved.data.did || "";
      }
      if (!subjectDid || !isValidDid(subjectDid)) return NextResponse.json({ error: "Impossible de trouver le DID du compte cible." }, { status: 404 });
      subjectId = subjectDid;
    }

    if (status === "none" && requesterIsAdmin && subjectPlatform === "tiktok") {
      const records = await certificationRepo.agent.api.com.atproto.repo.listRecords({
        repo: certificationRepo.repoDid,
        collection: CERTIFICATION_COLLECTION,
        limit: 100,
      });
      const matching = records.data.records.filter((item: any) =>
        item.value?.subjectPlatform === "tiktok" &&
        String(item.value?.subjectId || "").toLowerCase() === subjectId
      );
      for (const item of matching) {
        const key = item.uri.split("/").pop();
        if (key) await certificationRepo.agent.api.com.atproto.repo.deleteRecord({
          repo: certificationRepo.repoDid,
          collection: CERTIFICATION_COLLECTION,
          rkey: key,
        });
      }
      return NextResponse.json({ success: true, action: matching.length ? "revoked" : "already-revoked", subjectHandle: targetHandle, subjectPlatform: "tiktok" });
    }

    if (status === "none" && requesterIsAdmin) {
      // Retirer un certificateur de confiance supprime son record AT Protocol.
      const trustedVerifierRecord = await getRecordByKey(certificationRepo.agent, certificationRepo.repoDid, subjectDid);
      if (trustedVerifierRecord?.status === "trusted-verifier") {
        await certificationRepo.agent.api.com.atproto.repo.deleteRecord({
          repo: certificationRepo.repoDid,
          collection: CERTIFICATION_COLLECTION,
          rkey: subjectDid,
        });
        await makeCertificationVisibleLocally(certificationRepo.agent, certificationRepo.repoDid, subjectDid);
        return NextResponse.json({
          success: true,
          action: "trusted-verifier-revoked",
          subjectDid,
          subjectHandle: trustedVerifierRecord.subjectHandle || targetHandle,
          previousStatus: "trusted-verifier",
        });
      }
      const hiddenAt = await hideCertificationLocally(certificationRepo.agent, certificationRepo.repoDid, subjectDid, targetHandle, requester.did, requester.handle);
      return NextResponse.json({ success: true, action: "hidden-on-kelo", subjectDid, subjectHandle: targetHandle, hiddenAt });
    }

    const recordKey = status === "trusted-verifier" ? subjectDid : roundRecordKey(subjectDid, requester.did);
    const existingOwnRecord = await getRecordByKey(certificationRepo.agent, certificationRepo.repoDid, recordKey);

    if (status === "none") {
      const ownRoundKey = roundRecordKey(subjectDid, requester.did);
      const ownRound = await getRecordByKey(certificationRepo.agent, certificationRepo.repoDid, ownRoundKey);
      let keyToDelete = ownRound ? ownRoundKey : subjectDid;
      let recordToDelete = ownRound;
      if (!recordToDelete) {
        const legacy = await getRecordByKey(certificationRepo.agent, certificationRepo.repoDid, subjectDid);
        if (legacy && legacy.status === "certified" && normalizeDid(legacy.issuerDid || certificationRepo.repoDid) === requester.did) recordToDelete = legacy;
      }
      if (!recordToDelete) return NextResponse.json({ success: true, action: "already-revoked", subjectDid, subjectHandle: targetHandle });
      if (recordToDelete.status === "trusted-verifier") return NextResponse.json({ error: "Un certificateur de confiance ne peut pas retirer une fleur." }, { status: 403 });
      await certificationRepo.agent.api.com.atproto.repo.deleteRecord({ repo: certificationRepo.repoDid, collection: CERTIFICATION_COLLECTION, rkey: keyToDelete });
      return NextResponse.json({ success: true, action: "revoked", subjectDid, subjectHandle: recordToDelete.subjectHandle || targetHandle, previousStatus: recordToDelete.status });
    }

    if (!requesterIsAdmin && status !== "certified") return NextResponse.json({ error: "Un certificateur de confiance peut uniquement attribuer une certification ronde." }, { status: 403 });
    if (requesterIsAdmin) await makeCertificationVisibleLocally(certificationRepo.agent, certificationRepo.repoDid, subjectDid);

    const issuedAt = existingOwnRecord?.issuedAt || new Date().toISOString();
    const response = await certificationRepo.agent.api.com.atproto.repo.putRecord({ repo: certificationRepo.repoDid, collection: CERTIFICATION_COLLECTION, rkey: recordKey, record: { $type: CERTIFICATION_COLLECTION, subjectDid, subjectHandle: targetHandle, subjectPlatform, subjectId, status, issuedAt, issuerDid: requester.did, issuerHandle: requester.handle }, validate: false });

    // Une certification attribuée par l’Admin implique automatiquement un suivi
    // depuis le même compte Admin. Les certifications déjà existantes sont
    // rattrapées par la synchronisation de la page d’administration.
    let followAction: "followed" | "already-following" | "skipped" = "skipped";
    if (requesterIsAdmin && status === "certified" && subjectPlatform === "atproto") {
      followAction = await followCertifiedProfile(certificationRepo.agent, certificationRepo.repoDid, subjectDid);
    }

    return NextResponse.json({ success: true, action: existingOwnRecord ? "updated" : "certified", uri: response.data.uri, cid: response.data.cid, subjectDid, subjectHandle: targetHandle, subjectPlatform, subjectId, status, issuedAt, issuerDid: requester.did, issuerHandle: requester.handle, followAction });
  } catch (error) {
    console.error("[admin/certify] Erreur", error);
    return NextResponse.json({ error: publicErrorMessage(error) }, { status: sessionErrorStatus(error) });
  }
}
