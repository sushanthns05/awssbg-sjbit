import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { store } from "@/lib/data";
import { bearer, secretMatches } from "@/lib/cron-auth";

export const dynamic = "force-dynamic";

/** Brevo events after which we must stop emailing the address. Soft bounces are retried by Brevo itself. */
const SUPPRESS = new Set(["hard_bounce", "hardBounce", "spam", "complaint", "invalid_email", "invalid", "blocked", "unsubscribed"]);

const eventSchema = z.object({ event: z.string(), email: z.string().email() }).passthrough();

/**
 * Brevo transactional webhook. In Brevo, set the URL to
 *   https://<render-app>/api/webhooks/brevo?token=<BREVO_WEBHOOK_SECRET>
 * (or send the secret as a Bearer token). Accepts one event or a batch.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.BREVO_WEBHOOK_SECRET?.trim();
  const given = req.nextUrl.searchParams.get("token") || bearer(req.headers.get("authorization"));
  if (!secretMatches(given, secret)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const items = (Array.isArray(payload) ? payload : [payload]).slice(0, 500);
  let suppressed = 0;
  for (const item of items) {
    const parsed = eventSchema.safeParse(item);
    if (!parsed.success || !SUPPRESS.has(parsed.data.event)) continue;
    await store().suppressEmail(parsed.data.email, parsed.data.event);
    suppressed++;
  }
  // Always 200 for well-formed calls, so Brevo doesn't keep retrying events we chose to ignore.
  return NextResponse.json({ ok: true, suppressed });
}
