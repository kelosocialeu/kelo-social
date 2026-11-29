import { NextResponse } from "next/server";
import { addTikTokVideo, listTikTokAdminData, removeTikTokCreator, removeTikTokVideo, setTikTokCreatorBlock, upsertTikTokCreator } from "@/lib/reels/tiktok";
import { requireAdmin, sessionErrorStatus } from "@/lib/server/verify-session";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const body = await request.json();
    await requireAdmin(body.session);
    return NextResponse.json(await listTikTokAdminData(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Accès refusé." }, { status: sessionErrorStatus(error) });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const identity = await requireAdmin(body.session);
    if (body.action === "list") return NextResponse.json(await listTikTokAdminData(), { headers: { "Cache-Control": "no-store" } });\n    if (body.action === "creator") return NextResponse.json({ creator: await upsertTikTokCreator(body.handle, "selected") }, { status: 201 });
    if (body.action === "video") return NextResponse.json({ video: await addTikTokVideo(body.url, "curated", identity.did) }, { status: 201 });
    if (body.action === "block") return NextResponse.json(await setTikTokCreatorBlock(body.handle, true), { status: 201 });
    throw new Error("Action TikTok inconnue.");
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Modification impossible." }, { status: sessionErrorStatus(error) || 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    const body = await request.json();
    await requireAdmin(body.session);
    if (body.action === "video") await removeTikTokVideo(String(body.id || ""));
    else if (body.action === "creator") await removeTikTokCreator(String(body.handle || ""));    } else if (body.action === "unblock") await setTikTokCreatorBlock(body.handle, false);
    else throw new Error("Action TikTok inconnue.");
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Suppression impossible." }, { status: sessionErrorStatus(error) || 400 });
  }
}
