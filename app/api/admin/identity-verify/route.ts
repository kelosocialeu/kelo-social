import { NextResponse } from "next/server";
import { createVerifiedSessionAgent, requireAdmin, sessionErrorStatus } from "@/lib/server/verify-session";

import {
  IDENTITY_VERIFICATION_COLLECTION,
  IdentityVerificationType,
  IdentityVerificationSource,
  IdentityVerificationAssignmentMode,
} from "@/lib/atproto/identity-verifications";

function isVerificationType(value: unknown): value is IdentityVerificationType {
  return ["human", "enterprise", "media", "university", "association", "institution", "political-party", "ai"].includes(String(value));
}

function isVerificationSource(value: unknown): value is IdentityVerificationSource {
  return value === "kelo-id" || value === "kelo-verify";
}

function isAssignmentMode(value: unknown): value is IdentityVerificationAssignmentMode {
  return value === "automatic" || value === "manual";
}

export async function POST(request: Request) {
  try {
    const {
      session,
      targetHandle,
      verificationType,
      source,
      assignmentMode,
      remove,
    } = await request.json();

    const identity = await requireAdmin(session);
    const agent = await createVerifiedSessionAgent(session, identity);
    const verifiedHandle = identity.handle;
    const adminDid = identity.did;

    if (!isVerificationType(verificationType) || !isVerificationSource(source) || !isAssignmentMode(assignmentMode)) {
      return NextResponse.json({ error: "Type de vérification invalide." }, { status: 400 });
    }

    const cleanHandle = targetHandle
      .trim()
      .replace(/^@/, "");

    const resolved =
      await agent.api.com.atproto.identity.resolveHandle({
        handle: cleanHandle,
      });

    const subjectDid = resolved.data.did;

    if (remove === true) {
      try {
        await agent.api.com.atproto.repo.deleteRecord({
          repo: adminDid,
          collection: IDENTITY_VERIFICATION_COLLECTION,
          rkey: subjectDid,
        });
      } catch {}

      return NextResponse.json({
        success: true,
      });
    }

    await agent.api.com.atproto.repo.putRecord({
      repo: adminDid,
      collection: IDENTITY_VERIFICATION_COLLECTION,
      rkey: subjectDid,
      record: {
        $type: IDENTITY_VERIFICATION_COLLECTION,
        subjectDid,
        subjectHandle: cleanHandle,
        verificationType,
        source,
        assignmentMode,
        issuedAt: new Date().toISOString(),
        issuerDid: adminDid,
        issuerHandle: verifiedHandle,
        schemaVersion: 1,
      },
      validate: false,
    });

    return NextResponse.json({
      success: true,
    });
  } catch (error: any) {
    console.error(error);

    return NextResponse.json(
      {
        error: error.message || "Erreur serveur.",
      },
      {
        status: sessionErrorStatus(error),
      }
    );
  }
}
