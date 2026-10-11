import { NextResponse } from "next/server";
import { AtpAgent } from "@atproto/api";
import { requireAdmin, createVerifiedSessionAgent, sessionErrorStatus } from "@/lib/server/verify-session";

const COLLECTION = "eu.kelosocial.identityverification";
const PDS_URL = process.env.KELO_ADMIN_PDS_URL?.trim() || process.env.NEXT_PUBLIC_ADMIN_REPO_PDS_URL?.trim() || process.env.KELO_PDS_URL?.trim() || "https://pds.kelosocial.eu";
const REPO = process.env.NEXT_PUBLIC_KELO_ADMIN_DID?.trim() || process.env.KELO_ADMIN_ATPROTO_IDENTIFIER?.trim() || "kelosocial.eu";
const TYPES = ["human","enterprise","media","university","association","institution","political-party","ai"] as const;
type VerificationType = typeof TYPES[number];

function norm(v:string){return v.trim().replace(/^@/,"").toLowerCase();}
export async function GET() {
  try {
    const agent = new AtpAgent({ service: PDS_URL });
    const records: unknown[] = [];
    let cursor: string | undefined;
    do {
      const response = await agent.api.com.atproto.repo.listRecords({ repo: REPO, collection: COLLECTION, limit: 100, cursor });
      records.push(...response.data.records.map((item) => item.value));
      cursor = response.data.cursor;
    } while (cursor);
    return NextResponse.json({ records, meta: { count: records.length, repo: REPO, fetchedAt: new Date().toISOString() } }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? `Impossible de charger les vérifications d’identité : ${error.message}` : "Impossible de charger les vérifications d’identité.", records: [] }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(request:Request){
 try{
  const body=await request.json();
  const session=body?.session, targetDid=norm(body?.targetDid||""), targetHandle=norm(body?.targetHandle||""), verificationType=body?.verificationType;
  if(!TYPES.includes(verificationType)) return NextResponse.json({error:"Type de vérification invalide."},{status:400});
  if(!targetDid||!targetHandle) return NextResponse.json({error:"Compte cible incomplet."},{status:400});
  const issuer=await requireAdmin(session);
  const agent=await createVerifiedSessionAgent(session,issuer);
  const record={$type:COLLECTION,subjectDid:targetDid,subjectHandle:targetHandle,verificationType,source:"kelo-verify",assignmentMode:"manual",issuedAt:new Date().toISOString(),issuerDid:issuer.did,issuerHandle:issuer.handle,schemaVersion:1};
  const response=await agent.api.com.atproto.repo.putRecord({repo:REPO,collection:COLLECTION,rkey:targetDid,record,validate:false});
  return NextResponse.json({success:true,record,uri:response.data.uri,cid:response.data.cid});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Impossible d’attribuer la vérification."},{status:sessionErrorStatus(error)});}
}

