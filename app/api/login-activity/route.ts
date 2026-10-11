import { NextResponse } from "next/server";
import { AtpAgent } from "@atproto/api";
import { verifySession, sessionErrorStatus } from "@/lib/server/verify-session";
import { checkDidRateLimit } from "@/lib/server/did-rate-limit";

const LOGIN_ACTIVITY_COLLECTION = "eu.kelosocial.loginactivity";
const REPO_IDENTIFIER =
  process.env.KELO_ADMIN_ATPROTO_IDENTIFIER?.trim() ||
  process.env.CERTIFICATION_REPO_IDENTIFIER?.trim() ||
  "kelosocial.eu";
const REPO_PDS_URL =
  process.env.KELO_ADMIN_PDS_URL?.trim() ||
  process.env.CERTIFICATION_REPO_PDS_URL?.trim() ||
  process.env.KELO_PDS_URL?.trim() ||
  "https://pds.kelosocial.eu";
const REPO_APP_PASSWORD =
  process.env.KELO_ADMIN_ATPROTO_PASSWORD?.trim() ||
  process.env.CERTIFICATION_REPO_APP_PASSWORD?.trim() ||
  "";
type LoginMethod = "password" | "qr-kelo-id";

function normalizeDid(value: string) { return value.trim().toLowerCase(); }

async function getCentralRepo() {
  if (!REPO_APP_PASSWORD) {
    throw new Error("KELO_ADMIN_ATPROTO_PASSWORD est manquant.");
  }
  const agent = new AtpAgent({ service: REPO_PDS_URL });
  await agent.login({ identifier: REPO_IDENTIFIER, password: REPO_APP_PASSWORD });
  if (!agent.session?.did) throw new Error("Dépôt central indisponible.");
  return { agent, repoDid: agent.session.did };
}

function detectDevice(userAgent: string) {
  const ua = userAgent.toLowerCase();
  if (/ipad|tablet/.test(ua)) return "tablette";
  if (/android|iphone|mobile/.test(ua)) return "mobile";
  return "ordinateur";
}

function makeRecordKey(did: string) {
  const time = Date.now().toString(36);
  const random = Math.random().toString(36).slice(2, 10);
  const suffix = normalizeDid(did).replace(/[^a-z0-9]/g, "").slice(-8);
  return `${time}-${random}-${suffix}`;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const session = body?.session;
    const method = body?.method as LoginMethod;

    if (method !== "password" && method !== "qr-kelo-id") {
      return NextResponse.json({ error: "Méthode de connexion invalide." }, { status: 400 });
    }

    const verified = await verifySession(session);
    const rate = checkDidRateLimit("login-activity", verified.did, 10, 5 * 60 * 1000);
    if (!rate.allowed) return NextResponse.json({ error: "Trop de tentatives. Réessayez plus tard." }, { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } });
    if (!verified.did || !verified.handle) {
      return NextResponse.json({ error: "Compte introuvable." }, { status: 401 });
    }

    const { agent, repoDid } = await getCentralRepo();
    const connectedAt = new Date().toISOString();
    const device = detectDevice(request.headers.get("user-agent") || "");

    const result = await agent.api.com.atproto.repo.putRecord({
      repo: repoDid,
      collection: LOGIN_ACTIVITY_COLLECTION,
      rkey: makeRecordKey(verified.did),
      validate: false,
      record: {
        $type: LOGIN_ACTIVITY_COLLECTION,
        subjectDid: verified.did,
        subjectHandle: verified.handle,
        pdsUrl: verified.pdsUrl,
        method,
        device,
        connectedAt,
      },
    });

    return NextResponse.json({
      success: true,
      uri: result.data.uri,
      connectedAt,
    });
  } catch (error) {
    console.error("[login-activity]", error);
    return NextResponse.json(
      { error: "Impossible d’enregistrer la connexion." },
      { status: sessionErrorStatus(error) }
    );
  }
}
