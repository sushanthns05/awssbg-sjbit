import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { assertSameOrigin, errorResponse } from "@/lib/http";
import { requireDoor } from "@/lib/checkin-session";
import { doorActor } from "@/lib/checkin-auth";
import { checkIn } from "@/lib/services/registrations";

const body = z.object({ eventId: z.string().min(1).max(40), token: z.string().max(100).optional(), id: z.string().max(40).optional(), admit: z.boolean().optional() });

/** Door check-in: the same check as Admin → Check-in, recorded as "<login ID> (door check-in)". */
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const door = await requireDoor();
    const { eventId, token, id, admit } = body.parse(await req.json());
    return NextResponse.json(await checkIn({ token: token?.trim(), id, admit }, eventId, doorActor(door.username)));
  } catch (e) {
    return errorResponse(e);
  }
}
