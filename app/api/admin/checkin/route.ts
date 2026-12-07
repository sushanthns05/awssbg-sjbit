import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { assertSameOrigin, errorResponse } from "@/lib/http";
import { checkIn } from "@/lib/services/registrations";

const body = z.object({ eventId: z.string().min(1).max(40), token: z.string().max(100).optional(), id: z.string().max(40).optional(), admit: z.boolean().optional() });

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const admin = await requireAdmin("VOLUNTEER");
    const { eventId, token, id, admit } = body.parse(await req.json());
    return NextResponse.json(await checkIn({ token: token?.trim(), id, admit }, eventId, admin.email));
  } catch (e) {
    return errorResponse(e);
  }
}
