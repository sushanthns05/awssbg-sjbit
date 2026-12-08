import type { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { audit } from "@/lib/repo/audit";
import { listVolunteers, volunteersCsv } from "@/lib/services/volunteers";

/** CSV of volunteer applications, with the same filters as the admin table. */
export async function GET(req: NextRequest) {
  try {
    const admin = await requireAdmin("SUPERADMIN");
    const sp = req.nextUrl.searchParams;
    const get = (k: string) => sp.get(k)?.slice(0, 100) || undefined;
    const list = await listVolunteers({ q: get("q"), team: get("team"), year: get("year"), status: get("status"), availability: get("availability") });
    await audit(admin.email, "export.volunteers", "VolunteerApplication", "-", { rows: list.length });
    return new Response(await volunteersCsv(list), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="volunteers-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
