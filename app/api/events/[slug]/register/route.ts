import { NextResponse, type NextRequest } from "next/server";
import { answersInput, registrationSchemaFor } from "@/lib/validation";
import { getFormConfig } from "@/lib/services/forms";
import { assertRateLimit, assertSameOrigin, errorResponse, preflight, withCors } from "@/lib/http";
import { submitApplication } from "@/lib/services/registrations";
import { newApplicationCode } from "@/lib/domain/ids";

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    assertSameOrigin(req);
    // Per IP. Generous on purpose: a classroom on campus Wi-Fi shares one IP. Duplicates are already
    // refused per email and USN, and the honeypot catches simple bots.
    await assertRateLimit(req, "register", 40, 600);
    const json = (await req.json()) as { answers?: unknown };
    // Questions deleted in Admin → Forms aren't required.
    const data = registrationSchemaFor(await getFormConfig("registration")).parse(json);
    const answers = answersInput.parse(json?.answers ?? {});
    const { slug } = await params;
    // Honeypot filled: respond like a success so bots learn nothing, but store nothing.
    if (data.website) return withCors(req, NextResponse.json({ status: "PENDING_REVIEW", applicationCode: newApplicationCode(), statusUrl: null }));
    const reg = await submitApplication(slug, data, new Date(), answers);
    return withCors(
      req,
      NextResponse.json(
        { status: reg.status, applicationCode: reg.applicationCode, statusUrl: `/events/${slug}/status?t=${encodeURIComponent(reg.statusToken)}` },
        { status: 201 },
      ),
    );
  } catch (e) {
    return withCors(req, errorResponse(e));
  }
}

export const OPTIONS = preflight;
