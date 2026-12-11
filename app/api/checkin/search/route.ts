import { NextResponse, type NextRequest } from "next/server";
import { errorResponse } from "@/lib/http";
import { requireDoor } from "@/lib/checkin-session";
import { searchRegistrations } from "@/lib/repo/registrations";

/** Door check-in search: only what the door needs (name, code, college, status), no contact details. */
export async function GET(req: NextRequest) {
  try {
    await requireDoor();
    const eventId = req.nextUrl.searchParams.get("event") ?? "";
    const q = (req.nextUrl.searchParams.get("q") ?? "").slice(0, 80);
    const results = (await searchRegistrations(eventId, q)).map((r) => ({
      id: r.id,
      fullName: r.fullName,
      applicationCode: r.applicationCode,
      collegeName: r.collegeName,
      status: r.status,
    }));
    return NextResponse.json({ results });
  } catch (e) {
    return errorResponse(e);
  }
}
