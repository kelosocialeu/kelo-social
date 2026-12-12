"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { getStoredSession } from "@/services/auth.service";

export default function AdminLoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [qr, setQr] = useState("");
  const [stage, setStage] = useState<"password" | "totp">("password");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(path: string, payload: Record<string, unknown>) {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Une erreur est survenue.");
    return data;
  }

  async function submitPassword(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const session = getStoredSession();
      if (!session) throw new Error("Connectez-vous d’abord à votre compte Kelo Social.");
      await send("/api/admin/auth/password", { session, password });
      const data = await send("/api/admin/auth/setup", { session });
      setQr(data.qr);
      setStage("totp");
      setPassword("");
    } catch (e) { setError(e instanceof Error ? e.message : "Connexion impossible."); }
    finally { setBusy(false); }
  }

  async function submitCode(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const session = getStoredSession();
      if (!session) throw new Error("Votre session a expiré. Reconnectez-vous.");
      await send("/api/admin/auth/totp", { session, code });
      router.replace("/admin");
      router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Code invalide."); setCode(""); }
    finally { setBusy(false); }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-950 px-4 py-10 text-white">
      <section className="w-full max-w-md rounded-2xl border border-white/10 bg-slate-900 p-6 shadow-2xl">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-xl font-bold">K</div>
          <h1 className="text-2xl font-semibold">Administration Kelo Social</h1>
          <p className="mt-2 text-sm text-slate-400">Vérification de sécurité supplémentaire</p>
        </div>
        {stage === "password" ? (
          <form onSubmit={submitPassword} className="space-y-4">
            <label className="block text-sm font-medium" htmlFor="admin-password">Mot de passe administrateur</label>
            <input id="admin-password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none focus:border-blue-500" />
            <button disabled={busy || !password} className="w-full rounded-xl bg-blue-600 px-4 py-3 font-semibold disabled:opacity-50">{busy ? "Vérification…" : "Continuer"}</button>
          </form>
        ) : (
          <form onSubmit={submitCode} className="space-y-4">
            <p className="text-sm text-slate-300">Ouvrez Google Authenticator et scannez ce QR code. Si le compte est déjà enregistré, utilisez le code affiché.</p>
            {qr && <img src={qr} alt="QR code Google Authenticator" className="mx-auto rounded-xl bg-white p-3" width="240" height="240" />}
            <label className="block text-sm font-medium" htmlFor="admin-totp">Code à 6 chiffres</label>
            <input id="admin-totp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0,6))} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-center text-2xl tracking-[0.5em] text-white outline-none focus:border-blue-500" />
            <button disabled={busy || code.length !== 6} className="w-full rounded-xl bg-blue-600 px-4 py-3 font-semibold disabled:opacity-50">{busy ? "Vérification…" : "Valider et ouvrir l’administration"}</button>
            <button type="button" onClick={() => { setStage("password"); setQr(""); setCode(""); }} className="w-full py-2 text-sm text-slate-400">Recommencer</button>
          </form>
        )}
        {error && <p role="alert" className="mt-4 rounded-lg bg-red-950/60 p-3 text-sm text-red-300">{error}</p>}
        <p className="mt-6 text-center text-xs text-slate-500">Votre connexion Kelo Social habituelle reste nécessaire.</p>
      </section>
    </main>
  );
}
