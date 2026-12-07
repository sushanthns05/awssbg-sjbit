import { beforeEach, describe, expect, it } from "vitest";
import { store } from "@/lib/data";
import { AppError } from "@/lib/errors";
import { assertAgendaSlot, hhmmInZone, swapSlots, timeOnEventDay } from "@/lib/domain/agenda";
import { listAgenda, moveAgendaItem, saveAgendaItem, seedAgendaSkeleton } from "@/lib/services/agenda";
import { launchAgendaSkeleton } from "@/content/agenda";
import { agendaItemSchema } from "@/lib/validation";
import { SLUG, wipe } from "./helpers";

const event = {
  startsAt: new Date("2026-12-14T13:30:00+05:30"),
  endsAt: new Date("2026-12-14T16:30:00+05:30"),
  timezone: "Asia/Kolkata",
};
const at = (hhmm: string) => timeOnEventDay(event, hhmm)!;
const slot = (id: string, start: string, end: string) => ({ id, startTime: at(start), endTime: at(end), title: id });

describe("agenda rules", () => {
  it("reads HH:MM as IST on the event day", () => {
    expect(at("13:30").toISOString()).toBe("2026-12-14T08:00:00.000Z");
    expect(hhmmInZone(at("16:05"))).toBe("16:05");
    expect(timeOnEventDay(event, "25:00")).toBeNull();
  });

  it("rejects overlaps and slots outside the event window; touching edges are fine", () => {
    const others = [slot("a", "13:30", "14:00")];
    expect(() => assertAgendaSlot(slot("b", "14:00", "14:30"), event, others)).not.toThrow();
    expect(() => assertAgendaSlot(slot("b", "13:45", "14:30"), event, others)).toThrow(/overlaps/);
    expect(() => assertAgendaSlot(slot("b", "16:00", "16:45"), event, others)).toThrow(/inside the event/);
    expect(() => assertAgendaSlot(slot("b", "13:00", "13:30"), event, [])).toThrow(AppError);
    expect(() => assertAgendaSlot(slot("b", "15:00", "15:00"), event, [])).toThrow(/after the start/);
    // An item doesn't clash with its own old times when edited.
    expect(() => assertAgendaSlot(slot("a", "13:40", "14:00"), event, others)).not.toThrow();
  });

  it("swaps neighbours, keeping each duration and the gap between them", () => {
    const times = swapSlots(slot("a", "13:30", "13:50"), slot("b", "14:00", "14:45"));
    expect(hhmmInZone(times.b!.startTime)).toBe("13:30");
    expect(hhmmInZone(times.b!.endTime)).toBe("14:15");
    expect(hhmmInZone(times.a!.startTime)).toBe("14:25");
    expect(hhmmInZone(times.a!.endTime)).toBe("14:45");
  });

  it("validates the admin form", () => {
    const ok = { eventId: "e", start: "13:30", end: "14:00", title: "Opening", type: "TALK", published: false };
    expect(agendaItemSchema.safeParse(ok).success).toBe(true);
    expect(agendaItemSchema.safeParse({ ...ok, start: "1:30 PM" }).success).toBe(false);
    expect(agendaItemSchema.safeParse({ ...ok, type: "PARTY" }).success).toBe(false);
  });
});

describe("agenda service", () => {
  let eventId = "";
  beforeEach(async () => {
    await wipe();
    eventId = (await store().createEvent({ slug: SLUG, title: "Test", tagline: "t", description: "d", venue: "SJBIT", ...event })).id;
  });

  it("seeds the skeleton once, as drafts that fit the window without overlaps", async () => {
    expect(await seedAgendaSkeleton(eventId, launchAgendaSkeleton)).toBe(launchAgendaSkeleton.length);
    expect(await seedAgendaSkeleton(eventId, launchAgendaSkeleton)).toBe(0);
    const items = await listAgenda(eventId);
    expect(items.every((a) => !a.published)).toBe(true);
    for (const a of items) expect(() => assertAgendaSlot(a, event, items)).not.toThrow();
    // Deleting every draft doesn't bring them back on the next deploy.
    for (const a of items) await store().deleteRecord("agenda", a.id);
    expect(await seedAgendaSkeleton(eventId, launchAgendaSkeleton)).toBe(0);
    expect(await listAgenda(eventId)).toHaveLength(0);
  });

  it("saves, rejects an overlap and reorders", async () => {
    const base = { eventId, type: "TALK" as const, speakerId: null, published: true };
    const first = await saveAgendaItem(null, { ...base, start: "13:30", end: "14:00", title: "First" }, "admin@test.dev");
    await saveAgendaItem(null, { ...base, start: "14:00", end: "14:30", title: "Second" }, "admin@test.dev");
    await expect(saveAgendaItem(null, { ...base, start: "14:15", end: "14:45", title: "Clash" }, "admin@test.dev")).rejects.toThrow(/overlaps/);
    await expect(saveAgendaItem(null, { ...base, start: "16:00", end: "17:00", title: "Late" }, "admin@test.dev")).rejects.toThrow(/inside/);

    await moveAgendaItem(first.id, "down", "admin@test.dev");
    const items = await listAgenda(eventId);
    expect(items.map((a) => a.title)).toEqual(["Second", "First"]);
    expect(items.map((a) => a.order)).toEqual([0, 1]);
    expect(hhmmInZone(items[0]!.startTime)).toBe("13:30");
  });
});
