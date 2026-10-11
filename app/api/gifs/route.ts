import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type GiphyGif = {
  id: string;
  title?: string;
  images?: {
    fixed_width?: { url?: string };
    preview_gif?: { url?: string };
    original?: { url?: string };
  };
  alt_text?: string;
};

export async function GET(request: NextRequest) {
  const apiKey = process.env.GIPHY_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "GIF_BANK_NOT_CONFIGURED", message: "La banque de GIF doit être configurée par l’administrateur." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const query = (request.nextUrl.searchParams.get("q") || "").trim().slice(0, 100);
  const requestedLimit = Number(request.nextUrl.searchParams.get("limit") || 24);
  const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(Math.floor(requestedLimit), 1), 30) : 24;
  const endpoint = query ? "search" : "trending";
  const params = new URLSearchParams({
    api_key: apiKey,
    limit: String(limit),
    rating: "pg-13",
    lang: "fr",
  });
  if (query) params.set("q", query);

  try {
    const response = await fetch(`https://api.giphy.com/v1/gifs/${endpoint}?${params.toString()}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      console.error("GIPHY API returned status", response.status);
      return NextResponse.json({ error: "GIF_PROVIDER_ERROR", message: "La banque de GIF est temporairement indisponible." }, { status: 502 });
    }

    const payload = await response.json() as { data?: GiphyGif[] };
    const gifs = (payload.data || []).flatMap((gif) => {
      const previewUrl = gif.images?.fixed_width?.url || gif.images?.preview_gif?.url;
      const downloadUrl = gif.images?.original?.url || gif.images?.fixed_width?.url;
      if (!gif.id || !previewUrl || !downloadUrl) return [];
      return [{
        id: gif.id,
        title: (gif.title || gif.alt_text || "GIF").slice(0, 160),
        previewUrl,
        downloadUrl,
      }];
    });

    return NextResponse.json({ gifs }, {
      headers: { "Cache-Control": "private, max-age=30, stale-while-revalidate=60" },
    });
  } catch (error) {
    console.error("GIF bank request failed:", error);
    return NextResponse.json({ error: "GIF_PROVIDER_ERROR", message: "Impossible de charger les GIF pour le moment." }, { status: 502 });
  }
}
