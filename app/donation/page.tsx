"use client";

import Link from "next/link";
import { ArrowLeft, Heart, Coffee, ShieldCheck, Sparkles } from "lucide-react";

import Sidebar from "@/components/layout/Sidebar";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { useTranslation } from "@/components/providers/TranslationProvider";

const DONATION_URL = "https://ko-fi.com/kelosocialeu";

export default function DonationPage() {
  const { checked, handle } = useRequireAuth();
  const { t } = useTranslation();

  const logout = () => {
    localStorage.clear();
    window.location.href = "/login";
  };

  if (!checked) {
    return <div className="flex min-h-screen items-center justify-center bg-kelo-background text-kelo-muted">{t("common.loading", "Chargement...")}</div>;
  }

  return (
    <div className="min-h-screen bg-kelo-background text-kelo-text">
      <div className="flex min-h-screen">
        <Sidebar handle={handle} onLogout={logout} />
        <main className="min-w-0 flex-1 px-4 pb-28 pt-6 md:px-8 md:pb-10 md:pt-10">
          <div className="mx-auto max-w-4xl">
            <Link href="/feed" className="mb-6 inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-bold text-kelo-muted transition hover:bg-white hover:text-kelo-primary">
              <ArrowLeft className="h-4 w-4" /> {t("donation.back", "Retour à l’accueil")}
            </Link>

            <section className="relative overflow-hidden rounded-[32px] bg-kelo-gradient p-7 text-white shadow-xl md:p-12">
              <div className="absolute -right-12 -top-16 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
              <div className="relative max-w-2xl">
                <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/25 bg-white/15">
                  <Heart className="h-7 w-7" />
                </div>
                <p className="text-sm font-extrabold uppercase tracking-[0.2em] text-white/80">Kelo Social</p>
                <h1 className="mt-3 text-3xl font-black leading-tight md:text-5xl">{t("donation.title", "Soutenir Kelo Social")}</h1>
                <p className="mt-4 max-w-xl text-base leading-7 text-white/90 md:text-lg">
                  {t("donation.intro", "Kelo Social avance grâce à celles et ceux qui croient en un réseau social plus ouvert. Si vous le souhaitez, vous pouvez soutenir le projet par un don volontaire.")}
                </p>
                <a href={DONATION_URL} target="_blank" rel="noopener noreferrer" className="mt-7 inline-flex min-h-12 items-center justify-center gap-3 rounded-full bg-white px-6 py-3 font-extrabold text-kelo-primary shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl">
                  <Coffee className="h-5 w-5" /> {t("donation.cta", "Faire un don sur Ko-fi")} <span aria-hidden="true">↗</span>
                </a>
                <p className="mt-3 text-xs text-white/75">{t("donation.external", "Vous serez redirigé vers Ko-fi pour effectuer votre don.")}</p>
              </div>
            </section>

            <section className="mt-6 grid gap-4 md:grid-cols-2">
              <article className="rounded-3xl border border-kelo-border bg-white p-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-kelo-background text-kelo-primary"><Sparkles className="h-5 w-5" /></div>
                <h2 className="mt-4 text-xl font-black">{t("donation.whyTitle", "Faire grandir le projet")}</h2>
                <p className="mt-2 text-sm leading-6 text-kelo-muted">{t("donation.whyText", "Les dons peuvent contribuer aux frais techniques et à l’amélioration progressive de Kelo Social, tout en préservant son indépendance.")}</p>
              </article>
              <article className="rounded-3xl border border-kelo-border bg-white p-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-kelo-background text-kelo-primary"><ShieldCheck className="h-5 w-5" /></div>
                <h2 className="mt-4 text-xl font-black">{t("donation.voluntaryTitle", "Un soutien entièrement volontaire")}</h2>
                <p className="mt-2 text-sm leading-6 text-kelo-muted">{t("donation.voluntaryText", "Les dons ne sont pas obligatoires pour utiliser Kelo Social. Aucun achat ni abonnement n’est nécessaire pour participer à la communauté.")}</p>
              </article>
            </section>
            <p className="mx-auto mt-6 max-w-2xl text-center text-xs leading-5 text-kelo-muted">{t("donation.note", "Merci de faire partie de l’aventure Kelo Social, que vous donniez ou non. Votre présence et vos retours comptent aussi.")}</p>
          </div>
        </main>
      </div>
    </div>
  );
}
