"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, ArrowUpRight, CheckCircle2, Copy, Loader2 } from "lucide-react";
import {
  EXPERIENCE,
  EXPERIENCE_LABELS,
  HEARD_FROM,
  INTERESTS,
  YEARS,
  YEAR_LABELS,
  registrationSchema,
  type RegistrationData,
  type RegistrationInput,
} from "@/lib/validation";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { TwoStepRule } from "@/components/events/two-steps";
import { apiUrl, cn } from "@/lib/utils";
import { postJson } from "@/lib/fetch-json";

type Result = { status: string; applicationCode: string; statusUrl: string | null };

export function RegistrationForm({ slug, meetupUrl, waitlist }: { slug: string; meetupUrl: string; waitlist: boolean }) {
  const [result, setResult] = useState<Result | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [slow, setSlow] = useState(false);
  const { register, handleSubmit, watch, formState, setError, setFocus, setValue, trigger, getValues } = useForm<RegistrationInput, unknown, RegistrationData>({
    resolver: zodResolver(registrationSchema),
    defaultValues: { isSjbit: true, interests: [], consent: false as unknown as true },
    mode: "onTouched",
  });
  const e = formState.errors;
  const isSjbit = watch("isSjbit");

  const onSubmit = handleSubmit(
    async (values) => {
      setServerError(null);
      const res = await postJson(apiUrl(`/api/events/${slug}/register`), values, setSlow);
      const body = res.body as { fields?: Record<string, string[]>; error?: string };
      if (res.ok) {
        setResult(res.body as unknown as Result);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      if (body.fields) {
        for (const [k, msgs] of Object.entries(body.fields)) {
          setError(k as keyof RegistrationInput, { message: msgs[0] });
        }
      }
      setServerError(body.error ?? "Something went wrong. Please try again.");
    },
    (errs) => {
      // The college-name rule depends on the toggle, so the schema only checks it once every other field is valid.
      // Flag it straight away so people see every problem in one go.
      if (!getValues("isSjbit") && (getValues("collegeName") ?? "").trim().length < 2) {
        setError("collegeName", { message: "Enter your college name" });
      }
      const first = Object.keys(errs)[0] as keyof RegistrationInput | undefined;
      if (first) setFocus(first);
    },
  );

  if (result) {
    const waitlisted = result.status === "WAITLISTED";
    return (
      <div className="space-y-6" role="status">
        <TwoStepRule current={2} />
        <div className="glass p-6 text-center sm:p-10">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
          <h2 className="mt-4 text-3xl font-semibold">{waitlisted ? "You're on the waitlist" : "Step 1 done — application received"}</h2>
          <p className="mx-auto mt-3 max-w-lg text-muted">
            {waitlisted
              ? "All seats are taken right now. We'll email you if one opens up."
              : "The team will review it and email you when a seat is approved."}
          </p>
          <div className="mx-auto mt-6 inline-flex items-center gap-3 rounded-2xl border border-line bg-bg/60 px-5 py-3">
            <span className="label-mono">Your code</span>
            <span className="font-mono text-xl font-semibold tracking-wider">{result.applicationCode}</span>
            <button
              type="button"
              aria-label="Copy application code"
              className="rounded-lg p-1.5 text-muted hover:bg-fg/5 hover:text-fg"
              onClick={() => {
                navigator.clipboard?.writeText(result.applicationCode);
                setCopied(true);
              }}
            >
              {copied ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>
          <p className="mt-2 text-xs text-muted">Save this code. You need it (with your email) to check your status.</p>
        </div>

        <div className="rounded-2xl border-2 border-brand bg-brand/10 p-6">
          <p className="flex items-start gap-3 text-lg font-semibold">
            <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-accent" />
            You are NOT confirmed yet. Only Confirmed attendees may enter the venue.
          </p>
          <p className="mt-2 pl-9 text-muted">
            Step 2: RSVP to the event on our Meetup group using the same name or email you entered. Your status becomes Confirmed once your
            seat is approved <em>and</em> your Meetup RSVP is verified.
          </p>
          <div className="mt-5 flex flex-wrap gap-3 pl-9">
            <Button asChild>
              <a href={meetupUrl} target="_blank" rel="noopener noreferrer">
                RSVP on Meetup <ArrowUpRight className="h-4 w-4" />
              </a>
            </Button>
            {result.statusUrl && (
              <Button asChild variant="secondary">
                <Link href={result.statusUrl}>Track my status</Link>
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const describedBy = (name: string, has: boolean) => (has ? `${name}-error` : undefined);

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-8">
      <TwoStepRule current={1} />

      {waitlist && (
        <p className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm font-medium text-amber-900 dark:text-amber-200">
          All seats are currently taken. Submitting puts you on the waitlist, and we&apos;ll email you if a seat opens.
        </p>
      )}

      <fieldset className="glass space-y-5 p-6 sm:p-8">
        <legend className="sr-only">About you</legend>
        <h2 className="text-xl font-semibold">About you</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Full name" htmlFor="fullName" error={e.fullName?.message} required>
            <input id="fullName" className="field" autoComplete="name" aria-invalid={!!e.fullName} aria-describedby={describedBy("fullName", !!e.fullName)} {...register("fullName")} />
          </Field>
          <Field label="Email (college or personal)" htmlFor="email" error={e.email?.message} required>
            <input id="email" type="email" className="field" autoComplete="email" aria-invalid={!!e.email} aria-describedby={describedBy("email", !!e.email)} {...register("email")} />
          </Field>
          <Field label="Phone / WhatsApp" htmlFor="phone" error={e.phone?.message} hint="10-digit number, with +91 if you like" required>
            <input id="phone" type="tel" inputMode="tel" className="field" autoComplete="tel" aria-invalid={!!e.phone} aria-describedby={e.phone ? "phone-error" : "phone-hint"} {...register("phone")} />
          </Field>
          <Field label="How did you hear about us?" htmlFor="heardFrom" error={e.heardFrom?.message} required>
            <select id="heardFrom" className="field" defaultValue="" aria-invalid={!!e.heardFrom} aria-describedby={describedBy("heardFrom", !!e.heardFrom)} {...register("heardFrom")}>
              <option value="" disabled>Choose one</option>
              {HEARD_FROM.map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
          </Field>
        </div>
      </fieldset>

      <fieldset className="glass space-y-5 p-6 sm:p-8">
        <legend className="sr-only">College</legend>
        <h2 className="text-xl font-semibold">College</h2>
        <div role="radiogroup" aria-label="Are you an SJBIT student?" className="grid grid-cols-2 gap-3 sm:max-w-md">
          {[
            { v: true, label: "SJBIT student" },
            { v: false, label: "Another college" },
          ].map((o) => (
            <button
              key={String(o.v)}
              type="button"
              role="radio"
              aria-checked={isSjbit === o.v}
              onClick={() => {
                setValue("isSjbit", o.v, { shouldDirty: true });
                if (formState.isSubmitted) void trigger(["usn", "collegeName"]);
              }}
              className={cn(
                "flex items-center justify-center rounded-xl border px-4 py-3 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
                isSjbit === o.v ? "border-brand bg-brand/10 text-fg" : "border-line text-muted hover:border-brand/50 hover:text-fg",
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          {!isSjbit && (
            <Field label="College name" htmlFor="collegeName" error={e.collegeName?.message} required>
              <input id="collegeName" className="field" autoComplete="organization" placeholder="e.g. RV College of Engineering" aria-invalid={!!e.collegeName} aria-describedby={describedBy("collegeName", !!e.collegeName)} {...register("collegeName")} />
            </Field>
          )}
          <Field label="USN" htmlFor="usn" error={e.usn?.message} hint={isSjbit ? "e.g. 1JB23CS001" : "Your university seat number / roll number"} required>
            <input id="usn" className="field uppercase" autoComplete="off" aria-invalid={!!e.usn} aria-describedby={e.usn ? "usn-error" : "usn-hint"} {...register("usn")} />
          </Field>
          <Field label="Department / branch" htmlFor="department" error={e.department?.message} required>
            <input id="department" className="field" placeholder="e.g. Computer Science" aria-invalid={!!e.department} aria-describedby={describedBy("department", !!e.department)} {...register("department")} />
          </Field>
          <Field label="Year of study" htmlFor="yearOfStudy" error={e.yearOfStudy?.message} required>
            <select id="yearOfStudy" className="field" defaultValue="" aria-invalid={!!e.yearOfStudy} aria-describedby={describedBy("yearOfStudy", !!e.yearOfStudy)} {...register("yearOfStudy")}>
              <option value="" disabled>Choose year</option>
              {YEARS.map((y) => <option key={y} value={y}>{YEAR_LABELS[y]}</option>)}
            </select>
          </Field>
          <Field label="Prior AWS experience" htmlFor="awsExperience" error={e.awsExperience?.message} required>
            <select id="awsExperience" className="field" defaultValue="" aria-invalid={!!e.awsExperience} aria-describedby={describedBy("awsExperience", !!e.awsExperience)} {...register("awsExperience")}>
              <option value="" disabled>Choose level</option>
              {EXPERIENCE.map((x) => <option key={x} value={x}>{EXPERIENCE_LABELS[x]}</option>)}
            </select>
          </Field>
        </div>
      </fieldset>

      <fieldset className="glass space-y-4 p-6 sm:p-8" aria-describedby={e.interests ? "interests-error" : undefined}>
        <legend className="text-xl font-semibold">
          Areas of interest <span className="text-accent" aria-hidden>*</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {INTERESTS.map((i) => (
            <label key={i} className="cursor-pointer">
              <input type="checkbox" value={i} className="peer sr-only" {...register("interests")} />
              <span className="inline-block rounded-full border border-line px-4 py-2 text-sm transition peer-checked:border-brand peer-checked:bg-brand peer-checked:font-medium peer-checked:text-ink peer-focus-visible:ring-2 peer-focus-visible:ring-brand hover:border-brand/50">
                {i}
              </span>
            </label>
          ))}
        </div>
        {e.interests && <p id="interests-error" role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">{e.interests.message}</p>}
      </fieldset>

      <fieldset className="glass space-y-5 p-6 sm:p-8">
        <legend className="sr-only">Meetup and extras</legend>
        <h2 className="text-xl font-semibold">Meetup &amp; extras</h2>
        <Field
          label="Meetup profile name or email"
          htmlFor="meetupIdentifier"
          error={e.meetupIdentifier?.message}
          hint="Exactly as it appears on Meetup. We use it to match your RSVP — without a match you can't be confirmed."
          required
        >
          <input id="meetupIdentifier" className="field" aria-invalid={!!e.meetupIdentifier} aria-describedby={e.meetupIdentifier ? "meetupIdentifier-error" : "meetupIdentifier-hint"} {...register("meetupIdentifier")} />
        </Field>
        <Field label="Dietary or accessibility needs (optional)" htmlFor="accessibilityNeeds" error={e.accessibilityNeeds?.message}>
          <textarea id="accessibilityNeeds" rows={3} className="field resize-y" {...register("accessibilityNeeds")} />
        </Field>
        <div className="hidden" aria-hidden>
          <label htmlFor="website">Website</label>
          <input id="website" tabIndex={-1} autoComplete="off" {...register("website")} />
        </div>
        <div>
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#FF9900]" aria-invalid={!!e.consent} aria-describedby={e.consent ? "consent-error" : undefined} {...register("consent")} />
            <span>
              I agree that AWS SBG SJBIT may store and use these details to manage this event, as described in the{" "}
              <Link href="/privacy" target="_blank" className="font-medium text-accent underline underline-offset-2">Privacy Policy</Link>. I understand I must also RSVP on Meetup to be confirmed.
            </span>
          </label>
          {e.consent && <p id="consent-error" role="alert" className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">{e.consent.message}</p>}
        </div>
      </fieldset>

      {serverError && (
        <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm font-medium text-red-700 dark:text-red-300">
          {serverError}
        </p>
      )}

      {slow && (
        <p role="status" className="text-sm text-muted">
          Waking up the server — this can take up to a minute after a quiet period. Please keep this page open.
        </p>
      )}
      <Button type="submit" size="lg" disabled={formState.isSubmitting} className="w-full sm:w-auto">
        {formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
        {waitlist ? "Join the waitlist" : "Submit application (Step 1 of 2)"}
      </Button>
    </form>
  );
}
