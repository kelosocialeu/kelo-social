import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const COUNTRY_CURRENCY: Record<string, string> = {
  US: "USD", CA: "CAD", GB: "GBP", CH: "CHF", JP: "JPY", CN: "CNY", IN: "INR",
  AU: "AUD", NZ: "NZD", BR: "BRL", MX: "MXN", ZA: "ZAR", NG: "NGN", KE: "KES",
  SG: "SGD", HK: "HKD", KR: "KRW", TR: "TRY", PL: "PLN", CZ: "CZK", HU: "HUF",
  RO: "RON", BG: "BGN", SE: "SEK", NO: "NOK", DK: "DKK", IS: "ISK",
  TH: "THB", ID: "IDR", MY: "MYR", PH: "PHP", VN: "VND", UA: "UAH",
};

function continentForCountry(country: string, apiContinent?: string) {
  if (["EU", "AS", "AF", "NA", "SA", "OC", "AN"].includes(apiContinent || "")) return apiContinent!;
  const groups: Record<string, string[]> = {
    EU: ["BE","NL","FR","DE","ES","IT","PT","LU","AT","IE","DK","SE","FI","NO","IS","PL","CZ","SK","HU","RO","BG","GR","HR","SI","EE","LV","LT","CY","MT","CH","GB","UA","RS","BA","AL","MK","ME","MD","XK"],
    NA: ["US","CA","MX","GT","BZ","SV","HN","NI","CR","PA","CU","JM","HT","DO","BS","BB","TT"],
    SA: ["BR","AR","CL","CO","PE","VE","EC","BO","PY","UY","GY","SR"],
    AS: ["CN","JP","KR","IN","PK","BD","LK","NP","TH","VN","ID","MY","SG","PH","MM","KH","LA","MN","KZ","UZ","SA","AE","IL","TR","IR"],
    AF: ["ZA","NG","KE","GH","EG","MA","DZ","TN","ET","TZ","UG","SN","CI","CM","AO","ZM","ZW","RW"],
    OC: ["AU","NZ","FJ","PG","WS","TO","VU"],
  };
  return Object.entries(groups).find(([, countries]) => countries.includes(country))?.[0] || "EU";
}

export async function GET(request: NextRequest) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  const ip = forwarded || realIp || "";
  let countryCode = "BE";
  let continent = "EU";
  let currency = "EUR";
  let countryLocale = "fr-BE";

  try {
    const url = ip && !["127.0.0.1", "::1", "unknown"].includes(ip)
      ? `https://ipapi.co/${encodeURIComponent(ip)}/json/`
      : "https://ipapi.co/json/";
    const response = await fetch(url, { headers: { "Accept": "application/json" }, signal: AbortSignal.timeout(2500), cache: "no-store" });
    if (response.ok) {
      const data = await response.json();
      if (typeof data.country_code === "string" && /^[A-Z]{2}$/.test(data.country_code)) countryCode = data.country_code;
      if (typeof data.continent_code === "string") continent = continentForCountry(countryCode, data.continent_code);
      else continent = continentForCountry(countryCode);
      if (typeof data.currency === "string" && /^[A-Z]{3}$/.test(data.currency)) currency = data.currency;
      else currency = COUNTRY_CURRENCY[countryCode] || (continent === "EU" ? "EUR" : "USD");
      if (typeof data.country_calling_code === "string") countryLocale = countryCode === "BE" ? "fr-BE" : countryCode === "NL" ? "nl-NL" : countryCode === "DE" ? "de-DE" : countryCode === "FR" ? "fr-FR" : countryCode === "GB" ? "en-GB" : countryCode === "US" ? "en-US" : countryCode === "ES" ? "es-ES" : countryCode === "IT" ? "it-IT" : countryCode === "JP" ? "ja-JP" : countryCode === "CN" ? "zh-CN" : "en";
    }
  } catch {
    // Privacy-friendly fallback: no IP is persisted and the game remains playable.
  }

  let rateFromEUR = 1;
  try {
    const response = await fetch(`https://api.frankfurter.dev/v1/latest?base=EUR&symbols=${encodeURIComponent(currency)}`, {
      signal: AbortSignal.timeout(2500), next: { revalidate: 3600 },
    });
    if (response.ok) {
      const data = await response.json();
      const rate = data?.rates?.[currency];
      if (typeof rate === "number" && Number.isFinite(rate) && rate > 0) rateFromEUR = rate;
    }
  } catch {}

  return NextResponse.json(
    { countryCode, continent, currency, countryLocale, rateFromEUR },
    { headers: { "Cache-Control": "private, max-age=1800" } },
  );
}
