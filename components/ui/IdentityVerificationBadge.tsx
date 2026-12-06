"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Building2,
  GraduationCap,
  HeartHandshake,
  Landmark,
  Newspaper,
  Flag,
  UserRound,
  X,
} from "lucide-react";

import {
  clearIdentityVerificationCache,
  getIdentityVerification,
  IdentityVerificationRecord,
  IdentityVerificationType,
  IDENTITY_VERIFICATION_LABELS,
  IDENTITY_VERIFICATION_SOURCE_LABELS,
} from "@/lib/atproto/identity-verifications";

interface IdentityVerificationBadgeProps {
  actor: {
    did?: string;
    handle?: string;
    displayName?: string;
  };
  size?: "sm" | "md" | "lg";
  showLabel?: boolean;
}

const TYPE_ICONS: Record<Exclude<IdentityVerificationType, "ai">, typeof UserRound> = {
  human: UserRound,
  enterprise: Building2,
  media: Newspaper,
  university: GraduationCap,
  association: HeartHandshake,
  institution: Landmark,
  "political-party": Flag,
};

const TYPE_STYLES: Record<
  IdentityVerificationType,
  {
    border: string;
    iconBackground: string;
    iconText: string;
  }
> = {
  human: {
    border: "from-sky-500 via-fuchsia-500 to-pink-500",
    iconBackground: "from-sky-500 via-violet-500 to-fuchsia-500",
    iconText: "text-white",
  },
  enterprise: {
    border: "from-cyan-400 via-teal-400 to-emerald-400",
    iconBackground: "from-cyan-500 via-teal-500 to-emerald-500",
    iconText: "text-white",
  },
  media: {
    border: "from-orange-400 via-pink-500 to-fuchsia-500",
    iconBackground: "from-orange-500 via-rose-500 to-fuchsia-500",
    iconText: "text-white",
  },
  university: {
    border: "from-emerald-400 via-teal-400 to-cyan-400",
    iconBackground: "from-emerald-500 via-teal-500 to-cyan-500",
    iconText: "text-white",
  },
  association: {
    border: "from-violet-400 via-purple-500 to-fuchsia-500",
    iconBackground: "from-violet-500 via-purple-500 to-fuchsia-500",
    iconText: "text-white",
  },
  institution: {
    border: "from-blue-500 via-indigo-500 to-violet-500",
    iconBackground: "from-blue-600 via-indigo-600 to-violet-600",
    iconText: "text-white",
  },
  "political-party": {
    border: "from-red-500 via-fuchsia-500 to-violet-500",
    iconBackground: "from-red-600 via-fuchsia-600 to-violet-600",
    iconText: "text-white",
  },
  ai: {
    border: "from-violet-500 via-fuchsia-500 to-pink-500",
    iconBackground: "from-violet-600 via-fuchsia-600 to-pink-600",
    iconText: "text-white",
  },
};

const SIZE_CLASSES = {
  sm: {
    container: "h-6 rounded-lg p-[1px]",
    inner: "rounded-[7px] px-1",
    iconWrapper: "h-4 w-4 rounded-md",
    icon: "h-2.5 w-2.5",
    label: "text-[10px]",
  },
  md: {
    container: "h-8 rounded-xl p-[1px]",
    inner: "rounded-[11px] px-1.5",
    iconWrapper: "h-5 w-5 rounded-md",
    icon: "h-3 w-3",
    label: "text-xs",
  },
  lg: {
    container: "h-10 rounded-2xl p-[1.5px]",
    inner: "rounded-[14px] px-2",
    iconWrapper: "h-6 w-6 rounded-lg",
    icon: "h-3.5 w-3.5",
    label: "text-sm",
  },
};

export default function IdentityVerificationBadge({
  actor,
  size = "sm",
  showLabel = false,
}: IdentityVerificationBadgeProps) {
  const [record, setRecord] = useState<IdentityVerificationRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const handleChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ did?: string; handle?: string }>).detail;
      const matchesDid = Boolean(detail?.did && actor?.did && detail.did.trim().toLowerCase() === actor.did.trim().toLowerCase());
      const matchesHandle = Boolean(detail?.handle && actor?.handle && detail.handle.trim().replace(/^@/, "").toLowerCase() === actor.handle.trim().replace(/^@/, "").toLowerCase());
      if (!matchesDid && !matchesHandle) return;
      clearIdentityVerificationCache(detail.did);
      setRecord(null);
      void getIdentityVerification(detail.did).then(setRecord).catch(() => setRecord(null));
    };
    window.addEventListener("kelo:identity-verification-changed", handleChanged);
    return () => window.removeEventListener("kelo:identity-verification-changed", handleChanged);
  }, [actor?.did]);

  useEffect(() => {
    let cancelled = false;

    async function loadVerification() {
      if (!actor?.did) {
        setRecord(null);
        return;
      }

      setLoading(true);
      try {
        const verification = await getIdentityVerification(actor.did);
        if (!cancelled) setRecord(verification);
      } catch (error) {
        console.error("Impossible de charger la vérification d’identité :", error);
        if (!cancelled) setRecord(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadVerification();
    return () => {
      cancelled = true;
    };
  }, [actor?.did]);

  const label = useMemo(() => {
    if (!record) return "";
    return IDENTITY_VERIFICATION_LABELS[record.verificationType];
  }, [record]);

  if (loading || !record) return null;

  const isAi = record.verificationType === "ai";
  const Icon = isAi ? null : TYPE_ICONS[record.verificationType as Exclude<IdentityVerificationType, "ai">];
  const style = TYPE_STYLES[record.verificationType];
  const sizing = SIZE_CLASSES[size];

  return (
    <>
      <button
        type="button"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen(true);
        }}
        aria-label={label}
        title={label}
        className={`inline-flex flex-shrink-0 bg-gradient-to-r ${style.border} ${sizing.container} transition hover:scale-[1.03] active:scale-95`}
      >
        <span className={`flex h-full w-full items-center gap-1 bg-slate-950/95 ${sizing.inner}`}>
          <span className={`flex flex-shrink-0 items-center justify-center bg-gradient-to-br ${style.iconBackground} ${sizing.iconWrapper}`}>
            {isAi ? (
              <span className={`font-black tracking-tight text-white ${sizing.label}`}>AI</span>
            ) : (
              Icon && <Icon className={`${style.iconText} ${sizing.icon}`} />
            )}
          </span>

          {showLabel && (
            <span className={`whitespace-nowrap font-bold text-white ${sizing.label}`}>
              {label}
            </span>
          )}
        </span>
      </button>

      {open && typeof document !== "undefined" && createPortal(
        <>
          <div className="fixed inset-0 z-[200] bg-black/50 backdrop-blur-[2px]" style={{ position: "fixed", inset: 0, zIndex: 2147483000, background: "rgba(0,0,0,0.5)", backdropFilter: "blur(2px)" }} onClick={() => setOpen(false)} />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="identity-verification-title"
            className="fixed left-1/2 top-1/2 z-[210] flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-[440px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl border border-kelo-border bg-white p-5 shadow-2xl sm:p-6" style={{ position: "fixed", left: "50%", top: "50%", zIndex: 2147483001, transform: "translate(-50%, -50%)", width: "min(420px, calc(100vw - 24px))", maxWidth: "calc(100vw - 24px)", maxHeight: "calc(100dvh - max(env(safe-area-inset-top), 8px) - max(env(safe-area-inset-bottom), 8px) - 16px)", boxSizing: "border-box", overflow: "hidden", margin: 0, padding: "clamp(10px, 2.2vh, 22px)", fontSize: "clamp(11px, 1.65vh, 14px)" }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${style.iconBackground}`}>
                  {isAi ? (
                    <span className="text-lg font-black tracking-tight text-white">AI</span>
                  ) : (
                    Icon && <Icon className="h-[clamp(17px,3vh,24px)] w-[clamp(17px,3vh,24px)] text-white" />
                  )}
                </div>
                <div>
                  <h2 id="identity-verification-title" className="text-[clamp(12px,1.8vh,16px)] font-extrabold leading-tight text-kelo-text">{label}</h2>
                  <p className="text-[clamp(9px,1.35vh,12px)] text-kelo-muted">Vérification Kelo</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-kelo-muted transition hover:bg-kelo-background hover:text-kelo-text"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-[clamp(6px,1.2vh,14px)] rounded-2xl bg-kelo-background p-[clamp(8px,1.6vh,16px)] text-center">
              <p className="text-[clamp(11px,1.65vh,14px)] font-semibold leading-snug text-kelo-text">
                {actor?.displayName || actor?.handle || "Ce compte"} a bien été vérifié sur {IDENTITY_VERIFICATION_SOURCE_LABELS[record.source]}.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="mt-[clamp(6px,1.2vh,14px)] w-full rounded-full bg-kelo-gradient py-[clamp(7px,1.2vh,12px)] text-[clamp(11px,1.6vh,14px)] font-bold text-white transition hover:opacity-90"
            >
              Fermer
            </button>
          </div>
        </>,
        document.body
      )}
    </>
  );
}
