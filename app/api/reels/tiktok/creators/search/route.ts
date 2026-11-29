import { NextRequest, NextResponse } from "next/server";
import { listTikTokAdminData } from "@/lib/reels/tiktok";

export const dynamic = "force-dynamic";

let cachedData: Awaited<ReturnType<typeof listTikTokAdminData>> | null = null;
let cacheExpiresAt = 0;

async function getCachedTikTokCreators() {
  if (cachedData && Date.now() < cacheExpiresAt) return cachedData;
  cachedData = await listTikTokAdminData();
  cacheExpiresAt = Date.now() + 15_000;
  return cachedData;
}

export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get("q") || "").trim().replace(/^@+/, "").toLowerCase();
  if (query.length < 2) return NextResponse.json({ items: [] });

  try {
    const { creators, blocks } = await getCachedTikTokCreators();
    const blocked = new Set(blocks.map((item: any) => String(item.handle || "").toLowerCase()));
    const items = creators
      .filter((creator: any) => {
        const handle = String(creator.handle || "").toLowerCase();
        const name = String(creator.displayName || "").toLowerCase();
        return creator.status === "selected" && !blocked.has(handle) &&
          (handle.includes(query) || name.includes(query));
      })
      .slice(0, 30)
      .map((creator: any) => ({
        handle: creator.handle,
        displayName: creator.displayName || creator.handle,
        profileUrl: creator.profileUrl,
        avatarUrl: creator.avatarUrl || null,
        bio: creator.bio || null,
        isVerified: typeof creator.isVerified === "boolean" ? creator.isVerified : null,
        profileDataStatus: creator.profileDataStatus || "authorization_required",
      }));

    return NextResponse.json({ items }, {
      headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=45" },
    });
  } catch (error) {
    console.error("[api/reels/tiktok/creators/search]", error);
    return NextResponse.json({ error: "La recherche des créateurs TikTok est temporairement indisponible." }, { status: 502 });
  }
}
