import { store } from "@/lib/data";

/**
 * Fixed-window rate limiter stored in the database, so it works across server instances without
 * extra infrastructure. Returns false when the caller is over the limit.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number, now = new Date()) {
  const windowMs = windowSeconds * 1000;
  const windowEnd = new Date(Math.ceil((now.getTime() + 1) / windowMs) * windowMs);
  return (await store().hitRateLimit(key, windowEnd)) <= limit;
}
