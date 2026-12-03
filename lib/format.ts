const TZ = "Asia/Kolkata";

export function formatDate(d: Date, tz = TZ) {
  return new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: tz }).format(d);
}

export function formatShortDate(d: Date, tz = TZ) {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: tz }).format(d);
}

export function formatTime(d: Date, tz = TZ) {
  return new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: tz })
    .format(d)
    .toUpperCase();
}

export function formatDateTime(d: Date, tz = TZ) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: tz }).format(d);
}

/** "Monday, 14 December 2026 · 1:30 PM – 4:30 PM IST" */
export function formatEventWindow(start: Date, end: Date, tz = TZ) {
  return `${formatDate(start, tz)} · ${formatTime(start, tz)} – ${formatTime(end, tz)} IST`;
}

/** Value for <input type="datetime-local"> in IST. */
export function toIstInputValue(d: Date | null | undefined) {
  if (!d) return "";
  const ist = new Date(d.getTime() + 330 * 60_000);
  return ist.toISOString().slice(0, 16);
}

/** Parse a datetime-local string that the admin typed in IST. */
export function fromIstInputValue(v: string | null | undefined): Date | null {
  if (!v) return null;
  const d = new Date(`${v}:00+05:30`);
  return Number.isNaN(d.getTime()) ? null : d;
}
