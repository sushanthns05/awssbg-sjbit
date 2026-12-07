import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { assertRateLimit, assertSameOrigin, errorResponse, preflight, withCors } from "@/lib/http";
import { releaseMySeat } from "@/lib/services/waitlist";

export const dynamic = "force-dynamic";

const body = z.object({ t: z.string().min(10).max(100), confirm: z.literal(true) });

/** "Can't make it? Release my seat": cancels the registration, revokes the ticket and offers the seat on. */
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    await assertRateLimit(req, "waitlist-release", 5, 600);
    const { t } = body.parse(await req.json());
    const reg = await releaseMySeat(t);
    return withCors(req, NextResponse.json({ ok: true, status: reg.status }, { headers: { "Cache-Control": "no-store" } }));
  } catch (e) {
    return withCors(req, errorResponse(e));
  }
}

export const OPTIONS = preflight;
