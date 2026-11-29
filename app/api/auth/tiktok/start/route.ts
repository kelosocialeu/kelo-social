import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import {
  getTikTokConfig,
  getTikTokScopes,
  secureCookieOptions,
  TIKTOK_REDIRECT_URI,
  TIKTOK_STATE_COOKIE,
} from "@/lib/tiktok/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const config = getTikTokConfig();
  if (!config) {
    return NextResponse.redirect(new URL("/tiktok/connect?error=not_configured", "https://kelosocial.eu"));
  }

  const state = randomBytes(32).toString("base64url");
  const authorize = new URL("https://www.tiktok.com/v2/auth/authorize/");
  authorize.searchParams.set("client_key", config.clientKey);
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("scope", getTikTokScopes());
  authorize.searchParams.set("redirect_uri", TIKTOK_REDIRECT_URI);
  authorize.searchParams.set("state", state);

  const response = NextResponse.redirect(authorize);
  response.cookies.set(TIKTOK_STATE_COOKIE, state, secureCookieOptions(600));
  response.headers.set("Cache-Control", "no-store");
  return response;
}
