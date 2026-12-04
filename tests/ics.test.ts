import { describe, expect, it } from "vitest";
import { buildIcs, googleCalendarUrl, icsLocal, icsUtc } from "@/lib/ics";
import { launchEvent } from "@/content/launch-event";

const event = {
  id: "evt1",
  slug: "aws-launch-event",
  title: "AWS Launch Event",
  description: "Kickoff; meet the team, see the plan.",
  startsAt: new Date("2026-12-14T13:30:00+05:30"),
  endsAt: new Date("2026-12-14T16:30:00+05:30"),
  venue: "SJB Institute of Technology, Bengaluru",
  venueDetail: "TODO: exact hall",
  timezone: "Asia/Kolkata",
};

describe("ICS calendar file", () => {
  it("uses 1:30–4:30 PM in Asia/Kolkata (08:00–11:00 UTC)", () => {
    expect(icsUtc(event.startsAt)).toBe("20261214T080000Z");
    expect(icsLocal(event.startsAt, "Asia/Kolkata")).toBe("20261214T133000");
    const ics = buildIcs(event, "https://example.com/events/aws-launch-event", new Date("2026-12-01T00:00:00Z"));
    expect(ics).toContain("DTSTART;TZID=Asia/Kolkata:20261214T133000");
    expect(ics).toContain("DTEND;TZID=Asia/Kolkata:20261214T163000");
    expect(ics).toContain("TZOFFSETTO:+0530");
  });

  it("escapes text, hides TODO venue details and uses CRLF line endings", () => {
    const ics = buildIcs(event, "https://example.com/e");
    expect(ics).toContain(String.raw`Kickoff\; meet the team\, see the plan.`);
    expect(ics).not.toContain("TODO");
    expect(ics.split("\r\n").every((l) => l.length <= 75)).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("reminds 1 day and 1 hour before and links to the event page", () => {
    const url = "https://example.com/events/aws-launch-event/";
    const ics = buildIcs(event, url);
    const unfolded = ics.replace(/\r\n /g, "");
    expect(unfolded.match(/BEGIN:VALARM/g)).toHaveLength(2);
    expect(unfolded).toContain("TRIGGER:-P1D");
    expect(unfolded).toContain("TRIGGER:-PT1H");
    expect(unfolded).toContain(`URL:${url}`);
    expect(unfolded).toContain(`\\n${url}`);
    expect(unfolded).toContain("SUMMARY:AWS Launch Event");
    expect(unfolded).toContain(String.raw`LOCATION:SJB Institute of Technology\, Bengaluru`);
  });

  it("builds a matching Google Calendar link", () => {
    const link = new URL(googleCalendarUrl(event, "https://example.com/e"));
    expect(link.hostname).toBe("calendar.google.com");
    expect(link.searchParams.get("dates")).toBe("20261214T080000Z/20261214T110000Z");
    expect(link.searchParams.get("ctz")).toBe("Asia/Kolkata");
    expect(link.searchParams.get("text")).toBe("AWS Launch Event");
    expect(link.searchParams.get("details")).toContain("https://example.com/e");
    expect(link.searchParams.get("location")).toBe("SJB Institute of Technology, Bengaluru");
  });

  it("matches the launch event config: 14 Dec 2026, 1:30–4:30 PM IST", () => {
    expect(icsUtc(new Date(launchEvent.startsAt))).toBe("20261214T080000Z");
    expect(icsUtc(new Date(launchEvent.endsAt))).toBe("20261214T110000Z");
    expect(launchEvent.timezone).toBe("Asia/Kolkata");
  });
});
