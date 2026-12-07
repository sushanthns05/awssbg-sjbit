import { NextResponse, type NextRequest } from "next/server";
import QRCode from "qrcode";
import { findByStatusToken } from "@/lib/repo/registrations";
import { registrationState, venueLine } from "@/lib/domain/event";
import { assertRateLimit, errorResponse, preflight, withCors } from "@/lib/http";
import { site } from "@/content/site";
import type { StatusView } from "@/lib/domain/status-view";
import { canSelfRelease, waitlistPosition } from "@/lib/services/waitlist";
import { claimToken } from "@/lib/domain/claim-token";

export const dynamic = "force-dynamic";

/** Applicant's own status, looked up by the private token from their emails / confirmation screen. */
export async function GET(req: NextRequest) {
  try {
    await assertRateLimit(req, "status-view", 60, 600);
    const t = req.nextUrl.searchParams.get("t") ?? "";
    const reg = t && t.length < 100 ? await findByStatusToken(t) : null;
    if (!reg) return withCors(req, NextResponse.json({ error: "Invalid or expired status link." }, { status: 404 }));
    const e = reg.event;
    const hasTicket = (reg.status === "CONFIRMED" || reg.status === "CHECKED_IN") && reg.ticketToken;
    const now = new Date();
    const liveOffer = reg.status === "OFFERED" && reg.offerNonce && reg.offerExpiresAt && reg.offerExpiresAt > now;
    const view: StatusView = {
      applicationCode: reg.applicationCode,
      firstName: reg.fullName.split(" ")[0] ?? reg.fullName,
      status: reg.status,
      createdAt: reg.createdAt.toISOString(),
      approvedAt: reg.approvedAt?.toISOString() ?? null,
      confirmedAt: reg.confirmedAt?.toISOString() ?? null,
      checkedInAt: reg.checkedInAt?.toISOString() ?? null,
      meetupVerified: !!reg.meetupVerifiedAt,
      meetupIdentifier: reg.meetupIdentifier,
      statusReason: ["CANCELLED", "EXPIRED", "NO_SHOW"].includes(reg.status) ? reg.statusReason : null,
      meetupDeadline: e.meetupConfirmHours && reg.approvedAt ? new Date(reg.approvedAt.getTime() + e.meetupConfirmHours * 3_600_000).toISOString() : null,
      waitlist: await waitlistPosition(reg),
      offer: liveOffer ? { expiresAt: reg.offerExpiresAt!.toISOString(), claimToken: claimToken(reg.id, reg.offerNonce!) } : null,
      canRelease: canSelfRelease(reg, e, now),
      releasedAt: reg.releasedAt?.toISOString() ?? null,
      qr: hasTicket ? await QRCode.toDataURL(reg.ticketToken!, { width: 520, margin: 2, errorCorrectionLevel: "M" }) : null,
      event: {
        slug: e.slug,
        title: e.title,
        startsAt: e.startsAt.toISOString(),
        endsAt: e.endsAt.toISOString(),
        venue: venueLine(e),
        meetupUrl: e.meetupUrl ?? site.meetupUrl,
        registrationOpen: registrationState(e).open,
      },
    };
    return withCors(req, NextResponse.json(view, { headers: { "Cache-Control": "no-store" } }));
  } catch (e) {
    return withCors(req, errorResponse(e));
  }
}

export const OPTIONS = preflight;
