import { getKeloContentPreferences, type KeloContentPreferences } from "@/lib/kelo-language-preferences";

export type KeloAlgorithmLevel = "very-low" | "medium" | "medium-addictive" | "addictive";

type FeedItem = {
  post?: {
    uri?: string;
    author?: { did?: string; handle?: string };
    record?: {
      text?: string;
      langs?: string[];
      createdAt?: string;
    };
    likeCount?: number;
    repostCount?: number;
    replyCount?: number;
  };
};

const LEVELS: Record<KeloAlgorithmLevel, {
  interest: number;
  language: number;
  engagement: number;
  freshness: number;
  exploration: number;
}> = {
  "very-low": { interest: 5, language: 4, engagement: 1, freshness: 2, exploration: 5 },
  medium: { interest: 7, language: 5, engagement: 2, freshness: 3, exploration: 4 },
  "medium-addictive": { interest: 9, language: 6, engagement: 3, freshness: 4, exploration: 3 },
  addictive: { interest: 10, language: 7, engagement: 3, freshness: 5, exploration: 2 },
};

const INTEREST_KEYWORDS: Record<string, string[]> = {
  "Actualités": ["actualité", "actualités", "news", "breaking", "journal"],
  Art: ["art", "dessin", "peinture", "illustration", "photo", "photographie"],
  Cinéma: ["film", "cinéma", "movie", "série", "acteur", "actrice"],
  Culture: ["culture", "patrimoine", "festival", "tradition"],
  Éducation: ["éducation", "école", "université", "cours", "apprentissage"],
  Environnement: ["climat", "écologie", "environnement", "nature", "carbone"],
  Finance: ["finance", "bourse", "économie", "crypto", "investissement"],
  Gaming: ["gaming", "jeu vidéo", "jeux vidéo", "playstation", "xbox", "nintendo"],
  Histoire: ["histoire", "historique", "antiquité", "médiéval"],
  Humour: ["humour", "drôle", "blague", "mème", "meme"],
  Livres: ["livre", "livres", "roman", "lecture", "auteur"],
  Musique: ["musique", "concert", "chanson", "album", "artiste"],
  Politique: ["politique", "gouvernement", "élection", "parlement", "président"],
  Sciences: ["science", "sciences", "recherche", "physique", "chimie", "biologie"],
  Sport: ["sport", "football", "basket", "tennis", "vélo", "course"],
  Technologie: ["technologie", "tech", "ia", "intelligence artificielle", "logiciel", "ordinateur"],
  Voyage: ["voyage", "vacances", "tourisme", "destination", "avion"],
};

function getLevel(): KeloAlgorithmLevel {
  if (typeof window === "undefined") return "medium";
  const value = window.localStorage.getItem("kelo-algorithm-level") as KeloAlgorithmLevel | null;
  return value && value in LEVELS ? value : "medium";
}

function getSessionMinutes(): number {
  if (typeof window === "undefined") return 0;
  const key = "kelo-algorithm-session-start";
  const now = Date.now();
  const saved = Number(window.localStorage.getItem(key) || 0);
  if (!Number.isFinite(saved) || saved <= 0 || now - saved > 12 * 60 * 60 * 1000 || saved > now) {
    window.localStorage.setItem(key, String(now));
    return 0;
  }
  return Math.max(0, (now - saved) / 60000);
}

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function scoreInterest(text: string, interests: string[]) {
  if (!interests.length || !text) return 0;
  const normalized = normalize(text);
  return interests.reduce((score, interest) => {
    const keywords = INTEREST_KEYWORDS[interest] || [interest];
    const matched = keywords.some((keyword) => {
      const normalizedKeyword = normalize(keyword).trim();
      if (!normalizedKeyword) return false;
      if (normalizedKeyword.includes(" ")) return normalized.includes(normalizedKeyword);
      if (normalizedKeyword.length <= 3) {
        return new RegExp(`(^|[^a-z0-9])${normalizedKeyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(normalized);
      }
      return normalized.includes(normalizedKeyword);
    });
    return score + (matched ? 1 : 0);
  }, 0);
}

function scoreLanguage(record: FeedItem["post"] extends infer P ? any : never, prefs: KeloContentPreferences) {
  const langs = Array.isArray(record?.langs)
    ? record.langs.map((value: unknown) => String(value).toLowerCase())
    : [];
  const preferred = [
    ...(prefs.postLanguages || []),
    prefs.interfaceLanguage !== "auto" ? prefs.interfaceLanguage : "",
  ].filter(Boolean).map((value) => String(value).toLowerCase());
  if (!preferred.length || !langs.length) return 0;
  return langs.some((lang: string) =>
    preferred.some((wanted) => lang === wanted || lang.split("-")[0] === wanted.split("-")[0])
  ) ? 1 : 0;
}

function stableFraction(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967295;
}

function diversifyByAuthor<T extends { item: FeedItem; score: number }>(ranked: T[], maxConsecutive = 2): T[] {
  const remaining = [...ranked];
  const result: T[] = [];
  let lastAuthor = "";
  let consecutive = 0;

  while (remaining.length) {
    let index = remaining.findIndex(({ item }) => {
      const author = item.post?.author?.did || item.post?.author?.handle || "";
      return !author || author !== lastAuthor || consecutive < maxConsecutive;
    });
    if (index < 0) index = 0;

    const [next] = remaining.splice(index, 1);
    const author = next.item.post?.author?.did || next.item.post?.author?.handle || "";
    if (author && author === lastAuthor) consecutive += 1;
    else {
      lastAuthor = author;
      consecutive = author ? 1 : 0;
    }
    result.push(next);
  }

  return result;
}

export async function rankKeloFeed(items: FeedItem[], cursor?: string, did?: string | null) {
  const prefs = getKeloContentPreferences(did);
  const level = getLevel();
  const weights = LEVELS[level];
  const sessionMinutes = getSessionMinutes();

  const ranked = items.map((item) => {
    const post = item.post || {};
    const record = post.record || {};
    const text = String(record.text || "");
    const interestMatches = scoreInterest(text, prefs.interests);
    const languageMatch = scoreLanguage(record, prefs);
    const engagement = Math.log1p(
      Math.max(0, Number(post.likeCount || 0)) +
      Math.max(0, Number(post.repostCount || 0)) * 2 +
      Math.max(0, Number(post.replyCount || 0)) * 1.5
    );

    const parsedDate = record.createdAt ? new Date(record.createdAt).getTime() : Date.now();
    const validDate = Number.isFinite(parsedDate) && parsedDate > 0 ? parsedDate : Date.now();
    const ageHours = Math.max(0, (Date.now() - validDate) / 3600000);
    const freshness = 1 / (1 + ageHours);
    const recentBoost = ageHours <= 12 ? (13 - ageHours) * (1.2 + weights.freshness * 0.22) : 0;
    const exploration = stableFraction(post.uri || `${post.author?.did || post.author?.handle || "unknown"}:${text}`);

    let score =
      interestMatches * weights.interest +
      languageMatch * weights.language +
      engagement * weights.engagement +
      freshness * weights.freshness +
      recentBoost +
      exploration * weights.exploration;

    // Après la durée indicative, le fil favorise plus de découverte et moins de répétition.
    const targetMinutes = level === "very-low" ? 30 : level === "medium" ? 60 : level === "medium-addictive" ? 120 : Infinity;
    if (sessionMinutes > targetMinutes && Number.isFinite(targetMinutes)) {
      score += exploration * 5;
      score -= interestMatches * 1.25;
    }

    return { item, score };
  });

  ranked.sort((a, b) => b.score - a.score);
  return { items: diversifyByAuthor(ranked).map(({ item }) => item), cursor };
}
