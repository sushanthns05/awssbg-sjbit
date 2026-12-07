import type { Event, Registration } from "@prisma/client";
import { canTransition, isStatus, seatDelta, type Status } from "@/lib/domain/status";
import { newToken } from "@/lib/domain/ids";
import { AppError } from "@/lib/errors";

type CategoryKeys = { taken: "sjbitSeatsTaken" | "externalSeatsTaken"; quota: "sjbitQuota" | "externalQuota" };
export const categoryKeys = (category: string): CategoryKeys =>
  category === "SJBIT" ? { taken: "sjbitSeatsTaken", quota: "sjbitQuota" } : { taken: "externalSeatsTaken", quota: "externalQuota" };

/** Whether one more seat may be taken for this category, honouring total capacity and the optional quota. */
export function canTakeSeat(event: Pick<Event, "capacity" | "seatsTaken" | "sjbitQuota" | "externalQuota" | "sjbitSeatsTaken" | "externalSeatsTaken">, category: string) {
  const k = categoryKeys(category);
  if (event.seatsTaken >= event.capacity) return false;
  const quota = event[k.quota];
  return quota == null || event[k.taken] < quota;
}

export function seatFullMessage(event: Pick<Event, "sjbitQuota" | "externalQuota">, category: string) {
  return event[categoryKeys(category).quota] != null ? `No seats left in the ${category} quota` : "No seats left for this event";
}

export type TransitionPlan = {
  from: Status;
  delta: -1 | 0 | 1;
  /** Fields to write on the registration alongside the new status. */
  patch: Partial<Registration> & { status: Status };
};

export type TransitionOpts = {
  reason?: string | null;
  /** Required when moving to OFFERED: until when the offered seat can be claimed. */
  offerExpiresAt?: Date;
  /**
   * A claim from the signed link: the offer must still be live (OFFERED, same nonce, not past its
   * expiry). Checked here, inside the store's transaction, so a claim can never land on an ended offer.
   */
  claimNonce?: string;
  /** The expiry job: refuse if the offer was extended after the job read it. */
  onlyIfOfferExpired?: boolean;
  /** The attendee released the seat themselves. */
  released?: boolean;
  /** Clock for timestamps and deadline checks (tests); defaults to now. */
  now?: Date;
};

/** Statuses that end a held seat: the QR ticket stops being valid. */
const TICKET_REVOKED: ReadonlySet<Status> = new Set<Status>(["CANCELLED", "NO_SHOW", "REJECTED", "EXPIRED", "WAITLISTED"]);

/**
 * Pure part of a status change, shared by every store: validates the move and works out the
 * seat delta and timestamp/ticket fields. Stores apply it atomically.
 */
export function planTransition(reg: Registration, to: Status, actor: string, opts: TransitionOpts = {}, now = opts.now ?? new Date()): TransitionPlan {
  const from = reg.status as Status;
  if (opts.claimNonce !== undefined) {
    if (from !== "OFFERED" || !reg.offerNonce || reg.offerNonce !== opts.claimNonce) {
      throw new AppError("OFFER_ENDED", "This seat offer is no longer open. Check your status page for the latest.");
    }
    if (!reg.offerExpiresAt || reg.offerExpiresAt <= now) throw new AppError("OFFER_ENDED", "Sorry, this seat offer has expired and was passed to the next person.");
  }
  if (opts.onlyIfOfferExpired && (from !== "OFFERED" || !reg.offerExpiresAt || reg.offerExpiresAt > now)) {
    throw new AppError("CONFLICT", "The offer is no longer due to expire");
  }
  if (!isStatus(from) || !canTransition(from, to)) throw new AppError("INVALID_TRANSITION", `Cannot move from ${from} to ${to}`);
  const patch: TransitionPlan["patch"] = { status: to, statusReason: opts.reason ?? null };
  if (from === "OFFERED") patch.offerNonce = null;
  if (to === "OFFERED") {
    if (!opts.offerExpiresAt) throw new AppError("VALIDATION", "An offer needs an expiry time");
    Object.assign(patch, { offeredAt: now, offerExpiresAt: opts.offerExpiresAt, offerNonce: newToken(24), offerReminderSentAt: null });
  }
  if (to === "APPROVED") {
    if (from === "CONFIRMED") {
      // Undo a Meetup verification: the seat stays held, the ticket is revoked.
      Object.assign(patch, { confirmedAt: null, meetupVerifiedAt: null, meetupVerifiedBy: null, ticketToken: null });
    } else {
      Object.assign(patch, { approvedAt: now, reminderSentAt: null });
    }
  }
  if (to === "CONFIRMED") {
    Object.assign(patch, {
      confirmedAt: now,
      approvedAt: reg.approvedAt ?? now, // a claimed offer skips APPROVED
      ticketToken: reg.ticketToken ?? newToken(),
      meetupVerifiedAt: reg.meetupVerifiedAt ?? now,
      meetupVerifiedBy: reg.meetupVerifiedBy ?? actor,
    });
  }
  if (to === "CHECKED_IN") {
    Object.assign(patch, { checkedInAt: now, checkedInBy: actor });
    // Admitted at the venue straight from the waitlist (or after a no-show release): they get a ticket record too.
    if (from !== "CONFIRMED") Object.assign(patch, { confirmedAt: reg.confirmedAt ?? now, ticketToken: reg.ticketToken ?? newToken() });
  }
  if (TICKET_REVOKED.has(to)) patch.ticketToken = null;
  if (opts.released) patch.releasedAt = now;
  return { from, delta: seatDelta(from, to), patch };
}
