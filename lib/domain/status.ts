export const STATUSES = [
  "PENDING_REVIEW",
  "WAITLISTED",
  "OFFERED",
  "APPROVED",
  "CONFIRMED",
  "CHECKED_IN",
  "REJECTED",
  "CANCELLED",
  "NO_SHOW",
  "EXPIRED",
] as const;

export type Status = (typeof STATUSES)[number];

/**
 * Statuses that occupy a seat. Seats consumed = OFFERED + APPROVED + CONFIRMED + CHECKED_IN.
 * An offered seat is held for its claim window, so the same seat can never be offered twice.
 */
export const SEAT_HOLDING: ReadonlySet<Status> = new Set<Status>(["OFFERED", "APPROVED", "CONFIRMED", "CHECKED_IN"]);

export const TRANSITIONS: Record<Status, readonly Status[]> = {
  PENDING_REVIEW: ["APPROVED", "WAITLISTED", "REJECTED", "CANCELLED"],
  // WAITLISTED/OFFERED/EXPIRED/NO_SHOW → CHECKED_IN: admitted at the venue into a freed seat (event day).
  WAITLISTED: ["OFFERED", "APPROVED", "PENDING_REVIEW", "REJECTED", "CANCELLED", "CHECKED_IN"],
  // Claimed → CONFIRMED (Meetup RSVP already verified) or APPROVED (still needs the RSVP); unclaimed → EXPIRED.
  OFFERED: ["CONFIRMED", "APPROVED", "EXPIRED", "WAITLISTED", "CANCELLED", "REJECTED", "CHECKED_IN"],
  APPROVED: ["CONFIRMED", "WAITLISTED", "REJECTED", "CANCELLED"],
  CONFIRMED: ["CHECKED_IN", "APPROVED", "NO_SHOW", "CANCELLED"],
  CHECKED_IN: [],
  REJECTED: ["PENDING_REVIEW"],
  CANCELLED: ["PENDING_REVIEW"],
  NO_SHOW: ["CONFIRMED", "CHECKED_IN"],
  EXPIRED: ["WAITLISTED", "OFFERED", "CANCELLED", "CHECKED_IN"],
};

export function isStatus(v: unknown): v is Status {
  return typeof v === "string" && (STATUSES as readonly string[]).includes(v);
}

export function canTransition(from: Status, to: Status) {
  return TRANSITIONS[from].includes(to);
}

export function holdsSeat(s: Status) {
  return SEAT_HOLDING.has(s);
}

/** +1 when moving into a seat-holding status, -1 when leaving one, 0 otherwise. */
export function seatDelta(from: Status, to: Status): -1 | 0 | 1 {
  const a = holdsSeat(from);
  const b = holdsSeat(to);
  if (!a && b) return 1;
  if (a && !b) return -1;
  return 0;
}

export type Tone = "neutral" | "info" | "warn" | "success" | "danger";

export const statusMeta: Record<Status, { label: string; tone: Tone; help: string }> = {
  PENDING_REVIEW: { label: "Applied — under review", tone: "info", help: "We have your application. The team is reviewing it." },
  WAITLISTED: { label: "Waitlisted", tone: "warn", help: "All seats are taken right now. You will hear from us if one opens up." },
  OFFERED: { label: "Seat offered — claim it", tone: "warn", help: "A seat opened up and is being held for you. Claim it before the timer runs out." },
  APPROVED: {
    label: "Approved — awaiting Meetup RSVP",
    tone: "warn",
    help: "A seat is held for you. You are NOT confirmed until you RSVP on Meetup.",
  },
  CONFIRMED: { label: "Confirmed", tone: "success", help: "You are in. Bring your QR ticket to the venue." },
  CHECKED_IN: { label: "Checked in", tone: "success", help: "Welcome! You have been checked in at the venue." },
  REJECTED: { label: "Not selected", tone: "danger", help: "We could not offer you a seat this time." },
  CANCELLED: { label: "Cancelled", tone: "neutral", help: "This application is no longer active." },
  NO_SHOW: { label: "No-show", tone: "neutral", help: "Marked as not attended." },
  EXPIRED: { label: "Offer expired", tone: "neutral", help: "A seat was offered to you but wasn't claimed in time, so it went to the next person." },
};

/** The four steps of the happy path, used for the public timeline. */
export const JOURNEY: { status: Status; title: string }[] = [
  { status: "PENDING_REVIEW", title: "Application received" },
  { status: "APPROVED", title: "Seat approved" },
  { status: "CONFIRMED", title: "Meetup RSVP verified" },
  { status: "CHECKED_IN", title: "Checked in at venue" },
];

export function journeyIndex(s: Status) {
  switch (s) {
    case "PENDING_REVIEW":
    case "WAITLISTED":
    case "OFFERED":
      return 0;
    case "APPROVED":
      return 1;
    case "CONFIRMED":
    case "NO_SHOW":
      return 2;
    case "CHECKED_IN":
      return 3;
    default:
      return -1;
  }
}
