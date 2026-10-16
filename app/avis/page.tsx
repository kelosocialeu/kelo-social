"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, LoaderCircle, MessageCircle, Send, Star } from "lucide-react";

type Reply = { id: number; body: string; date: string; author: string };
type Review = { id: number; title: string; body: string; date: string; replies: Reply[] };

const categories = ["Expérience", "Suggestion", "Bug", "Autre"] as const;

function dateLabel(value: string) {
  try {
    return new Intl.DateTimeFormat("fr-BE", { dateStyle: "medium" }).format(new Date(value));
  } catch {
    return "";
  }
}

export default function AvisPage() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<(typeof categories)[number]>("Expérience");
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [sending, setSending] = useState(false);
  const [success, setSuccess] = useState("");
  const [submitError, setSubmitError] = useState("");

  const loadReviews = useCallback(async () => {
    setLoadingReviews(true);
    setLoadError("");
    try {
      const response = await fetch("/api/avis", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok && response.status !== 503) throw new Error(data.error || "Chargement impossible.");
      setConfigured(data.configured !== false);
      setReviews(Array.isArray(data.reviews) ? data.reviews : []);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Impossible de charger les avis.");
    } finally {
      setLoadingReviews(false);
    }
  }, []);

  useEffect(() => { void loadReviews(); }, [loadReviews]);

  async function submitReview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    setSuccess("");
    setSubmitError("");
    try {
      const response = await fetch("/api/avis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, category, rating, message, website }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Envoi impossible.");
      setMessage("");
      setName("");
      setRating(5);
      setWebsite("");
      setSuccess("Merci ! Votre avis a été enregistré et est maintenant visible publiquement.");
      await loadReviews();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Impossible d’envoyer votre avis.");
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f8f7fc] text-slate-900">
      <header className="border-b border-violet-100 bg-white/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5">
          <Link href="/" className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-violet-50 hover:text-violet-700">
            <ArrowLeft size={17} /> Retour à Kelo Social
          </Link>
          <span className="rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-bold uppercase tracking-wide text-violet-700">Version Alpha</span>
        </div>
      </header>

      <section className="relative overflow-hidden bg-gradient-to-br from-[#211342] via-[#39206b] to-[#5b35a7] text-white">
        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-fuchsia-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 left-10 h-72 w-72 rounded-full bg-blue-400/20 blur-3xl" />
        <div className="relative mx-auto max-w-6xl px-5 py-16 md:py-20">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm text-violet-100">
            <MessageCircle size={16} /> Votre voix compte
          </div>
          <h1 className="max-w-3xl text-4xl font-black leading-tight tracking-tight md:text-6xl">Les avis font grandir Kelo Social.</h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-violet-100 md:text-lg">
            Partagez votre expérience, proposez une amélioration ou signalez un problème. Lisez les retours de la communauté et les réponses officielles, sans compte et sans e-mail.
          </p>
          <div className="mt-8 flex flex-wrap gap-3 text-sm font-medium text-white/90">
            <span className="rounded-full border border-white/20 bg-white/10 px-4 py-2">Anonyme possible</span>
            <span className="rounded-full border border-white/20 bg-white/10 px-4 py-2">Visible par tous</span>
            <span className="rounded-full border border-white/20 bg-white/10 px-4 py-2">Réponses de l’administration</span>
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 lg:grid-cols-[0.9fr_1.1fr] lg:py-14">
        <section className="h-fit rounded-3xl border border-violet-100 bg-white p-6 shadow-sm md:p-8">
          <div className="mb-6">
            <p className="text-sm font-bold uppercase tracking-wider text-violet-700">Donner son avis</p>
            <h2 className="mt-2 text-2xl font-black">Un retour, une idée ?</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">Aucun compte ni adresse e-mail n’est demandé. Votre pseudo est facultatif.</p>
          </div>

          {!configured && (
            <div role="status" className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
              Le tableau des avis est créé, mais son stockage doit encore être activé par l’administration avant de pouvoir publier.
            </div>
          )}

          <form onSubmit={submitReview} className="space-y-5">
            <div>
              <label htmlFor="feedback-name" className="mb-2 block text-sm font-bold">Pseudo (facultatif)</label>
              <input id="feedback-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Utilisateur anonyme" className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 outline-none transition focus:border-violet-500 focus:ring-4 focus:ring-violet-100" />
            </div>
            <div>
              <label htmlFor="feedback-category" className="mb-2 block text-sm font-bold">Type de retour</label>
              <select id="feedback-category" value={category} onChange={(e) => setCategory(e.target.value as (typeof categories)[number])} className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-violet-500 focus:ring-4 focus:ring-violet-100">
                {categories.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </div>
            <fieldset>
              <legend className="mb-2 block text-sm font-bold">Votre note</legend>
              <div className="flex items-center gap-1" role="radiogroup" aria-label="Note sur 5">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button key={value} type="button" role="radio" aria-checked={rating === value} aria-label={`${value} sur 5`} onClick={() => setRating(value)} className={`rounded-xl p-2 transition focus:outline-none focus:ring-2 focus:ring-violet-400 ${value <= rating ? "text-amber-400" : "text-slate-200"}`}>
                    <Star size={27} fill={value <= rating ? "currentColor" : "none"} />
                  </button>
                ))}
                <span className="ml-2 text-sm font-semibold text-slate-500">{rating}/5</span>
              </div>
            </fieldset>
            <div>
              <label htmlFor="feedback-message" className="mb-2 block text-sm font-bold">Votre avis</label>
              <textarea id="feedback-message" required minLength={10} maxLength={3000} rows={6} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Qu’aimez-vous ? Que faudrait-il améliorer ? Décrivez le problème rencontré…" className="w-full resize-y rounded-2xl border border-slate-200 bg-white px-4 py-3 leading-6 outline-none transition focus:border-violet-500 focus:ring-4 focus:ring-violet-100" />
              <p className="mt-1 text-right text-xs text-slate-400">{message.length}/3000</p>
            </div>
            <div className="hidden" aria-hidden="true">
              <label htmlFor="feedback-website">Site web</label>
              <input id="feedback-website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </div>
            {success && <p role="status" className="flex gap-2 rounded-2xl bg-emerald-50 p-4 text-sm font-medium leading-6 text-emerald-800"><CheckCircle2 size={19} className="mt-0.5 shrink-0" />{success}</p>}
            {submitError && <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm leading-6 text-red-700">{submitError}</p>}
            <button type="submit" disabled={sending || !configured} className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-4 font-bold text-white shadow-lg shadow-violet-200 transition hover:-translate-y-0.5 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-50">
              {sending ? <LoaderCircle size={19} className="animate-spin" /> : <Send size={18} />}
              {sending ? "Envoi en cours…" : "Publier mon avis"}
            </button>
            <p className="text-xs leading-5 text-slate-400">N’indiquez pas de mot de passe, d’adresse privée ni d’autre information sensible. Les avis publiés sont publics.</p>
          </form>
        </section>

        <section>
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <p className="text-sm font-bold uppercase tracking-wider text-violet-700">La communauté</p>
              <h2 className="mt-2 text-2xl font-black md:text-3xl">Avis et réponses</h2>
            </div>
            <span className="shrink-0 rounded-full bg-white px-3 py-2 text-sm font-bold text-slate-500 shadow-sm">{reviews.length} avis</span>
          </div>

          {loadingReviews ? (
            <div className="flex items-center justify-center gap-3 rounded-3xl border border-slate-200 bg-white p-12 text-slate-500"><LoaderCircle size={20} className="animate-spin" /> Chargement des avis…</div>
          ) : loadError ? (
            <div role="alert" className="rounded-3xl border border-red-100 bg-white p-6 text-sm leading-6 text-red-700">{loadError}<button onClick={() => void loadReviews()} className="mt-3 block font-bold text-violet-700 underline">Réessayer</button></div>
          ) : reviews.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-violet-200 bg-white/80 p-8 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-50 text-violet-700"><MessageCircle size={25} /></div>
              <h3 className="mt-4 text-lg font-bold">Soyez le premier à donner votre avis</h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">Les retours de la communauté apparaîtront ici avec les réponses officielles de Kelo Social.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {reviews.map((review) => (
                <article key={review.id} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-bold text-violet-700">{review.title || "Avis utilisateur"}</span>
                    <time dateTime={review.date} className="text-xs text-slate-400">{dateLabel(review.date)}</time>
                  </div>
                  <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-7 text-slate-700">{review.body}</p>
                  {review.replies.map((reply) => (
                    <div key={reply.id} className="mt-5 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4">
                      <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-900"><MessageCircle size={16} /> Réponse de Kelo Social</div>
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-emerald-950">{reply.body}</p>
                      <time dateTime={reply.date} className="mt-2 block text-xs text-emerald-700/70">{dateLabel(reply.date)}</time>
                    </div>
                  ))}
                </article>
              ))}
            </div>
          )}
          <p className="mt-5 text-xs leading-5 text-slate-400">Les avis sont publics. L’administration répond aux retours retenus pour une réponse publique.</p>
        </section>
      </div>
      <footer className="border-t border-slate-200 bg-white px-5 py-6 text-center text-sm text-slate-500">
        Kelo Social · Espace public de retours utilisateurs · <Link href="/privacy" className="font-semibold text-violet-700 hover:underline">Confidentialité</Link>
      </footer>
    </main>
  );
}
