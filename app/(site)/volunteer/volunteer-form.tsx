"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { AVAILABILITY, AVAILABILITY_LABELS, VOLUNTEER_TEAMS, VOLUNTEER_TEAM_LABELS, YEARS, YEAR_LABELS, volunteerSchema, type VolunteerFormData, type VolunteerFormInput } from "@/lib/validation";
import { volunteerTeamInfo, isTodo } from "@/content/volunteer";
import { Field } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { useLive } from "@/components/site/live-data";
import { apiUrl, cn } from "@/lib/utils";
import { postJson } from "@/lib/fetch-json";
import { site } from "@/content/site";

const REASON_MAX = 600;

export function VolunteerForm({ eventDay }: { eventDay: string | null }) {
  const { volunteerOpen } = useLive();
  const [done, setDone] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const { register, handleSubmit, formState, watch, getValues } = useForm<VolunteerFormInput, unknown, VolunteerFormData>({
    resolver: zodResolver(volunteerSchema),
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
    if (res.ok) setDone(values.email);
    else setServerError((res.body.error as string | undefined) ?? "Could not send your application.");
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
          <Field label="Full name" htmlFor="v-name" error={e.name?.message} required>
            <input id="v-name" className="field" autoComplete="name" aria-invalid={!!e.name} aria-describedby={describe("v-name", e.name)} {...register("name")} />
          </Field>
          <Field label="Email" htmlFor="v-email" error={e.email?.message} required>
            <input id="v-email" type="email" className="field" autoComplete="email" aria-invalid={!!e.email} aria-describedby={describe("v-email", e.email)} {...register("email")} />
          </Field>
          <Field label="Phone / WhatsApp" htmlFor="v-phone" error={e.phone?.message} required>
            <input id="v-phone" type="tel" className="field" autoComplete="tel" inputMode="tel" aria-invalid={!!e.phone} aria-describedby={describe("v-phone", e.phone)} {...register("phone")} />
          </Field>
          <Field label="USN" htmlFor="v-usn" error={e.usn?.message} required>
            <input id="v-usn" className="field uppercase" autoComplete="off" aria-invalid={!!e.usn} aria-describedby={describe("v-usn", e.usn)} {...register("usn")} />
          </Field>
          <Field label="College" htmlFor="v-college" error={e.college?.message} required>
            <input id="v-college" className="field" autoComplete="organization" aria-invalid={!!e.college} aria-describedby={describe("v-college", e.college)} {...register("college")} />
          </Field>
          <Field label="Branch" htmlFor="v-branch" error={e.branch?.message} required>
            <input id="v-branch" className="field" placeholder="e.g. ISE" aria-invalid={!!e.branch} aria-describedby={describe("v-branch", e.branch)} {...register("branch")} />
          </Field>
          <Field label="Year" htmlFor="v-year" error={e.year?.message} required>
            <select id="v-year" className="field" defaultValue="" aria-invalid={!!e.year} aria-describedby={describe("v-year", e.year)} {...register("year")}>
              <option value="" disabled>Choose…</option>
              {YEARS.map((y) => <option key={y} value={y}>{YEAR_LABELS[y]}</option>)}
            </select>
          </Field>
        </div>
      </fieldset>

      <fieldset className="space-y-5">
        <legend className="mb-4 text-lg font-semibold">How you&apos;d like to help</legend>
        <div role="radiogroup" aria-label="Preferred team" aria-describedby={e.team ? "v-team-error" : undefined} className="grid gap-3 sm:grid-cols-3">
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
        <Field label="Sub-role you'd like (optional)" htmlFor="v-subrole" error={e.subRole?.message} hint={team && !isTodo(volunteerTeamInfo[team].subRoleHint) ? volunteerTeamInfo[team].subRoleHint : undefined}>
          <input id="v-subrole" className="field" maxLength={80} aria-describedby={describe("v-subrole", e.subRole, Boolean(team && !isTodo(volunteerTeamInfo[team].subRoleHint)))} {...register("subRole")} />
        </Field>
        <div>
          <p id="v-availability-label" className="mb-2 text-sm font-medium">
            Are you available on the event day{eventDay ? ` (${eventDay})` : ""}?<span className="ml-0.5 text-accent" aria-hidden>*</span>
          </p>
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
        <Field label="Skills (optional)" htmlFor="v-skills" error={e.skills?.message} hint="Tools, design, writing, anchoring, logistics… anything useful.">
          <textarea id="v-skills" rows={3} maxLength={400} className="field resize-y" aria-describedby={describe("v-skills", e.skills, true)} {...register("skills")} />
        </Field>
        <Field label="Link (optional)" htmlFor="v-link" error={e.link?.message} hint="Portfolio, LinkedIn or GitHub.">
          <input id="v-link" type="url" className="field" placeholder="https://" aria-invalid={!!e.link} aria-describedby={describe("v-link", e.link, true)} {...register("link")} />
        </Field>
        <Field label="Why do you want to volunteer?" htmlFor="v-reason" error={e.reason?.message} hint={`20–${REASON_MAX} characters · ${reasonLength}/${REASON_MAX}`} required>
          <textarea id="v-reason" rows={4} maxLength={REASON_MAX} className="field resize-y" aria-invalid={!!e.reason} aria-describedby={describe("v-reason", e.reason, true)} {...register("reason")} />
        </Field>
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
