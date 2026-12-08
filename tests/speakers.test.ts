import { beforeEach, describe, expect, it } from "vitest";
import sharp from "sharp";
import { store } from "@/lib/data";
import { deleteSpeaker, processSpeakerPhoto, saveSpeaker, seedSpeakers } from "@/lib/services/speakers";
import { speakerSeeds } from "@/content/speakers";
import { speakerSchema } from "@/lib/validation";
import { SLUG, wipe } from "./helpers";

const png = async (w = 900, h = 600) =>
  sharp({ create: { width: w, height: h, channels: 3, background: { r: 255, g: 153, b: 0 } } }).png().toBuffer();
const file = (buf: Buffer, type: string, name = "photo") => new File([new Uint8Array(buf)], name, { type });

describe("speaker photo upload", () => {
  it("turns a valid image into a square WebP data URL", async () => {
    const url = await processSpeakerPhoto(file(await png(), "image/png"));
    expect(url.startsWith("data:image/webp;base64,")).toBe(true);
    const meta = await sharp(Buffer.from(url.split(",")[1]!, "base64")).metadata();
    expect([meta.width, meta.height, meta.format]).toEqual([480, 480, "webp"]);
  });

  it("rejects other types, fake images and files over 4 MB", async () => {
    await expect(processSpeakerPhoto(file(await png(), "image/gif"))).rejects.toThrow(/JPG, PNG or WebP/);
    await expect(processSpeakerPhoto(file(Buffer.from("<svg onload=alert(1)>"), "image/png"))).rejects.toThrow(/couldn't be read/);
    await expect(processSpeakerPhoto(file(Buffer.alloc(4 * 1024 * 1024 + 1), "image/jpeg"))).rejects.toThrow(/4 MB/);
  });
});

describe("speakers", () => {
  beforeEach(wipe);

  it("seeds no placeholder speakers, and seeds given ones unpublished, once", async () => {
    expect(speakerSeeds).toEqual([]);
    const seeds = [{ name: "Seed Speaker", role: "Engineer", tags: [] }, { name: "Second Speaker", role: "Architect", tags: [] }];
    expect(await seedSpeakers(seeds)).toBe(2);
    expect(await seedSpeakers(seeds)).toBe(0);
    expect((await store().listRecords("speakers")).every((s) => !s.published)).toBe(true);
  });

  it("unlinks a deleted speaker from the agenda", async () => {
    const d = speakerSchema.parse({ name: "Test Speaker", role: "Engineer", tags: "cloud, ai", linkedin: "", github: "", featured: false, published: true, order: 0 });
    const s = await saveSpeaker(null, d, {}, "admin@test.dev");
    expect(s.tags).toBe(JSON.stringify(["cloud", "ai"]));
    const e = await store().createEvent({ slug: SLUG, title: "T", tagline: "t", description: "d", venue: "v", startsAt: new Date("2026-12-14T08:00:00Z"), endsAt: new Date("2026-12-14T11:00:00Z") });
    const a = await store().createRecord("agenda", { eventId: e.id, startTime: e.startsAt, endTime: e.endsAt, title: "Talk", description: null, type: "TALK", speakerId: s.id, location: null, order: 0, published: true });
    await deleteSpeaker(s.id, "admin@test.dev");
    expect((await store().findRecord("agenda", a.id))?.speakerId).toBeNull();
  });
});
