"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import AuthLayout from "@/components/layout/AuthLayout";
import Input from "@/components/ui/Input";
import Button from "@/components/ui/Button";
import AuthSuccessAnimation from "@/components/auth/AuthSuccessAnimation";
import { useAuth } from "@/hooks/useAuth";
import { useAuthContext } from "@/components/providers/AuthProvider";
import { useTranslation } from "@/components/providers/TranslationProvider";
import { loginWithKeloIdSession } from "@/services/auth.service";
import type { AtpSession } from "@/types/auth";

type LoginMode = "password" | "kelo-id-qr" | "kelo-id-code";
interface LoginChallenge {
  id: string;
  clientState: string;
  expiresAt: string;
  qrPayload: string;
  loginCode: string;
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => { clearTimeout(timeout); resolve(value); },
      (error) => { clearTimeout(timeout); reject(error); }
    );
  });
}

export default function LoginPage() {
  const { refreshSession } = useAuthContext();
  const { t, locale } = useTranslation();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [authFactorToken, setAuthFactorToken] = useState("");
  const [mode, setMode] = useState<LoginMode>("password");
  const [challenge, setChallenge] = useState<LoginChallenge | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [qrLoading, setQrLoading] = useState(false);
  const [qrMessage, setQrMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const pollRef = useRef<number | null>(null);
  const completingRef = useRef(false);
  const { login, loading, error } = useAuth();
  const needsCode = !!error && /code de connexion.*e-mail|login code|email code/i.test(error);

  const stopPolling = () => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  useEffect(() => stopPolling, []);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const ok = await login({
      identifier,
      password,
      ...(authFactorToken.trim() ? { authFactorToken: authFactorToken.trim() } : {}),
    }, { redirect: false });
    if (ok) setSuccess(true);
  };

  async function completeKeloIdLogin(session: AtpSession) {
    if (completingRef.current) return;
    completingRef.current = true;
    stopPolling();
    setQrLoading(true);
    try {
      await withTimeout(
        loginWithKeloIdSession(session),
        15000,
        t("auth.login.qr.timeout", "La validation prend trop de temps.")
      );
      refreshSession();
      setSuccess(true);
    } catch (error) {
      completingRef.current = false;
      setQrLoading(false);
      setQrMessage(error instanceof Error ? error.message : t("auth.login.qr.error", "Connexion Kelo ID impossible."));
    }
  }

  async function startKeloIdLogin(method: "qr" | "code") {
    stopPolling();
    completingRef.current = false;
    setMode(method === "qr" ? "kelo-id-qr" : "kelo-id-code");
    setQrLoading(true);
    setQrMessage("");
    setChallenge(null);
    setQrDataUrl("");

    try {
      const response = await fetch("/api/kelo-id/login/qr/create", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Impossible de créer la demande Kelo ID.");

      const next: LoginChallenge = {
        id: data.id,
        clientState: data.clientState,
        expiresAt: data.expiresAt,
        qrPayload: data.qrPayload,
        loginCode: data.loginCode,
      };
      setChallenge(next);

      if (method === "qr") {
        setQrDataUrl(await QRCode.toDataURL(next.qrPayload, {
          width: 280,
          margin: 1,
          errorCorrectionLevel: "M",
        }));
        setQrMessage("Ouvrez Kelo ID et scannez ce QR.");
      } else {
        setQrMessage("Ouvrez Kelo ID, allez sur Scanner et saisissez ce code.");
      }

      pollRef.current = window.setInterval(async () => {
        try {
          const statusResponse = await fetch(
            `/api/kelo-id/login/qr/status?id=${encodeURIComponent(next.id)}&clientState=${encodeURIComponent(next.clientState)}`,
            { cache: "no-store" }
          );
          const statusData = await statusResponse.json();

          if (statusData.status === "approved" && statusData.session) {
            await completeKeloIdLogin(statusData.session);
          } else if (statusData.status === "expired") {
            stopPolling();
            setQrMessage("Cette demande a expiré. Générez un nouveau code ou QR.");
          }
        } catch {
          // Le polling réessaie au cycle suivant.
        }
      }, 2000);
    } catch (error) {
      setQrMessage(error instanceof Error ? error.message : "Connexion Kelo ID impossible.");
    } finally {
      if (!completingRef.current) setQrLoading(false);
    }
  }

  if (success) {
    return (
      <AuthSuccessAnimation
        title={t("auth.login.successTitle", "Connexion réussie !")}
        message={t("auth.login.successMessage", "Bienvenue sur Kelo Social. Préparation de votre fil...")}
        onDone={() => window.location.replace("/feed")}
      />
    );
  }

  const selectedTab = "rounded-xl px-2 py-2.5 text-xs sm:text-sm font-bold transition";
  const activeTab = "bg-white shadow-sm text-kelo-primary";
  const inactiveTab = "text-kelo-muted hover:text-kelo-text";

  return (
    <AuthLayout
      title={t("auth.login.title", "Connexion")}
      tagline={t("auth.login.tagline", "Accédez à votre espace souverain et fédéré sur l’AT Protocol.")}
    >
      <div className="mb-5 grid grid-cols-3 gap-1.5 rounded-2xl bg-kelo-background p-1">
        <button type="button" onClick={() => { stopPolling(); setMode("password"); }} className={`${selectedTab} ${mode === "password" ? activeTab : inactiveTab}`}>
          Mot de passe
        </button>
        <button type="button" onClick={() => void startKeloIdLogin("qr")} className={`${selectedTab} ${mode === "kelo-id-qr" ? activeTab : inactiveTab}`}>
          QR Kelo ID
        </button>
        <button type="button" onClick={() => void startKeloIdLogin("code")} className={`${selectedTab} ${mode === "kelo-id-code" ? activeTab : inactiveTab}`}>
          Code Kelo ID
        </button>
      </div>

      {mode === "password" ? (
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <Input label="Adresse e-mail ou handle" type="text" inputMode="email" required autoComplete="username" value={identifier} onChange={(event) => setIdentifier(event.target.value)} />
          <Input label="Mot de passe" type="password" required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
          {needsCode && <Input label="Code reçu par e-mail" type="text" required value={authFactorToken} onChange={(event) => setAuthFactorToken(event.target.value)} />}
          <div className="-mt-3 flex justify-end">
            <Link href="/forgot-password" className="text-sm font-semibold text-kelo-primary">Mot de passe oublié ?</Link>
          </div>
          {error && <p role="alert" className="text-sm font-medium text-kelo-danger">{error}</p>}
          <Button type="submit" loading={loading}>{needsCode ? "Valider le code" : "Se connecter"}</Button>
        </form>
      ) : (
        <section className="flex flex-col items-center gap-4 text-center">
          {mode === "kelo-id-qr" && (
            qrDataUrl
              ? <img src={qrDataUrl} alt="QR de connexion Kelo ID" className="w-full max-w-[280px] rounded-2xl border bg-white p-3" />
              : <div className="flex aspect-square w-full max-w-[280px] items-center justify-center rounded-2xl border border-dashed p-6 text-sm text-kelo-muted">Préparation du QR Kelo ID…</div>
          )}

          {mode === "kelo-id-code" && (
            <div className="w-full rounded-2xl border border-kelo-border bg-kelo-background p-5">
              <p className="mb-2 text-sm font-semibold text-kelo-muted">Votre code de connexion</p>
              <div className="break-all rounded-xl bg-white px-3 py-5 font-mono text-2xl font-black tracking-[0.12em] text-kelo-primary sm:text-3xl">
                {challenge?.loginCode || (qrLoading ? "Génération…" : "—")}
              </div>
              <p className="mt-3 text-xs leading-5 text-kelo-muted">Sur votre téléphone, ouvrez Kelo ID puis la page Scanner. Saisissez ce code pour autoriser la connexion.</p>
              <button type="button" onClick={() => challenge?.loginCode && void navigator.clipboard?.writeText(challenge.loginCode)} disabled={!challenge?.loginCode} className="mt-3 rounded-full border border-kelo-border bg-white px-4 py-2 text-sm font-bold text-kelo-primary disabled:opacity-50">
                Copier le code
              </button>
            </div>
          )}

          {challenge && (
            <p className="text-xs text-kelo-muted">
              Code temporaire valable jusqu’à {new Date(challenge.expiresAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}.
            </p>
          )}
          {qrMessage && <p role="status" aria-live="polite" className="text-sm text-kelo-muted">{qrMessage}</p>}
          <Button type="button" loading={qrLoading} onClick={() => void startKeloIdLogin(mode === "kelo-id-code" ? "code" : "qr")}>
            {mode === "kelo-id-code" ? "Générer un nouveau code" : "Générer un nouveau QR"}
          </Button>
        </section>
      )}

      <div className="mt-5">
        <Link href="/signup" className="block w-full rounded-full bg-kelo-background py-3.5 text-center font-bold">Créer un nouveau compte</Link>
      </div>
      <div className="mt-4 text-center">
        <Link href="/" className="inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold text-kelo-primary transition hover:bg-kelo-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kelo-primary">
          ← Retour à l’accueil
        </Link>
      </div>
    </AuthLayout>
  );
}
