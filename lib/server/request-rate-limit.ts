type RateLimitBucket = { count: number; resetAt: number };

const shared = globalThis as typeof globalThis & {
  __keloRequestRateLimits?: Map<string, RateLimitBucket>;
};
const buckets = (shared.__keloRequestRateLimits ??= new Map());

function requestAddress(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const candidate = forwarded?.split(",").map((part) => part.trim()).filter(Boolean).pop()
    || request.headers.get("x-real-ip")
    || "unknown";
  return candidate.slice(0, 100);
}

/** Per-instance abuse throttle; use shared storage for cross-instance enforcement. */
export function checkRequestRateLimit(
  request: Request,
  route: string,
  subject: string,
  limit: number,
  windowMs: number
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const key = `${route}:${requestAddress(request)}:${subject.trim().toLowerCase().slice(0, 160)}`;
  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }
  bucket.count += 1;

  if (buckets.size > 10_000) {
    for (const [entryKey, entry] of buckets) {
      if (entry.resetAt <= now) buckets.delete(entryKey);
    }
  }

  return {
    allowed: bucket.count <= limit,
    retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
  };
}
