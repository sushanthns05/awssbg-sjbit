import { NextResponse, type NextRequest } from "next/server";
import { runScheduledJobs } from "@/lib/services/registrations";
import { drainOutbox } from "@/lib/email/outbox";
import { bearer, secretMatches } from "@/lib/cron-auth";

export const dynamic = "force-dynamic";

/**
 * Sends Meetup reminders, releases expired approvals and retries queued emails.
 * Call hourly with `Authorization: Bearer $CRON_SECRET`.
 */
export async function GET(req: NextRequest) {
  if (!secretMatches(bearer(req.headers.get("authorization")), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const jobs = await runScheduledJobs();
  return NextResponse.json({ ...jobs, emails: await drainOutbox() });
}
