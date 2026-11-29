import { NextResponse } from "next/server";
import { getTikTokVideoLikeState, setTikTokVideoLike } from "@/lib/reels/tiktok";
import { verifySession, sessionErrorStatus } from "@/lib/server/verify-session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const identity = await verifySession(body.session);
    const videoId = String(body.videoId || "");
    if (body.action === "state") {
      const state = await getTikTokVideoLikeState(videoId, identity.did);
      return NextResponse.json(state, { headers: { "Cache-Control": "no-store" } });
    }
    if (body.action === "like" || body.action === "unlike") {
      const state = await setTikTokVideoLike(videoId, identity.did, body.action === "like");
      return NextResponse.json(state, { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ error: "Action J’aime inconnue." }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Impossible d’enregistrer le J’aime." },
      { status: sessionErrorStatus(error) || 400 }
    );
  }
}
