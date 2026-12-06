import { NextResponse, type NextRequest } from "next/server";
import { drainOutbox } from "@/lib/email/outbox";
import { bearer, secretMatches } from "@/lib/cron-auth";

export const dynamic = "force-dynamic";

/** Sends queued emails that are due (retries). `Authorization: Bearer $CRON_SECRET`. */
export async function POST(req: NextRequest) {
  if (!secretMatches(bearer(req.headers.get("authorization")), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json(await drainOutbox());
}

export const GET = POST;
