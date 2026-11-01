import { NextRequest, NextResponse } from "next/server";
import dns from "node:dns/promises";
import net from "node:net";
import http from "node:http";
import https from "node:https";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_HTML_BYTES = 1024 * 1024;
const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 5000;

function isPrivateIp(ip: string): boolean {
  if (net.isIP(ip) === 4) {
    const parts = ip.split(".").map(Number);
    const [a, b, d] = parts;
    return (
      a === 10 || a === 127 || a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || (b === 0 && (d === 0 || d === 2)) || (b === 88 && d === 99))) ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && d === 100))) ||
      (a === 203 && b === 0 && d === 113) ||
      a >= 224
    );
  }

  if (net.isIP(ip) === 6) {
    const normalized = ip.toLowerCase().split("%")[0];
    return (
      normalized === "::1" || normalized === "::" ||
      normalized.startsWith("::ffff:") ||
      normalized.startsWith("fc") || normalized.startsWith("fd") ||
      /^fe[89ab]/.test(normalized) ||
      normalized.startsWith("ff") ||
      normalized.startsWith("2001:db8:") ||
      normalized.startsWith("2002:") ||
      normalized.startsWith("3fff:")
    );
  }

  return true;
}

type ValidatedTarget = {
  url: URL;
  address: string;
  family: 4 | 6;
};

async function validatePublicUrl(value: string): Promise<ValidatedTarget> {
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Protocole non autorisé");
  if (url.username || url.password) throw new Error("Identifiants interdits dans l’URL");
  if (url.port && !((url.protocol === "http:" && url.port === "80") || (url.protocol === "https:" && url.port === "443"))) {
    throw new Error("Port non autorisé");
  }

  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (
    hostname === "localhost" || hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") || hostname.endsWith(".internal")
  ) throw new Error("Hôte local interdit");

  const ipFamily = net.isIP(hostname);
  const resolved = ipFamily
    ? [{ address: hostname, family: ipFamily }]
    : await dns.lookup(hostname, { all: true, verbatim: true });
  if (!resolved.length || resolved.some((entry) => isPrivateIp(entry.address))) {
    throw new Error("Adresse non publique");
  }

  const selected = resolved[0];
  return { url, address: selected.address, family: selected.family as 4 | 6 };
}

function requestPinned(target: ValidatedTarget): Promise<{
  status: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
}> {
  return new Promise((resolve, reject) => {
    const transport = target.url.protocol === "https:" ? https : http;
    const request = transport.request(target.url, {
      method: "GET",
      headers: {
        "user-agent": "KeloSocial-LinkPreview/1.0",
        accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
        "accept-encoding": "identity",
      },
      lookup: ((_hostname: string, _options: unknown, callback: (error: Error | null, address: string, family: number) => void) => {
        callback(null, target.address, target.family);
      }) as never,
      servername: net.isIP(target.url.hostname.replace(/^\[|\]$/g, "")) ? undefined : target.url.hostname,
    }, (response) => {
      const chunks: Buffer[] = [];
      let total = 0;
      response.on("data", (chunk: Buffer | string) => {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        total += buffer.byteLength;
        if (total > MAX_HTML_BYTES) {
          request.destroy(new Error("Réponse HTML trop volumineuse"));
          return;
        }
        chunks.push(buffer);
      });
      response.on("end", () => resolve({
        status: response.statusCode || 0,
        headers: response.headers,
        body: Buffer.concat(chunks),
      }));
      response.on("error", reject);
    });
    request.setTimeout(FETCH_TIMEOUT_MS, () => request.destroy(new Error("Délai de réponse dépassé")));
    request.on("error", reject);
    request.end();
  });
}

function decodeHtml(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/\s+/g, " ")
    .trim();
}

function getMeta(html: string, names: string[]): string {
  for (const name of names) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const patterns = [
      new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']*)["'][^>]*>`, "i"),
      new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${escaped}["'][^>]*>`, "i"),
    ];

    for (const pattern of patterns) {
      const match = html.match(pattern);
      if (match?.[1]) return decodeHtml(match[1]);
    }
  }
  return "";
}

function getTitle(html: string): string {
  const meta = getMeta(html, ["og:title", "twitter:title"]);
  if (meta) return meta;
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match?.[1] ? decodeHtml(match[1]) : "";
}

async function fetchHtml(startUrl: string) {
  let current = new URL(startUrl);

  for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect += 1) {
    const target = await validatePublicUrl(current.toString());
    const response = await requestPinned(target);

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.location;
      if (!location || redirect === MAX_REDIRECTS) throw new Error("Trop de redirections");
      current = new URL(Array.isArray(location) ? location[0] : location, target.url);
      continue;
    }

    if (response.status < 200 || response.status >= 300) throw new Error(`HTTP ${response.status}`);
    const contentType = String(response.headers["content-type"] || "");
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
      throw new Error("Contenu non HTML");
    }

    return { html: response.body.toString("utf8"), url: target.url };
  }

  throw new Error("Redirection impossible");
}

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("url")?.trim();
  if (!raw) return NextResponse.json({ error: "URL manquante" }, { status: 400 });

  try {
    const { html, url } = await fetchHtml(raw);
    const title = getTitle(html).slice(0, 300) || url.hostname.replace(/^www\./, "");
    const description = getMeta(html, ["og:description", "twitter:description", "description"]).slice(0, 1000);
    const image = getMeta(html, ["og:image", "twitter:image"]);

    let imageUrl = "";
    if (image) {
      try {
        imageUrl = new URL(image, url).toString();
      } catch {}
    }

    return NextResponse.json(
      {
        uri: url.toString(),
        title,
        description,
        image: imageUrl,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
        },
      }
    );
  } catch (error) {
    console.warn("Aperçu de lien indisponible :", error);
    return NextResponse.json({ error: "Aperçu indisponible" }, { status: 422 });
  }
}
