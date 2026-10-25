import { getReadAgent } from "@/lib/atproto/read-agent";
import { getStoredSession } from "@/services/auth.service";

const FOLLOW_PAGE_SIZE = 100;
const FOLLOW_CACHE_TTL_MS = 60_000;
const followedAccountsCache = new Map<string, { dids: Set<string>; cachedAt: number }>();

function onlyRootPosts(items: any[]) {
  return items.filter((item: any) => !item?.post?.record?.reply);
}

/**
 * Retourne exclusivement les publications dont l'auteur est un compte suivi.
 * Les reposts de comptes non suivis sont exclus eux aussi.
 */
export async function getFollowingTimeline(limit = 25, cursor?: string) {
  const session = getStoredSession();
  if (!session?.did) {
    throw new Error("Connectez-vous pour consulter les comptes suivis.");
  }

  const agent = await getReadAgent();
  let followedDids: Set<string>;
  const cachedFollows = followedAccountsCache.get(session.did);

  if (cachedFollows && Date.now() - cachedFollows.cachedAt < FOLLOW_CACHE_TTL_MS) {
    followedDids = cachedFollows.dids;
  } else {
    followedDids = new Set<string>();
    let followsCursor: string | undefined;

    // Charge la liste des abonnements pour appliquer un filtre strict côté client.
    do {
      const response = await agent.api.app.bsky.graph.getFollows({
        actor: session.did,
        limit: FOLLOW_PAGE_SIZE,
        cursor: followsCursor,
      });
      for (const follow of response.data.follows || []) {
        if (follow.did) followedDids.add(follow.did);
      }
      followsCursor = response.data.cursor;
    } while (followsCursor);

    followedAccountsCache.set(session.did, { dids: followedDids, cachedAt: Date.now() });
  }

  const res = await agent.api.app.bsky.feed.getTimeline({ limit, cursor });
  const items = onlyRootPosts(res.data.feed).filter((item: any) => {
    const authorDid = item?.post?.author?.did;
    return typeof authorDid === "string" && followedDids.has(authorDid);
  });

  return { items, cursor: res.data.cursor };
}
