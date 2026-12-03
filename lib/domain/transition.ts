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

/**
 * Pure part of a status change, shared by every store: validates the move and works out the
 * seat delta and timestamp/ticket fields. Stores apply it atomically.
 */
export function planTransition(reg: Registration, to: Status, actor: string, reason: string | null | undefined, now = new Date()): TransitionPlan {
  const from = reg.status as Status;
  if (!isStatus(from) || !canTransition(from, to)) throw new AppError("INVALID_TRANSITION", `Cannot move from ${from} to ${to}`);
  const patch: TransitionPlan["patch"] = { status: to, statusReason: reason ?? null };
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
      ticketToken: reg.ticketToken ?? newToken(),
      meetupVerifiedAt: reg.meetupVerifiedAt ?? now,
      meetupVerifiedBy: reg.meetupVerifiedBy ?? actor,
    });
  }
  if (to === "CHECKED_IN") Object.assign(patch, { checkedInAt: now, checkedInBy: actor });
  return { from, delta: seatDelta(from, to), patch };
}
