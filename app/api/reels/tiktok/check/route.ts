import { NextResponse } from "next/server";
import { checkTikTokVideoAvailability } from "@/lib/reels/tiktok";

export const runtime = "nodejs";

const checkWindows = new Map<string, { startedAt: number; count: number }>();

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const ip = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const now = Date.now();
    const state = checkWindows.get(ip);
    if (!state || now - state.startedAt > 5 * 60 * 1000) checkWindows.set(ip, { startedAt: now, count: 1 });
    else if (state.count >= 30) return NextResponse.json({ error: "Trop de vérifications. Réessayez plus tard." }, { status: 429 });
    else state.count += 1;
    const result = await checkTikTokVideoAvailability(String(body.videoId || ""));
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Vérification impossible." }, { status: 400 });
  }
}
