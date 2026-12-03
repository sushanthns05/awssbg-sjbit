import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/utils";
import { listAllEvents } from "@/lib/repo/events";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const events = await listAllEvents().catch(() => []);
  const pages = ["", "/about", "/projects", "/events", "/team", "/contact", "/privacy"].map((p) => ({ url: siteUrl(p), changeFrequency: "weekly" as const }));
  return [...pages, ...events.filter((e) => e.published).map((e) => ({ url: siteUrl(`/events/${e.slug}`), lastModified: e.updatedAt }))];
}
