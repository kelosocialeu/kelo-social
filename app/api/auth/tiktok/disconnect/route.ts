import { NextResponse } from "next/server";
import { secureCookieOptions, TIKTOK_SESSION_COOKIE, TIKTOK_STATE_COOKIE } from "@/lib/tiktok/oauth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const response = NextResponse.json({ success: true });
  response.cookies.set(TIKTOK_SESSION_COOKIE, "", secureCookieOptions(0));
  response.cookies.set(TIKTOK_STATE_COOKIE, "", secureCookieOptions(0));
  response.headers.set("Cache-Control", "no-store");
  return response;
}
