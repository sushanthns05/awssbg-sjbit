import { NextResponse, type NextRequest } from "next/server";
import { contactSchema } from "@/lib/validation";
import { assertRateLimit, assertSameOrigin, errorResponse } from "@/lib/http";
import { createContactMessage } from "@/lib/repo/content";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    await assertRateLimit(req, "contact", 5, 600);
    const data = contactSchema.parse(await req.json());
    if (data.website) return NextResponse.json({ ok: true }); // honeypot: pretend success
    await createContactMessage({ name: data.name, email: data.email, message: data.message });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
