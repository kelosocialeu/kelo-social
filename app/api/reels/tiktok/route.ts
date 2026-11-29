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

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const identity = await verifySession(body.session);
    const now = Date.now();
    const windowState = submissionWindows.get(identity.did);
    if (!windowState || now - windowState.startedAt > 10 * 60 * 1000) submissionWindows.set(identity.did, { startedAt: now, count: 1 });
    else if (windowState.count >= 8) return NextResponse.json({ error: "Vous avez atteint la limite temporaire de liens TikTok. Réessayez dans quelques minutes." }, { status: 429 });
    else windowState.count += 1;
    const video = await addTikTokVideo(body.url, "community", identity.did);
    return NextResponse.json({ video }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Impossible d’ajouter cette vidéo." }, { status: 400 });
  }
}
