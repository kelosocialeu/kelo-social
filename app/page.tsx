"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthContext } from "@/components/providers/AuthProvider";
import { useTranslation } from "@/components/providers/TranslationProvider";

const LOGO = "https://kelosocial.sirv.com/logo.png";

export default function LandingPage() {
  const router = useRouter();
  const { session, checked } = useAuthContext();
  const { t, locale, setLanguage } = useTranslation();
  const [dark, setDark] = useState(false);

  useEffect(() => {
    if (checked && session) router.replace("/feed");
  }, [checked, session, router]);

  useEffect(() => {
    const saved = window.localStorage.getItem("kelo-landing-theme");
    setDark(saved === "dark");
  }, []);

  const toggleTheme = () => {
    setDark((current) => {
      const next = !current;
      window.localStorage.setItem("kelo-landing-theme", next ? "dark" : "light");
      return next;
    });
  };

  if (!checked || session) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-white">
        <div className="h-7 w-7 rounded-full border-2 border-[#E1E3F2] border-t-violet-600" />
      </main>
    );
  }

  const features = [
    [t("landing.cards.algorithm.title", "Votre algorithme"), t("landing.cards.algorithm.text", "Choisissez le niveau d’algorithme qui vous convient dans les paramètres.")],
    [t("landing.cards.identity.title", "Kelo ID"), t("landing.cards.identity.text", "Une identité vérifiable pour mieux distinguer les différents types de comptes.")],
    [t("landing.cards.federation.title", "AT Protocol"), t("landing.cards.federation.text", "Une technologie ouverte qui permet à différents services sociaux de communiquer entre eux.")],
  ];

  return (
    <main className={`relative min-h-screen overflow-hidden transition-colors duration-300 ${dark ? "bg-[#09091A] text-white" : "bg-[#F8F9FF] text-gray-950"}`}>
      <div className="pointer-events-none fixed inset-0 -z-0 overflow-hidden"><div className="absolute -left-32 top-24 h-80 w-80 rounded-full bg-[#2563FF]/10 blur-3xl animate-[float_10s_ease-in-out_infinite]" /><div className="absolute right-[-10rem] top-1/3 h-96 w-96 rounded-full bg-[#8B5CFF]/10 blur-3xl animate-[float_12s_ease-in-out_infinite_reverse]" /><div className="absolute left-1/3 bottom-[-10rem] h-80 w-80 rounded-full bg-[#EC4899]/8 blur-3xl animate-[float_14s_ease-in-out_infinite]" /></div>
      <header className={`sticky top-0 z-50 border-b backdrop-blur-xl transition-colors duration-300 ${dark ? "border-white/10 bg-[#09091A]/90" : "border-white/70 bg-white/90 shadow-sm"}`}>
        <div className="mx-auto flex min-h-14 max-w-6xl items-center justify-between gap-3 px-4">
          <Link href="/" aria-label="Kelo Social" className="shrink-0">
            <span className="inline-flex rounded-2xl p-1 transition-transform duration-200 hover:scale-105">
              <img src={LOGO} alt="Kelo Social" width={190} height={46} className="h-8 w-auto rounded-xl sm:h-11 sm:rounded-2xl" />
            </span>
          </Link>
          <nav className="flex min-w-0 items-center justify-end gap-1.5 sm:gap-2">
            <label className={`inline-flex h-9 max-w-[4.25rem] items-center gap-1 rounded-lg border px-1.5 sm:h-9 sm:max-w-[10rem] sm:gap-1.5 sm:rounded-xl sm:px-3 ${dark ? "border-white/10 bg-white/5 text-white" : "border-[#DDE0F2] bg-white text-gray-700"}`}>
              <span aria-hidden="true" className="shrink-0 text-sm sm:text-base">🌐</span>
              <span className="sr-only">Langue de l’interface</span>
              <select
                aria-label="Langue de l’interface"
                value={locale}
                onChange={(event) => { void setLanguage(event.target.value); }}
                className={`min-w-0 w-full cursor-pointer appearance-none truncate bg-transparent text-xs font-bold outline-none ${dark ? "text-white" : "text-gray-700"}`}
              >
                <option value="af">Afrikaans</option><option value="am">አማርኛ</option><option value="ar">العربية</option><option value="az">Azərbaycanca</option><option value="bg">Български</option><option value="bn">বাংলা</option><option value="bs">Bosanski</option><option value="ca">Català</option><option value="cs">Čeština</option><option value="da">Dansk</option><option value="de">Deutsch</option><option value="el">Ελληνικά</option><option value="en">English</option><option value="es">Español</option><option value="et">Eesti</option><option value="fa">فارسی</option><option value="fi">Suomi</option><option value="fil">Filipino</option><option value="fr">Français</option><option value="gu">ગુજરાતી</option><option value="ha">Hausa</option><option value="he">עברית</option><option value="hi">हिन्दी</option><option value="hr">Hrvatski</option><option value="hu">Magyar</option><option value="hy">Հայերեն</option><option value="id">Bahasa Indonesia</option><option value="ig">Igbo</option><option value="it">Italiano</option><option value="ja">日本語</option><option value="jv">Basa Jawa</option><option value="ka">ქართული</option><option value="kk">Қазақша</option><option value="km">ខ្មែរ</option><option value="kn">ಕನ್ನಡ</option><option value="ko">한국어</option><option value="ky">Кыргызча</option><option value="lo">ລາວ</option><option value="lt">Lietuvių</option><option value="lv">Latviešu</option><option value="mg">Malagasy</option><option value="mk">Македонски</option><option value="ml">മലയാളം</option><option value="mn">Монгол</option><option value="mr">मराठी</option><option value="ms">Bahasa Melayu</option><option value="my">မြန်မာ</option><option value="ne">नेपाली</option><option value="nl">Nederlands</option><option value="no">Norsk</option><option value="or">ଓଡ଼ିଆ</option><option value="pa">ਪੰਜਾਬੀ</option><option value="pl">Polski</option><option value="pt">Português</option><option value="ro">Română</option><option value="ru">Русский</option><option value="rw">Kinyarwanda</option><option value="si">සිංහල</option><option value="sk">Slovenčina</option><option value="sl">Slovenščina</option><option value="so">Soomaali</option><option value="sq">Shqip</option><option value="sr">Српски</option><option value="su">Basa Sunda</option><option value="sv">Svenska</option><option value="sw">Kiswahili</option><option value="ta">தமிழ்</option><option value="te">తెలుగు</option><option value="tg">Тоҷикӣ</option><option value="th">ไทย</option><option value="tk">Türkmençe</option><option value="tr">Türkçe</option><option value="uk">Українська</option><option value="ur">اردو</option><option value="uz">Oʻzbekcha</option><option value="vi">Tiếng Việt</option><option value="xh">isiXhosa</option><option value="yo">Yorùbá</option><option value="zh-CN">简体中文</option><option value="zu">isiZulu</option>
              </select>
            </label>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={dark ? "Passer au mode clair" : "Passer au mode sombre"}
              className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border px-2.5 sm:px-3 text-xs font-bold transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${dark ? "border-white/10 bg-white/5 text-white hover:bg-white/10" : "border-[#DDE0F2] bg-white text-gray-700 hover:bg-[#F5F3FF]"}`}
            >
              <span className="text-sm">{dark ? "☀" : "☾"}</span>
              <span className="hidden sm:inline">{dark ? "Clair" : "Sombre"}</span>
            </button>
            <Link href="/login" className={`hidden rounded-lg px-2.5 py-2 text-sm font-semibold transition-colors sm:inline-flex ${dark ? "text-gray-200 hover:bg-gray-800" : "text-gray-700 hover:bg-gray-100"}`}>{t("auth.login.submit", "Se connecter")}</Link>
            <Link href="/signup" className="inline-flex shrink-0 items-center rounded-xl bg-gradient-to-r from-[#2563FF] via-[#6D5DFB] to-[#8B5CFF] px-2.5 py-2 text-[11px] font-bold text-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg sm:px-4 sm:text-sm">{t("landing.hero.join", "Rejoindre Kelo Social")}</Link>
          </nav>
        </div>
      </header>

      <section className={`relative overflow-hidden border-b transition-colors duration-300 ${dark ? "border-white/10 bg-[#070714]" : "border-[#E5E7F7] bg-[#F7F8FF]"}`}>
        <div className="absolute inset-0 pointer-events-none">
          <div className={`absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl ${dark ? "bg-[#6D5DFB]/10" : "bg-[#6D5DFB]/12"}`} />
          <div className="absolute -left-24 top-20 h-72 w-72 rounded-full bg-[#2563FF]/15 blur-3xl animate-[float_8s_ease-in-out_infinite]" />
          <div className="absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-[#EC4899]/15 blur-3xl animate-[float_10s_ease-in-out_infinite_reverse]" />
        </div>

        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-[1.15fr_.85fr] lg:gap-6">
          <div className="relative z-10 text-center lg:text-left">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#8B5CFF]/20 bg-white/70 px-3 py-1.5 text-xs font-bold text-[#6D5DFB] shadow-sm backdrop-blur dark:bg-white/5">
              <span className="h-2 w-2 rounded-full bg-gradient-to-r from-[#2563FF] to-[#EC4899] animate-pulse" />
              {"Kelo Social · Version Alpha"}
            </div>

            <h1 className="max-w-3xl text-4xl font-black leading-[1.02] tracking-[-0.04em] sm:text-6xl lg:text-[4.25rem]">
              {t("landing.hero.title", "Le réseau social qui vous permet de")}
              <span className="mt-2 block bg-gradient-to-r from-[#2563FF] via-[#6D5DFB] to-[#EC4899] bg-clip-text pb-2 text-transparent">{t("landing.hero.emphasis", "reprendre le contrôle de votre expérience.")}</span>
            </h1>

            <p className={`mx-auto mt-6 max-w-xl text-base leading-7 lg:mx-0 ${dark ? "text-gray-300" : "text-gray-600"}`}>
              {t("landing.hero.description", "Une expérience sociale moderne construite avec l’AT Protocol, avec des choix d’algorithme et une architecture ouverte.")}
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center lg:justify-start">
              <Link href="/signup" className="group inline-flex min-h-12 items-center justify-center rounded-2xl bg-gradient-to-r from-[#2563FF] via-[#6D5DFB] to-[#8B5CFF] px-6 font-bold text-white shadow-[0_12px_35px_rgba(109,93,251,.25)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_18px_45px_rgba(109,93,251,.35)]">
                {t("landing.hero.join", "Rejoindre Kelo Social")} <span className="ml-2 transition-transform group-hover:translate-x-1">→</span>
              </Link>
              <Link href="/login" className={`inline-flex min-h-12 items-center justify-center rounded-2xl border px-6 font-bold backdrop-blur transition-all duration-300 hover:-translate-y-1 ${dark ? "border-white/15 bg-white/5 text-white hover:bg-white/10" : "border-[#D9DCF0] bg-white/80 text-gray-800 hover:bg-white"}`}>
                {t("landing.hero.existing", "J’ai déjà un compte")}
              </Link>
            </div>

            <div className={`mt-6 flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm font-semibold lg:justify-start ${dark ? "text-gray-200" : "text-gray-700"}`}>
              <span>✓ {t("landing.hero.atproto", "Basé sur AT Protocol")}</span>
              <span>✓ {t("landing.hero.pds", "Architecture ouverte")}</span>
              <span>✓ {t("landing.hero.verify", "Kelo ID")}</span>
            </div>
          </div>

          <div className="relative mx-auto h-[360px] w-full max-w-[560px] sm:h-[430px] lg:h-[460px]" role="img" aria-label="Illustration de l’interface du fil Kelo Social">
            <div className="absolute inset-0 rounded-[3rem] bg-gradient-to-br from-[#2563FF]/15 via-[#8B5CFF]/15 to-[#EC4899]/15 blur-2xl" />
            <div className={`absolute inset-[3%] overflow-hidden rounded-[2rem] border shadow-2xl ${dark ? "border-white/15 bg-[#101022] shadow-black/30" : "border-white/90 bg-white shadow-[#6D5DFB]/15"}`}>
              <div className={`flex h-11 items-center gap-2 border-b px-4 ${dark ? "border-white/10 bg-white/[0.04]" : "border-[#E8EAF5] bg-[#F8F9FF]"}`}>
                <span className="h-2.5 w-2.5 rounded-full bg-[#EC4899]/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#22C55E]/80" />
                <div className={`ml-3 h-5 flex-1 rounded-md border px-3 ${dark ? "border-white/10 bg-black/20" : "border-[#E5E7F3] bg-white"}`} />
              </div>
              <div className="grid h-[calc(100%-2.75rem)] grid-cols-[54px_1fr] sm:grid-cols-[68px_1fr]">
                <div className={`flex flex-col items-center gap-5 border-r py-5 ${dark ? "border-white/10 bg-white/[0.025]" : "border-[#E8EAF5] bg-[#FAFAFF]"}`}>
                  <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-[#2563FF] via-[#6D5DFB] to-[#EC4899] shadow-md" />
                  <span className="h-5 w-5 rounded-lg bg-[#6D5DFB]/20" />
                  <span className="h-5 w-5 rounded-lg bg-[#2563FF]/15" />
                  <span className="h-5 w-5 rounded-lg bg-[#EC4899]/15" />
                  <span className="h-5 w-5 rounded-lg bg-[#8B5CFF]/15" />
                </div>
                <div className="min-w-0 overflow-hidden p-3 sm:p-5">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className={`h-4 w-28 max-w-full rounded-md ${dark ? "bg-white/20" : "bg-[#D9DDF1]"}`} />
                      <div className={`mt-2 h-2.5 w-40 max-w-full rounded-md ${dark ? "bg-white/10" : "bg-[#ECEEF8]"}`} />
                    </div>
                    <div className="h-8 w-20 shrink-0 rounded-xl bg-gradient-to-r from-[#2563FF] via-[#6D5DFB] to-[#8B5CFF] opacity-90" />
                  </div>
                  <div className={`mb-3 rounded-2xl border p-3 sm:p-4 ${dark ? "border-white/10 bg-white/[0.035]" : "border-[#E8EAF5] bg-white"}`}>
                    <div className="mb-3 flex items-center gap-2.5">
                      <div className="h-8 w-8 shrink-0 rounded-full bg-gradient-to-br from-[#2563FF] to-[#8B5CFF]" />
                      <div className="min-w-0 flex-1">
                        <div className={`h-2.5 w-24 rounded ${dark ? "bg-white/20" : "bg-[#C9CEE5]"}`} />
                        <div className={`mt-2 h-2 w-16 rounded ${dark ? "bg-white/10" : "bg-[#ECEEF8]"}`} />
                      </div>
                    </div>
                    <div className={`h-2.5 w-full rounded ${dark ? "bg-white/15" : "bg-[#E5E8F5]"}`} />
                    <div className={`mt-2 h-2.5 w-4/5 rounded ${dark ? "bg-white/10" : "bg-[#EEF0F8]"}`} />
                    <div className="mt-3 h-24 rounded-xl bg-gradient-to-br from-[#2563FF]/20 via-[#8B5CFF]/15 to-[#EC4899]/20 sm:h-32" />
                    <div className="mt-3 flex gap-4">
                      <span className="h-2 w-10 rounded bg-[#EC4899]/35" />
                      <span className="h-2 w-10 rounded bg-[#6D5DFB]/35" />
                      <span className="h-2 w-10 rounded bg-[#2563FF]/35" />
                    </div>
                  </div>
                  <div className={`rounded-2xl border p-3 sm:p-4 ${dark ? "border-white/10 bg-white/[0.035]" : "border-[#E8EAF5] bg-white"}`}>
                    <div className="mb-3 flex items-center gap-2.5">
                      <div className="h-8 w-8 shrink-0 rounded-full bg-gradient-to-br from-[#EC4899] to-[#F59E0B]" />
                      <div className="min-w-0 flex-1">
                        <div className={`h-2.5 w-20 rounded ${dark ? "bg-white/20" : "bg-[#C9CEE5]"}`} />
                        <div className={`mt-2 h-2 w-14 rounded ${dark ? "bg-white/10" : "bg-[#ECEEF8]"}`} />
                      </div>
                    </div>
                    <div className={`h-2.5 w-full rounded ${dark ? "bg-white/15" : "bg-[#E5E8F5]"}`} />
                    <div className={`mt-2 h-2.5 w-3/5 rounded ${dark ? "bg-white/10" : "bg-[#EEF0F8]"}`} />
                  </div>
                </div>
              </div>
              <div className={`pointer-events-none absolute bottom-4 right-4 rounded-full border px-3 py-1.5 text-xs font-bold shadow-lg backdrop-blur ${dark ? "border-white/15 bg-[#17172B]/90 text-gray-200" : "border-[#E4E6F5] bg-white/95 text-[#51468B]"}`}>Aperçu du fil Kelo Social</div>
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Informations sur la version Alpha" className={`px-4 py-5 ${dark ? "bg-[#111126]" : "bg-white"}`}>
        <div className={`mx-auto flex max-w-6xl flex-col gap-3 rounded-2xl border px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 ${dark ? "border-[#8B5CFF]/30 bg-[#8B5CFF]/[0.08]" : "border-[#8B5CFF]/20 bg-[#F3F0FF]"}`}>
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563FF] to-[#8B5CFF] text-sm font-black text-white">α</span>
            <div>
              <h2 className={`font-extrabold ${dark ? "text-white" : "text-[#30265F]"}`}>Kelo Social est en version Alpha</h2>
              <p className={`mt-1 text-sm leading-6 ${dark ? "text-gray-300" : "text-gray-700"}`}>La plateforme évolue encore : certaines fonctions et certains affichages peuvent changer. Merci de nous aider à améliorer l’expérience.</p>
            </div>
          </div>
          <a href="mailto:support@kelosocial.eu?subject=Retour%20sur%20Kelo%20Social%20Alpha" className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl border border-[#8B5CFF]/30 bg-white/70 px-4 py-2 text-sm font-bold text-[#51468B] transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CFF] dark:bg-white/5 dark:text-white dark:hover:bg-white/10">Envoyer un retour ↗</a>
        </div>
      </section>

      <section className={`relative overflow-hidden border-y px-4 py-20 sm:py-28 ${dark ? "border-white/10 bg-[#0A0A19]" : "border-[#E8EAF5] bg-[#F8F9FF]"}`}>
        <div className="mx-auto max-w-6xl">
          <div className="max-w-2xl">
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-[#6D5DFB]">Contrôle de l’algorithme</p>
            <h2 className="mt-3 text-3xl font-black tracking-tight sm:text-5xl">Vous choisissez votre expérience.</h2>
            <p className={`mt-4 text-base leading-7 ${dark ? "text-gray-300" : "text-gray-600"}`}>
              Choisissez le poids des recommandations personnalisées dans votre fil. Les niveaux indiquent une intensité relative, pas une durée d’utilisation garantie. Pendant l’Alpha, le comportement des recommandations peut encore évoluer.
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Très peu", "Personnalisation légère", "Découverte mesurée", "Le fil s’appuie plus discrètement sur vos centres d’intérêt et laisse davantage de place à une diversité de publications.", "from-[#22D3EE] to-[#2563FF]"],
              ["Moyen", "Personnalisation équilibrée", "Le choix recommandé", "Un équilibre entre les publications de vos abonnements, la découverte et les recommandations personnalisées. C’est le niveau par défaut présenté par Kelo Social.", "from-[#2563FF] to-[#6D5DFB]"],
              ["Addictif moyen", "Personnalisation renforcée", "Plus de recommandations", "Le fil accorde davantage de poids aux signaux d’intérêt pour proposer plus de contenus personnalisés. Vous gardez la possibilité de modifier ce choix dans les paramètres.", "from-[#6D5DFB] to-[#EC4899]"],
              ["Addictif", "Personnalisation élevée", "Le niveau le plus intense", "Les recommandations personnalisées occupent une place plus importante dans le fil. Ce réglage ne garantit ni une durée d’utilisation ni un résultat précis.", "from-[#EC4899] to-[#F59E0B]"],
            ].map(([title, duration, label, description, gradient], index) => (
              <article key={title} className={`group relative overflow-hidden rounded-[1.75rem] border p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${index === 1 ? (dark ? "border-[#8B5CFF]/70 bg-[#8B5CFF]/[0.09] ring-1 ring-[#8B5CFF]/35" : "border-[#8B5CFF]/60 bg-white ring-1 ring-[#8B5CFF]/20 shadow-[0_12px_35px_rgba(109,93,251,.10)]") : (dark ? "border-white/10 bg-white/[0.04]" : "border-[#E3E5F2] bg-white")}`}>
                <div className={`mb-5 h-1.5 w-14 rounded-full bg-gradient-to-r ${gradient} transition-all duration-300 group-hover:w-20`} />
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-2">
                    <div className={`text-xs font-black uppercase tracking-widest ${dark ? "text-gray-300" : "text-gray-600"}`}>Niveau {index + 1}</div>
                    <div className="flex items-center gap-1.5" role="img" aria-label={`Intensité ${index + 1} sur 4`}>
                      {[0, 1, 2, 3].map((dot) => <span key={dot} className={`h-2 w-2 rounded-full ${dot < index + 1 ? (index === 0 ? "bg-[#22D3EE]" : index === 1 ? "bg-[#6D5DFB]" : index === 2 ? "bg-[#EC4899]" : "bg-[#F59E0B]") : (dark ? "bg-white/15" : "bg-[#D9DCEF]")}`} />)}
                    </div>
                    {index === 1 && <span className="inline-flex w-fit rounded-full bg-[#8B5CFF]/15 px-2 py-1 text-[10px] font-extrabold text-[#8B5CFF]">Niveau par défaut</span>}
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${dark ? "bg-white/10 text-white" : "bg-[#F1F0FF] text-[#51468B]"}`}>{duration}</span>
                </div>
                <h3 className="mt-4 text-xl font-black">{title}</h3>
                <p className={`mt-1 text-xs font-bold uppercase tracking-wide ${dark ? "text-gray-400" : "text-[#6D5DFB]"}`}>{label}</p>
                <p className={`mt-3 max-w-[34ch] text-[0.9375rem] leading-7 ${dark ? "text-gray-200" : "text-gray-700"}`}>{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden px-4 py-20 sm:py-28">
        <div className="mx-auto max-w-6xl">
          <div className="mb-12 grid items-end gap-5 lg:grid-cols-[1fr_auto]">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-[#6D5DFB]">{t("landing.why.eyebrow", "Pourquoi Kelo Social ?")}</p>
              <h2 className="mt-3 max-w-2xl text-3xl font-black tracking-tight sm:text-5xl">{t("landing.why.title", "Une expérience sociale qui vous ressemble.")}</h2>
            </div>
            <p className={`max-w-md text-sm leading-6 lg:text-right ${dark ? "text-gray-400" : "text-gray-600"}`}>{t("landing.why.description", "Kelo Social vous donne les outils pour personnaliser votre expérience sociale et garder davantage de contrôle.")}</p>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {features.map(([title, description], index) => (
              <article key={title} className={`group relative min-h-56 overflow-hidden rounded-[2rem] border p-7 transition-all duration-500 hover:-translate-y-2 hover:shadow-2xl ${dark ? "border-white/10 bg-white/[0.04]" : "border-[#E4E6F5] bg-white shadow-[0_15px_50px_rgba(38,42,90,.07)]"}`} style={{ animation: `fadeUp 0.5s ease-out ${index * 100}ms both` }}>
                <div className={`absolute -right-10 -top-10 h-32 w-32 rounded-full blur-3xl transition-transform duration-500 group-hover:scale-150 ${index === 0 ? "bg-[#2563FF]/20" : index === 1 ? "bg-[#EC4899]/20" : "bg-[#8B5CFF]/20"}`} />
                <div className="relative">
                  <div className="mb-7 flex items-center justify-between">
                    <span className={`flex h-11 w-11 items-center justify-center rounded-2xl text-lg font-black text-white shadow-lg ${index === 0 ? "bg-gradient-to-br from-[#2563FF] to-[#22D3EE]" : index === 1 ? "bg-gradient-to-br from-[#EC4899] to-[#F59E0B]" : "bg-gradient-to-br from-[#6D5DFB] to-[#8B5CFF]"}`}>
                      {index === 0 ? "✦" : index === 1 ? "✓" : "∞"}
                    </span>
                    <span aria-hidden="true" className={`text-4xl font-black tracking-tight transition-transform duration-500 group-hover:scale-110 ${dark ? "text-white/45" : "text-[#51468B]/75"}`}>0{index + 1}</span>
                  </div>
                  <h3 className="text-xl font-black">{title}</h3>
                  <p className={`mt-3 max-w-[34ch] text-[0.9375rem] leading-7 ${dark ? "text-gray-200" : "text-gray-700"}`}>{description}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className={`relative overflow-hidden px-4 py-20 sm:py-24 ${dark ? "bg-[#0D0D22]" : "bg-white"}`}>
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#8B5CFF]/40 to-transparent" />
        <div className="absolute -left-24 top-10 h-64 w-64 rounded-full bg-[#2563FF]/10 blur-3xl" />
        <div className="absolute -right-24 bottom-0 h-64 w-64 rounded-full bg-[#EC4899]/10 blur-3xl" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-8 lg:grid-cols-[.95fr_1.05fr] lg:gap-10">
          <div className="min-w-0">
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-[#6D5DFB]">{t("landing.about.eyebrow", "Kelo Social")}</p>
            <h2 className="mt-3 text-3xl font-black tracking-tight sm:text-5xl">{t("landing.about.title", "Un réseau social pensé pour vous.")}</h2>
            <div aria-hidden="true" className={`relative mt-7 overflow-hidden rounded-[1.75rem] border p-4 sm:p-5 ${dark ? "border-white/10 bg-[#111127]" : "border-[#E5E7F7] bg-white"}`}>
              <div className="mb-4 flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#EC4899]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#22C55E]" />
                <div className={`ml-2 h-5 flex-1 rounded-md ${dark ? "bg-white/[0.07]" : "bg-[#F1F2FA]"}`} />
              </div>
              <div className="grid grid-cols-[auto_1fr] gap-3">
                <div className="flex flex-col gap-2 pt-1">
                  <span className="h-7 w-7 rounded-xl bg-gradient-to-br from-[#2563FF] to-[#8B5CFF]" />
                  <span className={`h-5 w-5 rounded-md ${dark ? "bg-white/10" : "bg-[#E9EAFE]"}`} />
                  <span className={`h-5 w-5 rounded-md ${dark ? "bg-white/10" : "bg-[#FBE7F2]"}`} />
                </div>
                <div className="min-w-0 space-y-3">
                  <div className={`rounded-xl border p-3 ${dark ? "border-white/10 bg-white/[0.035]" : "border-[#E7E9F5] bg-[#FCFCFF]"}`}>
                    <div className="mb-3 flex items-center gap-2">
                      <span className="h-7 w-7 rounded-full bg-gradient-to-br from-[#2563FF] to-[#8B5CFF]" />
                      <span className={`h-2.5 w-24 rounded-full ${dark ? "bg-white/20" : "bg-[#C9CEE5]"}`} />
                    </div>
                    <div className={`h-2 w-full rounded-full ${dark ? "bg-white/10" : "bg-[#E5E8F5]"}`} />
                    <div className={`mt-2 h-2 w-3/4 rounded-full ${dark ? "bg-white/[0.07]" : "bg-[#EEF0F8]"}`} />
                    <div className="mt-3 h-16 rounded-lg bg-gradient-to-r from-[#2563FF]/20 via-[#8B5CFF]/20 to-[#EC4899]/20 sm:h-20" />
                  </div>
                  <div className={`flex items-center gap-2 rounded-xl border p-3 ${dark ? "border-white/10 bg-white/[0.035]" : "border-[#E7E9F5] bg-white"}`}>
                    <span className="h-7 w-7 rounded-full bg-gradient-to-br from-[#EC4899] to-[#F59E0B]" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className={`h-2.5 w-20 rounded-full ${dark ? "bg-white/20" : "bg-[#C9CEE5]"}`} />
                      <div className={`h-2 w-full rounded-full ${dark ? "bg-white/10" : "bg-[#E5E8F5]"}`} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className={`rounded-[2rem] border p-7 sm:p-9 ${dark ? "border-white/10 bg-white/[0.04]" : "border-[#E6E8F5] bg-[#F8F9FF]"}`}>
            <div className="mb-5 h-1.5 w-20 rounded-full bg-gradient-to-r from-[#2563FF] via-[#6D5DFB] to-[#EC4899]" />
            <p className={`text-base leading-8 ${dark ? "text-gray-300" : "text-gray-600"}`}>
              {t("landing.about.description", "Publiez, échangez et découvrez du contenu dans un espace pensé pour être simple, vivant et personnalisable. Choisissez votre expérience algorithmique et utilisez Kelo ID lorsque vous souhaitez vérifier votre identité.")}
            </p>
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden px-4 py-20 sm:py-28">
        <div className="mx-auto max-w-6xl overflow-hidden rounded-[2.5rem] border border-[#8B5CFF]/20 bg-gradient-to-br from-[#2563FF] via-[#6D5DFB] to-[#EC4899] p-[1px] shadow-[0_25px_80px_rgba(109,93,251,.18)]">
          <div className={`relative overflow-hidden rounded-[2.45rem] px-6 py-12 sm:px-12 sm:py-16 ${dark ? "bg-[#0C0C1D]" : "bg-white"}`}>
            <div className="absolute right-[-80px] top-[-100px] h-64 w-64 rounded-full bg-[#8B5CFF]/10 blur-3xl" />
            <div className="relative grid items-center gap-10 lg:grid-cols-[1fr_.8fr]">
              <div>
                <p className="text-sm font-bold uppercase tracking-[0.18em] text-[#6D5DFB]">{t("landing.atproto.eyebrow", "Technologie")}</p>
                <h2 className="mt-3 text-3xl font-black tracking-tight sm:text-5xl">{t("landing.atproto.title", "AT Protocol, c’est quoi ?")}</h2>
                <p className={`mt-5 max-w-2xl text-base leading-7 ${dark ? "text-gray-300" : "text-gray-600"}`}>
                  {t("landing.atproto.description", "AT Protocol est une technologie ouverte qui permet à différents services sociaux de communiquer entre eux. Votre identité et vos données sont ainsi pensées pour être plus portables entre les services compatibles.")}
                </p>
              </div>
              <div className="relative mx-auto flex min-h-56 w-full max-w-sm items-center justify-center overflow-hidden rounded-[1.75rem] border border-[#8B5CFF]/20 bg-gradient-to-br from-[#2563FF]/[0.06] via-[#8B5CFF]/[0.07] to-[#EC4899]/[0.08] p-5 sm:min-h-64" aria-label="Illustration du fonctionnement ouvert de l’AT Protocol">
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[1.75rem]">
                  <div className="absolute -left-8 -top-8 h-28 w-28 rounded-full border border-[#22D3EE]/25" />
                  <div className="absolute -right-7 -bottom-7 h-32 w-32 rounded-full border border-[#EC4899]/25" />
                  <div className="absolute left-1/2 top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#8B5CFF]/20" />
                </div>
                <div className="relative grid w-full max-w-xs grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <div className="flex min-h-16 items-center justify-center rounded-2xl border border-[#2563FF]/25 bg-white/90 px-2 text-center text-xs font-bold text-[#334080] shadow-sm dark:border-[#2563FF]/30 dark:bg-[#17172D] dark:text-gray-100">Service social</div>
                  <div className="flex flex-col items-center gap-1 text-[#6D5DFB]" aria-hidden="true">
                    <span className="h-px w-5 bg-gradient-to-r from-[#2563FF] to-[#EC4899]" />
                    <span className="text-lg">↔</span>
                    <span className="h-px w-5 bg-gradient-to-r from-[#2563FF] to-[#EC4899]" />
                  </div>
                  <div className="flex min-h-16 items-center justify-center rounded-2xl border border-[#EC4899]/25 bg-white/90 px-2 text-center text-xs font-bold text-[#7A315D] shadow-sm dark:border-[#EC4899]/30 dark:bg-[#17172D] dark:text-gray-100">Service compatible</div>
                  <div className="col-span-3 mt-1 rounded-xl border border-dashed border-[#8B5CFF]/35 bg-white/70 px-3 py-2 text-center text-xs font-semibold text-[#51468B] dark:bg-[#17172D]/80 dark:text-gray-200">AT Protocol · Un réseau ouvert et interopérable</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Kelo Social et les technologies ouvertes" className={`overflow-hidden border-y py-6 sm:py-7 ${dark ? "border-white/10 bg-white/[0.04]" : "border-[#E8EAF5] bg-white"}`}>
        <div className={`flex min-w-max animate-[marquee_22s_linear_infinite] gap-10 text-sm font-extrabold uppercase tracking-[0.16em] sm:text-base ${dark ? "text-gray-200" : "text-[#45416F]"}`}>
          <span>KELO SOCIAL</span><span>✦</span><span>KELO ID</span><span>✦</span><span>AT PROTOCOL</span><span>✦</span><span>RÉSEAU SOCIAL OUVERT</span><span>✦</span><span>KELO SOCIAL</span><span>✦</span><span>KELO ID</span><span>✦</span><span>AT PROTOCOL</span>
        </div>
      </section>

      <section className="px-4 py-12 sm:py-16">
        <div className="mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-gradient-to-r from-[#2563FF] via-[#6D5DFB] to-[#EC4899] p-[1px] shadow-[0_20px_60px_rgba(109,93,251,.2)]">
          <div className={`flex flex-col items-start justify-between gap-6 rounded-[calc(2rem-1px)] px-6 py-8 sm:flex-row sm:items-center sm:px-10 sm:py-10 ${dark ? "bg-[#0C0C1D]" : "bg-white"}`}>
            <div className="max-w-2xl">
              <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#8B5CFF]">KELO SOCIAL</p>
              <h2 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">{t("landing.hero.title", "Le réseau social qui vous permet de")} <span className="bg-gradient-to-r from-[#2563FF] via-[#6D5DFB] to-[#EC4899] bg-clip-text text-transparent">{t("landing.hero.emphasis", "reprendre le contrôle de votre expérience.")}</span></h2>
            </div>
            <Link href="/signup" className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-r from-[#2563FF] via-[#6D5DFB] to-[#8B5CFF] px-6 font-bold text-white shadow-lg transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl">{t("landing.hero.join", "Rejoindre Kelo Social")} <span className="ml-2">→</span></Link>
            <Link href="/avis" className={`inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-2xl border px-6 font-bold transition-all duration-300 hover:-translate-y-0.5 ${dark ? "border-white/20 text-white hover:bg-white/10" : "border-[#8B5CFF]/30 text-[#6D5DFB] hover:bg-[#8B5CFF]/[0.06]"}`}><span aria-hidden="true">★</span> Donner mon avis</Link>
          </div>
        </div>
      </section>

      <footer className={`border-t transition-colors duration-300 ${dark ? "border-gray-800" : "border-gray-200"}`}>
        <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 py-8 sm:py-10">
          <div>
            <img src={LOGO} alt="Kelo Social" width={150} height={36} className="h-9 w-auto rounded-xl" loading="lazy" />
            <p className={`mt-2 text-sm ${dark ? "text-gray-300" : "text-gray-700"}`}>{t("landing.footer.tagline", "Un réseau social ouvert, coloré et construit autour d’AT Protocol.")}</p>
          </div>
          <nav className={`flex flex-wrap gap-x-5 gap-y-3 text-sm font-semibold ${dark ? "text-gray-300" : "text-gray-700"}`}>
            <Link href="/legal-notice">Mentions légales</Link>
            <Link href="/terms">{t("landing.footer.terms", "Conditions générales")}</Link>
            <Link href="/privacy">{t("landing.footer.privacy", "Confidentialité")}</Link>
            <Link href="/cookies">Cookies</Link>
            <Link href="/community-rules">{t("landing.footer.rules", "Règles et modération")}</Link>
            <Link href="/avis">Avis des utilisateurs</Link>
          </nav>
          <div className={`flex flex-wrap justify-between gap-2 border-t pt-4 text-sm font-medium ${dark ? "border-gray-800 text-gray-300" : "border-gray-200 text-gray-700"}`}>
            <span>© 2026 Kelo Social</span><span>{locale} · {"Version Alpha"}</span>
          </div>
        </div>
      </footer>

      <style jsx global>{`
        @keyframes spinSlow { from { transform: translate(-50%, -50%) rotate(0deg); } to { transform: translate(-50%, -50%) rotate(360deg); } }
        @keyframes orbit { 0%, 100% { transform: translate3d(0, 0, 0) scale(1); } 50% { transform: translate3d(14px, -12px, 0) scale(1.25); } }
        @keyframes pulseLine { 0%, 100% { transform: scaleX(.7); opacity: .55; } 50% { transform: scaleX(1.15); opacity: 1; } }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes fadeUp { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes float { 0%, 100% { transform: translate3d(0, 0, 0); } 50% { transform: translate3d(0, -10px, 0); } }
        @keyframes marquee { from { transform: translateX(0); } to { transform: translateX(-35%); } }\n        @keyframes softGlow { 0%, 100% { filter: brightness(1); } 50% { filter: brightness(1.08); } }
        @media (prefers-reduced-motion: reduce) {
          *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
        }
      `}</style>
    </main>
  );
}