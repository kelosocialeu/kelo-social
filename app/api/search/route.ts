import { NextRequest, NextResponse } from "next/server";
import { searchAuthorizedTikTokCreators } from "@/lib/reels/tiktok";

const APPVIEWS = [
  "https://api.bsky.app/xrpc",
  "https://public.api.bsky.app/xrpc",
];

const SEARCH_CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=20, stale-while-revalidate=60",
};

function normalize(value: string | null) {
  return (value || "").trim();
}

function normalizeActorQuery(query: string) {
  return query.replace(/^@+/, "").trim();
}

function boundedLimit(raw: string | null) {
  const parsed = Number(raw || 50);
  if (!Number.isFinite(parsed)) return 50;
  return Math.min(Math.max(Math.floor(parsed), 1), 100);
}

async function fetchJsonFromAppView(path: string, params: URLSearchParams) {
  let lastStatus = 502;
  let lastMessage = "AppView indisponible";

  for (const base of APPVIEWS) {
    const url = new URL(`${base}/${path}`);
    params.forEach((value, key) => url.searchParams.set(key, value));

    try {
      const response = await fetch(url.toString(), {
        headers: {
          Accept: "application/json",
          "User-Agent": "KeloSocial/1.0 (+https://kelosocial.eu)",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      });

      const data = await response.json().catch(() => ({}));
      if (response.ok) return data;

      lastStatus = response.status;
      lastMessage =
        typeof data?.message === "string"
          ? data.message
          : `AppView search failed (${response.status})`;
    } catch (error) {
      lastMessage = error instanceof Error ? error.message : "AppView indisponible";
    }
  }

  const error = new Error(lastMessage) as Error & { status?: number };
  error.status = lastStatus;
  throw error;
}

async function searchPosts(query: string, limit: number, cursor: string) {
  const params = new URLSearchParams({
    q: query,
    limit: String(limit),
    sort: "latest",
  });

  // L'AppView publique bloque la pagination searchPosts par cursor (403).
  // On utilise donc le timestamp du dernier résultat comme borne exclusive.
  if (cursor) {
    const timestamp = new Date(cursor);
    if (!Number.isNaN(timestamp.getTime())) {
      params.set("until", timestamp.toISOString());
    }
  }

  const data = await fetchJsonFromAppView("app.bsky.feed.searchPosts", params);
  const items = Array.isArray(data.posts) ? data.posts : [];
  const lastPost = items[items.length - 1];
  const lastCreatedAt = lastPost?.record?.createdAt;

  return {
    items,
    cursor: typeof lastCreatedAt === "string" && !Number.isNaN(Date.parse(lastCreatedAt))
      ? new Date(lastCreatedAt).toISOString()
      : null,
  };
}

export async function GET(request: NextRequest) {
  const query = normalize(request.nextUrl.searchParams.get("q"));
  const type = normalize(request.nextUrl.searchParams.get("type"));
  const cursor = normalize(request.nextUrl.searchParams.get("cursor"));
  const limit = boundedLimit(request.nextUrl.searchParams.get("limit"));

  if (type !== "accounts" && type !== "posts") {
    return NextResponse.json({ error: "Type de recherche invalide." }, { status: 400 });
  }

  if (query.length < 2) {
    return NextResponse.json({ items: [], cursor: null }, { headers: SEARCH_CACHE_HEADERS });
  }

  try {
    if (type === "accounts") {
      const params = new URLSearchParams({
        q: normalizeActorQuery(query),
        limit: String(limit),
      });
      if (cursor) params.set("cursor", cursor);

      // Une seule recherche publique : comptes AT Protocol et créateurs TikTok.
      // Les deux sources sont isolées pour qu'une panne de l'une ne masque pas l'autre.
      const [atprotoResult, tiktokResult] = await Promise.allSettled([
        fetchJsonFromAppView("app.bsky.actor.searchActors", params),
        searchAuthorizedTikTokCreators(normalizeActorQuery(query)),
      ]);

      const warnings: string[] = [];
      const atprotoActors = atprotoResult.status === "fulfilled"
        ? (Array.isArray(atprotoResult.value.actors) ? atprotoResult.value.actors : [])
        : [];
      const tiktokActors = tiktokResult.status === "fulfilled"
        ? tiktokResult.value.map((creator) => ({
            did: creator.did,
            handle: creator.handle,
            displayName: creator.displayName,
            avatar: creator.avatar,
            description: "",
            platform: "tiktok" as const,
            profileUrl: creator.profileUrl,
            profileDataStatus: creator.profileDataStatus,
          }))
        : [];

      if (atprotoResult.status === "rejected") {
        console.error("[api/search] AT Protocol account search failed:", atprotoResult.reason);
        warnings.push("La recherche AT Protocol est temporairement indisponible.");
      }
      if (tiktokResult.status === "rejected") {
        console.error("[api/search] TikTok account search failed:", tiktokResult.reason);
        warnings.push("La recherche des créateurs TikTok est temporairement indisponible.");
      }

      if (atprotoResult.status === "rejected" && tiktokResult.status === "rejected") {
        return NextResponse.json(
          { error: "La recherche de comptes est temporairement indisponible.", warnings },
          { status: 502, headers: { "Cache-Control": "no-store" } },
        );
      }

      const items = [...atprotoActors, ...tiktokActors].sort((a: any, b: any) => {
        const score = (actor: any) => {
          const handle = String(actor.handle || "").toLowerCase();
          const name = String(actor.displayName || "").toLowerCase();
          const normalized = normalizeActorQuery(query).toLowerCase();
          if (handle === normalized) return 0;
          if (handle.startsWith(normalized)) return 1;
          if (name.startsWith(normalized)) return 2;
          return 3;
        };
        return score(a) - score(b);
      });

      return NextResponse.json(
        {
          items,
          cursor: atprotoResult.status === "fulfilled" && typeof atprotoResult.value.cursor === "string"
            ? atprotoResult.value.cursor
            : null,
          warnings,
        },
        { headers: SEARCH_CACHE_HEADERS },
      );
    }

    const result = await searchPosts(query, limit, cursor);
    return NextResponse.json(result, { headers: SEARCH_CACHE_HEADERS });
  } catch (error) {
    console.error("[api/search]", { type, query, error });

    const upstreamStatus =
      error && typeof error === "object" && "status" in error
        ? Number((error as { status?: number }).status || 0)
        : 0;

    return NextResponse.json(
      {
        error:
          type === "posts"
            ? "La recherche de publications est temporairement indisponible."
            : "La recherche de comptes est temporairement indisponible.",
        upstreamStatus: upstreamStatus || undefined,
      },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
