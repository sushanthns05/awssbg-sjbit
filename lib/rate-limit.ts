import { prisma } from "@/lib/db";

/**
 * Fixed-window rate limiter stored in the database, so it works across serverless instances
 * without extra infrastructure. Returns false when the caller is over the limit.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number, now = new Date()) {
  const windowMs = windowSeconds * 1000;
  const windowEnd = new Date(Math.ceil((now.getTime() + 1) / windowMs) * windowMs);
  const hit = await prisma.rateLimitHit.upsert({
    where: { key_windowEnd: { key, windowEnd } },
    create: { key, windowEnd, count: 1 },
    update: { count: { increment: 1 } },
  });
  if (Math.random() < 0.02) {
    await prisma.rateLimitHit.deleteMany({ where: { windowEnd: { lt: now } } }).catch(() => undefined);
  }
  return hit.count <= limit;
}
