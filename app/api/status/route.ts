import { NextResponse, type NextRequest } from "next/server";
import { statusLookupSchema } from "@/lib/validation";
import { assertRateLimit, assertSameOrigin, errorResponse, preflight, withCors } from "@/lib/http";
import { findByEmailAndCode } from "@/lib/repo/registrations";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    await assertRateLimit(req, "status", 20, 600);
    const { email, code } = statusLookupSchema.parse(await req.json());
    const reg = await findByEmailAndCode(email, code);
    if (!reg) return withCors(req, NextResponse.json({ error: "No application matches that email and code." }, { status: 404 }));
    return withCors(req, NextResponse.json({ statusUrl: `/events/${reg.event.slug}/status?t=${encodeURIComponent(reg.statusToken)}` }));
  } catch (e) {
    return withCors(req, errorResponse(e));
  }
}

export const OPTIONS = preflight;
