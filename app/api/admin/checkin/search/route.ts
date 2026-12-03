import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { insensitive, prisma } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin("VOLUNTEER");
    const eventId = req.nextUrl.searchParams.get("event") ?? "";
    const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
    if (q.length < 2) return NextResponse.json({ results: [] });
    const results = await prisma.registration.findMany({
      where: {
        eventId,
        OR: [{ fullName: { contains: q, ...insensitive } }, { email: { contains: q.toLowerCase() } }, { applicationCode: { contains: q.toUpperCase() } }, { usn: { contains: q.toUpperCase() } }, { phone: { contains: q } }],
      },
      select: { id: true, fullName: true, applicationCode: true, collegeName: true, status: true, checkedInAt: true },
      take: 15,
      orderBy: { fullName: "asc" },
    });
    return NextResponse.json({ results });
  } catch (e) {
    return errorResponse(e);
  }
}
