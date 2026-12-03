import type { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { getEventById } from "@/lib/repo/events";
import { listAllForEvent } from "@/lib/repo/registrations";
import { audit } from "@/lib/repo/audit";
import { parseJson } from "@/lib/utils";
import type { Status } from "@/lib/domain/status";

const cell = (v: unknown) => {
  let s = v == null ? "" : v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // neutralise spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const TYPES: Record<string, { statuses?: Status[]; label: string }> = {
  all: { label: "applicants" },
  confirmed: { statuses: ["CONFIRMED", "CHECKED_IN"], label: "confirmed" },
  checkins: { statuses: ["CHECKED_IN"], label: "checkins" },
};

export async function GET(req: NextRequest) {
  try {
    const admin = await requireAdmin("SUPERADMIN");
    const eventId = req.nextUrl.searchParams.get("event") ?? "";
    const type = TYPES[req.nextUrl.searchParams.get("type") ?? "all"] ?? TYPES.all!;
    const event = await getEventById(eventId);
    if (!event) return new Response("Event not found", { status: 404 });
    const rows = await listAllForEvent(event.id, type.statuses);
    const header = ["Code", "Status", "Name", "Email", "Phone", "USN", "College", "Category", "Department", "Year", "AWS experience", "Interests", "Meetup", "Meetup verified at", "Applied at", "Approved at", "Confirmed at", "Checked in at", "Checked in by", "Accessibility", "Notes"];
    const lines = rows.map((r) =>
      [r.applicationCode, r.status, r.fullName, r.email, r.phone, r.usn, r.collegeName, r.seatCategory, r.department, r.yearOfStudy, r.awsExperience, parseJson<string[]>(r.interests, []).join("; "), r.meetupIdentifier, r.meetupVerifiedAt, r.createdAt, r.approvedAt, r.confirmedAt, r.checkedInAt, r.checkedInBy, r.accessibilityNeeds, r.notes]
        .map(cell)
        .join(","),
    );
    await audit(admin.email, "export.csv", "Event", event.id, { type: type.label, rows: rows.length });
    return new Response("﻿" + [header.join(","), ...lines].join("\r\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${event.slug}-${type.label}-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
