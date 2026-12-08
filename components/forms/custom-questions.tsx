"use client";

import type { FieldErrors, FieldValues, UseFormRegister } from "react-hook-form";
import { Field } from "@/components/ui/field";
import { LONG_MAX, SHORT_MAX, type CustomQuestion } from "@/lib/forms/config";

type AnyRegister = UseFormRegister<FieldValues>;

/**
 * The extra questions added in Admin → Forms, registered as `answers.<id>`. Used by the public forms and
 * by the admin's "Edit details" panels (there `defaults` holds the saved answers and nothing is required).
 */
export function CustomQuestions({
  questions,
  register,
  errors,
  idPrefix,
  forAdmin = false,
  defaults,
}: {
  questions: CustomQuestion[];
  register: AnyRegister;
  errors?: FieldErrors;
  idPrefix: string;
  forAdmin?: boolean;
  defaults?: Record<string, string | string[]>;
}) {
  if (questions.length === 0) return null;
  return (
    <>
      {questions.map((q) => {
        const id = `${idPrefix}-${q.id}`;
        const name = `answers.${q.id}`;
        const error = (errors?.[q.id] as { message?: string } | undefined)?.message;
        const required = q.required && !forAdmin;
        const describedBy = error ? `${id}-error` : q.hint ? `${id}-hint` : undefined;
        const saved = defaults?.[q.id];

        if (q.type === "multi") {
          return (
            <fieldset key={q.id} className="space-y-2" aria-describedby={describedBy}>
              <legend className="text-sm font-medium">
                {q.label}
                {required && <span className="ml-0.5 text-accent" aria-hidden>*</span>}
              </legend>
              <div className="flex flex-wrap gap-2">
                {q.options.map((o) => (
                  <label key={o} className="cursor-pointer">
                    <input type="checkbox" value={o} defaultChecked={Array.isArray(saved) && saved.includes(o)} className="peer sr-only" {...register(name)} />
                    <span className="inline-block rounded-full border border-line px-4 py-2 text-sm transition peer-checked:border-brand peer-checked:bg-brand peer-checked:font-medium peer-checked:text-ink peer-focus-visible:ring-2 peer-focus-visible:ring-brand hover:border-brand/50">
                      {o}
                    </span>
                  </label>
                ))}
              </div>
              {q.hint && !error && <p id={`${id}-hint`} className="text-xs text-muted">{q.hint}</p>}
              {error && <p id={`${id}-error`} role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}
            </fieldset>
          );
        }

        return (
          <Field key={q.id} label={q.label} htmlFor={id} error={error} hint={q.hint} required={required}>
            {q.type === "choice" ? (
              <select id={id} className="field" defaultValue={typeof saved === "string" ? saved : ""} aria-invalid={!!error} aria-describedby={describedBy} {...register(name)}>
                <option value="">{required ? "Choose one" : "No answer"}</option>
                {q.options.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            ) : q.type === "long" ? (
              <textarea id={id} rows={3} maxLength={LONG_MAX} defaultValue={typeof saved === "string" ? saved : undefined} className="field resize-y" aria-invalid={!!error} aria-describedby={describedBy} {...register(name)} />
            ) : (
              <input id={id} className="field" maxLength={SHORT_MAX} defaultValue={typeof saved === "string" ? saved : undefined} aria-invalid={!!error} aria-describedby={describedBy} {...register(name)} />
            )}
          </Field>
        );
      })}
    </>
  );
}

/** Stand-in for react-hook-form's `register` in plain (uncontrolled) forms that read FormData on submit. */
export const plainRegister = ((name: string) => ({ name })) as unknown as AnyRegister;

/** Reads `answers.<id>` values from a plain form's FormData (checkbox groups as lists). */
export function answersFromFormData(fd: FormData, questions: CustomQuestion[]) {
  return Object.fromEntries(questions.map((q) => [q.id, q.type === "multi" ? fd.getAll(`answers.${q.id}`).map(String) : String(fd.get(`answers.${q.id}`) ?? "")]));
}
