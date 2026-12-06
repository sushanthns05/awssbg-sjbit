import { NextResponse, type NextRequest } from "next/server";
import { contactSchema } from "@/lib/validation";
import { assertRateLimit, assertSameOrigin, errorResponse, preflight, withCors } from "@/lib/http";
import { createContactMessage } from "@/lib/repo/content";
import { queueEmail } from "@/lib/email/outbox";
import { contactReceivedEmail } from "@/lib/email/simple";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    await assertRateLimit(req, "contact", 5, 600);
    const data = contactSchema.parse(await req.json());
    if (data.website) return withCors(req, NextResponse.json({ ok: true })); // honeypot: pretend success
    const id = await createContactMessage({ name: data.name, email: data.email, message: data.message });
    // Short acknowledgement. The honeypot above and the 5-per-10-minutes limit keep it from being
    // used to email strangers, and it never repeats what was typed into the form.
    await queueEmail({ kind: "contact", dedupeKey: `contact:${id}`, mail: contactReceivedEmail(data) });
    return withCors(req, NextResponse.json({ ok: true }));
  } catch (e) {
    return withCors(req, errorResponse(e));
  }
}

export const OPTIONS = preflight;
