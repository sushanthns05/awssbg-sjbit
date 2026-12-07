import { beforeEach, describe, expect, it } from "vitest";
import { wipe } from "./helpers";
import { plannedEventDefaults } from "@/content/planned-events";
import { deletePlannedEvent, listPlannedEvents, movePlannedEvent, plannedEventSchema, savePlannedEvent } from "@/lib/services/planned-events";
import { snapshotFromDb } from "@/lib/public-data";

const ADMIN = "admin@test.dev";
const data = { title: "Cloud quest", type: "WORKSHOP", format: "ONLINE", when: "Jan 2027", description: "", link: "", confirmed: false } as const;

describe("planned events", () => {
  beforeEach(() => wipe());

  it("starts with the suggested roadmap, launch first and confirmed", async () => {
    const list = await listPlannedEvents();
    expect(list).toEqual(plannedEventDefaults);
    expect(list.map((p) => p.title)).toEqual(["AWS SBG Launch Event", "Workshop", "Workshop", "Hackathon", "Workshop", "Student Community Day"]);
    expect(list[0]).toMatchObject({ confirmed: true, when: "14 Dec 2026 · 10:30 AM – 12:45 PM" });
    expect((await snapshotFromDb()).plannedEvents).toHaveLength(6);
  });

  it("adds, edits, reorders and removes", async () => {
    const added = await savePlannedEvent(null, data, ADMIN);
    expect((await listPlannedEvents()).at(-1)).toMatchObject({ id: added.id, title: "Cloud quest" });

    await savePlannedEvent("hackathon-1", { ...data, title: "AWS Hackathon", type: "HACKATHON", format: "OFFLINE", when: "Feb 2027", confirmed: true }, ADMIN);
    expect((await listPlannedEvents()).find((p) => p.id === "hackathon-1")).toMatchObject({ title: "AWS Hackathon", when: "Feb 2027", confirmed: true });

    await movePlannedEvent(added.id, "up", ADMIN);
    expect((await listPlannedEvents()).map((p) => p.id).slice(-2)).toEqual([added.id, "community-day"]);
    await movePlannedEvent("launch", "up", ADMIN); // already first: no change
    expect((await listPlannedEvents())[0]!.id).toBe("launch");

    await deletePlannedEvent("workshop-online-1", ADMIN);
    const ids = (await listPlannedEvents()).map((p) => p.id);
    expect(ids).not.toContain("workshop-online-1");
    expect(ids).toHaveLength(6);
    await expect(deletePlannedEvent("missing", ADMIN)).rejects.toThrow(/not found/);
  });

  it("an empty roadmap stays empty (the section is then hidden)", async () => {
    for (const p of plannedEventDefaults) await deletePlannedEvent(p.id, ADMIN);
    expect(await listPlannedEvents()).toEqual([]);
  });

  it("only accepts site paths or https links", () => {
    expect(plannedEventSchema.safeParse({ ...data, link: "/events/aws-launch-event" }).success).toBe(true);
    expect(plannedEventSchema.safeParse({ ...data, link: "https://meetup.com/x" }).success).toBe(true);
    expect(plannedEventSchema.safeParse({ ...data, link: "javascript:alert(1)" }).success).toBe(false);
    expect(plannedEventSchema.safeParse({ ...data, title: " " }).success).toBe(false);
  });
});
