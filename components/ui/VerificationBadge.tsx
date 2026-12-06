"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { ArrowRight } from "lucide-react";

import Badge from "@/components/ui/Badge";
import Logo from "@/components/ui/Logo";
import Avatar from "@/components/feed/Avatar";
import {
  getVerificationBadge,
  getVerificationIssuers,
  getIssuerProfile,
  getPublicNativeVerification,
  VerificationBadgeType,
} from "@/lib/atproto/verification";
import { CertificationRecord, listCertifications } from "@/lib/atproto/certifications";
import { isCertificationSuppressed } from "@/lib/atproto/certification-suppressions";
import { clearCertificationCache } from "@/lib/atproto/certifications";

interface VerificationBadgeProps { actor: any; size?: number; }
interface IssuerProfile {
  did?: string;
  handle: string;
  displayName?: string;
  avatar?: string;
  source?: "native" | "kelo";
  trusted?: boolean;
}

const badgeCache = new Map<string, { nativeActor: any; nativeBadge: VerificationBadgeType; kelo: CertificationRecord[]; suppressed: boolean }>();
function normalizeDid(value: string) { return value.trim().toLowerCase(); }
function normalizeHandle(value: string) { return value.trim().replace(/^@/, "").toLowerCase(); }

export default function VerificationBadge({ actor, size = 16 }: VerificationBadgeProps) {
  const did = typeof actor?.did === "string" ? actor.did : "";
  const handle = typeof actor?.handle === "string" ? actor.handle : "";
  const normalizedDid = normalizeDid(did);
  const normalizedHandle = normalizeHandle(handle);
  const cacheKey = normalizedDid || normalizedHandle;
  const cached = cacheKey ? badgeCache.get(cacheKey) : undefined;
  const initialNativeBadge = getVerificationBadge(actor);
  const [nativeBadge, setNativeBadge] = useState<VerificationBadgeType>(cached?.nativeBadge ?? initialNativeBadge);
  const [nativeActor, setNativeActor] = useState<any>(cached?.nativeActor ?? actor);
  const [keloCertifications, setKeloCertifications] = useState<CertificationRecord[]>(cached?.kelo ?? []);
  const [suppressed, setSuppressed] = useState<boolean>(cached?.suppressed ?? false);
  const [open, setOpen] = useState(false);
  const [issuers, setIssuers] = useState<IssuerProfile[]>([]);
  const [loadingIssuer, setLoadingIssuer] = useState(false);
  const [issuerError, setIssuerError] = useState(false);

  useEffect(() => {
    const handleChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ did?: string }>).detail;
      if (!detail?.did || normalizeDid(detail.did) !== cacheKey) return;
      clearCertificationCache(detail.did);
      setKeloCertifications([]);
      void listCertifications(true).then((records) => {
        setKeloCertifications(records.filter((record) => normalizeDid(record.subjectDid) === cacheKey));
      }).catch(() => {});
    };
    window.addEventListener("kelo:certification-changed", handleChanged);
    return () => window.removeEventListener("kelo:certification-changed", handleChanged);
  }, [cacheKey]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [publicVerification, allKeloRecords, localSuppression] = await Promise.all([
          getPublicNativeVerification(actor),
          (did || handle) ? listCertifications() : Promise.resolve([] as CertificationRecord[]),
          did ? isCertificationSuppressed(did) : Promise.resolve(false),
        ]);
        if (cancelled) return;
        const enriched = publicVerification ? { ...actor, verification: publicVerification } : actor;
        const nextNative = getVerificationBadge(enriched);
        const matching = allKeloRecords.filter((record) =>
          (normalizedDid && normalizeDid(record.subjectDid) === normalizedDid) ||
          (normalizedHandle && normalizeHandle(record.subjectHandle) === normalizedHandle)
        );
        setNativeActor(enriched); setNativeBadge(nextNative); setKeloCertifications(matching); setSuppressed(localSuppression);
        if (cacheKey) badgeCache.set(cacheKey, { nativeActor: enriched, nativeBadge: nextNative, kelo: matching, suppressed: localSuppression });
      } catch (error) { console.warn("Certification temporairement indisponible, conservation du dernier état connu.", error); }
    }
    void load(); return () => { cancelled = true; };
  }, [did, handle, cacheKey, normalizedDid, normalizedHandle]);

  useEffect(() => { setIssuers([]); setIssuerError(false); }, [did, handle]);
  const badgeType = useMemo<VerificationBadgeType>(() => {
    if (suppressed) return null;
    if (nativeBadge === "trusted-verifier" || keloCertifications.some((r) => r.status === "trusted-verifier")) return "trusted-verifier";
    if (nativeBadge === "verified" || keloCertifications.some((r) => r.status === "certified")) return "verified";
    return null;
  }, [nativeBadge, keloCertifications, suppressed]);
  if (!badgeType) return null;

  const handleClick = async (event: React.MouseEvent<HTMLDivElement>) => {
    event.preventDefault(); event.stopPropagation(); setOpen(true);
    if (badgeType !== "verified" || issuers.length || loadingIssuer) return;
    setLoadingIssuer(true); setIssuerError(false);
    try {
      const allRecords = await listCertifications();
      const trustedDids = new Set(allRecords.filter((r) => r.status === "trusted-verifier").map((r) => normalizeDid(r.subjectDid)));
      const entries: Array<{ did?: string; handle?: string; displayName?: string; source: "native" | "kelo" }> = getVerificationIssuers(nativeActor).map((issuer) => ({ did: issuer.issuer, source: "native" }));
      for (const certification of keloCertifications) {
        if (certification.status !== "certified") continue;
        entries.push({ did: certification.issuerDid, handle: certification.issuerHandle || (!certification.issuerDid ? "kelosocial.eu" : undefined), displayName: !certification.issuerDid ? "Kelo Social" : undefined, source: "kelo" });
      }
      const unique = entries.filter((entry, index, all) => {
        const key = entry.did?.toLowerCase() || entry.handle?.toLowerCase();
        return !!key && all.findIndex((candidate) => (candidate.did?.toLowerCase() || candidate.handle?.toLowerCase()) === key) === index;
      });
      const profiles = await Promise.all(unique.map(async (entry) => {
        if (entry.did) {
          try {
            const profile = await getIssuerProfile(entry.did);
            const profileBadge = getVerificationBadge(profile);
            return { did: entry.did, handle: profile.handle, displayName: profile.displayName, avatar: profile.avatar, source: entry.source, trusted: profileBadge === "trusted-verifier" || trustedDids.has(normalizeDid(entry.did)) } as IssuerProfile;
          } catch {}
        }
        if (entry.handle) return { handle: entry.handle, displayName: entry.displayName, source: entry.source, trusted: entry.handle.toLowerCase() === "kelosocial.eu" } as IssuerProfile;
        return null;
      }));
      const valid = profiles.filter((profile): profile is IssuerProfile => Boolean(profile?.handle));
      setIssuers(valid); setIssuerError(valid.length === 0);
    } catch { setIssuerError(true); } finally { setLoadingIssuer(false); }
  };

  return <>
    <div onClick={handleClick} className="relative inline-flex h-[var(--badge-size)] w-[var(--badge-size)] min-w-[var(--badge-size)] flex-shrink-0 cursor-pointer items-center justify-center gap-1" style={{ "--badge-size": `${size}px` } as React.CSSProperties}>
      {badgeType && <Badge status={badgeType === "trusted-verifier" ? "trusted-verifier" : "certified"} size={size} />}
    </div>
    {open && badgeType && typeof document !== "undefined" && createPortal(<><div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]" style={{ position: "fixed", inset: 0, zIndex: 2147483000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, background: "rgba(0,0,0,0.45)", backdropFilter: "blur(2px)" }} onClick={() => setOpen(false)} />
      {badgeType === "verified" ? <div role="dialog" aria-modal="true" aria-labelledby="kelo-certified-title" className="fixed left-1/2 top-1/2 z-[110] flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-[420px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-kelo-border bg-white p-5 shadow-2xl sm:p-6" style={{ position: "fixed", left: "50%", top: "50%", zIndex: 2147483001, transform: "translate(-50%, -50%)", width: "min(420px, calc(100vw - 24px))", maxWidth: "calc(100vw - 24px)", maxHeight: "calc(100dvh - max(env(safe-area-inset-top), 8px) - max(env(safe-area-inset-bottom), 8px) - 16px)", boxSizing: "border-box", overflow: "hidden", margin: 0, padding: "clamp(10px, 2.2vh, 22px)", fontSize: "clamp(11px, 1.65vh, 14px)" }} onClick={(e) => e.stopPropagation()}>
        <p id="kelo-certified-title" className="mb-[clamp(4px,1vh,12px)] text-[clamp(13px,2vh,16px)] font-bold text-kelo-text">Compte certifié</p>
        {loadingIssuer && <p className="text-sm text-kelo-muted">Chargement...</p>}
        {!loadingIssuer && issuers.length > 0 && <><p className="mb-[clamp(3px,0.7vh,8px)] text-[clamp(10px,1.45vh,12px)] text-kelo-muted">{issuers.length > 1 ? `Certifié par ${issuers.length} certificateurs de confiance :` : "Certifié par :"}</p><div className="space-y-[clamp(1px,0.35vh,4px)]">{issuers.map((issuer) => <Link key={issuer.did || issuer.handle} href={`/profile/${issuer.handle}`} className="flex items-center gap-3 rounded-xl p-2 hover:bg-kelo-background" onClick={() => setOpen(false)}><Avatar src={issuer.avatar} fallback={issuer.handle[0]?.toUpperCase() || "K"} size="sm" /><div className="min-w-0 flex-1"><div className="flex min-w-0 items-center gap-2"><p className="truncate text-sm font-bold text-kelo-text">{issuer.displayName || issuer.handle}</p>{issuer.trusted && <span className="inline-flex shrink-0 items-center justify-center"><Badge status="trusted-verifier" size={22} /></span>}</div><p className="truncate text-xs text-kelo-muted">@{issuer.handle}{issuer.source === "kelo" ? " · Kelo" : " · AT Protocol"}</p></div></Link>)}</div></>}
        {!loadingIssuer && issuerError && <p className="text-sm text-kelo-muted">Les détails des certificateurs sont temporairement indisponibles. La certification reste active.</p>}
        <button type="button" onClick={() => setOpen(false)} className="mt-[clamp(5px,1vh,12px)] w-full rounded-full bg-kelo-background py-[clamp(7px,1.1vh,11px)] text-[clamp(11px,1.6vh,14px)] font-bold text-kelo-text">Fermer</button>
      </div> : <div role="dialog" aria-modal="true" className="fixed left-1/2 top-1/2 z-[110] max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-[440px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-3xl border border-kelo-border bg-white p-5 shadow-2xl sm:p-6" style={{ position: "fixed", left: "50%", top: "50%", zIndex: 2147483001, transform: "translate(-50%, -50%)", width: "min(440px, calc(100vw - 32px))", maxWidth: "calc(100vw - 32px)", maxHeight: "calc(100dvh - 32px)", boxSizing: "border-box", overflowY: "auto", margin: 0 }} onClick={(e) => e.stopPropagation()}><div className="mb-[clamp(6px,1.2vh,16px)] rounded-2xl bg-kelo-background p-[clamp(8px,1.6vh,18px)]"><div className="flex items-center justify-center gap-3"><div className="flex flex-col items-center gap-2"><div className="flex h-[clamp(34px,7vh,56px)] w-[clamp(34px,7vh,56px)] items-center justify-center rounded-full bg-kelo-gradient"><Logo className="h-[clamp(20px,4vh,32px)] w-[clamp(20px,4vh,32px)]" /></div><span className="text-[clamp(9px,1.3vh,12px)] font-semibold text-kelo-muted">Kelo</span></div><ArrowRight className="h-[clamp(10px,1.8vh,16px)] w-[clamp(10px,1.8vh,16px)] text-kelo-muted" /><Badge status="trusted-verifier" size={40} /><ArrowRight className="h-4 w-4 text-kelo-muted" /><Badge status="certified" size={56} /></div></div><h3 className="mb-[clamp(4px,0.8vh,8px)] text-center text-[clamp(12px,1.9vh,16px)] font-extrabold leading-tight text-kelo-text">{actor?.displayName || actor?.handle} est un certificateur de confiance</h3><p className="mb-[clamp(6px,1vh,14px)] text-center text-[clamp(10px,1.55vh,13px)] leading-snug text-kelo-muted">Ce statut peut provenir de Kelo Social ou d’un service AT Protocol synchronisé.</p><button type="button" onClick={() => setOpen(false)} className="w-full rounded-full bg-kelo-background py-[clamp(7px,1.1vh,11px)] text-[clamp(11px,1.6vh,14px)] font-bold text-kelo-text">Fermer</button></div>}
    </>, document.body)}
  </>;
}
