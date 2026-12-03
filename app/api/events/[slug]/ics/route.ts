import { getEventBySlug } from "@/lib/repo/events";
import { buildIcs } from "@/lib/ics";
import { siteUrl } from "@/lib/utils";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await getEventBySlug(slug);
  if (!event || !event.published) return new Response("Not found", { status: 404 });
  return new Response(buildIcs(event, siteUrl(`/events/${event.slug}`)), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${event.slug}.ics"`,
    },
  });
}
