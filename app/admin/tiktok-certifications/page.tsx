"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock3, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import Sidebar from "@/components/layout/Sidebar";
import { useAdminRole } from "@/hooks/useAdminRole";
import { getStoredSession } from "@/services/auth.service";

type TikTokRequest = {
  openId: string;
  handle: string;
  displayName: string;
  profileUrl: string | null;
  avatarUrl: string | null;
  bio: string;
  tiktokVerified: boolean | null;
  status: "pending" | "approved" | "rejected";
  requestedAt: string;
};

export default function TikTokCertificationsAdminPage() {
  const router = useRouter();
  const { checked, isAdmin, handle } = useAdminRole();
  const [requests, setRequests] = useState<TikTokRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const session = getStoredSession();
    if (!session) { setError("Session administrateur introuvable."); setLoading(false); return; }
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/tiktok-certifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session, action: "list" }),
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Chargement impossible.");
      setRequests(data.requests || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chargement impossible.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (!checked) return;
    if (!isAdmin) { router.replace("/feed"); return; }
    void load();
  }, [checked, isAdmin, load, router]);

  async function review(item: TikTokRequest, status: "approved" | "rejected") {
    const session = getStoredSession();
    if (!session || working) return;
    setWorking(item.openId);
    setError("");
    try {
      const response = await fetch("/api/admin/tiktok-certifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session, action: "review", openId: item.openId, status }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Décision impossible.");
      setRequests((current) => current.map((request) => request.openId === item.openId ? data.request : request));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Décision impossible.");
    } finally { setWorking(null); }
  }

  function logout() { window.location.href = "/login"; }

  if (!checked || (checked && !isAdmin)) return <div className="flex min-h-screen items-center justify-center bg-kelo-background text-sm text-kelo-muted">Vérification des droits…</div>;

  const pending = requests.filter((request) => request.status === "pending");
  return (
    <div className="flex min-h-screen w-full bg-kelo-background font-sans text-kelo-text">
      <Sidebar handle={handle} onLogout={logout} />
      <main className="min-h-screen min-w-0 flex-1 border-x border-kelo-border bg-white pb-20 shadow-kelo">
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-kelo-border bg-white/90 px-4 py-4 backdrop-blur-md sm:px-6">
          <div>
            <h1 className="text-xl font-extrabold sm:text-2xl">Certifications TikTok</h1>
            <p className="mt-1 text-sm text-kelo-muted">Examinez les demandes des créateurs connectés avec TikTok.</p>
          </div>
          <button type="button" onClick={load} disabled={loading} className="inline-flex items-center gap-2 rounded-full bg-kelo-background px-4 py-2 text-sm font-bold"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}/> Actualiser</button>
        </header>
        <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-kelo-border p-4"><div className="text-sm text-kelo-muted">En attente</div><div className="mt-1 text-2xl font-extrabold">{pending.length}</div></div>
            <div className="rounded-2xl border border-kelo-border p-4"><div className="text-sm text-kelo-muted">Approuvées</div><div className="mt-1 text-2xl font-extrabold">{requests.filter((r) => r.status === "approved").length}</div></div>
            <div className="rounded-2xl border border-kelo-border p-4"><div className="text-sm text-kelo-muted">Refusées</div><div className="mt-1 text-2xl font-extrabold">{requests.filter((r) => r.status === "rejected").length}</div></div>
          </div>
          {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
          {loading ? <p className="py-12 text-center text-sm text-kelo-muted">Chargement des demandes…</p> : requests.length === 0 ? <p className="py-12 text-center text-sm text-kelo-muted">Aucune demande de certification pour le moment.</p> : (
            <div className="space-y-3">
              {requests.map((item) => (
                <article key={item.openId} className="rounded-2xl border border-kelo-border p-4 sm:p-5">
                  <div className="flex flex-wrap items-start gap-4">
                    {item.avatarUrl ? <img src={item.avatarUrl} alt="" className="h-14 w-14 rounded-full object-cover"/> : <div className="grid h-14 w-14 place-items-center rounded-full bg-kelo-background font-bold">{item.displayName.slice(0,1)}</div>}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 font-bold">{item.displayName}{item.tiktokVerified && <span title="Vérification TikTok native" className="text-sky-500"><ShieldCheck className="h-4 w-4"/></span>}</div>
                      <p className="text-sm text-kelo-muted">@{item.handle}</p>
                      {item.bio && <p className="mt-2 text-sm">{item.bio}</p>}
                      <p className="mt-2 text-xs text-kelo-muted">Demande du {new Date(item.requestedAt).toLocaleString("fr-BE")}</p>
                      {item.profileUrl && <a className="mt-2 inline-block text-sm font-semibold text-kelo-primary" href={item.profileUrl} target="_blank" rel="noreferrer">Ouvrir le profil TikTok ↗</a>}
                    </div>
                    <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${item.status === "pending" ? "bg-amber-100 text-amber-800" : item.status === "approved" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>
                      {item.status === "pending" ? <Clock3 className="h-3 w-3"/> : item.status === "approved" ? <CheckCircle2 className="h-3 w-3"/> : <XCircle className="h-3 w-3"/>}
                      {item.status === "pending" ? "En attente" : item.status === "approved" ? "Certifié Kelo" : "Refusée"}
                    </span>
                  </div>
                  {item.status === "pending" && <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-kelo-border pt-4">
                    <button type="button" onClick={() => review(item, "rejected")} disabled={working === item.openId} className="rounded-full border border-kelo-border px-4 py-2 text-sm font-bold disabled:opacity-50">Refuser</button>
                    <button type="button" onClick={() => review(item, "approved")} disabled={working === item.openId} className="rounded-full bg-kelo-gradient px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{working === item.openId ? "Enregistrement…" : "Approuver la certification"}</button>
                  </div>}
                </article>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
