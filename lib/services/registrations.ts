import QRCode from "qrcode";
import type { Event } from "@/lib/data";
import { store } from "@/lib/data";
import { AppError } from "@/lib/errors";
import { newApplicationCode, newToken } from "@/lib/domain/ids";
import { registrationState, seatsLeftFor, type SeatCategory } from "@/lib/domain/event";
import { seatDelta, statusMeta, type Status } from "@/lib/domain/status";
import { registrationEditSchema, SJBIT_NAME, type RegistrationData } from "@/lib/validation";
import type { RegistrationDetails } from "@/lib/data";
import { answersSchema, mergeStoredAnswers, readStoredAnswers } from "@/lib/forms/config";
import { checkSubmission, getFormConfig } from "@/lib/services/forms";
import { renderEmail, type EmailKind } from "@/lib/email/templates";
import { queueEmail } from "@/lib/email/outbox";
import { buildIcs } from "@/lib/ics";
import { siteUrl } from "@/lib/utils";
import { audit } from "@/lib/repo/audit";
import { getEventById, getEventBySlug } from "@/lib/repo/events";
import { offerSeatTo, seatFreed, waitlistQueue } from "@/lib/services/waitlist";
import {
  applyTransition,
  createRegistration,
  deleteRegistration,
  findByTicketToken,
  findRegistration,
  listByStatus,
  updateRegistrationFields,
  type RegistrationWithEvent,
} from "@/lib/repo/registrations";

const SYSTEM = "system";

const EMAIL_FOR_STATUS: Partial<Record<Status, EmailKind>> = {
  PENDING_REVIEW: "received",
  WAITLISTED: "waitlisted",
  APPROVED: "approved",
  CONFIRMED: "confirmed",
  REJECTED: "rejected",
};

/**
 * Applicants get two emails only: one when they submit (received, or waitlisted if seats are full) and
 * one once they're fully confirmed, with the QR ticket. Every other step (approved, reminders, offers,
 * rejections...) shows on their status page instead. An admin's "Resend email" still sends any of them.
 */
const AUTOMATIC_EMAILS = new Set<EmailKind>(["received", "waitlisted", "confirmed"]);

/**
 * Queues the email for a registration. `dedupeKey` defaults to the kind plus the registration's
 * last write time, so a retried request never sends the same email twice, while a later, real
 * change (say rejected → reviewed again → approved) still gets its own email.
 */
export async function notify(kind: EmailKind | undefined, reg: RegistrationWithEvent, dedupeKey?: string, opts: { manual?: boolean } = {}) {
  if (!kind) return;
  if (!opts.manual && !AUTOMATIC_EMAILS.has(kind)) return;
  const mail = renderEmail(kind, reg);
  if (kind === "confirmed") {
    mail.attachments = [];
    // Attach the QR ticket itself, so it shows in Gmail even if the linked image can't load
    // (for example while the server is waking up) and works offline at the venue.
    if (reg.ticketToken) {
      try {
        const png = await QRCode.toBuffer(reg.ticketToken, { width: 440, margin: 2, errorCorrectionLevel: "M" });
        mail.attachments.push({ filename: `AWS-SBG-ticket-${reg.applicationCode}.png`, content: png });
      } catch (e) {
        console.error("[email] could not render the QR attachment", e);
      }
    }
    const ics = buildIcs(reg.event, siteUrl(`/events/${reg.event.slug}`));
    mail.attachments.push({ filename: `${reg.event.slug}.ics`, content: Buffer.from(ics, "utf8") });
  }
  await queueEmail({
    kind,
    registrationId: reg.id,
    dedupeKey: dedupeKey ?? `${kind}:${reg.id}:${reg.updatedAt.getTime()}`,
    mail,
  });
}

/* ------------------------------------------------------------------ */
/* Public: Step 1 application                                          */
/* ------------------------------------------------------------------ */

/** `answers`: replies to the extra questions from Admin → Forms, checked against the form as it is now. */
export async function submitApplication(slug: string, data: RegistrationData, now = new Date(), answers: unknown = {}) {
  const event = await getEventBySlug(slug);
  if (!event || !event.published) throw new AppError("NOT_FOUND", "Event not found");

  const category: SeatCategory = data.isSjbit ? "SJBIT" : "EXTERNAL";
  const state = registrationState(event, now);
  if (!state.open) {
    const msg = {
      disabled: "This event does not take registrations.",
      closed: "Registrations are closed.",
      not_yet: "Registrations have not opened yet.",
      ended: "This event has ended.",
      full: "All seats are taken and the waitlist is closed.",
    }[state.reason];
    throw new AppError(state.reason === "full" ? "FULL" : "CLOSED", msg);
  }

  const customAnswers = checkSubmission("registration", await getFormConfig("registration"), data, answers);
  const usn = data.usn || undefined;

  // Pending applications don't hold seats; only the waitlist decision depends on availability right now.
  const hasSeat = seatsLeftFor(event, category) > 0;
  if (!hasSeat && !event.waitlistEnabled) throw new AppError("FULL", "All seats are taken.");
  const status: Status = hasSeat ? "PENDING_REVIEW" : "WAITLISTED";

  // The store enforces one application per email and per USN for each event (throws DUPLICATE).
  const reg = await createRegistration({
    eventId: event.id,
    status,
    seatCategory: category,
    fullName: data.fullName,
    email: data.email,
    phone: data.phone,
    usn: usn ?? null,
    collegeName: data.isSjbit ? SJBIT_NAME : data.collegeName!,
    department: data.department ?? "",
    yearOfStudy: data.yearOfStudy ?? "",
    heardFrom: data.heardFrom ?? "",
    awsExperience: data.awsExperience ?? "",
    interests: JSON.stringify(data.interests ?? []),
    meetupIdentifier: data.meetupIdentifier,
    accessibilityNeeds: data.accessibilityNeeds ?? null,
    customAnswers,
    consentAt: now,
    applicationCode: newApplicationCode(),
    statusToken: newToken(32),
  });
  await notify(EMAIL_FOR_STATUS[status], reg);
  return reg;
}

/* ------------------------------------------------------------------ */
/* Admin: correcting an applicant's details                            */
/* ------------------------------------------------------------------ */

/**
 * Saves an admin's corrections to what someone submitted. Status, seat, tokens and the SJBIT/other-college
 * category stay as they are. Only changed fields are written; the audit log records which ones (not the values).
 */
export async function editRegistrationDetails(id: string, input: unknown, actor: string) {
  const reg = await store().findRegistration(id);
  if (!reg) throw new AppError("NOT_FOUND", "Registration not found");
  const d = registrationEditSchema.parse(input);
  const cfg = await getFormConfig("registration");
  const answers = answersSchema(cfg.custom, true).parse(d.answers);
  if (reg.seatCategory !== "SJBIT" && (!d.collegeName || d.collegeName.length < 2)) throw new AppError("VALIDATION", "Enter the college name.");
  const next: RegistrationDetails = {
    fullName: d.fullName,
    email: d.email,
    phone: d.phone,
    usn: d.usn ?? null,
    department: d.department ?? "",
    yearOfStudy: d.yearOfStudy ?? "",
    heardFrom: d.heardFrom ?? "",
    awsExperience: d.awsExperience ?? "",
    interests: JSON.stringify(d.interests),
    meetupIdentifier: d.meetupIdentifier,
    accessibilityNeeds: d.accessibilityNeeds ?? null,
    customAnswers: JSON.stringify(mergeStoredAnswers(readStoredAnswers(reg.customAnswers), cfg.custom, answers)),
    ...(reg.seatCategory === "SJBIT" ? {} : { collegeName: d.collegeName }),
  };
  const changed = (Object.keys(next) as (keyof RegistrationDetails)[]).filter((k) => next[k] !== reg[k]);
  if (changed.length === 0) return { reg, changed };
  const patch = Object.fromEntries(changed.map((k) => [k, next[k]])) as RegistrationDetails;
  const saved = await store().updateRegistrationDetails(id, patch);
  await audit(actor, "registration.edit", "Registration", id, { fields: changed });
  return { reg: saved, changed };
}

/* ------------------------------------------------------------------ */
/* Admin: status changes                                               */
/* ------------------------------------------------------------------ */

export async function changeStatus(id: string, to: Status, actor: string, reason?: string) {
  // An offer needs a claim window and its own email: handled by the waitlist service.
  if (to === "OFFERED") return offerSeatTo(id, actor);
  const { before, reg } = await applyTransition(id, to, actor, { reason });
  await audit(actor, `registration.status.${to}`, "Registration", id, { from: before, to, reason });
  // A seat came free (rejection, cancellation, no-show, withdrawn offer...): offer it on if the event auto-promotes.
  if (seatDelta(before, to) === -1) await seatFreed(reg.eventId);

  // An applicant who already RSVP'd on Meetup before approval is confirmed straight away.
  if (to === "APPROVED" && before !== "CONFIRMED" && reg.meetupVerifiedAt) {
    const confirmed = await applyTransition(id, "CONFIRMED", SYSTEM);
    await audit(SYSTEM, "registration.status.CONFIRMED", "Registration", id, { from: "APPROVED", to: "CONFIRMED", reason: "Meetup RSVP already verified" });
    await notify("confirmed", confirmed.reg);
    return confirmed.reg;
  }
  if (to === "APPROVED" && before === "WAITLISTED") await notify("promoted", reg);
  else if (before !== to && !(to === "APPROVED" && before === "CONFIRMED")) await notify(EMAIL_FOR_STATUS[to], reg);
  return reg;
}

/* ------------------------------------------------------------------ */
/* Waitlist                                                            */
/* ------------------------------------------------------------------ */

export { waitlistQueue, waitlistPosition } from "@/lib/services/waitlist";

/**
 * Offers a seat to the first person on the waitlist who can take one (per-category quotas can
 * skip someone). They get the "a seat opened up" email and must still RSVP on Meetup.
 */
export async function promoteNextFromWaitlist(eventId: string, actor: string) {
  const event = await getEventById(eventId);
  for (const c of await waitlistQueue(eventId)) {
    try {
      // With the smart waitlist on, the next person gets a timed offer to claim; otherwise the seat is approved directly.
      const reg = event?.autoPromote ? await offerSeatTo(c.id, actor) : await changeStatus(c.id, "APPROVED", actor, "Promoted from the waitlist");
      await audit(actor, "registration.waitlist_promoted", "Registration", c.id);
      return { promoted: reg.fullName, full: false };
    } catch (e) {
      if (e instanceof AppError && e.code === "FULL") {
        const ev = await getEventById(eventId);
        if (!ev || ev.seatsTaken >= ev.capacity) return { promoted: null, full: true };
        continue;
      }
      if (e instanceof AppError && (e.code === "CONFLICT" || e.code === "INVALID_TRANSITION")) continue;
      throw e;
    }
  }
  return { promoted: null, full: false };
}

/**
 * Marks a Meetup RSVP as verified. APPROVED → CONFIRMED. For applicants not yet approved the
 * verification is stored and they are confirmed automatically the moment they are approved.
 */
export async function markMeetupVerified(id: string, actor: string, source = "manual") {
  const reg = await findRegistration(id);
  if (!reg) throw new AppError("NOT_FOUND", "Registration not found");
  if (reg.status === "APPROVED") {
    await updateRegistrationFields(id, { meetupVerifiedAt: new Date(), meetupVerifiedBy: actor });
    return changeStatus(id, "CONFIRMED", actor, `Meetup RSVP verified (${source})`);
  }
  if (["PENDING_REVIEW", "WAITLISTED", "OFFERED", "EXPIRED"].includes(reg.status) && !reg.meetupVerifiedAt) {
    const updated = await updateRegistrationFields(id, { meetupVerifiedAt: new Date(), meetupVerifiedBy: actor });
    await audit(actor, "registration.meetup_verified", "Registration", id, { source, status: reg.status });
    return updated;
  }
  return reg;
}

export async function clearMeetupVerification(id: string, actor: string) {
  const reg = await findRegistration(id);
  if (!reg) throw new AppError("NOT_FOUND", "Registration not found");
  if (reg.status === "CONFIRMED") return changeStatus(id, "APPROVED", actor, "Meetup verification removed");
  const updated = await updateRegistrationFields(id, { meetupVerifiedAt: null, meetupVerifiedBy: null });
  await audit(actor, "registration.meetup_unverified", "Registration", id);
  return updated;
}

/** Approves the oldest pending applications, up to `n`, stopping as soon as seats run out. */
export async function bulkApproveFirstN(eventId: string, n: number, actor: string, includeWaitlist = false) {
  const candidates = await listByStatus(eventId, includeWaitlist ? ["PENDING_REVIEW", "WAITLISTED"] : ["PENDING_REVIEW"]);
  let approved = 0;
  let stoppedFull = false;
  for (const c of candidates) {
    if (approved >= n) break;
    try {
      await changeStatus(c.id, "APPROVED", actor, "Bulk approve");
      approved++;
    } catch (e) {
      if (e instanceof AppError && e.code === "FULL") {
        // Quotas can be per category, so a full category doesn't mean the whole event is full.
        const ev = await getEventById(eventId);
        if (!ev || ev.seatsTaken >= ev.capacity) {
          stoppedFull = true;
          break;
        }
        continue;
      }
      if (e instanceof AppError && (e.code === "CONFLICT" || e.code === "INVALID_TRANSITION")) continue;
      throw e;
    }
  }
  await audit(actor, "registration.bulk_approve", "Event", eventId, { requested: n, approved, stoppedFull });
  return { approved, stoppedFull };
}

export async function bulkChange(ids: string[], to: Status, actor: string) {
  const results = { ok: 0, failed: [] as { id: string; reason: string }[] };
  for (const id of ids) {
    try {
      await changeStatus(id, to, actor, "Bulk action");
      results.ok++;
    } catch (e) {
      results.failed.push({ id, reason: e instanceof Error ? e.message : "Failed" });
    }
  }
  return results;
}

export async function resendStatusEmail(id: string, actor: string) {
  const reg = await findRegistration(id);
  if (!reg) throw new AppError("NOT_FOUND", "Registration not found");
  const kind = EMAIL_FOR_STATUS[reg.status as Status] ?? (reg.status === "CHECKED_IN" ? "confirmed" : undefined);
  if (!kind) throw new AppError("VALIDATION", `No email template for status ${reg.status}`);
  await notify(kind, reg, `${kind}:${id}:resend:${Date.now()}`, { manual: true });
  await audit(actor, "registration.email_resent", "Registration", id, { kind });
}

export async function setNotes(id: string, notes: string, actor: string) {
  await updateRegistrationFields(id, { notes: notes.slice(0, 2000) || null });
  await audit(actor, "registration.notes", "Registration", id);
}

/**
 * Permanently deletes a registration (frees its seat). Returns who it was so the admin can also
 * remove their RSVP on Meetup, which has no API we can call for that.
 */
export async function eraseRegistration(id: string, actor: string) {
  const reg = await deleteRegistration(id);
  // Only non-personal identifiers go in the audit log.
  await audit(actor, "registration.deleted", "Registration", id, { applicationCode: reg.applicationCode, status: reg.status });
  if (seatDelta(reg.status as Status, "CANCELLED") === -1) await seatFreed(reg.eventId);
  return { name: reg.fullName, meetup: reg.meetupIdentifier, meetupVerified: !!reg.meetupVerifiedAt };
}

/* ------------------------------------------------------------------ */
/* Check-in                                                            */
/* ------------------------------------------------------------------ */

export type CheckInResult =
  | { ok: true; name: string; code: string; college: string; at: Date; admitted?: boolean }
  | { ok: false; reason: string; name?: string; code?: string; status?: string };

/** Statuses a volunteer may admit at the venue into a free seat (event-day waitlist and late arrivals). */
export const ADMITTABLE: readonly Status[] = ["WAITLISTED", "OFFERED", "EXPIRED", "NO_SHOW"];

export async function checkIn(input: { token?: string; id?: string; admit?: boolean }, eventId: string, actor: string): Promise<CheckInResult> {
  const reg = input.token ? await findByTicketToken(input.token) : input.id ? await findRegistration(input.id) : null;
  if (!reg) return { ok: false, reason: "Ticket not found. Check the code or search by name." };
  if (reg.eventId !== eventId) return { ok: false, reason: `This ticket is for a different event (${reg.event.title}).`, name: reg.fullName };
  const base = { name: reg.fullName, code: reg.applicationCode, status: reg.status };
  if (reg.status === "CHECKED_IN") {
    return { ok: false, ...base, reason: `Already checked in at ${reg.checkedInAt?.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })} by ${reg.checkedInBy}.` };
  }
  if (input.admit && input.id && ADMITTABLE.includes(reg.status as Status)) return admitAtVenue(reg.id, base, actor);
  if (reg.status !== "CONFIRMED") {
    return { ok: false, ...base, reason: `Not allowed in: status is "${statusMeta[reg.status as Status]?.label ?? reg.status}". Only Confirmed attendees may enter.` };
  }
  try {
    const { reg: done } = await applyTransition(reg.id, "CHECKED_IN", actor);
    await audit(actor, "registration.checked_in", "Registration", reg.id);
    return { ok: true, name: done.fullName, code: done.applicationCode, college: done.collegeName, at: done.checkedInAt! };
  } catch (e) {
    if (e instanceof AppError && (e.code === "CONFLICT" || e.code === "INVALID_TRANSITION")) {
      return { ok: false, ...base, reason: "Already checked in (just now, by another volunteer)." };
    }
    throw e;
  }
}

/** Admits someone waiting at the venue into a free seat (straight to Checked in). The store checks capacity atomically. */
async function admitAtVenue(id: string, base: { name: string; code: string; status: string }, actor: string): Promise<CheckInResult> {
  try {
    const { before, reg } = await applyTransition(id, "CHECKED_IN", actor, { reason: "Admitted at the venue into a free seat" });
    await audit(actor, "registration.status.CHECKED_IN", "Registration", id, { from: before, to: "CHECKED_IN", reason: "Admitted at the venue from the waitlist" });
    return { ok: true, name: reg.fullName, code: reg.applicationCode, college: reg.collegeName, at: reg.checkedInAt!, admitted: true };
  } catch (e) {
    if (e instanceof AppError && e.code === "FULL") return { ok: false, ...base, reason: "No free seats right now. Wait until a seat frees up (for example after the no-show release)." };
    if (e instanceof AppError && (e.code === "CONFLICT" || e.code === "INVALID_TRANSITION")) return { ok: false, ...base, reason: "Their status just changed. Search again." };
    throw e;
  }
}

/* ------------------------------------------------------------------ */
/* Event settings                                                      */
/* ------------------------------------------------------------------ */

export type EventSettings = {
  capacity: number;
  sjbitQuota: number | null;
  externalQuota: number | null;
  registrationOpen: boolean;
  registrationOpensAt: Date | null;
  registrationClosesAt: Date | null;
  waitlistEnabled: boolean;
  meetupConfirmHours: number | null;
  reminderHours: number;
  /** Smart-waitlist settings; left out = keep the event's current values. */
  autoPromote?: boolean;
  claimWindowMinutes?: number;
  selfRelease?: boolean;
  noShowRelease?: boolean;
  noShowReleaseAt?: Date | null;
  overrideCapacity: boolean;
};

export async function updateEventSettings(eventId: string, s: EventSettings, actor: string) {
  const { overrideCapacity, ...given } = s;
  const event = await getEventById(eventId);
  if (!event) throw new AppError("NOT_FOUND", "Event not found");
  const data = {
    ...given,
    autoPromote: given.autoPromote ?? event.autoPromote,
    claimWindowMinutes: given.claimWindowMinutes ?? event.claimWindowMinutes,
    selfRelease: given.selfRelease ?? event.selfRelease,
    noShowRelease: given.noShowRelease ?? event.noShowRelease,
    noShowReleaseAt: given.noShowReleaseAt === undefined ? event.noShowReleaseAt : given.noShowReleaseAt,
  };
  const problems: string[] = [];
  if (data.capacity < event.seatsTaken) problems.push(`capacity ${data.capacity} is below the ${event.seatsTaken} seats already approved`);
  if (data.sjbitQuota != null && data.sjbitQuota < event.sjbitSeatsTaken)
    problems.push(`SJBIT quota ${data.sjbitQuota} is below the ${event.sjbitSeatsTaken} SJBIT seats already approved`);
  if (data.externalQuota != null && data.externalQuota < event.externalSeatsTaken)
    problems.push(`outside-college quota ${data.externalQuota} is below the ${event.externalSeatsTaken} seats already approved`);
  if (problems.length && !overrideCapacity) {
    throw new AppError("CAPACITY_BELOW_ALLOCATED", `Blocked: ${problems.join("; ")}. Tick "override" to save anyway (no one loses their seat; new approvals stop until enough seats free up).`);
  }
  // The store re-checks seats at write time, so an approval landing in between can't slip past.
  if (!(await store().saveEventSettings(eventId, data, !overrideCapacity))) {
    throw new AppError("CONFLICT", "Seats changed while saving. Reload and try again.");
  }
  await audit(actor, "event.settings", "Event", eventId, { before: pickSettings(event), after: data, overrideCapacity });
  // More seats, or auto-promote just switched on: offer free seats to the waitlist.
  await seatFreed(eventId);
}

/** The one-click open/close switch on Admin → Settings. Dates, seats and quotas are left as they are. */
export async function setRegistrationOpen(eventId: string, open: boolean, actor: string) {
  const event = await getEventById(eventId);
  if (!event || !event.hasRegistration) throw new AppError("NOT_FOUND", "Event with registration not found");
  if (event.registrationOpen === open) return;
  await store().updateEvent(eventId, { registrationOpen: open });
  await audit(actor, open ? "event.registration_open" : "event.registration_close", "Event", eventId);
}

function pickSettings(e: Event) {
  return {
    capacity: e.capacity,
    sjbitQuota: e.sjbitQuota,
    externalQuota: e.externalQuota,
    registrationOpen: e.registrationOpen,
    waitlistEnabled: e.waitlistEnabled,
    meetupConfirmHours: e.meetupConfirmHours,
    autoPromote: e.autoPromote,
    claimWindowMinutes: e.claimWindowMinutes,
    selfRelease: e.selfRelease,
    noShowRelease: e.noShowRelease,
    noShowReleaseAt: e.noShowReleaseAt,
  };
}

/* ------------------------------------------------------------------ */
/* Scheduled jobs (reminders + expiry of unconfirmed approvals)        */
/* ------------------------------------------------------------------ */

export async function runScheduledJobs(now = new Date()) {
  const events = (await store().listEvents()).filter((e) => e.hasRegistration && e.endsAt > now);
  let reminded = 0;
  let expired = 0;
  for (const ev of events) {
    const approved = await listByStatus(ev.id, ["APPROVED"]);
    for (const r of approved) {
      if (!r.approvedAt) continue;
      const ageH = (now.getTime() - r.approvedAt.getTime()) / 3_600_000;
      if (ev.meetupConfirmHours && ageH >= ev.meetupConfirmHours) {
        try {
          const { reg } = await applyTransition(r.id, "CANCELLED", SYSTEM, { reason: "Meetup RSVP not verified before the deadline" });
          await audit(SYSTEM, "registration.expired", "Registration", r.id);
          await notify("expired", reg);
          expired++;
        } catch (e) {
          if (!(e instanceof AppError)) throw e;
        }
      } else if (!r.reminderSentAt && ageH >= ev.reminderHours) {
        await updateRegistrationFields(r.id, { reminderSentAt: now });
        await notify("reminder", r, `reminder:${r.id}`);
        reminded++;
      }
    }
  }
  return { reminded, expired };
}
