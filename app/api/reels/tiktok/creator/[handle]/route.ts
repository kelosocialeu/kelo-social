import { NextResponse } from "next/server";
import { getTikTokCreatorProfile } from "@/lib/reels/tiktok";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ handle: string }> }
) {
  try {
    const { handle } = await context.params;
    const profile = await getTikTokCreatorProfile(decodeURIComponent(handle));
    if (!profile) {
      return NextResponse.json({ error: "Ce créateur TikTok n’est pas disponible sur Kelo Social." }, { status: 404 });
    }
    return NextResponse.json(profile, {
      headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=120" },
    });
  } catch (error) {
    console.error("[reels/tiktok/creator] lecture impossible", error);
    return NextResponse.json({ error: "Impossible de charger ce profil TikTok." }, { status: 500 });
  }
}
