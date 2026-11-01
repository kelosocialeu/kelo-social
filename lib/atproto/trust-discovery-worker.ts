import { AtpAgent } from "@atproto/api";
const COLLECTION = "eu.kelosocial.trustdiscovery";
const CERTIFICATION_COLLECTION = "eu.kelosocial.certification";
const STATE_RKEY = "state";
const JETSTREAM = "wss://jetstream1.us-east.bsky.network/subscribe";
const PDS_URL =
  process.env.KELO_ADMIN_PDS_URL?.trim() ||
  process.env.CERTIFICATION_REPO_PDS_URL?.trim() ||
  process.env.KELO_PDS_URL?.trim() ||
  "https://pds.kelosocial.eu";
const IDENTIFIER =
  process.env.KELO_ADMIN_ATPROTO_IDENTIFIER?.trim() ||
  process.env.CERTIFICATION_REPO_IDENTIFIER?.trim() ||
  "kelosocial.eu";
const PASSWORD =
  process.env.KELO_ADMIN_ATPROTO_PASSWORD?.trim() ||
  process.env.CERTIFICATION_REPO_APP_PASSWORD?.trim() ||
  "";

type Source = { label: string; url: string; result: "positive" | "neutral" | "negative" };
type Suggestion = {
  did: string;
  handle: string;
  displayName: string;
  description: string;
  avatar?: string;
  score: number;
  confidence: "high" | "medium" | "low";
  recommendation: "certification" | "trusted-certifier";
  recommendationTitle: string;
  recommendationSummary: string;
  reasons: string[];
  sources: Source[];
  officialWebsite?: string;
  discoveredAt: string;
  status: "pending";
};

let started = false;
let running = false;
let authenticationBlocked = false;
let retryAfter = 0;
let consecutiveFailures = 0;

function errorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object") return undefined;
  const value = error as { status?: unknown; statusCode?: unknown; response?: { status?: unknown } };
  const status = Number(value.status ?? value.statusCode ?? value.response?.status);
  return Number.isFinite(status) ? status : undefined;
}

function retryAfterMs(error: unknown): number {
  if (!error || typeof error !== "object") return 0;
  const value = error as { headers?: Headers | Record<string, string>; response?: { headers?: Headers | Record<string, string> } };
  const headers = value.headers ?? value.response?.headers;
  let raw: string | null | undefined;
  if (headers && typeof (headers as Headers).get === "function") {
    raw = (headers as Headers).get("retry-after");
  } else if (headers && typeof headers === "object") {
    const entry = Object.entries(headers).find(([key]) => key.toLowerCase() === "retry-after");
    raw = entry?.[1];
  }
  if (!raw) return 0;
  const seconds = Number(raw);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(raw);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : 0;
}

type Decision = "rejected" | "certified" | "trusted-certifier";
const suggestions = new Map<string, Suggestion>();
const decisions = new Map<string, Decision>();

export function getTrustDiscoverySuggestions(): Suggestion[] {
  return Array.from(suggestions.values())
    .filter((suggestion) => !decisions.has(suggestion.did))
    .filter((suggestion) => suggestion.confidence === "high")
    .filter((suggestion) => suggestion.score >= (suggestion.recommendation === "trusted-certifier" ? 85 : 70))
    .sort((a, b) => b.discoveredAt.localeCompare(a.discoveredAt));
}

export function decideTrustDiscoverySuggestion(did: string, decision: Decision) {
  decisions.set(did, decision);
  suggestions.delete(did);
}

export function clearTrustDiscoverySuggestion(did: string) {
  suggestions.delete(did);
}

function norm(v: string) { return v.trim().toLowerCase(); }
function baseDomain(handle: string) {
  const p = norm(handle).split(".");
  return p.length >= 2 ? p.slice(-2).join(".") : "";
}
function sameName(a: string, b: string) {
  const clean = (v: string) => v.toLowerCase().replace(/[^a-z0-9À-ÿ]+/g, " ").trim();
  const x = clean(a), y = clean(b);
  return !!x && !!y && (x === y || x.includes(y) || y.includes(x));
}
function interesting(text: string) {
  return /journalist|journaliste|media|média|news|founder|fondateur|ceo|company|entreprise|group|groupe|corporation|association|ngo|ong|university|université|professor|institution|government|gouvernement|minister|ministre|politician|politique|creator|créateur|influencer|influenceur|artist|artiste|samsung|microsoft|google|apple|meta|amazon/i.test(text);
}

async function login() {
  if (!PASSWORD) throw new Error("Configuration administrateur AT Protocol manquante.");
  const agent = new AtpAgent({ service: PDS_URL });
  await agent.login({ identifier: IDENTIFIER, password: PASSWORD });
  if (!agent.session?.did) throw new Error("Session administrateur indisponible.");
  return { agent, did: agent.session.did };
}

async function getCertifiedDids(agent: AtpAgent, repoDid: string) {
  const set = new Set<string>();
  let cursor: string | undefined;
  do {
    const page = await agent.api.com.atproto.repo.listRecords({ repo: repoDid, collection: CERTIFICATION_COLLECTION, limit: 100, cursor });
    for (const item of page.data.records) {
      const v = item.value as Record<string, unknown>;
      if (v.status === "certified" && norm(String(v.issuerDid || "")) === norm(repoDid)) {
        const did = String(v.subjectDid || "").trim();
        if (did) set.add(did);
      }
    }
    cursor = page.data.cursor;
  } while (cursor);
  return set;
}

async function readState(agent: AtpAgent, repoDid: string) {
  try {
    const r = await agent.api.com.atproto.repo.getRecord({ repo: repoDid, collection: COLLECTION, rkey: STATE_RKEY });
    const v = r.data.value as Record<string, unknown>;
    return typeof v.cursor === "number" ? v.cursor : 0;
  } catch {
    return 0;
  }
}

async function writeState(agent: AtpAgent, repoDid: string, cursor: number) {
  await agent.api.com.atproto.repo.putRecord({
    repo: repoDid,
    collection: COLLECTION,
    rkey: STATE_RKEY,
    validate: false,
    record: { "$type": COLLECTION, cursor, updatedAt: new Date().toISOString() },
  });
}

async function inspect(did: string, certified: Set<string>): Promise<Suggestion | null> {
  if (certified.has(did)) return null;
  const response = await fetch("https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=" + encodeURIComponent(did), {
    cache: "no-store",
    signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) return null;
  const profile = await response.json();
  const handle = String(profile?.handle || "");
  const displayName = String(profile?.displayName || handle);
  const description = String(profile?.description || "");
  if (!handle || !interesting([handle, displayName, description].join(" "))) return null;

  let score = 5;
  const reasons: string[] = ["Compte découvert directement dans le flux AT Protocol."];
  const sources: Source[] = [{ label: "Profil AT Protocol", url: "https://bsky.app/profile/" + handle, result: "positive" }];
  let officialWebsite = typeof profile?.website === "string" ? profile.website.trim() : "";
  if (profile?.verification?.verifiedStatus === "valid") {
    score += 35;
    reasons.push("Le compte possède une vérification publiée dans l'écosystème AT Protocol.");
    sources.push({ label: "Vérification AT Protocol", url: "https://bsky.app/profile/" + handle, result: "positive" });
  }
  if (handle.includes(".") && !handle.endsWith(".bsky.social")) {
    score += 15;
    reasons.push("Le compte utilise un domaine personnalisé.");
  }
  if (displayName && displayName !== handle) {
    score += 5;
    reasons.push("Identité publique renseignée.");
  }
  if (description.length >= 30) {
    score += 5;
    reasons.push("Présentation publique détaillée.");
  }

  if (officialWebsite) {
    try {
      const u = new URL(officialWebsite);
      if (u.protocol !== "http:" && u.protocol !== "https:") officialWebsite = "";
      else {
        const res = await fetch(u.toString(), {
          redirect: "follow",
          cache: "no-store",
          headers: { "User-Agent": "KeloSocial-TrustDiscovery/1.0" },
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
          const html = (await res.text()).slice(0, 1_000_000).toLowerCase();
          const linked = html.includes(handle.toLowerCase()) || html.includes("bsky.app/profile/" + handle.toLowerCase());
          if (linked) {
            score += 30;
            reasons.push("Le site public associé renvoie vers ce compte, ce qui renforce l'identification.");
            sources.push({ label: "Site officiel : lien vers le compte", url: res.url || u.toString(), result: "positive" });
          } else {
            sources.push({ label: "Site public associé", url: res.url || u.toString(), result: "neutral" });
          }
          // Extract the HTML title without a regular expression (Render/Next parser-safe).
          const titleStart = html.indexOf("<title");
          const titleOpenEnd = titleStart >= 0 ? html.indexOf(">", titleStart) : -1;
          const titleClose = titleOpenEnd >= 0 ? html.indexOf("</title>", titleOpenEnd) : -1;
          const title = titleOpenEnd >= 0 && titleClose > titleOpenEnd
            ? html.slice(titleOpenEnd + 1, titleClose)
            : "";
          if (sameName(displayName, title)) {
            score += 10;
            reasons.push("Le nom public correspond au titre du site associé.");
          }
        }
      }
    } catch {}
  }

  const largeEntity = /group|groupe|corporation|corp|company|entreprise|foundation|fondation|university|université|government|gouvernement|institution|association|ngo|ong|media|média|news/i.test([displayName, description, officialWebsite].join(" "));
  const strongIdentity = profile?.verification?.verifiedStatus === "valid" && !!officialWebsite;
  const trusted = score >= 85 && largeEntity && strongIdentity;
  const recommendation = trusted ? "trusted-certifier" : "certification";
  return {
    did, handle, displayName, description,
    avatar: typeof profile?.avatar === "string" ? profile.avatar : undefined,
    score,
    confidence: score >= 70 ? "high" : score >= 50 ? "medium" : "low",
    recommendation,
    recommendationTitle: trusted ? "Suggestion : certificateur de confiance" : "Suggestion : certification",
    recommendationSummary: trusted
      ? "Entité fortement identifiable et potentiellement capable de certifier ses filiales, équipes ou entités rattachées. Une validation humaine et l'accord de l'entité restent obligatoires."
      : "Compte identifié comme candidat à une certification Kelo Social. Le robot ne certifie jamais automatiquement.",
    reasons,
    sources,
    officialWebsite: officialWebsite || undefined,
    discoveredAt: new Date().toISOString(),
    status: "pending",
  };
}

async function consume() {
  if (running || !PASSWORD || authenticationBlocked || Date.now() < retryAfter) return;
  running = true;
  try {
    const { agent, did: adminDid } = await login();
    const certified = await getCertifiedDids(agent, adminDid);
    const cursor = await readState(agent, adminDid);
    const params = new URLSearchParams();
    params.append("wantedCollections", "app.bsky.actor.profile");
    params.append("wantedCollections", "app.bsky.graph.verification");
    if (cursor > 0) params.set("cursor", String(cursor));
    const ws = new WebSocket(JETSTREAM + "?" + params.toString());
    let lastCursor = cursor;
    let processed = 0;
    const closeTimer = setTimeout(() => ws.close(), 20_000);

    await new Promise<void>((resolve) => {
      ws.onmessage = async (event) => {
        try {
          const payload = JSON.parse(typeof event.data === "string" ? event.data : new TextDecoder().decode(event.data));
          if (payload.kind !== "commit") return;
          const nextCursor = Number(payload.time_us || 0);
          if (nextCursor > lastCursor) lastCursor = nextCursor;
          const eventDid = String(payload.did || "");
          if (!eventDid || payload.commit?.operation === "delete") return;
          processed++;
          if (processed > 50) { ws.close(); return; }
          if (!certified.has(eventDid) && !decisions.has(eventDid)) {
            const suggestion = await inspect(eventDid, certified);
            if (suggestion && !decisions.has(eventDid)) suggestions.set(eventDid, suggestion);
          }
        } catch (error) {
          console.error("[trust-discovery-worker] event error", error);
        }
      };
      ws.onclose = () => resolve();
      ws.onerror = () => resolve();
    });
    clearTimeout(closeTimer);
    if (lastCursor > cursor) await writeState(agent, adminDid, lastCursor);
    consecutiveFailures = 0;
    retryAfter = 0;
  } catch (error) {
    const status = errorStatus(error);
    if (status === 401 || status === 403) {
      authenticationBlocked = true;
      console.error("[trust-discovery-worker] Authentification refusée. Vérifiez KELO_ADMIN_ATPROTO_IDENTIFIER / KELO_ADMIN_ATPROTO_PASSWORD dans Render. Le worker est suspendu pour éviter les tentatives répétées.");
    } else {
      consecutiveFailures += 1;
      const exponentialDelay = Math.min(30_000 * (2 ** Math.min(consecutiveFailures - 1, 5)), 15 * 60_000);
      retryAfter = Date.now() + Math.max(exponentialDelay, status === 429 ? retryAfterMs(error) : 0);
      console.error("[trust-discovery-worker] Échec temporaire; nouvelle tentative différée.", { status, retryInMs: retryAfter - Date.now() });
    }
    console.error("[trust-discovery-worker]", error);
  } finally {
    running = false;
  }
}

export function startTrustDiscoveryWorker() {
  if (started || !PASSWORD) return;
  started = true;
  void consume();
  setInterval(() => void consume(), 15_000);
}
