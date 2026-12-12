import { NextResponse } from "next/server";
import { ADMIN_PREAUTH_COOKIE, ADMIN_SESSION_COOKIE, adminCookieOptions } from "@/lib/server/admin-auth";

export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_SESSION_COOKIE, "", { ...adminCookieOptions, maxAge: 0 });
  response.cookies.set(ADMIN_PREAUTH_COOKIE, "", { ...adminCookieOptions, maxAge: 0 });
  return response;
}
