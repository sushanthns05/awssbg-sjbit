import { NextResponse, type NextRequest } from "next/server";
import { answersInput, volunteerSchemaFor } from "@/lib/validation";
import { getFormConfig } from "@/lib/services/forms";
import { assertRateLimit, assertSameOrigin, errorResponse, preflight, withCors } from "@/lib/http";
import { submitVolunteer } from "@/lib/services/volunteers";

/** Public volunteer application. One per email; honeypot + rate limit against spam. */
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    await assertRateLimit(req, "volunteer", 5, 600);
    const json = (await req.json()) as { answers?: unknown };
    // Questions deleted in Admin → Forms aren't required.
    const data = volunteerSchemaFor(await getFormConfig("volunteer")).parse(json);
    const answers = answersInput.parse(json?.answers ?? {});
    if (data.website) return withCors(req, NextResponse.json({ ok: true })); // honeypot: pretend success
    await submitVolunteer(data, answers);
    return withCors(req, NextResponse.json({ ok: true }));
  } catch (e) {
    return withCors(req, errorResponse(e));
  }
}

export const OPTIONS = preflight;
