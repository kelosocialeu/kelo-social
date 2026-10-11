type RateLimitEntry = { count: number; resetAt: number };
const shared = globalThis as typeof globalThis & { __keloDidRateLimits?: Map<string, RateLimitEntry> };
const buckets = (shared.__keloDidRateLimits ??= new Map());

/** Per-process limit; a shared KV/Redis store is needed for a distributed guarantee. */
export function checkDidRateLimit(route: string, did: string, limit = 10, windowMs = 300_000) {
  const now = Date.now();
  const key = `${route}:${did.trim()}`;
  let entry = buckets.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
    buckets.set(key, entry);
  }
  entry.count += 1;
  if (buckets.size > 5000) {
    for (const [bucketKey, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(bucketKey);
  }
  return { allowed: entry.count <= limit, retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
}
