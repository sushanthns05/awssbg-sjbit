import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { searchRegistrations } from "@/lib/repo/registrations";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin("VOLUNTEER");
    const eventId = req.nextUrl.searchParams.get("event") ?? "";
    const q = (req.nextUrl.searchParams.get("q") ?? "").slice(0, 80);
    const results = (await searchRegistrations(eventId, q)).map((r) => ({
      id: r.id,
      fullName: r.fullName,
      applicationCode: r.applicationCode,
      collegeName: r.collegeName,
      status: r.status,
      checkedInAt: r.checkedInAt,
    }));
    return NextResponse.json({ results });
  } catch (e) {
    return errorResponse(e);
  }
}
