import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_GIF_BYTES = 10 * 1024 * 1024;

export async function GET(request: NextRequest) {
  const rawUrl = request.nextUrl.searchParams.get("url");
  if (!rawUrl) return NextResponse.json({ error: "MISSING_URL" }, { status: 400 });

  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: "INVALID_URL" }, { status: 400 });
  }

  const isAllowedHost = url.protocol === "https:" &&
    (url.hostname === "giphy.com" || url.hostname.endsWith(".giphy.com"));
  if (!isAllowedHost) return NextResponse.json({ error: "URL_NOT_ALLOWED" }, { status: 400 });

  try {
    const response = await fetch(url, {
      headers: { Accept: "image/gif" },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return NextResponse.json({ error: "GIF_DOWNLOAD_FAILED" }, { status: 502 });

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.toLowerCase().includes("image/gif")) {
      return NextResponse.json({ error: "NOT_A_GIF" }, { status: 415 });
    }

    const declaredSize = Number(response.headers.get("content-length") || 0);
    if (declaredSize > MAX_GIF_BYTES) return NextResponse.json({ error: "GIF_TOO_LARGE" }, { status: 413 });

    const bytes = await response.arrayBuffer();
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_GIF_BYTES) {
      return NextResponse.json({ error: "GIF_TOO_LARGE_OR_EMPTY" }, { status: 413 });
    }

    return new NextResponse(bytes, {
      headers: {
        "Content-Type": "image/gif",
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("GIF media proxy failed:", error);
    return NextResponse.json({ error: "GIF_DOWNLOAD_FAILED" }, { status: 502 });
  }
}
