"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, ArrowLeft, ArrowRight, ArrowUpRight, CheckCircle2, Copy, Loader2, Users } from "lucide-react";
import { EXPERIENCE, EXPERIENCE_LABELS, YEARS, YEAR_LABELS, registrationFormSchema, type RegistrationData, type RegistrationInput } from "@/lib/validation";
import { fieldText, optionsFor, type AnswerValue } from "@/lib/forms/config";
import { CustomQuestions } from "@/components/forms/custom-questions";
import { useFormConfig } from "@/components/site/live-data";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { FormSteps } from "@/components/events/form-steps";
import { apiUrl, cn } from "@/lib/utils";
import { postJson } from "@/lib/fetch-json";

type Result = { status: string; applicationCode: string; statusUrl: string | null };
type FormIn = RegistrationInput & { answers?: Record<string, unknown> };
type FormOut = RegistrationData & { answers: Record<string, AnswerValue> };

/** Fields filled in on step 1; everything else is on step 2. */
const STEP1: (keyof RegistrationInput)[] = [
  "fullName", "email", "phone", "heardFrom", "isSjbit", "usn", "collegeName", "department", "yearOfStudy", "awsExperience", "interests",
];

const scrollToForm = () => document.getElementById("registration-form")?.scrollIntoView({ behavior: "smooth", block: "start" });

export function RegistrationForm({ slug, meetupUrl, waitlist }: { slug: string; meetupUrl: string; waitlist: boolean }) {
  const [result, setResult] = useState<Result | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState(false);
  const [copied, setCopied] = useState(false);
  const [slow, setSlow] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [sentTo, setSentTo] = useState({ email: "", meetup: "" });
  const cfg = useFormConfig("registration");
  const t = (key: string) => fieldText("registration", cfg, key);
  // Rebuilt only when the form's content changes (Admin → Forms), so the check always matches what's shown.
  const resolver = useMemo(() => zodResolver(registrationFormSchema(cfg)) as unknown as Resolver<FormIn, unknown, FormOut>, [cfg]);
  const { register, handleSubmit, watch, formState, setError, setFocus, setValue, trigger, getValues } = useForm<FormIn, unknown, FormOut>({
    resolver,
    defaultValues: { isSjbit: true, interests: [], consent: false as unknown as true },
    mode: "onTouched",
  });
  const e = formState.errors;
  const isSjbit = watch("isSjbit");

  /** The college-name rule depends on the toggle, so the schema only checks it once every other field is valid. */
  const collegeNameMissing = () => {
    if (!getValues("isSjbit") && (getValues("collegeName") ?? "").trim().length < 2) {
      setError("collegeName", { message: "Enter your college name" });
      return true;
    }
    return false;
  };

  const backToStep1 = (field?: keyof RegistrationInput) => {
    setStep(1);
    setTimeout(() => {
      scrollToForm();
      if (field) setFocus(field);
    }, 50);
  };

  const goToStep2 = async () => {
    const ok = await trigger(STEP1, { shouldFocus: true });
    const missingCollege = collegeNameMissing();
    if (!ok || missingCollege) {
      if (ok && missingCollege) setFocus("collegeName");
      return;
    }
    setServerError(null);
    setStep(2);
    setTimeout(scrollToForm, 50);
  };

  const onSubmit = handleSubmit(
    async (values) => {
      setServerError(null);
      setDuplicate(false);
      const res = await postJson(apiUrl(`/api/events/${slug}/register`), values, setSlow);
      const body = res.body as { fields?: Record<string, string[]>; error?: string };
      if (res.ok) {
        setSentTo({ email: values.email, meetup: values.meetupIdentifier });
        setResult(res.body as unknown as Result);
        setTimeout(scrollToForm, 50);
        return;
      }
      if (res.status === 409) {
        // Already applied with this email or USN: point them to their status instead of a dead end.
        setDuplicate(true);
        setServerError(body.error ?? "You've already applied for this event.");
        return;
      }
      const fields = Object.keys(body.fields ?? {}) as (keyof RegistrationInput)[];
      for (const k of fields) setError(k, { message: body.fields![k]![0] });
      const firstAnswer = fields.find((k) => String(k).startsWith("answers."));
      if (firstAnswer) setFocus(firstAnswer);
      setServerError(body.error ?? "Something went wrong. Please try again.");
      const onStep1 = fields.find((k) => STEP1.includes(k));
      if (onStep1) backToStep1(onStep1);
    },
    (errs) => {
      collegeNameMissing();
      const keys = Object.keys(errs) as (keyof RegistrationInput)[];
      const onStep1 = keys.find((k) => STEP1.includes(k));
      if (onStep1) backToStep1(onStep1);
      else if (keys[0]) setFocus(keys[0]);
    },
  );

  if (result) {
    const waitlisted = result.status === "WAITLISTED";
    return (
      <div id="registration-form" className="scroll-mt-28 space-y-6" role="status">
        <FormSteps current={3} />
        <div className="glass p-6 text-center sm:p-10">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
          <h2 className="mt-4 text-3xl font-semibold">{waitlisted ? "You're on the waitlist" : "Application received"}</h2>
          <p className="mx-auto mt-3 max-w-lg text-muted">
            {waitlisted
              ? "All seats are taken right now. If one opens up for you, your status page shows it, and your QR ticket comes by email once you're confirmed."
              : "Here is your tracking code. Use it with your email to check your status at any time."}
          </p>
          <div className="mx-auto mt-6 inline-flex items-center gap-3 rounded-2xl border border-line bg-bg/60 px-5 py-3">
            <span className="label-mono">Tracking code</span>
            <span className="font-mono text-xl font-semibold tracking-wider">{result.applicationCode}</span>
            <button
              type="button"
              aria-label="Copy tracking code"
              className="rounded-lg p-1.5 text-muted hover:bg-fg/5 hover:text-fg"
              onClick={() => {
                navigator.clipboard?.writeText(result.applicationCode);
                setCopied(true);
              }}
            >
              {copied ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>
          <p className="mt-2 text-xs text-muted">Save this code. We&apos;ve also emailed it to {sentTo.email}.</p>
          {result.statusUrl && (
            <div className="mt-6">
              <Button asChild>
                <Link href={result.statusUrl}>
                  Track my status <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          )}
        </div>

        <div className="glass p-6 sm:p-8">
          <h3 className="text-lg font-semibold">What happens next</h3>
          <ol className="mt-4 space-y-4 text-sm">
            <li className="flex gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-fg/10 text-xs font-bold">1</span>
              <span className="text-muted">The team reviews your application and approves your seat.</span>
            </li>
            <li className="flex gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-fg/10 text-xs font-bold">2</span>
              <span className="text-muted">
                We match your Meetup RSVP using <strong className="text-fg">{sentTo.meetup}</strong>. If you haven&apos;t pressed Attend on the{" "}
                <a href={meetupUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline underline-offset-2">
                  Meetup event page
                </a>{" "}
                yet, do it now
                .
              </span>
            </li>
            <li className="flex gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-fg/10 text-xs font-bold">3</span>
              <span className="text-muted">
                Once both are done you&apos;re <strong className="text-fg">Confirmed</strong>, and we email your QR entry ticket to{" "}
                <strong className="text-fg">{sentTo.email}</strong>.
              </span>
            </li>
          </ol>
          <p className="mt-5 flex items-start gap-2 rounded-xl border border-brand/40 bg-brand/10 p-3 text-sm font-medium">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            You are not confirmed yet. Only Confirmed attendees with a QR ticket may enter the venue.
          </p>
        </div>
      </div>
    );
  }

  const describedBy = (name: string, has: boolean) => (has ? `${name}-error` : undefined);

  return (
    <form id="registration-form" onSubmit={onSubmit} noValidate className="scroll-mt-28 space-y-8">
      <FormSteps current={step} />

      {waitlist && (
        <p className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm font-medium text-amber-900 dark:text-amber-200">
          All seats are currently taken. Submitting puts you on the waitlist; if a seat opens up for you, your status page shows it.
        </p>
      )}

      <div hidden={step !== 1} className="space-y-8">
      <fieldset className="glass space-y-5 p-6 sm:p-8">
        <legend className="sr-only">About you</legend>
        <h2 className="text-xl font-semibold">About you</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t("fullName").label} hint={t("fullName").hint} htmlFor="fullName" error={e.fullName?.message} required>
            <input id="fullName" className="field" autoComplete="name" placeholder={t("fullName").placeholder} aria-invalid={!!e.fullName} aria-describedby={describedBy("fullName", !!e.fullName)} {...register("fullName")} />
          </Field>
          <Field label={t("email").label} hint={t("email").hint} htmlFor="email" error={e.email?.message} required>
            <input id="email" type="email" className="field" autoComplete="email" placeholder={t("email").placeholder} aria-invalid={!!e.email} aria-describedby={describedBy("email", !!e.email)} {...register("email")} />
          </Field>
          <Field label={t("phone").label} htmlFor="phone" error={e.phone?.message} hint={t("phone").hint} required>
            <input id="phone" type="tel" inputMode="tel" className="field" autoComplete="tel" placeholder={t("phone").placeholder} aria-invalid={!!e.phone} aria-describedby={e.phone ? "phone-error" : "phone-hint"} {...register("phone")} />
          </Field>
          {!t("heardFrom").hidden && (
          <Field label={t("heardFrom").label} hint={t("heardFrom").hint} htmlFor="heardFrom" error={e.heardFrom?.message} required>
            <select id="heardFrom" className="field" defaultValue="" aria-invalid={!!e.heardFrom} aria-describedby={describedBy("heardFrom", !!e.heardFrom)} {...register("heardFrom")}>
              <option value="" disabled>Choose one</option>
              {optionsFor(cfg, "heardFrom").map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
          </Field>
          )}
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
            <Field label={t("collegeName").label} hint={t("collegeName").hint} htmlFor="collegeName" error={e.collegeName?.message} required>
              <input id="collegeName" className="field" autoComplete="organization" placeholder={t("collegeName").placeholder} aria-invalid={!!e.collegeName} aria-describedby={describedBy("collegeName", !!e.collegeName)} {...register("collegeName")} />
            </Field>
          )}
          <Field
            label={t("usn").label}
            htmlFor="usn"
            error={e.usn?.message}
            hint={t("usn").customHint ? t("usn").hint : isSjbit ? "e.g. 1JB23CS001" : "Your university seat number / roll number"}
            required
          >
            <input id="usn" className="field uppercase" autoComplete="off" placeholder={t("usn").placeholder} aria-invalid={!!e.usn} aria-describedby={e.usn ? "usn-error" : "usn-hint"} {...register("usn")} />
          </Field>
          {!t("department").hidden && (
          <Field label={t("department").label} hint={t("department").hint} htmlFor="department" error={e.department?.message} required>
            <input id="department" className="field" placeholder={t("department").placeholder} aria-invalid={!!e.department} aria-describedby={describedBy("department", !!e.department)} {...register("department")} />
          </Field>
          )}
          {!t("yearOfStudy").hidden && (
          <Field label={t("yearOfStudy").label} hint={t("yearOfStudy").hint} htmlFor="yearOfStudy" error={e.yearOfStudy?.message} required>
            <select id="yearOfStudy" className="field" defaultValue="" aria-invalid={!!e.yearOfStudy} aria-describedby={describedBy("yearOfStudy", !!e.yearOfStudy)} {...register("yearOfStudy")}>
              <option value="" disabled>Choose year</option>
              {YEARS.map((y) => <option key={y} value={y}>{YEAR_LABELS[y]}</option>)}
            </select>
          </Field>
          )}
          {!t("awsExperience").hidden && (
          <Field label={t("awsExperience").label} hint={t("awsExperience").hint} htmlFor="awsExperience" error={e.awsExperience?.message} required>
            <select id="awsExperience" className="field" defaultValue="" aria-invalid={!!e.awsExperience} aria-describedby={describedBy("awsExperience", !!e.awsExperience)} {...register("awsExperience")}>
              <option value="" disabled>Choose level</option>
              {EXPERIENCE.map((x) => <option key={x} value={x}>{EXPERIENCE_LABELS[x]}</option>)}
            </select>
          </Field>
          )}
        </div>
      </fieldset>

      {!t("interests").hidden && (
      <fieldset className="glass space-y-4 p-6 sm:p-8" aria-describedby={e.interests ? "interests-error" : t("interests").hint ? "interests-hint" : undefined}>
        <legend className="text-xl font-semibold">
          {t("interests").label} <span className="text-accent" aria-hidden>*</span>
        </legend>
        {t("interests").hint && <p id="interests-hint" className="text-sm text-muted">{t("interests").hint}</p>}
        <div className="flex flex-wrap gap-2">
          {optionsFor(cfg, "interests").map((i) => (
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
      )}

      <Button type="button" size="lg" onClick={goToStep2} className="w-full sm:w-auto">
        Next: Join Meetup <ArrowRight className="h-4 w-4" />
      </Button>
      </div>

      <div hidden={step !== 2} className="space-y-8">
      <section className="rounded-2xl border-2 border-brand/60 bg-brand/10 p-6 sm:p-8" aria-labelledby="join-meetup">
        <div className="flex items-start gap-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand text-ink">
            <Users className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <h2 id="join-meetup" className="text-xl font-semibold">Press &ldquo;Attend&rdquo; on Meetup</h2>
            <p className="mt-2 text-muted">
              Open this event on Meetup and press the <strong className="text-fg">Attend</strong> button (join the AWS SBG SJBIT group if Meetup
              asks). We match your Meetup RSVP to this application, and you can only be confirmed once it matches.
            </p>
            <Button asChild className="mt-5">
              <a href={meetupUrl} target="_blank" rel="noopener noreferrer">
                Open the event on Meetup <ArrowUpRight className="h-4 w-4" />
              </a>
            </Button>
            <p className="mt-3 text-xs text-muted">Opens in a new tab. Come back here when you&apos;re done.</p>
          </div>
        </div>
      </section>

      <fieldset className="glass space-y-5 p-6 sm:p-8">
        <legend className="sr-only">Your Meetup details</legend>
        <h2 className="text-xl font-semibold">Your Meetup details</h2>
        <Field label={t("meetupIdentifier").label} htmlFor="meetupIdentifier" error={e.meetupIdentifier?.message} hint={t("meetupIdentifier").hint} required>
          <input id="meetupIdentifier" className="field" placeholder={t("meetupIdentifier").placeholder} aria-invalid={!!e.meetupIdentifier} aria-describedby={e.meetupIdentifier ? "meetupIdentifier-error" : "meetupIdentifier-hint"} {...register("meetupIdentifier")} />
        </Field>
        {!t("accessibilityNeeds").hidden && (
          <Field label={t("accessibilityNeeds").label} hint={t("accessibilityNeeds").hint} htmlFor="accessibilityNeeds" error={e.accessibilityNeeds?.message}>
            <textarea id="accessibilityNeeds" rows={3} className="field resize-y" placeholder={t("accessibilityNeeds").placeholder} {...register("accessibilityNeeds")} />
          </Field>
        )}
        <CustomQuestions questions={cfg.custom} register={register as never} errors={e.answers as never} idPrefix="r" />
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
          {duplicate && (
            <>
              {" "}
              <Link href={`/events/${slug}/status`} className="underline underline-offset-2">
                Check your status
              </Link>{" "}
              with your email and the tracking code we emailed you.
            </>
          )}
        </p>
      )}

      {slow && (
        <p role="status" className="text-sm text-muted">
          Waking up the server — this can take up to a minute after a quiet period. Please keep this page open.
        </p>
      )}
      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        <Button type="button" size="lg" variant="secondary" onClick={() => backToStep1()} disabled={formState.isSubmitting}>
          <ArrowLeft className="h-4 w-4" /> Back
        </Button>
        <Button type="submit" size="lg" disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {waitlist ? "Join the waitlist" : "Submit and get my tracking code"}
        </Button>
      </div>
      </div>
    </form>
  );
}
