import { NextResponse } from "next/server";

import { discoverAccount } from "@/lib/atproto/discovery";
import { checkRequestRateLimit } from "@/lib/server/request-rate-limit";
import { assertPublicHostname } from "@/lib/server/safe-host";

export const runtime = "nodejs";

function normalizeOrigin(value: string) {
  return value.trim().replace(/\/$/, "");
}

export async function POST(request: Request) {
  const rate = checkRequestRateLimit(request, "password-reset-confirm", "all", 10, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Trop de tentatives. Veuillez réessayer plus tard." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds), "Cache-Control": "no-store" } }
    );
  }
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 16 * 1024) {
    return NextResponse.json({ error: "Requête trop volumineuse." }, { status: 413 });
  }
  try {
    const body = await request.json();
    const identifier = String(body?.identifier || "").trim();
    const token = String(body?.token || "").trim();
    const password = String(body?.password || "");

    if (!token || !password) {
      return NextResponse.json(
        {
          error: "Le code reçu et le nouveau mot de passe sont obligatoires.",
        },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        {
          error:
            "Le nouveau mot de passe doit contenir au moins 8 caractères.",
        },
        { status: 400 }
      );
    }

    let pdsUrl = normalizeOrigin(
      process.env.KELO_ADMIN_PDS_URL || "https://pds.kelosocial.eu"
    );

    if (identifier) {
      const normalizedIdentifier = identifier.trim().replace(/^@/, "");
      if (normalizedIdentifier.startsWith("did:web:")) {
        await assertPublicHostname(decodeURIComponent(normalizedIdentifier.slice("did:web:".length).split(":")[0]));
      } else if (!normalizedIdentifier.startsWith("did:")) {
        await assertPublicHostname(normalizedIdentifier);
      }
      const account = await discoverAccount(identifier);
      pdsUrl = normalizeOrigin(account.pdsUrl);
    }

    const response = await fetch(
      `${pdsUrl}/xrpc/com.atproto.server.resetPassword`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ token, password }),
        cache: "no-store",
      }
    );

    if (!response.ok) {
      let message =
        "Le code est invalide, expiré ou le PDS a refusé le nouveau mot de passe.";

      try {
        const data = await response.json();
        if (typeof data?.message === "string") message = data.message;
      } catch {
        // Réponse non JSON du PDS.
      }

      return NextResponse.json(
        { error: message },
        { status: response.status }
      );
    }

    return NextResponse.json({
      success: true,
      message:
        "Votre mot de passe AT Protocol a été modifié. Vous pouvez maintenant vous connecter.",
    });
  } catch (error) {
    console.error("[password-reset/confirm]", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Réinitialisation impossible.",
      },
      { status: 500 }
    );
  }
}
