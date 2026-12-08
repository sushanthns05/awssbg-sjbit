import { NextResponse, type NextRequest } from "next/server";
import { store } from "@/lib/data";
import { publicSeatInfo } from "@/lib/domain/event";
import { computeShowMeetup } from "@/lib/public-data";
import { withCors } from "@/lib/http";
import { isVolunteeringOpen } from "@/lib/services/volunteers";
import { getFormConfigs } from "@/lib/services/forms";

export const dynamic = "force-dynamic";

/** Every open browser tab polls this, so the result is cached for a few seconds to keep database reads low. */
const TTL_MS = 10_000;
let cache: { at: number; body: unknown } | null = null;

/** Values that change minute to minute: seats left, registration state, Meetup link visibility, volunteer applications open, form wording. */
export async function GET(req: NextRequest) {
  if (!cache || Date.now() - cache.at > TTL_MS) {
    const now = new Date();
    const events = (await store().listEvents({ publishedOnly: true })).filter((e) => e.endsAt > now);
    cache = {
      at: Date.now(),
      body: {
        showMeetup: computeShowMeetup(events),
        volunteerOpen: await isVolunteeringOpen(),
        forms: await getFormConfigs(),
        events: Object.fromEntries(events.filter((e) => e.hasRegistration).map((e) => [e.slug, publicSeatInfo(e)])),
      },
    };
  }
  return withCors(req, NextResponse.json(cache.body, { headers: { "Cache-Control": "no-store" } }), "any");
}
