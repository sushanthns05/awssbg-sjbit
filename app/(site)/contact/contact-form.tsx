"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { contactSchema, type ContactInput } from "@/lib/validation";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";

export function ContactForm() {
  const [sent, setSent] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const { register, handleSubmit, formState, reset } = useForm<ContactInput>({ resolver: zodResolver(contactSchema) });
  const e = formState.errors;

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    const res = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values) });
    if (res.ok) {
      setSent(true);
      reset();
    } else {
      setServerError((await res.json().catch(() => null))?.error ?? "Could not send your message.");
    }
  });

  if (sent) {
    return (
      <div className="glass flex flex-col items-center p-10 text-center" role="status">
        <CheckCircle2 className="h-10 w-10 text-emerald-500" />
        <h2 className="mt-4 text-2xl font-semibold">Message sent</h2>
        <p className="mt-2 text-muted">Thanks for reaching out. Someone from the team will get back to you.</p>
        <Button variant="secondary" className="mt-6" onClick={() => setSent(false)}>Send another</Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="glass space-y-5 p-6 sm:p-8">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Name" htmlFor="c-name" error={e.name?.message} required>
          <input id="c-name" className="field" autoComplete="name" aria-invalid={!!e.name} aria-describedby={e.name ? "c-name-error" : undefined} {...register("name")} />
        </Field>
        <Field label="Email" htmlFor="c-email" error={e.email?.message} required>
          <input id="c-email" type="email" className="field" autoComplete="email" aria-invalid={!!e.email} aria-describedby={e.email ? "c-email-error" : undefined} {...register("email")} />
        </Field>
      </div>
      <Field label="Message" htmlFor="c-message" error={e.message?.message} required>
        <textarea id="c-message" rows={6} className="field resize-y" aria-invalid={!!e.message} aria-describedby={e.message ? "c-message-error" : undefined} {...register("message")} />
      </Field>
      <div className="hidden" aria-hidden>
        <label htmlFor="c-website">Website</label>
        <input id="c-website" tabIndex={-1} autoComplete="off" {...register("website")} />
      </div>
      {serverError && <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">{serverError}</p>}
      <Button type="submit" disabled={formState.isSubmitting} className="w-full sm:w-auto">
        {formState.isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Send message
      </Button>
    </form>
  );
}
