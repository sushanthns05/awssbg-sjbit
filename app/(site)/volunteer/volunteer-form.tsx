"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { AVAILABILITY, AVAILABILITY_LABELS, VOLUNTEER_TEAMS, VOLUNTEER_TEAM_LABELS, YEARS, YEAR_LABELS, volunteerFormSchema, type VolunteerFormData, type VolunteerFormInput } from "@/lib/validation";
import { fieldText, type AnswerValue } from "@/lib/forms/config";
import { CustomQuestions } from "@/components/forms/custom-questions";
import { volunteerTeamInfo, isTodo } from "@/content/volunteer";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { useFormConfig, useLive } from "@/components/site/live-data";
import { apiUrl, cn } from "@/lib/utils";
import { postJson } from "@/lib/fetch-json";
import { site } from "@/content/site";

const REASON_MAX = 600;
type FormIn = VolunteerFormInput & { answers?: Record<string, unknown> };
type FormOut = VolunteerFormData & { answers: Record<string, AnswerValue> };

export function VolunteerForm({ eventDay }: { eventDay: string | null }) {
  const { volunteerOpen } = useLive();
  const [done, setDone] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const cfg = useFormConfig("volunteer");
  const t = (key: string) => fieldText("volunteer", cfg, key);
  // Rebuilt only when the form's content changes (Admin → Forms), so the check always matches what's shown.
  const resolver = useMemo(() => zodResolver(volunteerFormSchema(cfg)) as unknown as Resolver<FormIn, unknown, FormOut>, [cfg]);
  const { register, handleSubmit, formState, watch, getValues, setError } = useForm<FormIn, unknown, FormOut>({
    resolver,
    defaultValues: { college: site.college, consent: false as unknown as true },
    mode: "onTouched",
  });
  const e = formState.errors;
  const team = watch("team");
  const reasonLength = (watch("reason") ?? "").length;
  const describe = (id: string, err: unknown, hint = false) => (err ? `${id}-error` : hint ? `${id}-hint` : undefined);

  // The server validates the raw form values itself, so send those rather than the parsed output.
  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    const res = await postJson(apiUrl("/api/volunteer"), getValues(), setSlow);
    if (res.ok) return setDone(values.email);
    setServerError((res.body.error as string | undefined) ?? "Could not send your application.");
    const fields = (res.body.fields ?? {}) as Record<string, string[]>;
    for (const [k, msgs] of Object.entries(fields)) setError(k as keyof FormIn, { message: msgs[0] });
  });

  if (done) {
    return (
      <div className="glass flex flex-col items-center p-10 text-center" role="status">
        <CheckCircle2 className="h-10 w-10 text-emerald-500" />
        <h2 className="mt-4 text-2xl font-semibold">Application received</h2>
        <p className="mt-2 max-w-md text-muted">
          Thanks for offering to help. We&apos;ve sent a confirmation to <strong className="text-fg">{done}</strong> and will get back to you by email.
        </p>
        <Button asChild variant="secondary" className="mt-6"><Link href="/">Back to home</Link></Button>
      </div>
    );
  }

  if (!volunteerOpen) {
    return (
      <div className="glass p-8 text-center" role="status">
        <h2 className="text-2xl font-semibold">Applications are closed right now</h2>
        <p className="mt-2 text-muted">Follow us for the next call for volunteers, or <Link href="/contact" className="text-accent underline underline-offset-4">get in touch</Link>.</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="glass space-y-8 p-6 sm:p-8">
      <fieldset className="space-y-5">
        <legend className="mb-4 text-lg font-semibold">About you</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t("name").label} hint={t("name").hint} htmlFor="v-name" error={e.name?.message} required>
            <input id="v-name" className="field" autoComplete="name" placeholder={t("name").placeholder} aria-invalid={!!e.name} aria-describedby={describe("v-name", e.name, !!t("name").hint)} {...register("name")} />
          </Field>
          <Field label={t("email").label} hint={t("email").hint} htmlFor="v-email" error={e.email?.message} required>
            <input id="v-email" type="email" className="field" autoComplete="email" placeholder={t("email").placeholder} aria-invalid={!!e.email} aria-describedby={describe("v-email", e.email, !!t("email").hint)} {...register("email")} />
          </Field>
          <Field label={t("phone").label} hint={t("phone").hint} htmlFor="v-phone" error={e.phone?.message} required>
            <input id="v-phone" type="tel" className="field" autoComplete="tel" inputMode="tel" placeholder={t("phone").placeholder} aria-invalid={!!e.phone} aria-describedby={describe("v-phone", e.phone, !!t("phone").hint)} {...register("phone")} />
          </Field>
          <Field label={t("usn").label} hint={t("usn").hint} htmlFor="v-usn" error={e.usn?.message} required>
            <input id="v-usn" className="field uppercase" autoComplete="off" placeholder={t("usn").placeholder} aria-invalid={!!e.usn} aria-describedby={describe("v-usn", e.usn, !!t("usn").hint)} {...register("usn")} />
          </Field>
          <Field label={t("college").label} hint={t("college").hint} htmlFor="v-college" error={e.college?.message} required>
            <input id="v-college" className="field" autoComplete="organization" placeholder={t("college").placeholder} aria-invalid={!!e.college} aria-describedby={describe("v-college", e.college, !!t("college").hint)} {...register("college")} />
          </Field>
          {!t("branch").hidden && (
          <Field label={t("branch").label} hint={t("branch").hint} htmlFor="v-branch" error={e.branch?.message} required>
            <input id="v-branch" className="field" placeholder={t("branch").placeholder} aria-invalid={!!e.branch} aria-describedby={describe("v-branch", e.branch, !!t("branch").hint)} {...register("branch")} />
          </Field>
          )}
          {!t("year").hidden && (
          <Field label={t("year").label} hint={t("year").hint} htmlFor="v-year" error={e.year?.message} required>
            <select id="v-year" className="field" defaultValue="" aria-invalid={!!e.year} aria-describedby={describe("v-year", e.year)} {...register("year")}>
              <option value="" disabled>Choose…</option>
              {YEARS.map((y) => <option key={y} value={y}>{YEAR_LABELS[y]}</option>)}
            </select>
          </Field>
          )}
        </div>
      </fieldset>

      <fieldset className="space-y-5">
        <legend className="mb-4 text-lg font-semibold">How you&apos;d like to help</legend>
        <p id="v-team-label" className="text-sm font-medium">
          {t("team").label}
          <span className="ml-0.5 text-accent" aria-hidden>*</span>
        </p>
        {t("team").hint && <p id="v-team-hint" className="-mt-3 text-xs text-muted">{t("team").hint}</p>}
        <div role="radiogroup" aria-labelledby="v-team-label" aria-describedby={e.team ? "v-team-error" : t("team").hint ? "v-team-hint" : undefined} className="grid gap-3 sm:grid-cols-3">
          {VOLUNTEER_TEAMS.map((t) => (
            <label key={t} className={cn("glass flex cursor-pointer flex-col gap-1 p-4 transition has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand", team === t ? "border-brand bg-brand/10" : "hover:border-brand/50")}>
              <span className="flex items-center gap-2 font-medium">
                <input type="radio" value={t} className="h-4 w-4 accent-[#FF9900]" {...register("team")} />
                {VOLUNTEER_TEAM_LABELS[t]}
              </span>
              {!isTodo(volunteerTeamInfo[t].blurb) && <span className="text-xs text-muted">{volunteerTeamInfo[t].blurb}</span>}
            </label>
          ))}
        </div>
        {e.team && <p id="v-team-error" role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">{e.team.message}</p>}
        {!t("subRole").hidden && (() => {
          const hint = t("subRole").customHint ? t("subRole").hint : team && !isTodo(volunteerTeamInfo[team].subRoleHint) ? volunteerTeamInfo[team].subRoleHint : undefined;
          return (
            <Field label={t("subRole").label} htmlFor="v-subrole" error={e.subRole?.message} hint={hint}>
              <input id="v-subrole" className="field" maxLength={80} placeholder={t("subRole").placeholder} aria-describedby={describe("v-subrole", e.subRole, Boolean(hint))} {...register("subRole")} />
            </Field>
          );
        })()}
        {!t("availability").hidden && (
        <div>
          <p id="v-availability-label" className="mb-2 text-sm font-medium">
            {t("availability").customLabel ? t("availability").label : `Are you available on the event day${eventDay ? ` (${eventDay})` : ""}?`}
            <span className="ml-0.5 text-accent" aria-hidden>*</span>
          </p>
          {t("availability").hint && <p className="-mt-1 mb-2 text-xs text-muted">{t("availability").hint}</p>}
          <div role="radiogroup" aria-labelledby="v-availability-label" aria-describedby={e.availability ? "v-availability-error" : undefined} className="flex flex-wrap gap-3">
            {AVAILABILITY.map((a) => (
              <label key={a} className="flex cursor-pointer items-center gap-2 rounded-full border border-line px-4 py-2 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand/10 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand">
                <input type="radio" value={a} className="h-4 w-4 accent-[#FF9900]" {...register("availability")} />
                {AVAILABILITY_LABELS[a]}
              </label>
            ))}
          </div>
          {e.availability && <p id="v-availability-error" role="alert" className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">{e.availability.message}</p>}
        </div>
        )}
        {!t("skills").hidden && (
          <Field label={t("skills").label} htmlFor="v-skills" error={e.skills?.message} hint={t("skills").hint}>
            <textarea id="v-skills" rows={3} maxLength={400} className="field resize-y" placeholder={t("skills").placeholder} aria-describedby={describe("v-skills", e.skills, !!t("skills").hint)} {...register("skills")} />
          </Field>
        )}
        {!t("link").hidden && (
          <Field label={t("link").label} htmlFor="v-link" error={e.link?.message} hint={t("link").hint}>
            <input id="v-link" type="url" className="field" placeholder={t("link").placeholder} aria-invalid={!!e.link} aria-describedby={describe("v-link", e.link, !!t("link").hint)} {...register("link")} />
          </Field>
        )}
        {!t("reason").hidden && (
        <Field
          label={t("reason").label}
          htmlFor="v-reason"
          error={e.reason?.message}
          hint={`${t("reason").hint ? `${t("reason").hint} · ` : ""}20–${REASON_MAX} characters · ${reasonLength}/${REASON_MAX}`}
          required
        >
          <textarea id="v-reason" rows={4} maxLength={REASON_MAX} className="field resize-y" placeholder={t("reason").placeholder} aria-invalid={!!e.reason} aria-describedby={describe("v-reason", e.reason, true)} {...register("reason")} />
        </Field>
        )}
        <CustomQuestions questions={cfg.custom} register={register as never} errors={e.answers as never} idPrefix="v" />
      </fieldset>

      <div className="hidden" aria-hidden>
        <label htmlFor="v-website">Website</label>
        <input id="v-website" tabIndex={-1} autoComplete="off" {...register("website")} />
      </div>

      <div>
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#FF9900]" aria-invalid={!!e.consent} aria-describedby={e.consent ? "v-consent-error" : undefined} {...register("consent")} />
          <span>
            I agree that {site.shortName} may store and use these details to review my volunteer application, as described in the{" "}
            <Link href="/privacy" target="_blank" className="font-medium text-accent underline underline-offset-2">Privacy Policy</Link>.
          </span>
        </label>
        {e.consent && <p id="v-consent-error" role="alert" className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">{e.consent.message}</p>}
      </div>

      {serverError && <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm font-medium text-red-700 dark:text-red-300">{serverError}</p>}
      {slow && <p role="status" className="text-sm text-muted">Waking up the server, this can take up to a minute…</p>}
      <Button type="submit" size="lg" disabled={formState.isSubmitting} className="w-full sm:w-auto">
        {formState.isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Send application
      </Button>
    </form>
  );
}
