"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, Check, Loader2, Lock, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  BUILT_IN_FIELDS,
  DEFAULT_OPTIONS,
  MAX_QUESTIONS,
  OPTION_LISTS,
  QUESTION_TYPES,
  QUESTION_TYPE_LABELS,
  type BuiltInField,
  type CustomQuestion,
  type FormConfig,
  type FormKind,
  type OptionList,
  type QuestionType,
} from "@/lib/forms/config";
import { saveFormConfigAction } from "../../actions";

type FieldDraft = { label: string; hint: string; placeholder: string; deleted: boolean };
type QuestionDraft = { id: string; label: string; hint: string; type: QuestionType; options: string; required: boolean };
type SaveState = { kind: "saved" } | { kind: "pending" } | { kind: "saving" } | { kind: "error"; message: string };

const AUTOSAVE_MS = 800;
const newId = () => `q_${Math.random().toString(36).slice(2, 10).padEnd(6, "0")}`;
const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);
const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
const hasChoices = (t: QuestionType) => t === "choice" || t === "multi";

/** The editor shows each question's current text (not grey defaults), so what you see is what's on the form. */
function toDraft(kind: FormKind, cfg: FormConfig) {
  const fields: Record<string, FieldDraft> = {};
  for (const b of BUILT_IN_FIELDS[kind]) {
    const o = cfg.fields[b.key] ?? {};
    fields[b.key] = { label: o.label ?? b.label, hint: o.hint ?? b.hint ?? "", placeholder: o.placeholder ?? b.placeholder ?? "", deleted: !!o.hidden };
  }
  const options: Record<OptionList, string> = {
    heardFrom: (cfg.options.heardFrom ?? DEFAULT_OPTIONS.heardFrom).join("\n"),
    interests: (cfg.options.interests ?? DEFAULT_OPTIONS.interests).join("\n"),
  };
  const custom: QuestionDraft[] = cfg.custom.map((q) => ({ id: q.id, label: q.label, hint: q.hint ?? "", type: q.type, options: q.options.join("\n"), required: q.required }));
  return { fields, options, custom };
}

/** Why a new or edited question of your own can't be saved yet (it stays as last saved until fixed). */
function incomplete(q: QuestionDraft) {
  if (q.label.trim().length < 2) return "type the question.";
  if (hasChoices(q.type) && lines(q.options).length === 0) return "add at least one choice.";
  if (hasChoices(q.type) && new Set(lines(q.options)).size !== lines(q.options).length) return "the same choice is listed twice.";
  return null;
}

/** Edits one public form. Every change is saved automatically. */
export function FormEditor({ kind, config, previewUrl }: { kind: FormKind; config: FormConfig; previewUrl: string | null }) {
  const [draft, setDraft] = useState(() => toDraft(kind, config));
  const [state, setState] = useState<SaveState>({ kind: "saved" });
  const saved = useRef(new Map(config.custom.map((q) => [q.id, q])));
  const firstRender = useRef(true);
  const seq = useRef(0);

  const setField = (key: string, patch: Partial<FieldDraft>) => setDraft((d) => ({ ...d, fields: { ...d.fields, [key]: { ...d.fields[key]!, ...patch } } }));
  const setQuestion = (i: number, patch: Partial<QuestionDraft>) => setDraft((d) => ({ ...d, custom: d.custom.map((q, j) => (j === i ? { ...q, ...patch } : q)) }));
  const setCustom = (fn: (qs: QuestionDraft[]) => QuestionDraft[]) => setDraft((d) => ({ ...d, custom: fn(d.custom) }));
  const move = (i: number, by: -1 | 1) =>
    setCustom((qs) => {
      const next = [...qs];
      const [q] = next.splice(i, 1);
      next.splice(i + by, 0, q!);
      return next;
    });

  // Autosave: shortly after the last change, send the whole form. Only the newest save's result is shown.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    setState({ kind: "pending" });
    const timer = setTimeout(async () => {
      const mine = ++seq.current;
      setState({ kind: "saving" });
      const custom: CustomQuestion[] = [];
      for (const q of draft.custom) {
        // An unfinished question stays as last saved (or isn't added yet), so the live form never breaks.
        const last = saved.current.get(q.id);
        if (!incomplete(q)) custom.push({ id: q.id, label: q.label, hint: q.hint || undefined, type: q.type, options: hasChoices(q.type) ? lines(q.options) : [], required: q.required });
        else if (last) custom.push(last);
      }
      const payload = {
        fields: Object.fromEntries(
          BUILT_IN_FIELDS[kind].map((b) => {
            const f = draft.fields[b.key]!;
            return [
              b.key,
              {
                label: f.label.trim() && f.label.trim() !== b.label ? f.label : undefined,
                hint: f.hint.trim() !== (b.hint ?? "") ? f.hint : undefined,
                placeholder: b.text && f.placeholder.trim() !== (b.placeholder ?? "") ? f.placeholder : undefined,
                hidden: b.removable && f.deleted ? true : undefined,
              },
            ];
          }),
        ),
        // A list left as the defaults (or emptied) is saved as "use the defaults".
        options:
          kind === "registration"
            ? Object.fromEntries(
                OPTION_LISTS.map(({ key }) => {
                  const list = lines(draft.options[key]);
                  return [key, list.length === 0 || sameList(list, DEFAULT_OPTIONS[key]) ? undefined : list];
                }),
              )
            : {},
        custom,
      };
      const r = await saveFormConfigAction(kind, payload);
      if (mine !== seq.current) return;
      if (r.ok) {
        saved.current = new Map(custom.map((q) => [q.id, q]));
        setState({ kind: "saved" });
      } else setState({ kind: "error", message: r.error });
    }, AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [draft, kind]);

  // Warn before leaving while a change hasn't reached the database yet.
  useEffect(() => {
    if (state.kind !== "pending" && state.kind !== "saving") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [state.kind]);

  const restoreWording = () => {
    if (!window.confirm("Put back the original wording and choices of every built-in question? Deleted questions stay deleted.")) return;
    const original = toDraft(kind, { fields: {}, options: {}, custom: [] });
    setDraft((d) => ({
      ...d,
      fields: Object.fromEntries(Object.entries(original.fields).map(([k, f]) => [k, { ...f, deleted: d.fields[k]!.deleted }])),
      options: original.options,
    }));
  };

  const onForm = BUILT_IN_FIELDS[kind].filter((b) => !draft.fields[b.key]!.deleted);
  const deleted = BUILT_IN_FIELDS[kind].filter((b) => draft.fields[b.key]!.deleted);

  return (
    <div className="space-y-8">
      <SaveStatus state={state} />

      <section aria-labelledby={`${kind}-builtin`}>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 id={`${kind}-builtin`} className="font-semibold">Questions on the form</h3>
            <p className="text-sm text-muted">Edit the text in any box. Questions with a lock can be reworded but not deleted.</p>
          </div>
          <Button type="button" size="sm" variant="ghost" onClick={restoreWording}>
            <RotateCcw className="h-4 w-4" /> Restore original wording
          </Button>
        </div>
        <div className="space-y-3">
          {onForm.map((b) => (
            <BuiltInCard key={b.key} kind={kind} b={b} f={draft.fields[b.key]!} onChange={(patch) => setField(b.key, patch)} />
          ))}
        </div>
        {deleted.length > 0 && (
          <div className="mt-4 rounded-xl border border-dashed border-line p-4">
            <p className="text-sm font-medium">Deleted from the form</p>
            <p className="text-xs text-muted">Not shown to applicants. Answers already given are kept.</p>
            <ul className="mt-3 space-y-2">
              {deleted.map((b) => (
                <li key={b.key} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="text-muted line-through">{draft.fields[b.key]!.label || b.label}</span>
                  <Button type="button" size="sm" variant="secondary" onClick={() => setField(b.key, { deleted: false })}>
                    <RotateCcw className="h-4 w-4" /> Restore
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {kind === "registration" && OPTION_LISTS.some(({ key }) => !draft.fields[key]?.deleted) && (
        <section aria-labelledby={`${kind}-choices`}>
          <h3 id={`${kind}-choices`} className="font-semibold">Choices</h3>
          <p className="mb-3 text-sm text-muted">One choice per line. Answers already given stay as they were.</p>
          <div className="grid gap-4 md:grid-cols-2">
            {OPTION_LISTS.filter(({ key }) => !draft.fields[key]?.deleted).map(({ key, label }) => (
              <label key={key} className="block text-sm" htmlFor={`${kind}-opt-${key}`}>
                <span className="font-medium">{label}</span>
                <textarea
                  id={`${kind}-opt-${key}`}
                  rows={9}
                  className="field mt-1 font-mono text-xs"
                  value={draft.options[key]}
                  onChange={(e) => setDraft((d) => ({ ...d, options: { ...d.options, [key]: e.target.value } }))}
                />
              </label>
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby={`${kind}-extra`}>
        <h3 id={`${kind}-extra`} className="font-semibold">Your own questions</h3>
        <p className="mb-3 text-sm text-muted">
          {kind === "registration" ? "Shown on the second step, before the consent box." : "Shown after the other questions."} Answers appear on each submission and in
          the CSV export. Deleting a question keeps the answers already given.
        </p>
        <div className="space-y-3">
          {draft.custom.length === 0 && <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">No questions of your own yet.</p>}
          {draft.custom.map((q, i) => {
            const id = `${kind}-${q.id}`;
            const problem = incomplete(q);
            return (
              <fieldset key={q.id} className={`rounded-xl border p-4 ${problem ? "border-amber-500/60" : "border-line"}`}>
                <legend className="sr-only">Your question {i + 1}</legend>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">{q.label.trim() || `Question ${i + 1}`}</span>
                  {q.required && <Badge tone="brand">Required</Badge>}
                  <span className="ml-auto flex gap-1">
                    <Button type="button" size="sm" variant="ghost" aria-label={`Move question ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
                    <Button type="button" size="sm" variant="ghost" aria-label={`Move question ${i + 1} down`} disabled={i === draft.custom.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-red-500"
                      onClick={() => {
                        if (window.confirm(`Delete “${q.label.trim() || `question ${i + 1}`}”? Answers already given are kept.`)) setCustom((qs) => qs.filter((_, j) => j !== i));
                      }}
                    >
                      <Trash2 className="h-4 w-4" /> Delete
                    </Button>
                  </span>
                </div>
                <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
                  <label className="block text-sm" htmlFor={`${id}-label`}>
                    <span className="text-xs text-muted">Question</span>
                    <input id={`${id}-label`} className="field mt-1" maxLength={200} value={q.label} placeholder="e.g. T-shirt size" onChange={(e) => setQuestion(i, { label: e.target.value })} />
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
                  {hasChoices(q.type) && (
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
                {problem && (
                  <p className="mt-3 flex items-center gap-2 text-xs font-medium text-amber-600 dark:text-amber-300">
                    <AlertTriangle className="h-4 w-4" /> Not saved yet: {problem}
                  </p>
                )}
              </fieldset>
            );
          })}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={draft.custom.length >= MAX_QUESTIONS}
            onClick={() => setCustom((qs) => [...qs, { id: newId(), label: "", hint: "", type: "short", options: "", required: false }])}
          >
            <Plus className="h-4 w-4" /> Add a question
          </Button>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
        <SaveStatus state={state} />
        {previewUrl && (
          <a href={previewUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-accent underline underline-offset-2">
            Open the live form
          </a>
        )}
        <span className="text-xs text-muted">Changes save automatically and show on the live form within about a minute.</span>
      </div>
    </div>
  );
}

function BuiltInCard({ kind, b, f, onChange }: { kind: FormKind; b: BuiltInField; f: FieldDraft; onChange: (patch: Partial<FieldDraft>) => void }) {
  const id = `${kind}-${b.key}`;
  return (
    <div className="rounded-xl border border-line p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="font-medium">{f.label.trim() || b.label}</span>
        {b.required ? <Badge tone="brand">Required</Badge> : <Badge>Optional</Badge>}
        <span className="ml-auto">
          {b.removable ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-red-500"
              onClick={() => {
                if (window.confirm(`Delete “${f.label.trim() || b.label}” from the form? You can restore it later; answers already given are kept.`)) onChange({ deleted: true });
              }}
            >
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
          ) : (
            <span className="flex items-center gap-1.5 text-xs text-muted" title="This question can be reworded but not deleted">
              <Lock className="h-3.5 w-3.5" /> {b.locked}
            </span>
          )}
        </span>
      </div>
      <div className={`grid gap-3 ${b.text ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
        <label className="block text-sm" htmlFor={`${id}-label`}>
          <span className="text-xs text-muted">Question</span>
          <input id={`${id}-label`} className="field mt-1" maxLength={200} value={f.label} placeholder={b.label} onChange={(e) => onChange({ label: e.target.value })} />
        </label>
        <label className="block text-sm" htmlFor={`${id}-hint`}>
          <span className="text-xs text-muted">Help text (optional)</span>
          <input id={`${id}-hint`} className="field mt-1" maxLength={300} value={f.hint} onChange={(e) => onChange({ hint: e.target.value })} />
        </label>
        {b.text && (
          <label className="block text-sm" htmlFor={`${id}-ph`}>
            <span className="text-xs text-muted">Example inside the box (optional)</span>
            <input id={`${id}-ph`} className="field mt-1" maxLength={120} value={f.placeholder} onChange={(e) => onChange({ placeholder: e.target.value })} />
          </label>
        )}
      </div>
    </div>
  );
}

function SaveStatus({ state }: { state: SaveState }) {
  const base = "flex items-center gap-2 text-sm font-medium";
  if (state.kind === "saving" || state.kind === "pending")
    return (
      <p role="status" className={`${base} text-muted`}>
        <Loader2 className="h-4 w-4 animate-spin" /> Saving…
      </p>
    );
  if (state.kind === "error")
    return (
      <p role="alert" className={`${base} text-red-600 dark:text-red-400`}>
        <AlertTriangle className="h-4 w-4" /> Not saved: {state.message}
      </p>
    );
  return (
    <p role="status" className={`${base} text-emerald-600 dark:text-emerald-400`}>
      <Check className="h-4 w-4" /> All changes saved
    </p>
  );
}
