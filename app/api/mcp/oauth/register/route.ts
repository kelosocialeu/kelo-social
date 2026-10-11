import { NextResponse } from "next/server";
import { encodeClientMetadata, validateRedirectUri } from "@/lib/mcp/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (!Array.isArray(body.redirect_uris) || !body.redirect_uris.length || body.redirect_uris.length > 20) throw new Error("redirect_uris doit contenir entre 1 et 20 adresses.");
    if (body.redirect_uris.some((uri: unknown) => typeof uri !== "string") || new Set(body.redirect_uris).size !== body.redirect_uris.length) throw new Error("Chaque redirect_uri doit être une adresse distincte valide.");
    body.redirect_uris.forEach((uri: string) => validateRedirectUri(uri));
    const metadata = {
      client_name: typeof body.client_name === "string" ? body.client_name.slice(0, 200) : "Client MCP",
      redirect_uris: body.redirect_uris.map(String),
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: typeof body.scope === "string" ? [...new Set(body.scope.split(/\\s+/).filter((item: string) => item === "kelo:read" || item === "kelo:write"))].join(" ") || "kelo:read" : "kelo:read kelo:write",
    };
    return NextResponse.json({
      ...metadata,
      client_id: encodeClientMetadata(metadata),
      client_id_issued_at: Math.floor(Date.now() / 1000),
    });
  } catch (error) {
    return NextResponse.json({ error: "invalid_client_metadata", error_description: error instanceof Error ? error.message : "Enregistrement impossible." }, { status: 400 });
  }
}
