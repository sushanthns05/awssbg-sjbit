import type { Event } from "@prisma/client";
import { parseJson } from "@/lib/utils";

export type AgendaItem = { time: string; title: string; detail?: string };
export type SeatCategory = "SJBIT" | "EXTERNAL";

type SeatFields = Pick<
  Event,
  "capacity" | "seatsTaken" | "sjbitQuota" | "externalQuota" | "sjbitSeatsTaken" | "externalSeatsTaken"
>;

export function seatsLeft(e: SeatFields) {
  return Math.max(0, e.capacity - e.seatsTaken);
}

/** Seats still available to someone in `category`, honouring the optional per-category quota. */
export function seatsLeftFor(e: SeatFields, category: SeatCategory) {
  const total = seatsLeft(e);
  const quota = category === "SJBIT" ? e.sjbitQuota : e.externalQuota;
  if (quota == null) return total;
  const used = category === "SJBIT" ? e.sjbitSeatsTaken : e.externalSeatsTaken;
  return Math.max(0, Math.min(total, quota - used));
}

export type RegistrationState =
  | { open: true; mode: "register" | "waitlist" }
  | { open: false; reason: "disabled" | "closed" | "not_yet" | "ended" | "full" };

export function registrationState(
  e: SeatFields &
    Pick<Event, "hasRegistration" | "registrationOpen" | "registrationOpensAt" | "registrationClosesAt" | "waitlistEnabled" | "endsAt">,
  now = new Date(),
): RegistrationState {
  if (!e.hasRegistration) return { open: false, reason: "disabled" };
  if (e.endsAt <= now) return { open: false, reason: "ended" };
  if (!e.registrationOpen) return { open: false, reason: "closed" };
  if (e.registrationOpensAt && now < e.registrationOpensAt) return { open: false, reason: "not_yet" };
  if (e.registrationClosesAt && now >= e.registrationClosesAt) return { open: false, reason: "closed" };
  if (seatsLeft(e) > 0) return { open: true, mode: "register" };
  return e.waitlistEnabled ? { open: true, mode: "waitlist" } : { open: false, reason: "full" };
}

export function eventAgenda(e: Pick<Event, "agenda">) {
  return parseJson<AgendaItem[]>(e.agenda, []);
}

export function eventTags(e: Pick<Event, "tags">) {
  return parseJson<string[]>(e.tags, []);
}

/** "CSE Seminar Hall, CSE and ISE Block, SJB Institute of Technology, Bengaluru" — hides TODO placeholders. */
export function venueLine(e: Pick<Event, "venue" | "venueDetail">) {
  return [e.venueDetail && !e.venueDetail.startsWith("TODO") ? e.venueDetail : null, e.venue].filter(Boolean).join(", ");
}

export function publicSeatInfo(e: Parameters<typeof registrationState>[0]) {
  return { capacity: e.capacity, seatsLeft: seatsLeft(e), state: registrationState(e) };
}
