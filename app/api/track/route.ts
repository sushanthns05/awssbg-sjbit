import { NextResponse, type NextRequest } from "next/server";
import { assertRateLimit, assertSameOrigin, errorResponse, preflight, withCors } from "@/lib/http";
import { trackSchema, trackVisit } from "@/lib/services/tracking";

/** Counts a landing visit by utm_source (e.g. from the promo Registration QR). No personal data is stored. */
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    await assertRateLimit(req, "track", 20, 600);
    const { source, medium } = trackSchema.parse(await req.json());
    await trackVisit(source, medium);
    return withCors(req, new NextResponse(null, { status: 204 }));
  } catch (e) {
    return withCors(req, errorResponse(e));
  }
}

export const OPTIONS = preflight;
