import { NextResponse, type NextRequest } from "next/server";
import { runScheduledJobs } from "@/lib/services/registrations";
import { processWaitlist } from "@/lib/services/waitlist";
import { drainOutbox } from "@/lib/email/outbox";
import { bearer, secretMatches } from "@/lib/cron-auth";

export const dynamic = "force-dynamic";

/**
 * Sends Meetup reminders, releases expired approvals, runs the smart-waitlist job and retries queued
 * emails. Call hourly with `Authorization: Bearer $CRON_SECRET` (the waitlist part also runs every
 * 5 minutes from /api/cron/waitlist).
 */
export async function GET(req: NextRequest) {
  if (!secretMatches(bearer(req.headers.get("authorization")), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const jobs = await runScheduledJobs();
  const waitlist = await processWaitlist();
  return NextResponse.json({ ...jobs, waitlist, emails: await drainOutbox() });
}
