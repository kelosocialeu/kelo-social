import "server-only";

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// OAuth Web Login Kit must always return to the production HTTPS callback.
// Never let a stale Render value (for example localhost) redirect real users off-site.
export const TIKTOK_REDIRECT_URI = "https://kelosocial.eu/api/auth/tiktok/callback";
export const TIKTOK_SESSION_COOKIE = "kelo_tiktok_demo";
export const TIKTOK_STATE_COOKIE = "kelo_tiktok_oauth_state";

export function getTikTokConfig() {
  const clientKey = process.env.TIKTOK_CLIENT_KEY?.trim();
  const clientSecret = process.env.TIKTOK_CLIENT_SECRET?.trim();
  if (!clientKey || !clientSecret) return null;
  return { clientKey, clientSecret };
}

export function getTikTokScopes() {
  const configured = process.env.TIKTOK_SCOPES?.trim();
  return configured || "user.info.basic,user.info.profile,video.list";
}

function encryptionKey() {
  const secret = process.env.TIKTOK_SESSION_SECRET?.trim();
  if (!secret) throw new Error("TIKTOK_SESSION_SECRET is missing.");
  return createHash("sha256").update(secret).digest();
}

export function encryptTikTokDemoSession(value: unknown) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

export function decryptTikTokDemoSession<T>(value: string): T | null {
  try {
    const payload = Buffer.from(value, "base64url");
    if (payload.length < 29 || payload.length > 3800) return null;
    const iv = payload.subarray(0, 12);
    const tag = payload.subarray(12, 28);
    const encrypted = payload.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
    decipher.setAuthTag(tag);
    const clear = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
    return JSON.parse(clear) as T;
  } catch {
    return null;
  }
}

export function secureCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}
