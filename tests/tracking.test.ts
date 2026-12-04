import { beforeEach, describe, expect, it } from "vitest";
import { trackSchema, trackVisit, utmStats } from "@/lib/services/tracking";
import { registrationQr, registrationQrTarget } from "@/lib/promo-qr";
import { wipe } from "./helpers";

describe("utm tracking", () => {
  beforeEach(wipe);

  it("counts visits by utm_source and medium", async () => {
    await trackVisit("qr", "poster");
    await trackVisit("qr", "poster");
    await trackVisit("qr", "event_page");
    await trackVisit("instagram");
    const s = await utmStats();
    expect(s.total).toBe(4);
    expect(s.sources[0]).toEqual({ source: "qr", count: 3, media: [{ medium: "poster", count: 2 }, { medium: "event_page", count: 1 }] });
  });

  it("only accepts short slugs", () => {
    expect(trackSchema.parse({ source: " QR ", medium: "Poster" })).toEqual({ source: "qr", medium: "poster" });
    expect(trackSchema.safeParse({ source: "<script>" }).success).toBe(false);
    expect(trackSchema.safeParse({ source: "x".repeat(33) }).success).toBe(false);
    expect(trackSchema.parse({ source: "qr", medium: "bad medium!" })).toEqual({ source: "qr", medium: undefined });
  });
});

describe("promo Registration QR", () => {
  it("points at the register form with utm_source=qr", async () => {
    const target = registrationQrTarget("aws-launch-event");
    expect(target).toBe("http://localhost:3000/events/aws-launch-event/register/?utm_source=qr&utm_medium=poster");
    const qr = await registrationQr("aws-launch-event");
    expect(qr.svg.startsWith("<svg")).toBe(true);
    expect(qr.png.startsWith("data:image/png;base64,")).toBe(true);
  });
});
