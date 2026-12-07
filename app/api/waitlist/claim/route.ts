import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { assertRateLimit, assertSameOrigin, errorResponse, preflight, withCors } from "@/lib/http";
import { claimOffer } from "@/lib/services/waitlist";

export const dynamic = "force-dynamic";

const body = z.object({ claim: z.string().min(10).max(200) });

/** Claims an offered waitlist seat with the signed link. Everything is re-checked on the server. */
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    await assertRateLimit(req, "waitlist-claim", 10, 600);
    const { claim } = body.parse(await req.json());
    const reg = await claimOffer(claim);
    return withCors(req, NextResponse.json({ ok: true, status: reg.status }, { headers: { "Cache-Control": "no-store" } }));
  } catch (e) {
    return withCors(req, errorResponse(e));
  }
}

export const OPTIONS = preflight;
