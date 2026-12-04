"use client";

import { ActionForm, Check, Input } from "@/components/admin/form-shell";
import { FAQ_CATEGORIES, FAQ_CATEGORY_LABELS } from "@/content/faq";
import { saveFaqAction } from "../../actions";

export type FaqFormValue = { id: string; question: string; answer: string; category: string; order: number; published: boolean };

export function FaqForm({ f }: { f?: FaqFormValue }) {
  return (
    <ActionForm action={saveFaqAction.bind(null, f?.id ?? null)} submitLabel={f ? "Save" : "Add question"} resetOnSuccess={!f} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <Input label="Question" name="question" defaultValue={f?.question} required maxLength={200} />
        <label className="block text-sm">
          <span className="font-medium">Category</span>
          <select name="category" defaultValue={f?.category ?? "EVENT"} className="field mt-1">
            {FAQ_CATEGORIES.map((c) => (
              <option key={c} value={c}>{FAQ_CATEGORY_LABELS[c]}</option>
            ))}
          </select>
        </label>
        <Input label="Order" name="order" type="number" min={0} max={999} defaultValue={f?.order ?? 0} />
      </div>
      <label className="block text-sm">
        <span className="font-medium">Answer</span>
        <textarea name="answer" defaultValue={f?.answer} required rows={4} maxLength={2000} className="field mt-1" />
      </label>
      <Check name="published" label="Published" defaultChecked={f?.published ?? false} hint="Questions whose text contains TODO are never shown on the site." />
    </ActionForm>
  );
}
