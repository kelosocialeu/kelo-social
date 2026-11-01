import { createHmac, timingSafeEqual, createCipheriv, createDecipheriv, randomBytes, createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { createAtpAgent } from "@/lib/atproto/client";
import { discoverAccount, extractPdsUrl, resolveDidDocument } from "@/lib/atproto/discovery";
import { assertPublicHostname } from "@/lib/server/safe-host";

const DEFAULT_SCOPES = ["kelo:read", "kelo:write"];
const ACCESS_TTL = 15 * 60;
const REFRESH_TTL = 60 * 60 * 24 * 30;

type ClientMetadata = { client_id?: string; client_name?: string; redirect_uris: string[]; grant_types?: string[]; response_types?: string[]; token_endpoint_auth_method?: string; scope?: string; };
type OAuthClaims = { kind: "client" | "code" | "access" | "refresh"; exp: number; [key: string]: any; };

type McpSignupPayload = { clientId: string; redirectUri: string; responseType: string; state: string; codeChallenge: string; scope: string; did: string; handle: string; accessJwt: string; refreshJwt: string; exp: number };
const signupChallenges = new Map<string, McpSignupPayload>();

function secret() { const value = process.env.MCP_OAUTH_SECRET; if (!value || value.length < 32) throw new Error("MCP_OAUTH_SECRET doit contenir au moins 32 caractères."); return value; }
function b64(value: string) { return Buffer.from(value).toString("base64url"); }
function unb64(value: string) { return Buffer.from(value, "base64url").toString("utf8"); }
function signPayload(payload: Record<string, unknown>) { const body = b64(JSON.stringify(payload)); const signature = createHmac("sha256", secret()).update(body).digest("base64url"); return "kelo_" + body + "." + signature; }
function readSigned<T extends OAuthClaims>(token: string): T | null { try { if (!token.startsWith("kelo_")) return null; const parts = token.slice(5).split("."); const body = parts[0]; const signature = parts[1]; if (!body || !signature) return null; const expected = createHmac("sha256", secret()).update(body).digest("base64url"); const a = Buffer.from(signature); const b = Buffer.from(expected); if (a.length !== b.length || !timingSafeEqual(a, b)) return null; const payload = JSON.parse(unb64(body)) as T; if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null; return payload; } catch { return null; } }
function challengeKey() { return createHash("sha256").update(secret()).digest(); }
export function createMcpLoginChallenge(input: { identifier: string; password: string; clientId: string; redirectUri: string; responseType: string; scope: string; codeChallenge: string; state: string }) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", challengeKey(), iv);
  const payload = { ...input, exp: Math.floor(Date.now() / 1000) + 300 };
  const body = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString("base64url"), tag.toString("base64url"), body.toString("base64url")].join(".");
}
export function createMcpSignupChallenge(input: { clientId: string; redirectUri: string; responseType: string; state: string; codeChallenge: string; scope: string; did: string; handle: string; accessJwt: string; refreshJwt: string }) {
  // Ne jamais placer les JWT AT Protocol dans un cookie : leur taille peut
  // dépasser la limite navigateur et empêcher l'écran de consentement.
  const now = Math.floor(Date.now() / 1000);
  for (const [key, payload] of signupChallenges) {
    if (payload.exp < now) signupChallenges.delete(key);
  }
  const id = randomBytes(32).toString("base64url");
  signupChallenges.set(id, { ...input, exp: now + 600 });
  return id;
}

export function readMcpSignupChallenge(value: string) {
  const payload = signupChallenges.get(value);
  if (!payload || payload.exp < Math.floor(Date.now() / 1000)) {
    if (payload) signupChallenges.delete(value);
    return null;
  }
  return payload;
}

export function consumeMcpSignupChallenge(value: string) {
  const payload = readMcpSignupChallenge(value);
  if (!payload) return null;
  signupChallenges.delete(value);
  return payload;
}

export function readMcpLoginChallenge(value: string) {
  try {
    const [ivRaw, tagRaw, bodyRaw] = value.split(".");
    if (!ivRaw || !tagRaw || !bodyRaw) return null;
    const decipher = createDecipheriv("aes-256-gcm", challengeKey(), Buffer.from(ivRaw, "base64url"));
    decipher.setAuthTag(Buffer.from(tagRaw, "base64url"));
    const payload = JSON.parse(Buffer.concat([decipher.update(Buffer.from(bodyRaw, "base64url")), decipher.final()]).toString("utf8")) as { identifier: string; password: string; clientId: string; redirectUri: string; responseType: string; scope: string; codeChallenge: string; state: string; exp?: number };
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch { return null; }
}
export function mcpPublicOrigin(request: Request) {
  const fallback = process.env.NODE_ENV === "production" ? "https://kelosocial.eu" : new URL(request.url).origin;
  const configured = process.env.MCP_PUBLIC_URL || process.env.NEXT_PUBLIC_APP_URL || fallback;
  try {
    const url = new URL(configured.replace(/\/$/, ""));
    const isLocal = ["localhost", "127.0.0.1", "0.0.0.0"].includes(url.hostname) || url.hostname.endsWith(".local");
    // Render and other reverse proxies can expose an internal localhost:10000
    // origin. Never publish that internal address to OAuth clients in production.
    if (process.env.NODE_ENV === "production" && (isLocal || url.protocol !== "https:")) {
      return "https://kelosocial.eu";
    }
    return url.origin.replace(/^https:\/\/www\./i, "https://");
  } catch {
    return fallback;
  }
}

export function protectedResourceMetadata(request: Request) { const base = mcpPublicOrigin(request); return { resource: base + "/api/mcp", authorization_servers: [base], scopes_supported: DEFAULT_SCOPES, bearer_methods_supported: ["header"] }; }
export function authorizationServerMetadata(request: Request) { const base = mcpPublicOrigin(request); return { issuer: base, authorization_endpoint: base + "/api/mcp/oauth/authorize", token_endpoint: base + "/api/mcp/oauth/token", response_types_supported: ["code"], grant_types_supported: ["authorization_code", "refresh_token"], code_challenge_methods_supported: ["S256"], token_endpoint_auth_methods_supported: ["none"], scopes_supported: DEFAULT_SCOPES, client_id_metadata_document_supported: true, authorization_response_iss_parameter_supported: true, registration_endpoint: base + "/api/mcp/oauth/register", logo_uri: "https://kelosocial.sirv.com/logo.png" }; }
export function encodeClientMetadata(metadata: ClientMetadata) { return signPayload({ kind: "client", exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365 * 5, metadata }); }
export function decodeClientMetadata(clientId: string): ClientMetadata | null { const payload = readSigned<any>(clientId); return payload?.kind === "client" ? payload.metadata as ClientMetadata : null; }
function isPublicIPv4(address: string) {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) return false;
  if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  if (a === 255) return false;
  return true;
}

function isPublicIPv6(address: string) {
  const ip = address.toLowerCase().split("%")[0];
  if (ip === "::" || ip === "::1" || ip.startsWith("fc") || ip.startsWith("fd") ||
      /^fe[89ab]/.test(ip) || ip.startsWith("ff") || ip.startsWith("2001:db8:") ||
      ip.startsWith("2001:0:") || ip.startsWith("2002:") || ip.startsWith("3fff:")) return false;
  // IPv4-mapped IPv6 addresses are rejected to avoid bypassing IPv4 range checks.
  if (ip.startsWith("::ffff:")) return false;
  return true;
}

async function assertPublicMetadataUrl(value: string) {
  let url: URL;
  try { url = new URL(value); } catch { throw new Error("URL des métadonnées client invalide."); }
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443") ||
      !url.hostname || url.hostname.endsWith(".") || isIP(url.hostname) ||
      /^(localhost|.*\.(local|localhost|internal|test|invalid))$/i.test(url.hostname)) {
    throw new Error("Les métadonnées OAuth doivent être hébergées sur un domaine HTTPS public.");
  }
  let addresses: Array<{ address: string; family: number }>;
  try { addresses = await lookup(url.hostname, { all: true, verbatim: true }); }
  catch { throw new Error("Le domaine des métadonnées OAuth ne peut pas être résolu."); }
  if (!addresses.length || addresses.some(({ address, family }) =>
    family === 4 ? !isPublicIPv4(address) : family === 6 ? !isPublicIPv6(address) : true
  )) {
    throw new Error("Le domaine des métadonnées OAuth pointe vers une adresse réseau non publique.");
  }
}

export async function resolveClientMetadata(clientId: string): Promise<ClientMetadata> {
  const local = decodeClientMetadata(clientId);
  if (local) return local;
  await assertPublicMetadataUrl(clientId);
  const response = await fetch(clientId, { headers: { Accept: "application/json" }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("Impossible de récupérer les métadonnées du client MCP.");
  const declaredLength = Number(response.headers.get("content-length") || 0);
  if (declaredLength > 256 * 1024) throw new Error("Les métadonnées du client MCP sont trop volumineuses.");
  const raw = await response.text();
  if (Buffer.byteLength(raw, "utf8") > 256 * 1024) throw new Error("Les métadonnées du client MCP sont trop volumineuses.");
  let metadata: ClientMetadata;
  try { metadata = JSON.parse(raw) as ClientMetadata; }
  catch { throw new Error("Les métadonnées du client MCP ne sont pas un JSON valide."); }
  if (!Array.isArray(metadata.redirect_uris) || !metadata.redirect_uris.length || metadata.redirect_uris.length > 20 ||
      metadata.redirect_uris.some((uri: unknown) => typeof uri !== "string")) {
    throw new Error("Le client MCP doit déclarer entre 1 et 20 redirect_uri valides.");
  }
  metadata.redirect_uris.forEach((uri) => validateRedirectUri(uri));
  return { ...metadata, client_id: clientId };
}
export function validateRedirectUri(redirectUri: string) {
  if (typeof redirectUri !== "string" || redirectUri.length > 2048) throw new Error("redirect_uri invalide.");
  const url = new URL(redirectUri);
  const hostname = url.hostname.replace(/^\\[|\\]$/g, "").toLowerCase();
  if (url.username || url.password || url.hash) throw new Error("La redirect_uri ne peut contenir ni identifiants ni fragment.");
  const isLoopback = ["localhost", "127.0.0.1", "::1"].includes(hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && isLoopback)) throw new Error("La redirect_uri doit utiliser HTTPS, sauf sur une adresse de boucle locale.");
  return url;
}

export function validateRedirect(metadata: ClientMetadata, redirectUri: string) {
  if (!metadata.redirect_uris.includes(redirectUri)) throw new Error("redirect_uri non autorisée pour ce client MCP.");
  validateRedirectUri(redirectUri);
}
export function createAuthorizationCode(input: { clientId:string; redirectUri:string; codeChallenge:string; scope:string; accessJwt:string; refreshJwt:string; did:string; handle:string; pdsUrl:string; }) { return signPayload({ kind:"code", exp:Math.floor(Date.now()/1000)+300, ...input }); }
export function readAuthorizationCode(code: string) { const payload = readSigned<any>(code); return payload?.kind === "code" ? payload : null; }

// Défense anti-rejeu locale au processus. Les codes expirent après cinq minutes;
// le stockage distribué des consommations est un durcissement séparé.
const consumedAuthorizationCodes = new Map<string, number>();
export function consumeAuthorizationCode(code: string) {
  const payload = readAuthorizationCode(code);
  if (!payload) return null;
  const now = Math.floor(Date.now() / 1000);
  for (const [key, expiry] of consumedAuthorizationCodes) {
    if (expiry < now) consumedAuthorizationCodes.delete(key);
  }
  const key = createHash("sha256").update(code).digest("hex");
  if (consumedAuthorizationCodes.has(key)) return null;
  consumedAuthorizationCodes.set(key, payload.exp);
  return payload;
}
export function createAccessToken(input: { did:string; handle:string; pdsUrl:string; accessJwt:string; scope:string }) { const now=Math.floor(Date.now()/1000); return signPayload({kind:"access", exp:now+ACCESS_TTL, iat:now, ...input}); }
export function createRefreshToken(input: { did:string; handle:string; pdsUrl:string; refreshJwt:string; scope:string }) { const now=Math.floor(Date.now()/1000); return signPayload({kind:"refresh", exp:now+REFRESH_TTL, iat:now, ...input}); }
export function verifyMcpAccessToken(token:string) { const payload=readSigned<any>(token); return payload?.kind==="access" ? payload : null; }
export function verifyMcpRefreshToken(token:string) { const payload=readSigned<any>(token); return payload?.kind==="refresh" ? payload : null; }
export async function loginForMcp(identifier:string,password:string,authFactorToken?:string) {
  const normalizedIdentifier = identifier.trim().replace(/^@/, "");
  if (normalizedIdentifier.startsWith("did:web:")) {
    await assertPublicHostname(decodeURIComponent(normalizedIdentifier.slice("did:web:".length).split(":")[0]));
  } else if (!normalizedIdentifier.startsWith("did:")) {
    await assertPublicHostname(normalizedIdentifier);
  }
  const discovered=await discoverAccount(identifier);
  const agent=createAtpAgent(discovered.pdsUrl);
  await agent.login({identifier:discovered.identifier,password,...(authFactorToken ? {authFactorToken} : {})} as any);
  if(!agent.session) throw new Error("Le PDS n'a pas retourné de session.");
  const document=await resolveDidDocument(agent.session.did);
  const pdsUrl=extractPdsUrl(document);
  return {did:agent.session.did,handle:agent.session.handle,accessJwt:agent.session.accessJwt,refreshJwt:agent.session.refreshJwt,pdsUrl};
}
export async function refreshMcpUser(refreshJwt:string,pdsUrl:string,did:string) {
  const response=await fetch(pdsUrl.replace(/\/$/,"")+"/xrpc/com.atproto.server.refreshSession",{method:"POST",headers:{Authorization:"Bearer "+refreshJwt,Accept:"application/json"},cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!response.ok) throw new Error("La session Kelo Social a expiré. Reconnectez votre compte.");
  const session=await response.json();
  if(session.did!==did) throw new Error("La session renouvelée ne correspond pas au compte.");
  return {did:session.did,handle:session.handle,accessJwt:session.accessJwt,refreshJwt:session.refreshJwt,pdsUrl};
}
export function createOAuthAccessTokenResponse(user:any,scope:string) { return {access_token:createAccessToken({did:user.did,handle:user.handle,pdsUrl:user.pdsUrl,accessJwt:user.accessJwt,scope}),token_type:"Bearer",expires_in:ACCESS_TTL,scope,refresh_token:createRefreshToken({did:user.did,handle:user.handle,pdsUrl:user.pdsUrl,refreshJwt:user.refreshJwt,scope})}; }
