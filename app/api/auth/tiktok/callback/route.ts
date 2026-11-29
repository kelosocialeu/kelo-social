import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { saveAuthorizedTikTokCreator } from "@/lib/reels/tiktok";
import {
  encryptTikTokDemoSession,
  getTikTokConfig,
  secureCookieOptions,
  TIKTOK_REDIRECT_URI,
  TIKTOK_SESSION_COOKIE,
  TIKTOK_STATE_COOKIE,
} from "@/lib/tiktok/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TikTokProfile = {
  open_id: string;
  username?: string;
  display_name?: string;
  avatar_url?: string;
  bio_description?: string;
  profile_deep_link?: string;
  is_verified?: boolean;
};

type TikTokVideo = {
  id: string;
  title?: string;
  video_description?: string;
  embed_link?: string;
  share_url?: string;
};

function redirectToPage(_request: NextRequest, query: string) {
  return NextResponse.redirect(new URL(`/tiktok/connect${query}`, "https://kelosocial.eu"));
}

export async function GET(request: NextRequest) {
  const config = getTikTokConfig();
  const code = request.nextUrl.searchParams.get("code");
  const returnedState = request.nextUrl.searchParams.get("state") || "";
  const savedState = request.cookies.get(TIKTOK_STATE_COOKIE)?.value || "";

  if (!config) return redirectToPage(request, "?error=not_configured");
  if (request.nextUrl.searchParams.has("error")) return redirectToPage(request, "?error=authorization_denied");
  if (!code || !savedState || !returnedState) return redirectToPage(request, "?error=invalid_callback");

  const expected = Buffer.from(savedState);
  const actual = Buffer.from(returnedState);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return redirectToPage(request, "?error=state_mismatch");
  }

  try {
    const tokenResponse = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "Cache-Control": "no-store" },
      body: new URLSearchParams({
        client_key: config.clientKey,
        client_secret: config.clientSecret,
        code,
        grant_type: "authorization_code",
        redirect_uri: TIKTOK_REDIRECT_URI,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    const tokenPayload = await tokenResponse.json() as {
      access_token?: string;
      scope?: string;
      error?: string;
      data?: { access_token?: string; scope?: string; open_id?: string; error?: string };
    };
    const accessToken = tokenPayload.data?.access_token || tokenPayload.access_token;
    if (!tokenResponse.ok || !accessToken) {
      console.error("[TikTok OAuth] Token exchange failed", tokenPayload.error || tokenPayload.data?.error || tokenResponse.status);
      return redirectToPage(request, "?error=token_exchange");
    }

    const grantedScopes = (tokenPayload.data?.scope || tokenPayload.scope || "").split(",").filter(Boolean);
    const profileResponse = await fetch(
      "https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url",
      { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store", signal: AbortSignal.timeout(10000) },
    );
    const profilePayload = await profileResponse.json() as { data?: { user?: TikTokProfile }; error?: { code?: string } };
    const profile = profilePayload.data?.user;
    if (!profileResponse.ok || !profile?.open_id) {
      console.error("[TikTok OAuth] Basic user info failed", profilePayload.error?.code || profileResponse.status);
      return redirectToPage(request, "?error=profile_unavailable");
    }

    if (grantedScopes.includes("user.info.profile")) {
      try {
        const extendedResponse = await fetch(
          "https://open.tiktokapis.com/v2/user/info/?fields=username,bio_description,profile_deep_link,is_verified",
          { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store", signal: AbortSignal.timeout(8000) },
        );
        const extendedPayload = await extendedResponse.json() as { data?: { user?: Partial<TikTokProfile> } };
        if (extendedResponse.ok && extendedPayload.data?.user) Object.assign(profile, extendedPayload.data.user);
      } catch (error) {
        console.warn("[TikTok OAuth] Extended profile fields unavailable", error);
      }
    }

    let videos: TikTokVideo[] = [];
    if (grantedScopes.includes("video.list")) {
      try {
        const videoResponse = await fetch(
          "https://open.tiktokapis.com/v2/video/list/?fields=id,title,video_description,embed_link,share_url",
          {
            method: "POST",
            headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
            body: JSON.stringify({ max_count: 3 }),
            cache: "no-store",
            signal: AbortSignal.timeout(10000),
          },
        );
        const videoPayload = await videoResponse.json() as { data?: { videos?: TikTokVideo[] }; error?: { code?: string } };
        if (videoResponse.ok) videos = (videoPayload.data?.videos || []).slice(0, 3).map((video) => ({
          id: String(video.id || ""),
          title: String(video.title || video.video_description || "Vidéo TikTok").slice(0, 100),
          embed_link: typeof video.embed_link === "string" ? video.embed_link : undefined,
          share_url: typeof video.share_url === "string" ? video.share_url : undefined,
        })).filter((video) => /^\d{8,25}$/.test(video.id));
        else console.warn("[TikTok OAuth] Video list unavailable", videoPayload.error?.code || videoResponse.status);
      } catch (error) {
        console.warn("[TikTok OAuth] Video list request failed", error);
      }
    }

    // Store the creator's explicit TikTok authorization in the Kelo PDS repository
    // so Kelo Modération can display the authorized account after this browser session ends.
    try {
      await saveAuthorizedTikTokCreator({
        username: profile.username,
        profileUrl: profile.profile_deep_link,
        displayName: profile.display_name,
        avatarUrl: profile.avatar_url,
        bio: profile.bio_description,
        isVerified: profile.is_verified,
        openId: profile.open_id,
        scopes: grantedScopes,
      });
    } catch (error) {
      console.error("[TikTok OAuth] Could not sync authorized creator to Kelo PDS", error);
      return redirectToPage(request, "?error=moderation_sync");
    }

    const session = {
      profile: {
        openId: profile.open_id,
        username: typeof profile.username === "string" ? profile.username : null,
        displayName: String(profile.display_name || "Compte TikTok").slice(0, 80),
        avatarUrl: typeof profile.avatar_url === "string" ? profile.avatar_url : null,
        bio: String(profile.bio_description || "").slice(0, 180),
        profileUrl: typeof profile.profile_deep_link === "string" ? profile.profile_deep_link : null,
        isVerified: typeof profile.is_verified === "boolean" ? profile.is_verified : null,
      },
      videos,
      scopes: grantedScopes,
      connectedAt: new Date().toISOString(),
    };

    let encoded = encryptTikTokDemoSession(session);
    while (Buffer.byteLength(encoded) > 3800 && videos.length) {
      videos = videos.slice(0, -1);
      encoded = encryptTikTokDemoSession({ ...session, videos });
    }
    const response = redirectToPage(request, "?connected=1");
    response.cookies.set(TIKTOK_SESSION_COOKIE, encoded, secureCookieOptions(1800));
    response.cookies.set(TIKTOK_STATE_COOKIE, "", secureCookieOptions(0));
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("[TikTok OAuth] Callback failed", error);
    return redirectToPage(request, "?error=connection_failed");
  }
}
