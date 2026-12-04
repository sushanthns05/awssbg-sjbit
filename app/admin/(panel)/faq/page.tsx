import { requireAdminPage } from "@/lib/auth";
import { listFaqs } from "@/lib/services/faq";
import { FAQ_CATEGORY_LABELS, type FaqCategory } from "@/content/faq";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/action-button";
import { Badge } from "@/components/ui/badge";
import { FaqForm } from "./faq-form";
import { deleteFaqAction, setFaqPublishedAction } from "../../actions";

export default async function FaqAdmin() {
  await requireAdminPage("SUPERADMIN");
  const faqs = await listFaqs();
  return (
    <>
      <AdminHeader title="FAQ" description="Shown on /faq, the home page (first six) and the event page (Event and Registration questions). Sorted by category, then order." />
      <Panel title="Add a question" className="mb-6">
        <FaqForm />
      </Panel>
      <Panel title={`Questions (${faqs.length})`}>
        {faqs.length === 0 ? (
          <p className="text-sm text-muted">No questions yet.</p>
        ) : (
          <div className="space-y-3">
            {faqs.map((f) => {
              const todo = /TODO/.test(f.question + f.answer);
              return (
                <details key={f.id} className="rounded-xl border border-line p-3">
                  <summary className="flex cursor-pointer flex-wrap items-center gap-3">
                    <span className="text-xs text-muted">{FAQ_CATEGORY_LABELS[f.category as FaqCategory] ?? f.category} · {f.order}</span>
                    <span className="font-medium">{f.question}</span>
                    <span className="ml-auto flex gap-2">
                      {todo && <Badge tone="warn">Has TODO</Badge>}
                      {f.published ? <Badge tone="success">Published</Badge> : <Badge>Draft</Badge>}
                    </span>
                  </summary>
                  <div className="mt-4">
                    <FaqForm f={{ id: f.id, question: f.question, answer: f.answer, category: f.category, order: f.order, published: f.published }} />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <ActionButton size="sm" variant="ghost" action={setFaqPublishedAction.bind(null, f.id, !f.published)}>
                      {f.published ? "Unpublish" : "Publish"}
                    </ActionButton>
                    <ActionButton size="sm" variant="ghost" confirm="Remove this question?" action={deleteFaqAction.bind(null, f.id)}>
                      Remove
                    </ActionButton>
                  </div>
                </details>
              );
            })}
          </div>
        )}
      </Panel>
    </>
  );
}
