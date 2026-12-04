import type { AgendaItem, Event } from "@prisma/client";
import { AppError } from "@/lib/errors";

export const AGENDA_TYPES = ["CHECK_IN", "TALK", "WORKSHOP", "BREAK", "NETWORKING", "QA"] as const;
export type AgendaType = (typeof AGENDA_TYPES)[number];

export const AGENDA_TYPE_LABELS: Record<AgendaType, string> = {
  CHECK_IN: "Check-in",
  TALK: "Talk",
  WORKSHOP: "Workshop",
  BREAK: "Break",
  NETWORKING: "Networking",
  QA: "Q&A",
};

export const isAgendaType = (v: string): v is AgendaType => (AGENDA_TYPES as readonly string[]).includes(v);

type Slot = Pick<AgendaItem, "id" | "startTime" | "endTime" | "title">;

/** Timeline order: by start time, then by `order`. */
export function sortAgenda<T extends Pick<AgendaItem, "startTime" | "order">>(items: T[]): T[] {
  return [...items].sort((a, b) => +a.startTime - +b.startTime || a.order - b.order);
}

/**
 * Throws if `item` ends before it starts, falls outside the event window, or overlaps another item
 * of the same event. Touching edges (one ends at 2:00, the next starts at 2:00) is fine.
 */
export function assertAgendaSlot(item: Slot, event: Pick<Event, "startsAt" | "endsAt">, others: Slot[]) {
  if (+item.endTime <= +item.startTime) throw new AppError("VALIDATION", "The end time must be after the start time.");
  if (+item.startTime < +event.startsAt || +item.endTime > +event.endsAt) {
    throw new AppError("VALIDATION", "Agenda items must stay inside the event's start and end time.");
  }
  const clash = others.find((o) => o.id !== item.id && +item.startTime < +o.endTime && +o.startTime < +item.endTime);
  if (clash) throw new AppError("VALIDATION", `This overlaps “${clash.title}”. Adjust the times so items don't overlap.`);
}

/**
 * Swaps two neighbouring slots on the timeline while keeping the overall span and the gap between them:
 * the later item moves to where the earlier one started, keeping each item's own duration.
 * Returns the new times for both, keyed by id.
 */
export function swapSlots(first: Slot, second: Slot): Record<string, { startTime: Date; endTime: Date }> {
  const [a, b] = +first.startTime <= +second.startTime ? [first, second] : [second, first];
  const gap = +b.startTime - +a.endTime;
  const durA = +a.endTime - +a.startTime;
  const durB = +b.endTime - +b.startTime;
  const bStart = +a.startTime;
  const aStart = bStart + durB + gap;
  return {
    [b.id]: { startTime: new Date(bStart), endTime: new Date(bStart + durB) },
    [a.id]: { startTime: new Date(aStart), endTime: new Date(aStart + durA) },
  };
}

/** "13:30" on the event's local day (Asia/Kolkata) → Date. */
export function timeOnEventDay(event: Pick<Event, "startsAt" | "timezone">, hhmm: string): Date | null {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!m) return null;
  const tz = event.timezone || "Asia/Kolkata";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", timeZoneName: "longOffset" })
      .formatToParts(event.startsAt)
      .map((p) => [p.type, p.value]),
  );
  const offset = (parts.timeZoneName ?? "GMT+05:30").replace("GMT", "") || "+00:00";
  const d = new Date(`${parts.year}-${parts.month}-${parts.day}T${m[1]!.padStart(2, "0")}:${m[2]}:00${offset}`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Date → "13:30" in the event's time zone, for the admin form. */
export function hhmmInZone(d: Date, tz = "Asia/Kolkata") {
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
}
