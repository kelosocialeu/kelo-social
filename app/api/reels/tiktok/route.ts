import { NextResponse } from "next/server";
import { addTikTokVideo, listTikTokVideos } from "@/lib/reels/tiktok";
import { verifySession } from "@/lib/server/verify-session";

export const runtime = "nodejs";

const submissionWindows = new Map<string, { startedAt: number; count: number }>();

export async function GET() {
  try {
    const videos = await listTikTokVideos();
    return NextResponse.json({ videos }, { headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=120" } });
  } catch (error) {
    console.error("[reels/tiktok] lecture impossible", error);
    return NextResponse.json({ videos: [], warning: "TikTok temporairement indisponible." }, { status: 200 });
  }
}

export async function POST() {
  return NextResponse.json(
    { error: "Les vidéos TikTok sont ajoutées exclusivement par Kelo Modération." },
    { status: 403, headers: { "Cache-Control": "no-store" } }
  );
}
