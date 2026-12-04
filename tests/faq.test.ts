import { beforeEach, describe, expect, it } from "vitest";
import { faqSeeds } from "@/content/faq";
import { listFaqs, seedFaqs } from "@/lib/services/faq";
import { faqsFor, type PublicSnapshot } from "@/lib/public-data";
import { faqSchema } from "@/lib/validation";
import { wipe } from "./helpers";

describe("FAQ", () => {
  beforeEach(wipe);

  it("seeds once; answers still marked TODO stay unpublished", async () => {
    expect(await seedFaqs(faqSeeds)).toBe(faqSeeds.length);
    expect(await seedFaqs(faqSeeds)).toBe(0);
    const faqs = await listFaqs();
    expect(faqs.filter((f) => /TODO/.test(f.answer)).every((f) => !f.published)).toBe(true);
    expect(faqs.some((f) => f.published)).toBe(true);
    expect(faqs.map((f) => f.category)).toEqual([...faqs.map((f) => f.category)].sort((a, b) => ["EVENT", "REGISTRATION", "VOLUNTEERING"].indexOf(a) - ["EVENT", "REGISTRATION", "VOLUNTEERING"].indexOf(b)));
  });

  it("never shows TODO text on the site, even if published", async () => {
    await seedFaqs(faqSeeds);
    const all = (await listFaqs()).map((f) => ({ ...f, published: true }));
    const visible = faqsFor({ faqs: all } as unknown as PublicSnapshot);
    expect(visible.length).toBeGreaterThan(0);
    expect(visible.some((f) => /TODO/.test(f.question + f.answer))).toBe(false);
    expect(faqsFor({ faqs: all } as unknown as PublicSnapshot, ["VOLUNTEERING"]).every((f) => f.category === "VOLUNTEERING")).toBe(true);
  });

  it("validates the admin form", () => {
    expect(faqSchema.safeParse({ question: "Is it free?", answer: "Yes, it is.", category: "EVENT", order: "1", published: true }).success).toBe(true);
    expect(faqSchema.safeParse({ question: "Is it free?", answer: "Yes, it is.", category: "OTHER", order: 0, published: true }).success).toBe(false);
  });
});
