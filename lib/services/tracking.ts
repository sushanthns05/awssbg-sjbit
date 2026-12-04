import { z } from "zod";
import { store } from "@/lib/data";

/** utm values are short slugs we put in our own links (qr, poster, instagram…). Anything else is ignored. */
const utmValue = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_-]{1,32}$/);

export const trackSchema = z.object({
  source: utmValue,
  medium: utmValue.optional().catch(undefined),
});

/** Counts one landing visit for `utm_source` (and `utm_source:utm_medium`). */
export async function trackVisit(source: string, medium?: string) {
  await store().incrementCounter(`utm:${source}`);
  if (medium) await store().incrementCounter(`utm:${source}:${medium}`);
}

/** Visit counts per utm_source, most first, with a breakdown by medium. */
export async function utmStats() {
  const counters = (await store().listCounters()).filter((c) => c.key.startsWith("utm:"));
  const sources = counters
    .filter((c) => c.key.split(":").length === 2)
    .map((c) => {
      const source = c.key.slice(4);
      const media = counters
        .filter((m) => m.key.startsWith(`utm:${source}:`))
        .map((m) => ({ medium: m.key.split(":")[2]!, count: m.count }))
        .sort((a, b) => b.count - a.count);
      return { source, count: c.count, media };
    })
    .sort((a, b) => b.count - a.count);
  return { total: sources.reduce((n, s) => n + s.count, 0), sources };
}
