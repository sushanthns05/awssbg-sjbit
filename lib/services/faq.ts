import type { Faq } from "@prisma/client";
import { store } from "@/lib/data";
import { AppError } from "@/lib/errors";
import { audit } from "@/lib/repo/audit";
import { FAQ_CATEGORIES, type FaqSeed } from "@/content/faq";
import type { FaqData } from "@/lib/validation";

const categoryRank = (c: string) => {
  const i = (FAQ_CATEGORIES as readonly string[]).indexOf(c);
  return i === -1 ? FAQ_CATEGORIES.length : i;
};

/** FAQs by category, then `order`. */
export function sortFaqs<T extends Pick<Faq, "category" | "order" | "createdAt">>(list: T[]): T[] {
  return [...list].sort((a, b) => categoryRank(a.category) - categoryRank(b.category) || a.order - b.order || +a.createdAt - +b.createdAt);
}

export async function listFaqs(): Promise<Faq[]> {
  return sortFaqs(await store().listRecords("faqs"));
}

export async function saveFaq(id: string | null, d: FaqData, actor: string) {
  const saved = id ? await store().updateRecord("faqs", id, d) : await store().createRecord("faqs", d);
  await audit(actor, id ? "faq.update" : "faq.create", "Faq", saved.id, { question: saved.question, published: saved.published });
  return saved;
}

export async function setFaqPublished(id: string, published: boolean, actor: string) {
  const f = await store().updateRecord("faqs", id, { published });
  await audit(actor, published ? "faq.publish" : "faq.unpublish", "Faq", id, { question: f.question });
}

export async function deleteFaq(id: string, actor: string) {
  const f = await store().findRecord("faqs", id);
  if (!f) throw new AppError("NOT_FOUND", "FAQ not found");
  await store().deleteRecord("faqs", id);
  await audit(actor, "faq.delete", "Faq", id, { question: f.question });
}

/** Seeds the FAQ once (only if there are none). Answers that still contain TODO are seeded unpublished. */
export async function seedFaqs(seeds: FaqSeed[]) {
  if ((await store().countRecords("faqs")) > 0) return 0;
  for (const [i, f] of seeds.entries()) {
    await store().createRecord("faqs", { question: f.question, answer: f.answer, category: f.category, order: i, published: !/TODO/.test(f.question + f.answer) });
  }
  return seeds.length;
}
