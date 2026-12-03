import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { publicSeatInfo } from "@/lib/domain/event";
import { computeShowMeetup } from "@/lib/public-data";
import { withCors } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Values that change minute to minute: seats left, registration state, Meetup link visibility. */
export async function GET(req: NextRequest) {
  const events = await prisma.event.findMany({ where: { published: true, endsAt: { gt: new Date() } } });
  const body = {
    showMeetup: computeShowMeetup(events),
    events: Object.fromEntries(events.filter((e) => e.hasRegistration).map((e) => [e.slug, publicSeatInfo(e)])),
  };
  return withCors(req, NextResponse.json(body, { headers: { "Cache-Control": "no-store" } }), "any");
}
