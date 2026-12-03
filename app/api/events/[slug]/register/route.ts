import { NextResponse, type NextRequest } from "next/server";
import { registrationSchema } from "@/lib/validation";
import { assertRateLimit, assertSameOrigin, errorResponse } from "@/lib/http";
import { submitApplication } from "@/lib/services/registrations";
import { newApplicationCode } from "@/lib/domain/ids";

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    assertSameOrigin(req);
    await assertRateLimit(req, "register", 5, 600);
    const data = registrationSchema.parse(await req.json());
    const { slug } = await params;
    // Honeypot filled: respond like a success so bots learn nothing, but store nothing.
    if (data.website) return NextResponse.json({ status: "PENDING_REVIEW", applicationCode: newApplicationCode(), statusUrl: null });
    const reg = await submitApplication(slug, data);
    return NextResponse.json(
      { status: reg.status, applicationCode: reg.applicationCode, statusUrl: `/events/${slug}/status?t=${encodeURIComponent(reg.statusToken)}` },
      { status: 201 },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
