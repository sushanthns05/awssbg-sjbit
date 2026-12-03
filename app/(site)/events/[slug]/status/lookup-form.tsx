"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Search } from "lucide-react";
import { z } from "zod";
import { statusLookupSchema } from "@/lib/validation";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";

type In = z.input<typeof statusLookupSchema>;

export function LookupForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<In>({ resolver: zodResolver(statusLookupSchema) });
  const e = formState.errors;
  return (
    <form
      noValidate
      className="glass space-y-5 p-6 sm:p-8"
      onSubmit={handleSubmit(async (values) => {
        setError(null);
        const res = await fetch("/api/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values) });
        const body = await res.json().catch(() => ({}));
        if (res.ok) router.push(body.statusUrl);
        else setError(body.error ?? "Could not look that up.");
      })}
    >
      <Field label="Email you applied with" htmlFor="s-email" error={e.email?.message} required>
        <input id="s-email" type="email" autoComplete="email" className="field" aria-invalid={!!e.email} {...register("email")} />
      </Field>
      <Field label="Application code" htmlFor="s-code" error={e.code?.message} hint="From your confirmation screen or email, e.g. SBG-AB12CD" required>
        <input id="s-code" className="field font-mono uppercase" autoComplete="off" aria-invalid={!!e.code} {...register("code")} />
      </Field>
      {error && <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">{error}</p>}
      <Button type="submit" disabled={formState.isSubmitting}>
        {formState.isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} Check status
      </Button>
    </form>
  );
}
