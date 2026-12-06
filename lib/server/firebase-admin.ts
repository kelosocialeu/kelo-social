import "server-only";

import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, FieldValue, Timestamp, type DocumentReference } from "firebase-admin/firestore";
import { createHash } from "node:crypto";

const COLLECTION = "push_tokens";
const MAX_TOKENS_PER_DID = 5;

type PushTokenRecord = {
  did: string;
  token: string;
  platform: "android";
  createdAt?: Timestamp;
  lastSeenAt?: Timestamp;
};

type FirebaseGlobal = typeof globalThis & {
  __keloFirebaseAdminApp?: App;
};

function readServiceAccount(): Record<string, unknown> {
  const configured = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!configured) throw new Error("Firebase Admin non configuré.");
  let parsed: unknown;
  try {
    const json = configured.startsWith("{")
      ? configured
      : Buffer.from(configured, "base64").toString("utf8");
    parsed = JSON.parse(json);
  } catch {
    throw new Error("Configuration Firebase Admin invalide.");
  }
  if (!parsed || typeof parsed !== "object") throw new Error("Configuration Firebase Admin invalide.");
  const account = parsed as Record<string, unknown>;
  if (
    account.project_id !== "kelo-social-53223" ||
    typeof account.client_email !== "string" ||
    typeof account.private_key !== "string"
  ) throw new Error("Configuration Firebase Admin incomplète.");
  return account;
}

function getAdminApp(): App {
  const shared = globalThis as FirebaseGlobal;
  if (shared.__keloFirebaseAdminApp) return shared.__keloFirebaseAdminApp;
  const existing = getApps().find((candidate) => candidate.name === "kelo-push-admin");
  const account = readServiceAccount();
  const app = existing || initializeApp({
    credential: cert({
      projectId: String(account.project_id),
      clientEmail: String(account.client_email),
      privateKey: String(account.private_key).replace(/\\n/g, "\n"),
    }),
  }, "kelo-push-admin");
  shared.__keloFirebaseAdminApp = app;
  return app;
}

export function getPushFirestore() {
  return getFirestore(getAdminApp());
}

export function hashPushToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export async function upsertPushToken(did: string, token: string, platform: "android") {
  const db = getPushFirestore();
  const ref = db.collection(COLLECTION).doc(hashPushToken(token));
  const existing = await ref.get();
  const now = FieldValue.serverTimestamp();
  const record: Record<string, unknown> = {
    did,
    token,
    platform,
    lastSeenAt: now,
  };
  if (!existing.exists) record.createdAt = now;
  await ref.set(record, { merge: true });

  const owned = await db.collection(COLLECTION).where("did", "==", did).get();
  if (owned.size > MAX_TOKENS_PER_DID) {
    const oldestFirst = [...owned.docs].sort((a, b) => {
      const aTime = (a.data() as PushTokenRecord).createdAt?.toMillis?.() ?? 0;
      const bTime = (b.data() as PushTokenRecord).createdAt?.toMillis?.() ?? 0;
      return aTime - bTime;
    });
    const batch = db.batch();
    oldestFirst.slice(0, owned.size - MAX_TOKENS_PER_DID).forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
  }
}

export async function deletePushTokenForDid(did: string, token: string) {
  const db = getPushFirestore();
  const ref = db.collection(COLLECTION).doc(hashPushToken(token));
  const snapshot = await ref.get();
  if (!snapshot.exists || snapshot.get("did") !== did) return false;
  await ref.delete();
  return true;
}

export async function getPushTokensForDid(did: string) {
  const snapshot = await getPushFirestore().collection(COLLECTION).where("did", "==", did).get();
  return snapshot.docs.map((doc) => ({
    ref: doc.ref,
    token: String(doc.get("token") || ""),
  })).filter((item) => item.token.length > 0);
}

export async function deletePushTokenRefs(refs: Array<{ ref: DocumentReference }>) {
  if (!refs.length) return;
  const batch = getPushFirestore().batch();
  refs.forEach(({ ref }) => batch.delete(ref));
  await batch.commit();
}
