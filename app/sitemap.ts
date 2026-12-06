import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/utils";
import { getPublicSnapshot } from "@/lib/public-data";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { events } = await getPublicSnapshot();
  // Same URLs as each page's canonical: the static host serves every page with a trailing slash.
  const pages = ["/", "/about/", "/projects/", "/events/", "/team/", "/contact/", "/faq/", "/volunteer/", "/privacy/"].map((p) => ({ url: siteUrl(p), changeFrequency: "weekly" as const }));
  return [...pages, ...events.filter((e) => e.published).map((e) => ({ url: siteUrl(`/events/${e.slug}/`), lastModified: e.updatedAt }))];
}
