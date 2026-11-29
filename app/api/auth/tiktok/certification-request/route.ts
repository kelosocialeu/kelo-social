import { NextRequest, NextResponse } from "next/server";
import { decryptTikTokDemoSession, TIKTOK_SESSION_COOKIE } from "@/lib/tiktok/oauth";
import { getTikTokCertificationRequest, requestTikTokCertification } from "@/lib/reels/tiktok";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TikTokSession = {
  profile?: {
    openId?: string;
    displayName?: string;
    avatarUrl?: string | null;
    bio?: string;
    profileUrl?: string | null;
    isVerified?: boolean | null;
  };
};

function readTikTokSession(request: NextRequest) {
  const value = request.cookies.get(TIKTOK_SESSION_COOKIE)?.value;
  if (!value) return null;
  const session = decryptTikTokDemoSession<TikTokSession>(value);
  if (!session?.profile?.openId) return null;
  return session.profile;
}

export async function GET(request: NextRequest) {
  const profile = readTikTokSession(request);
  if (!profile?.openId) {
    return NextResponse.json({ error: "Connecte d’abord ton compte TikTok." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const certification = await getTikTokCertificationRequest(profile.openId);
    return NextResponse.json({ certification }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[tiktok/certification-request] status", error);
    return NextResponse.json({ error: "Impossible de vérifier la demande de certification." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const profile = readTikTokSession(request);
  if (!profile?.openId) {
    return NextResponse.json({ error: "Connecte d’abord ton compte TikTok." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const certification = await requestTikTokCertification({
      openId: profile.openId,
      username: typeof (profile as any).username === "string" ? (profile as any).username : undefined,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      bio: profile.bio,
      profileUrl: profile.profileUrl,
      isVerified: profile.isVerified,
    });
    return NextResponse.json({ certification }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Impossible d’envoyer la demande." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
}
