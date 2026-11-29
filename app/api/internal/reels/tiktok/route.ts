import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { addTikTokVideo, listTikTokAdminData, removeTikTokCreator, removeTikTokVideo, setTikTokCreatorBlock, upsertTikTokCreator, upsertTikTokCreators } from "@/lib/reels/tiktok";

export const runtime = "nodejs";

function authorized(request: Request) {
  const configured = process.env.KELO_REELS_ADMIN_TOKEN || "";
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  const expected = Buffer.from(configured);
  const actual = Buffer.from(supplied);
  if (expected.length < 32 || actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Accès refusé." }, { status: 401 });
  try {
    return NextResponse.json(await listTikTokAdminData(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Lecture impossible." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Accès refusé." }, { status: 401 });
  try {
    const body = await request.json();
    if (body.action === "creator") return NextResponse.json({ creator: await upsertTikTokCreator(body.handle, "selected") }, { status: 201 });
    if (body.action === "creators") return NextResponse.json(await upsertTikTokCreators(body.handles, "selected"), { status: 201 });
    if (body.action === "video") return NextResponse.json({ video: await addTikTokVideo(body.url, "curated", "mod.kelosocial.eu") }, { status: 201 });
    if (body.action === "block") return NextResponse.json(await setTikTokCreatorBlock(body.handle, true), { status: 201 });
    throw new Error("Action TikTok inconnue.");
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Modification impossible." }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Accès refusé." }, { status: 401 });
  try {
    const body = await request.json();
    if (body.action === "video") await removeTikTokVideo(String(body.id || ""));
    else if (body.action === "creator") await removeTikTokCreator(String(body.handle || ""));
    else if (body.action === "unblock") await setTikTokCreatorBlock(body.handle, false);
    else throw new Error("Action TikTok inconnue.");
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Suppression impossible." }, { status: 400 });
  }
}
