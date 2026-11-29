import { NextResponse } from "next/server";
import { checkTikTokVideoAvailability } from "@/lib/reels/tiktok";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const result = await checkTikTokVideoAvailability(String(body.videoId || ""));
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Vérification impossible." }, { status: 400 });
  }
}
