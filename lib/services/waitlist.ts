import type { Event } from "@/lib/data";
import { store } from "@/lib/data";
import { AppError } from "@/lib/errors";
import { readClaimToken } from "@/lib/domain/claim-token";
import { formatTime } from "@/lib/format";
import { audit } from "@/lib/repo/audit";
import { getEventById } from "@/lib/repo/events";
import { applyTransition, findByStatusToken, findRegistration, listAllForEvent, listByStatus, updateRegistrationFields } from "@/lib/repo/registrations";
import { notify } from "@/lib/services/registrations";

/**
 * Smart waitlist: freed seats are offered to the waitlist in order, each offer holds the seat for a
 * claim window, unclaimed offers expire and cascade to the next person, attendees can release their
 * own seat, and on event day unattended seats are released for people waiting at the venue.
 *
 * Safety: every status change goes through the store's transition, which checks capacity atomically
 * and only succeeds if the registration is still in the status it was read in. Two releases, claims
 * or job runs racing each other therefore can't exceed capacity or offer one seat twice: the loser
 * gets FULL/CONFLICT/INVALID_TRANSITION and moves on.
 */

const SYSTEM = "system";
/** Offers stop this close to the start: there wouldn't be time to claim, so seats go to people at the venue. */
const MIN_CLAIM_MS = 10 * 60_000;
/** "30 minutes left" reminder. */
const REMINDER_MS = 30 * 60_000;
/** Default event-day release: 15 minutes after the start. */
const NO_SHOW_DEFAULT_MS = 15 * 60_000;

const skippable = (e: unknown) => e instanceof AppError && ["CONFLICT", "INVALID_TRANSITION", "NOT_FOUND"].includes(e.code);

/** When an offer made now would expire, or null when it's too close to the start to offer by email. */
export function offerDeadline(event: Pick<Event, "claimWindowMinutes" | "startsAt">, now = new Date()) {
  const until = new Date(Math.min(now.getTime() + event.claimWindowMinutes * 60_000, event.startsAt.getTime()));
  return until.getTime() - now.getTime() >= MIN_CLAIM_MS ? until : null;
}

export function noShowReleaseTime(event: Pick<Event, "noShowReleaseAt" | "startsAt">) {
  return event.noShowReleaseAt ?? new Date(event.startsAt.getTime() + NO_SHOW_DEFAULT_MS);
}

/** Waitlisted applications for an event in the order seats are offered: application time, then id. */
export async function waitlistQueue(eventId: string) {
  const rows = await listAllForEvent(eventId, ["WAITLISTED"]);
  return rows.sort((a, b) => +a.createdAt - +b.createdAt || a.id.localeCompare(b.id));
}

/** "You're #3 of 12", or null when the application isn't waitlisted. */
export async function waitlistPosition(reg: { id: string; eventId: string; status: string }) {
  if (reg.status !== "WAITLISTED") return null;
  const queue = await waitlistQueue(reg.eventId);
  const i = queue.findIndex((r) => r.id === reg.id);
  return i < 0 ? null : { position: i + 1, size: queue.length };
}

/** Offers a seat to one waitlisted (or expired) applicant, holding it for the event's claim window. */
export async function offerSeatTo(id: string, actor: string, now = new Date()) {
  const current = await findRegistration(id);
  if (!current) throw new AppError("NOT_FOUND", "Registration not found");
  const until = offerDeadline(current.event, now);
  if (!until) throw new AppError("CLOSED", "Too close to the start to offer a seat by email. Admit people waiting at the venue from the check-in screen instead.");
  const { before, reg } = await applyTransition(id, "OFFERED", actor, { offerExpiresAt: until, reason: "Seat offered from the waitlist", now });
  await audit(actor, "registration.status.OFFERED", "Registration", id, { from: before, to: "OFFERED", offerExpiresAt: until.toISOString() });
  await notify("offered", reg, `offered:${id}:${reg.offerNonce}`);
  return reg;
}

/**
 * Offers every free seat to the waitlist, in order. Automatic callers (`manual: false`) only act when
 * the event has auto-promote on. Safe to call any time and from several places at once.
 */
export async function fillOpenSeats(eventId: string, actor = SYSTEM, opts: { manual?: boolean; limit?: number } = {}, now = new Date()) {
  const offered: string[] = [];
  const event = await getEventById(eventId);
  if (!event || !event.hasRegistration) return { offered, full: false };
  if (!opts.manual && !event.autoPromote) return { offered, full: false };
  if (!offerDeadline(event, now) || event.endsAt <= now) return { offered, full: false };
  if (event.seatsTaken >= event.capacity) return { offered, full: true };
  for (const c of await waitlistQueue(eventId)) {
    if (opts.limit && offered.length >= opts.limit) break;
    try {
      offered.push((await offerSeatTo(c.id, actor, now)).fullName);
    } catch (e) {
      if (e instanceof AppError && e.code === "FULL") {
        // A full category quota skips this person; a full event ends the run.
        const ev = await getEventById(eventId);
        if (!ev || ev.seatsTaken >= ev.capacity) return { offered, full: true };
        continue;
      }
      if (skippable(e)) continue; // someone else offered/changed this person first
      throw e;
    }
  }
  return { offered, full: false };
}

/** After a seat is freed (removal, rejection, expiry...): pass it on if the event auto-promotes. Never fails the caller. */
export async function seatFreed(eventId: string, now = new Date()) {
  try {
    await fillOpenSeats(eventId, SYSTEM, {}, now);
  } catch (e) {
    console.error("[waitlist] could not offer the freed seat; the scheduled job will retry", e);
  }
}

/* ------------------------------------------------------------------ */
/* Attendee actions (from the status page)                             */
/* ------------------------------------------------------------------ */

/** Claims an offered seat with the signed link. Confirmed if the Meetup RSVP is already verified, otherwise held pending the RSVP. */
export async function claimOffer(token: string, now = new Date()) {
  const t = readClaimToken(token);
  if (!t) throw new AppError("OFFER_ENDED", "This claim link isn't valid. Open the link from your latest email or your status page.");
  const reg = await findRegistration(t.registrationId);
  if (!reg) throw new AppError("OFFER_ENDED", "This claim link isn't valid.");
  const to = reg.meetupVerifiedAt ? "CONFIRMED" : "APPROVED";
  // The store re-checks status, nonce and deadline inside its transaction: a second click, an
  // expired offer or an old link all fail here, never half-way.
  const { reg: done } = await applyTransition(reg.id, to, SYSTEM, { claimNonce: t.nonce, reason: "Claimed the offered seat", now });
  await audit(SYSTEM, `registration.status.${to}`, "Registration", reg.id, { from: "OFFERED", to, reason: "Offer claimed by the applicant" });
  await notify(to === "CONFIRMED" ? "confirmed" : "approved", done);
  return done;
}

/** "Can't make it? Release my seat": frees a confirmed (or approved) seat, revokes the ticket and offers it on. */
export async function releaseMySeat(statusToken: string, now = new Date()) {
  const reg = await findByStatusToken(statusToken);
  if (!reg) throw new AppError("NOT_FOUND", "Invalid or expired status link.");
  if (!canSelfRelease(reg, reg.event, now)) throw new AppError("FORBIDDEN", "This seat can't be released online. Please contact the team.");
  const { before, reg: done } = await applyTransition(reg.id, "CANCELLED", SYSTEM, { released: true, reason: "Released by the attendee", now });
  await audit(SYSTEM, "registration.status.CANCELLED", "Registration", reg.id, { from: before, to: "CANCELLED", reason: "Seat released by the attendee" });
  await notify("released", done, `released:${reg.id}`);
  await seatFreed(reg.eventId, now);
  return done;
}

export function canSelfRelease(reg: { status: string }, event: Pick<Event, "selfRelease" | "startsAt">, now = new Date()) {
  return event.selfRelease && (reg.status === "CONFIRMED" || reg.status === "APPROVED") && now < event.startsAt;
}

/* ------------------------------------------------------------------ */
/* Admin actions                                                       */
/* ------------------------------------------------------------------ */

export async function extendOffer(id: string, minutes: number, actor: string, now = new Date()) {
  const reg = await findRegistration(id);
  if (!reg || reg.status !== "OFFERED" || !reg.offerNonce || !reg.offerExpiresAt) throw new AppError("OFFER_ENDED", "This offer is no longer open.");
  const base = Math.max(reg.offerExpiresAt.getTime(), now.getTime());
  const until = new Date(Math.min(base + minutes * 60_000, reg.event.startsAt.getTime()));
  if (until <= reg.offerExpiresAt) throw new AppError("VALIDATION", "Offers can't run past the event start.");
  if (!(await store().extendOffer(id, reg.offerNonce, until))) throw new AppError("OFFER_ENDED", "The offer was claimed or ended meanwhile.");
  await audit(actor, "registration.offer_extended", "Registration", id, { from: reg.offerExpiresAt.toISOString(), to: until.toISOString() });
  return until;
}

/** Withdraws an offer: the person is marked Expired and the seat goes to the next in line. */
export async function cancelOffer(id: string, actor: string) {
  const { before } = await applyTransition(id, "EXPIRED", actor, { reason: "Offer withdrawn by the team" });
  await audit(actor, "registration.status.EXPIRED", "Registration", id, { from: before, to: "EXPIRED", reason: "Offer withdrawn by the team" });
  const reg = await findRegistration(id);
  if (reg) await seatFreed(reg.eventId);
}

/** Puts an expired (or withdrawn) applicant back in the queue at their original place. */
export async function requeue(id: string, actor: string) {
  const { before } = await applyTransition(id, "WAITLISTED", actor, { reason: "Back on the waitlist" });
  await audit(actor, "registration.status.WAITLISTED", "Registration", id, { from: before, to: "WAITLISTED" });
}

/* ------------------------------------------------------------------ */
/* Scheduled job                                                        */
/* ------------------------------------------------------------------ */

export type WaitlistJobResult = { expired: number; reminded: number; noShows: number; offered: number };

/**
 * Expires unclaimed offers (and cascades), sends "30 minutes left" reminders, runs the event-day
 * no-show release and fills free seats. Idempotent: running it twice, or two runs at once, changes
 * nothing extra (transitions are conditional, reminders are flagged, the no-show release is claimed once).
 */
export async function processWaitlist(now = new Date()): Promise<WaitlistJobResult> {
  const out: WaitlistJobResult = { expired: 0, reminded: 0, noShows: 0, offered: 0 };
  const events = (await store().listEvents()).filter((e) => e.hasRegistration && e.endsAt > now);
  for (const ev of events) {
    for (const r of await listByStatus(ev.id, ["OFFERED"])) {
      if (!r.offerExpiresAt) continue;
      if (r.offerExpiresAt <= now) {
        try {
          const { reg } = await applyTransition(r.id, "EXPIRED", SYSTEM, { onlyIfOfferExpired: true, reason: "Offer not claimed in time", now });
          await audit(SYSTEM, "registration.status.EXPIRED", "Registration", r.id, { from: "OFFERED", to: "EXPIRED", reason: "Offer not claimed in time" });
          await notify("offer_expired", reg, `offer_expired:${r.id}:${r.offerNonce}`);
          out.expired++;
        } catch (e) {
          if (!skippable(e)) throw e; // claimed or extended at the last moment
        }
      } else if (!r.offerReminderSentAt && r.offerExpiresAt.getTime() - now.getTime() <= REMINDER_MS) {
        await updateRegistrationFields(r.id, { offerReminderSentAt: now });
        await notify("offer_expiring", r, `offer_expiring:${r.id}:${r.offerNonce}`);
        out.reminded++;
      }
    }

    if (ev.noShowRelease && !ev.noShowReleasedAt && now >= noShowReleaseTime(ev) && (await store().markNoShowReleased(ev.id, now))) {
      const at = formatTime(noShowReleaseTime(ev), ev.timezone);
      let released = 0;
      for (const r of await listAllForEvent(ev.id, ["CONFIRMED"])) {
        try {
          await applyTransition(r.id, "NO_SHOW", SYSTEM, { reason: `Not checked in by ${at}`, now });
          await audit(SYSTEM, "registration.status.NO_SHOW", "Registration", r.id, { from: "CONFIRMED", to: "NO_SHOW", reason: `Not checked in by ${at}` });
          released++;
        } catch (e) {
          if (!skippable(e)) throw e; // checked in at that very moment
        }
      }
      out.noShows += released;
      await audit(SYSTEM, "event.no_show_release", "Event", ev.id, { noShows: released });
    }

    out.offered += (await fillOpenSeats(ev.id, SYSTEM, {}, now)).offered.length;
  }
  return out;
}
