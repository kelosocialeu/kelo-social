import { NextResponse } from "next/server";
import { AtpAgent } from "@atproto/api";

import { CERTIFICATION_SUPPRESSION_COLLECTION } from "@/lib/atproto/certification-suppressions";
import { requireAdmin, sessionErrorStatus } from "@/lib/server/verify-session";

const CERTIFICATION_REPO_IDENTIFIER =
  process.env.KELO_ADMIN_ATPROTO_IDENTIFIER?.trim() ||
  process.env.CERTIFICATION_REPO_IDENTIFIER?.trim() ||
  "kelosocial.eu";
const CERTIFICATION_REPO_PDS_URL =
  process.env.KELO_ADMIN_PDS_URL?.trim() ||
  process.env.CERTIFICATION_REPO_PDS_URL?.trim() ||
  "https://pds.kelosocial.eu";
const CERTIFICATION_REPO_APP_PASSWORD =
  process.env.KELO_ADMIN_ATPROTO_PASSWORD?.trim() ||
  process.env.CERTIFICATION_REPO_APP_PASSWORD?.trim() ||
  "";

function normalizeHandle(value: string) {
  return value.trim().replace(/^@/, "").toLowerCase();
}

function normalizeDid(value: string) {
  return value.trim().toLowerCase();
}

async function authenticatePolicyRepo() {
  if (!CERTIFICATION_REPO_APP_PASSWORD) {
    throw new Error(
      "Configuration serveur incomplète : mot de passe administrateur manquant."
    );
  }

  const agent = new AtpAgent({ service: CERTIFICATION_REPO_PDS_URL });
  await agent.login({
    identifier: CERTIFICATION_REPO_IDENTIFIER,
    password: CERTIFICATION_REPO_APP_PASSWORD,
  });

  if (!agent.session?.did) {
    throw new Error("Impossible d’authentifier le dépôt de politique Kelo Social.");
  }

  return {
    agent,
    repoDid: normalizeDid(agent.session.did),
  };
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const session = body?.session;
    const subjectDid = typeof body?.subjectDid === "string" ? normalizeDid(body.subjectDid) : "";
    const subjectHandle = typeof body?.subjectHandle === "string" ? normalizeHandle(body.subjectHandle) : "";
    const hidden = body?.hidden;

    if (!subjectDid || typeof hidden !== "boolean") {
      return NextResponse.json(
        { error: "DID cible ou action de visibilité manquante." },
        { status: 400 }
      );
    }

    const requester = await requireAdmin(session);

    const policyRepo = await authenticatePolicyRepo();

    if (!hidden) {
      try {
        await policyRepo.agent.api.com.atproto.repo.deleteRecord({
          repo: policyRepo.repoDid,
          collection: CERTIFICATION_SUPPRESSION_COLLECTION,
          rkey: subjectDid,
        });
      } catch {
        // Une absence de record signifie déjà « visible ».
      }

      return NextResponse.json({
        success: true,
        action: "visible-on-kelo",
        subjectDid,
        subjectHandle,
      });
    }

    const hiddenAt = new Date().toISOString();
    await policyRepo.agent.api.com.atproto.repo.putRecord({
      repo: policyRepo.repoDid,
      collection: CERTIFICATION_SUPPRESSION_COLLECTION,
      rkey: subjectDid,
      record: {
        $type: CERTIFICATION_SUPPRESSION_COLLECTION,
        subjectDid,
        subjectHandle: subjectHandle || undefined,
        hiddenAt,
        hiddenByDid: requester.did,
        hiddenByHandle: requester.handle,
      },
      validate: false,
    });

    return NextResponse.json({
      success: true,
      action: "hidden-on-kelo",
      subjectDid,
      subjectHandle,
      hiddenAt,
    });
  } catch (error) {
    console.error("[admin/certification-visibility]", error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Erreur interne du serveur.",
      },
      { status: sessionErrorStatus(error) }
    );
  }
}
