import { NextResponse, type NextRequest } from "next/server";
import { processWaitlist } from "@/lib/services/waitlist";
import { drainOutbox } from "@/lib/email/outbox";
import { bearer, secretMatches } from "@/lib/cron-auth";

export const dynamic = "force-dynamic";

/**
 * Smart-waitlist job: expires unclaimed offers and offers the seat to the next person, sends
 * "30 minutes left" reminders, runs the event-day no-show release, then sends queued emails.
 * Idempotent; call every 5 minutes with `Authorization: Bearer $CRON_SECRET` (GET or POST).
 */
async function run(req: NextRequest) {
  if (!secretMatches(bearer(req.headers.get("authorization")), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const waitlist = await processWaitlist();
  return NextResponse.json({ ...waitlist, emails: await drainOutbox() });
}

export const GET = run;
export const POST = run;
