import { NextRequest, NextResponse } from "next/server";
import { decryptTikTokDemoSession, TIKTOK_SESSION_COOKIE } from "@/lib/tiktok/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const value = request.cookies.get(TIKTOK_SESSION_COOKIE)?.value;
  if (!value) return NextResponse.json({ connected: false }, { headers: { "Cache-Control": "no-store" } });
  const session = decryptTikTokDemoSession<{
    profile: Record<string, unknown>;
    videos: Array<Record<string, unknown>>;
    scopes: string[];
    connectedAt: string;
  }>(value);
  if (!session) return NextResponse.json({ connected: false }, { headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ connected: true, ...session }, { headers: { "Cache-Control": "no-store" } });
}
