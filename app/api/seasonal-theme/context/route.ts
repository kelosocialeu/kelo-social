import { NextRequest, NextResponse } from "next/server";

const ELIGIBLE_COUNTRIES: Record<string, string> = {
  BE: "Belgique",
  NL: "Pays-Bas",
  DE: "Allemagne",
  LU: "Luxembourg",
  CH: "Suisse",
  AT: "Autriche",
  PL: "Pologne",
  CZ: "République tchèque",
  SK: "Slovaquie",
  HU: "Hongrie",
  UA: "Ukraine",
};

export async function GET(request: NextRequest) {
  // Cloudflare fournit le pays associé à l'adresse IP sans exposer l'IP au navigateur.
  // Les en-têtes de secours couvrent les déploiements derrière d'autres proxies.
  const country = (
    request.headers.get("cf-ipcountry") ||
    request.headers.get("x-vercel-ip-country") ||
    request.headers.get("x-country-code") ||
    ""
  ).trim().toUpperCase();

  return NextResponse.json(
    {
      country: /^[A-Z]{2}$/.test(country) ? country : null,
      countryName: ELIGIBLE_COUNTRIES[country] || null,
      eligible: Object.prototype.hasOwnProperty.call(ELIGIBLE_COUNTRIES, country),
    },
    { headers: { "Cache-Control": "private, no-store, max-age=0" } }
  );
}
