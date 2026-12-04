import type { Event } from "@prisma/client";

const pad = (n: number) => String(n).padStart(2, "0");

/** 20261214T080000Z — UTC form, so every calendar app shows 1:30 PM IST correctly. */
export function icsUtc(d: Date) {
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

/** 20261214T133000 in the event's local zone, for DTSTART;TZID=Asia/Kolkata. */
export function icsLocal(d: Date, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  const hour = parts.hour === "24" ? "00" : parts.hour;
  return `${parts.year}${parts.month}${parts.day}T${hour}${parts.minute}${parts.second}`;
}

const escapeText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Folds lines longer than 75 octets as required by RFC 5545. */
function fold(line: string) {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = ` ${rest.slice(74)}`;
  }
  out.push(rest);
  return out.join("\r\n");
}

export type CalendarEvent = Pick<Event, "id" | "title" | "description" | "startsAt" | "endsAt" | "venue" | "venueDetail" | "timezone">;

/** "Hall, Venue", leaving out a hall that is still TODO. */
export const calendarLocation = (e: Pick<Event, "venue" | "venueDetail">) =>
  [e.venueDetail && !e.venueDetail.startsWith("TODO") ? e.venueDetail : null, e.venue].filter(Boolean).join(", ");

/** Description used by both the .ics file and the Google Calendar link; ends with the event page URL. */
export const calendarDetails = (e: Pick<Event, "description">, url: string) =>
  `${e.description}\n\nOnly CONFIRMED attendees may enter. Bring your QR ticket.\n${url}`;

const alarm = (trigger: string, text: string) => ["BEGIN:VALARM", `TRIGGER:${trigger}`, "ACTION:DISPLAY", `DESCRIPTION:${escapeText(text)}`, "END:VALARM"];

/** "Add to Google Calendar" link with the same title, times, place and details as the .ics file. */
export function googleCalendarUrl(e: Omit<CalendarEvent, "id">, url: string) {
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: e.title,
    dates: `${icsUtc(e.startsAt)}/${icsUtc(e.endsAt)}`,
    ctz: e.timezone || "Asia/Kolkata",
    details: calendarDetails(e, url),
    location: calendarLocation(e),
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

/** iCalendar file (Apple Calendar, Outlook, …) with reminders 1 day and 1 hour before. */
export function buildIcs(e: CalendarEvent, url: string, now = new Date()) {
  const tz = e.timezone || "Asia/Kolkata";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//AWS SBG SJBIT//Events//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    // India has no DST, so a single STANDARD block fully describes Asia/Kolkata.
    ...(tz === "Asia/Kolkata"
      ? ["BEGIN:VTIMEZONE", "TZID:Asia/Kolkata", "BEGIN:STANDARD", "DTSTART:19700101T000000", "TZOFFSETFROM:+0530", "TZOFFSETTO:+0530", "TZNAME:IST", "END:STANDARD", "END:VTIMEZONE"]
      : []),
    "BEGIN:VEVENT",
    `UID:${e.id}@awssbg-sjbit`,
    `DTSTAMP:${icsUtc(now)}`,
    tz === "Asia/Kolkata" ? `DTSTART;TZID=Asia/Kolkata:${icsLocal(e.startsAt, tz)}` : `DTSTART:${icsUtc(e.startsAt)}`,
    tz === "Asia/Kolkata" ? `DTEND;TZID=Asia/Kolkata:${icsLocal(e.endsAt, tz)}` : `DTEND:${icsUtc(e.endsAt)}`,
    `SUMMARY:${escapeText(e.title)}`,
    `DESCRIPTION:${escapeText(calendarDetails(e, url))}`,
    `LOCATION:${escapeText(calendarLocation(e))}`,
    `URL:${url}`,
    ...alarm("-P1D", `${e.title} is tomorrow`),
    ...alarm("-PT1H", `${e.title} starts in 1 hour`),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
