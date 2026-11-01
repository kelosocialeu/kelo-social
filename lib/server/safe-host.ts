import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

function isPublicAddress(address: string, family: number): boolean {
  const ip = address.toLowerCase().split("%")[0];
  if (family === 4) {
    const p = ip.split(".").map(Number);
    if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
    const [a, b, d] = p;
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && (b === 168 || (b === 0 && (d === 0 || d === 2)) || (b === 88 && d === 99))) return false;
    if (a === 198 && (b === 18 || b === 19 || (b === 51 && d === 100))) return false;
    if (a === 203 && b === 0 && d === 113) return false;
    return true;
  }
  if (family === 6) {
    if (ip.startsWith("::ffff:")) return false;
    if (ip === "::" || ip === "::1" || ip.startsWith("fc") || ip.startsWith("fd") ||
        /^fe[89ab]/.test(ip) || ip.startsWith("ff") || ip.startsWith("2001:db8:") ||
        ip.startsWith("2002:") || ip.startsWith("3fff:")) return false;
    return true;
  }
  return false;
}

export async function assertPublicHostname(hostname: string): Promise<void> {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!normalized || normalized === "localhost" || normalized.endsWith(".localhost") ||
      normalized.endsWith(".local") || normalized.endsWith(".internal") || isIP(normalized)) {
    throw new Error("Domaine privé ou adresse IP interdite.");
  }
  const addresses = await lookup(normalized, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(({ address, family }) => !isPublicAddress(address, family))) {
    throw new Error("Le domaine pointe vers une adresse réseau non publique.");
  }
}
