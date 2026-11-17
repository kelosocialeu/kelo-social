import crypto from "crypto";
import { NextResponse } from "next/server";

import { callKeloId } from "@/lib/server/kelo-id-verification";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function createLoginCode(): string {
  const bytes = crypto.randomBytes(12);
  return Array.from(bytes, (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("");
}

function formatLoginCode(code: string): string {
  return code.match(/.{1,4}/g)?.join("-") || code;
}

export async function POST() {
  try {
    // Le code est également le clientState secret du challenge : Kelo ID
    // peut ainsi approuver la demande sans nouvelle colonne ni table.
    const clientState = createLoginCode();

    const response = await callKeloId(
      "/api/integrations/kelo-social/challenges",
      {
        method: "POST",
        body: JSON.stringify({
          purpose: "kelo_social_login",
          clientState,
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return NextResponse.json(
        {
          error:
            data.error ||
            "Impossible de créer le code de connexion Kelo ID.",
        },
        { status: response.status }
      );
    }

    return NextResponse.json({
      id: data.id,
      expiresAt: data.expiresAt,
      qrPayload: data.qrPayload,
      clientState,
      loginCode: formatLoginCode(clientState),
    });
  } catch (error) {
    console.error("[kelo-id/login/qr/create]", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Création de la demande de connexion impossible.",
      },
      { status: 500 }
    );
  }
}
