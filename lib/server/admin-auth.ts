import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import QRCode from "qrcode";

export const ADMIN_PREAUTH_COOKIE = "kelo_admin_preauth";
export const ADMIN_SESSION_COOKIE = "kelo_admin_session";
type Token = { purpose: "preauth" | "session"; did: string; exp: number };

function secret() {
  const value = process.env.ADMIN_SESSION_SECRET?.trim() || "";
  if (value.length < 32) throw new Error("ADMIN_SESSION_SECRET doit contenir au moins 32 caractères.");
  return value;
}
function equal(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
function signature(value: string) {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}
export function createAdminToken(purpose: Token["purpose"], did: string) {
  const payload: Token = { purpose, did, exp: Math.floor(Date.now()/1000) + (purpose === "preauth" ? 300 : 28800) };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return encoded + "." + signature(encoded);
}
export function verifyAdminToken(token: string | undefined, purpose: Token["purpose"], did?: string): Token | null {
  if (!token || token.length > 2048) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  try {
    if (!equal(parts[1], signature(parts[0]))) return null;
    const payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")) as Token;
    if (payload.purpose !== purpose || typeof payload.did !== "string" || !Number.isInteger(payload.exp) || payload.exp <= Math.floor(Date.now()/1000)) return null;
    if (did && payload.did !== did) return null;
    return payload;
  } catch { return null; }
}
export function verifyAdminPassword(value: unknown) {
  const expected = process.env.ADMIN_PASSWORD || "";
  return !!expected && typeof value === "string" && value.length <= 1024 && equal(value, expected);
}
function decodeBase32(value: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const clean = value.toUpperCase().replace(/[\s=-]/g, "");
  if (!clean || !/^[A-Z2-7]+$/.test(clean)) throw new Error("ADMIN_TOTP_SECRET doit être une clé Base32 valide.");
  let bits = "";
  for (const char of clean) bits += alphabet.indexOf(char).toString(2).padStart(5,"0");
  const bytes: number[] = [];
  for (let i=0;i+8<=bits.length;i+=8) bytes.push(parseInt(bits.slice(i,i+8),2));
  return Buffer.from(bytes);
}
export function verifyAdminTotp(code: unknown) {
  const value = process.env.ADMIN_TOTP_SECRET?.trim() || "";
  if (!value || typeof code !== "string" || !/^\d{6}$/.test(code)) return false;
  let key: Buffer;
  try { key = decodeBase32(value); } catch { return false; }
  const now = Math.floor(Date.now()/30000);
  for (let offset=-1;offset<=1;offset++) {
    const msg=Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(now+offset));
    const digest=createHmac("sha1",key).update(msg).digest();
    const i=digest[digest.length-1]&15;
    const n=((digest[i]&127)<<24)|((digest[i+1]&255)<<16)|((digest[i+2]&255)<<8)|(digest[i+3]&255);
    if (equal(code,String(n%1000000).padStart(6,"0"))) return true;
  }
  return false;
}
export async function hasAdminSession(did: string) {
  const store=await cookies();
  return !!verifyAdminToken(store.get(ADMIN_SESSION_COOKIE)?.value,"session",did);
}
export async function hasAdminPreauth(did: string) {
  const store=await cookies();
  return !!verifyAdminToken(store.get(ADMIN_PREAUTH_COOKIE)?.value,"preauth",did);
}
export async function createAdminTotpQr(handle: string) {
  const value=process.env.ADMIN_TOTP_SECRET?.trim() || "";
  if (!value) throw new Error("ADMIN_TOTP_SECRET n’est pas encore configuré dans Render.");
  decodeBase32(value);
  const label=encodeURIComponent("Kelo Social:"+handle);
  const uri="otpauth://totp/"+label+"?secret="+encodeURIComponent(value)+"&issuer=Kelo%20Social&algorithm=SHA1&digits=6&period=30";
  return QRCode.toDataURL(uri,{errorCorrectionLevel:"M",margin:2,width:240});
}
export const adminCookieOptions = { httpOnly:true, secure:process.env.NODE_ENV==="production", sameSite:"strict" as const, path:"/" };
