import { ChevronDown } from "lucide-react";
import { FAQ_CATEGORY_LABELS, type FaqCategory } from "@/content/faq";
import { cn } from "@/lib/utils";

export type FaqView = { id: string; question: string; answer: string; category: string };

/**
 * Accordion built on <details>/<summary>: keyboard accessible (Tab, Enter/Space) and works without
 * JavaScript. `grouped` adds a heading per category.
 */
export function FaqList({ faqs, grouped = false, className }: { faqs: FaqView[]; grouped?: boolean; className?: string }) {
  const groups = grouped
    ? [...new Set(faqs.map((f) => f.category))].map((c) => ({ category: c, items: faqs.filter((f) => f.category === c) }))
    : [{ category: "", items: faqs }];
  return (
    <div className={cn("space-y-10", className)}>
      {groups.map((g) => (
        <div key={g.category || "all"}>
          {g.category && <h2 className="mb-4 text-xl font-semibold">{FAQ_CATEGORY_LABELS[g.category as FaqCategory] ?? g.category}</h2>}
          <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card/40">
            {g.items.map((f) => (
              <details key={f.id} id={`faq-${f.id}`} className="group scroll-mt-28">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left font-medium transition hover:bg-fg/[0.03] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand sm:px-6 [&::-webkit-details-marker]:hidden">
                  <span>{f.question}</span>
                  <ChevronDown className="h-5 w-5 shrink-0 text-muted transition-transform duration-300 group-open:rotate-180" aria-hidden />
                </summary>
                <p className="whitespace-pre-line px-5 pb-5 leading-relaxed text-muted sm:px-6">{f.answer}</p>
              </details>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** schema.org FAQPage for search engines. */
export function FaqJsonLd({ faqs }: { faqs: FaqView[] }) {
  const data = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\u003c") }} />;
}
