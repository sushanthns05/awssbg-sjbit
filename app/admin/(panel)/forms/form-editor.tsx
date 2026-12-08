"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/admin/toast";
import {
  BUILT_IN_FIELDS,
  DEFAULT_OPTIONS,
  MAX_QUESTIONS,
  OPTION_LISTS,
  QUESTION_TYPES,
  QUESTION_TYPE_LABELS,
  type FormConfig,
  type FormKind,
  type OptionList,
  type QuestionType,
} from "@/lib/forms/config";
import { saveFormConfigAction } from "../../actions";

type FieldDraft = { label: string; hint: string; placeholder: string; hidden: boolean };
type QuestionDraft = { id: string; label: string; hint: string; type: QuestionType; options: string; required: boolean };

const newId = () => `q_${Math.random().toString(36).slice(2, 10).padEnd(6, "0")}`;
const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);
const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

function toDraft(kind: FormKind, cfg: FormConfig) {
  const fields: Record<string, FieldDraft> = {};
  for (const b of BUILT_IN_FIELDS[kind]) {
    const o = cfg.fields[b.key] ?? {};
    fields[b.key] = { label: o.label ?? "", hint: o.hint ?? "", placeholder: o.placeholder ?? "", hidden: !!o.hidden };
  }
  const options: Record<OptionList, string> = {
    heardFrom: (cfg.options.heardFrom ?? DEFAULT_OPTIONS.heardFrom).join("\n"),
    interests: (cfg.options.interests ?? DEFAULT_OPTIONS.interests).join("\n"),
  };
  const custom: QuestionDraft[] = cfg.custom.map((q) => ({ id: q.id, label: q.label, hint: q.hint ?? "", type: q.type, options: q.options.join("\n"), required: q.required }));
  return { fields, options, custom };
}

/** Edits one public form: built-in wording, choice lists and extra questions. Saved as a whole. */
export function FormEditor({ kind, config, previewUrl }: { kind: FormKind; config: FormConfig; previewUrl: string | null }) {
  const initial = toDraft(kind, config);
  const [fields, setFields] = useState(initial.fields);
  const [options, setOptions] = useState(initial.options);
  const [custom, setCustom] = useState(initial.custom);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();

  const setField = (key: string, patch: Partial<FieldDraft>) => setFields((f) => ({ ...f, [key]: { ...f[key]!, ...patch } }));
  const setQuestion = (i: number, patch: Partial<QuestionDraft>) => setCustom((qs) => qs.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const move = (i: number, by: -1 | 1) =>
    setCustom((qs) => {
      const next = [...qs];
      const [q] = next.splice(i, 1);
      next.splice(i + by, 0, q!);
      return next;
    });

  const save = () =>
    start(async () => {
      const payload = {
        fields: Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, { label: f.label, hint: f.hint, placeholder: f.placeholder, hidden: f.hidden }])),
        // A list left as the defaults (or emptied) is saved as "use the defaults".
        options:
          kind === "registration"
            ? Object.fromEntries(OPTION_LISTS.map(({ key }) => [key, sameList(lines(options[key]), DEFAULT_OPTIONS[key]) || !lines(options[key]).length ? undefined : lines(options[key])]))
            : {},
        custom: custom.map((q) => ({ id: q.id, label: q.label, hint: q.hint, type: q.type, options: lines(q.options), required: q.required })),
      };
      const r = await saveFormConfigAction(kind, payload);
      toast(r);
      if (r.ok) router.refresh();
    });

  const restoreDefaults = () => {
    const empty = toDraft(kind, { fields: {}, options: {}, custom: [] });
    setFields(empty.fields);
    setOptions(empty.options);
  };

  return (
    <div className="space-y-8">
      <section aria-labelledby={`${kind}-builtin`}>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 id={`${kind}-builtin`} className="font-semibold">Built-in questions</h3>
            <p className="text-sm text-muted">Leave a box empty to keep the default (shown in grey). Required questions can be reworded but not hidden.</p>
          </div>
          <Button type="button" size="sm" variant="ghost" onClick={restoreDefaults}>Restore default wording</Button>
        </div>
        <div className="space-y-3">
          {BUILT_IN_FIELDS[kind].map((b) => {
            const f = fields[b.key]!;
            const id = `${kind}-${b.key}`;
            return (
              <div key={b.key} className={`rounded-xl border border-line p-4 ${f.hidden ? "opacity-60" : ""}`}>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="font-medium">{f.label || b.label}</span>
                  {b.required ? <Badge tone="brand">Required</Badge> : <Badge>Optional</Badge>}
                  {f.hidden && <Badge tone="warn">Hidden</Badge>}
                  {!b.required && (
                    <label className="ml-auto flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={f.hidden} onChange={(e) => setField(b.key, { hidden: e.target.checked })} className="h-4 w-4 accent-[#FF9900]" />
                      Hide this question
                    </label>
                  )}
                </div>
                <div className={`grid gap-3 ${b.text ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
                  <label className="block text-sm" htmlFor={`${id}-label`}>
                    <span className="text-xs text-muted">Question</span>
                    <input id={`${id}-label`} className="field mt-1" maxLength={200} value={f.label} placeholder={b.label} onChange={(e) => setField(b.key, { label: e.target.value })} />
                  </label>
                  <label className="block text-sm" htmlFor={`${id}-hint`}>
                    <span className="text-xs text-muted">Help text</span>
                    <input id={`${id}-hint`} className="field mt-1" maxLength={300} value={f.hint} placeholder={b.hint ?? "None"} onChange={(e) => setField(b.key, { hint: e.target.value })} />
                  </label>
                  {b.text && (
                    <label className="block text-sm" htmlFor={`${id}-ph`}>
                      <span className="text-xs text-muted">Placeholder</span>
                      <input id={`${id}-ph`} className="field mt-1" maxLength={120} value={f.placeholder} placeholder={b.placeholder ?? "None"} onChange={(e) => setField(b.key, { placeholder: e.target.value })} />
                    </label>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {kind === "registration" && (
        <section aria-labelledby={`${kind}-choices`}>
          <h3 id={`${kind}-choices`} className="font-semibold">Choices</h3>
          <p className="mb-3 text-sm text-muted">One choice per line. &ldquo;Restore default wording&rdquo; also restores these lists. Answers already given stay as they were.</p>
          <div className="grid gap-4 md:grid-cols-2">
            {OPTION_LISTS.map(({ key, label }) => (
              <label key={key} className="block text-sm" htmlFor={`${kind}-opt-${key}`}>
                <span className="font-medium">{label}</span>
                <textarea
                  id={`${kind}-opt-${key}`}
                  rows={9}
                  className="field mt-1 font-mono text-xs"
                  value={options[key]}
                  onChange={(e) => setOptions((o) => ({ ...o, [key]: e.target.value }))}
                />
              </label>
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby={`${kind}-extra`}>
        <h3 id={`${kind}-extra`} className="font-semibold">Extra questions</h3>
        <p className="mb-3 text-sm text-muted">
          {kind === "registration" ? "Shown on the second step, before the consent box." : "Shown after “Why do you want to volunteer?”."} Answers appear on each
          submission and in the CSV export. Removing a question keeps the answers already given.
        </p>
        <div className="space-y-3">
          {custom.length === 0 && <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">No extra questions yet.</p>}
          {custom.map((q, i) => {
            const id = `${kind}-${q.id}`;
            const hasOptions = q.type === "choice" || q.type === "multi";
            return (
              <fieldset key={q.id} className="rounded-xl border border-line p-4">
                <legend className="sr-only">Extra question {i + 1}</legend>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">Question {i + 1}</span>
                  <span className="ml-auto flex gap-1">
                    <Button type="button" size="sm" variant="ghost" aria-label={`Move question ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
                    <Button type="button" size="sm" variant="ghost" aria-label={`Move question ${i + 1} down`} disabled={i === custom.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></Button>
                    <Button type="button" size="sm" variant="ghost" aria-label={`Remove question ${i + 1}`} onClick={() => setCustom((qs) => qs.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4 text-red-500" /></Button>
                  </span>
                </div>
                <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
                  <label className="block text-sm" htmlFor={`${id}-label`}>
                    <span className="text-xs text-muted">Question</span>
                    <input id={`${id}-label`} className="field mt-1" maxLength={200} value={q.label} onChange={(e) => setQuestion(i, { label: e.target.value })} />
                  </label>
                  <label className="block text-sm" htmlFor={`${id}-type`}>
                    <span className="text-xs text-muted">Answer type</span>
                    <select id={`${id}-type`} className="field mt-1" value={q.type} onChange={(e) => setQuestion(i, { type: e.target.value as QuestionType })}>
                      {QUESTION_TYPES.map((t) => <option key={t} value={t}>{QUESTION_TYPE_LABELS[t]}</option>)}
                    </select>
                  </label>
                  <label className="block text-sm md:col-span-2" htmlFor={`${id}-hint`}>
                    <span className="text-xs text-muted">Help text (optional)</span>
                    <input id={`${id}-hint`} className="field mt-1" maxLength={300} value={q.hint} onChange={(e) => setQuestion(i, { hint: e.target.value })} />
                  </label>
                  {hasOptions && (
                    <label className="block text-sm md:col-span-2" htmlFor={`${id}-options`}>
                      <span className="text-xs text-muted">Choices (one per line)</span>
                      <textarea id={`${id}-options`} rows={4} className="field mt-1" value={q.options} onChange={(e) => setQuestion(i, { options: e.target.value })} />
                    </label>
                  )}
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={q.required} onChange={(e) => setQuestion(i, { required: e.target.checked })} className="h-4 w-4 accent-[#FF9900]" />
                    Required
                  </label>
                </div>
              </fieldset>
            );
          })}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={custom.length >= MAX_QUESTIONS}
            onClick={() => setCustom((qs) => [...qs, { id: newId(), label: "", hint: "", type: "short", options: "", required: false }])}
          >
            <Plus className="h-4 w-4" /> Add a question
          </Button>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
        <Button type="button" onClick={save} disabled={pending}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" />} Save form
        </Button>
        {previewUrl && (
          <a href={previewUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-accent underline underline-offset-2">
            Open the live form
          </a>
        )}
        <span className="text-xs text-muted">Changes show on the live form within about a minute.</span>
      </div>
    </div>
  );
}
