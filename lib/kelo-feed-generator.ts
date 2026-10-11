import { AtpAgent } from "@atproto/api";

const APPVIEW_URL = "https://public.api.bsky.app";
const SOURCE_FEED = "at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/whats-hot";

export const KELO_FEED_GENERATOR_DID =
  process.env.KELO_FEED_GENERATOR_SERVICE_DID || "did:web:kelosocial.eu";

export const KELO_FEED_SERVICE_URL =
  process.env.KELO_FEED_GENERATOR_SERVICE_URL || "https://kelosocial.eu";

export const KELO_FEED_URIS = {
  "very-low": `at://${KELO_FEED_GENERATOR_DID}/app.bsky.feed.generator/kelo-very-low`,
  medium: `at://${KELO_FEED_GENERATOR_DID}/app.bsky.feed.generator/kelo-medium`,
  "medium-addictive": `at://${KELO_FEED_GENERATOR_DID}/app.bsky.feed.generator/kelo-medium-addictive`,
  addictive: `at://${KELO_FEED_GENERATOR_DID}/app.bsky.feed.generator/kelo-addictive`,
} as const;

type Level = keyof typeof KELO_FEED_URIS;

const WEIGHTS: Record<Level, { engagement: number; freshness: number; exploration: number }> = {
  "very-low": { engagement: 1, freshness: 2, exploration: 5 },
  medium: { engagement: 2, freshness: 3, exploration: 4 },
  "medium-addictive": { engagement: 3, freshness: 4, exploration: 3 },
  addictive: { engagement: 3, freshness: 5, exploration: 2 },
};

function levelFromUri(uri: string): Level {
  return (Object.entries(KELO_FEED_URIS).find(([, value]) => value === uri)?.[0] || "medium") as Level;
}

function languageScore(langs: unknown, acceptLanguage: string) {
  if (!Array.isArray(langs) || !acceptLanguage) return 0;
  const wanted = acceptLanguage
    .split(",")
    .map((part) => part.split(";")[0].trim().toLowerCase())
    .filter(Boolean)
    .map((value) => value.split("-")[0]);
  return langs.some((lang) => wanted.includes(String(lang).toLowerCase().split("-")[0])) ? 1 : 0;
}

function stableFraction(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967295;
}

function scorePost(post: any, level: Level, acceptLanguage: string) {
  const weights = WEIGHTS[level];
  const record = post.record || {};
  const engagement = Math.log1p(
    Math.max(0, Number(post.likeCount || 0)) +
    Math.max(0, Number(post.repostCount || 0)) * 2 +
    Math.max(0, Number(post.replyCount || 0)) * 1.5
  );
  const parsedDate = record.createdAt ? new Date(record.createdAt).getTime() : Date.now();
  const createdAt = Number.isFinite(parsedDate) && parsedDate > 0 ? parsedDate : Date.now();
  const ageHours = Math.max(0, (Date.now() - createdAt) / 3600000);
  const freshness = 1 / (1 + ageHours);
  const language = languageScore(record.langs, acceptLanguage);
  const recentBoost = ageHours <= 12 ? (13 - ageHours) * (1.2 + weights.freshness * 0.22) : 0;
  const exploration = stableFraction(String(post.uri || record.text || ""));

  return (
    language * 8 +
    engagement * weights.engagement +
    freshness * weights.freshness +
    recentBoost +
    exploration * weights.exploration
  );
}

function diversifyAuthors<T extends { uri: string; score: number; author: string }>(ranked: T[], maxConsecutive = 2): T[] {
  const remaining = [...ranked];
  const result: T[] = [];
  let lastAuthor = "";
  let consecutive = 0;

  while (remaining.length) {
    let index = remaining.findIndex(({ author }) => !author || author !== lastAuthor || consecutive < maxConsecutive);
    if (index < 0) index = 0;

    const [next] = remaining.splice(index, 1);
    if (next.author && next.author === lastAuthor) consecutive += 1;
    else {
      lastAuthor = next.author;
      consecutive = next.author ? 1 : 0;
    }
    result.push(next);
  }

  return result;
}

export async function getKeloFeedSkeleton(feedUri: string, limit: number, cursor: string | undefined, acceptLanguage: string) {
  const level = levelFromUri(feedUri);
  const agent = new AtpAgent({ service: APPVIEW_URL });
  const response = await agent.api.app.bsky.feed.getFeed({
    feed: SOURCE_FEED,
    limit: Math.min(Math.max(limit * 3, 50), 100),
    cursor,
  });

  const seen = new Set<string>();
  const posts = response.data.feed.filter((item: any) => {
    const post = item?.post;
    if (!post?.uri || post?.record?.reply || seen.has(post.uri)) return false;
    seen.add(post.uri);
    return true;
  });

  const ranked = posts
    .map((item: any) => ({
      uri: item.post.uri as string,
      author: String(item.post.author?.did || item.post.author?.handle || ""),
      score: scorePost(item.post, level, acceptLanguage),
    }))
    .sort((a, b) => b.score - a.score);

  // Diversifie les auteurs sans empêcher les comptes très actifs d’apparaître plus loin.
  const diversified = diversifyAuthors(ranked).slice(0, limit);

  return {
    feed: diversified.map(({ uri }) => ({ post: uri })),
    cursor: response.data.cursor,
  };
}
