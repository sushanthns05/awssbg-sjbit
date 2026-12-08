import { Download } from "lucide-react";
import { requireAdminPage } from "@/lib/auth";
import { isVolunteeringOpen, listVolunteers } from "@/lib/services/volunteers";
import { AVAILABILITY, AVAILABILITY_LABELS, VOLUNTEER_STATUSES, VOLUNTEER_TEAMS, VOLUNTEER_TEAM_LABELS, YEARS, YEAR_LABELS } from "@/lib/validation";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatShortDate } from "@/lib/format";
import { VolunteerRowForm } from "./volunteer-row-form";
import { EditVolunteerDetails } from "./edit-volunteer";
import { answerText, readStoredAnswers } from "@/lib/forms/config";
import { getFormConfig } from "@/lib/services/forms";

type SP = { q?: string; team?: string; year?: string; status?: string; availability?: string };
const STATUS_TONE = { NEW: "info", SHORTLISTED: "warn", ACCEPTED: "success", REJECTED: "neutral" } as const;
const pick = <T extends readonly string[]>(list: T, v?: string) => (v && (list as readonly string[]).includes(v) ? v : undefined);

export default async function VolunteersAdmin({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdminPage("SUPERADMIN");
  const sp = await searchParams;
  const filters = {
    q: sp.q?.slice(0, 100),
    team: pick(VOLUNTEER_TEAMS, sp.team),
    year: pick(YEARS, sp.year),
    status: pick(VOLUNTEER_STATUSES, sp.status),
    availability: pick(AVAILABILITY, sp.availability),
  };
  const [list, all, open, form] = await Promise.all([listVolunteers(filters), listVolunteers(), isVolunteeringOpen(), getFormConfig("volunteer")]);
  const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v) as [string, string][]).toString();
  const count = (status: string) => all.filter((v) => v.status === status).length;

  return (
    <>
      <AdminHeader title="Volunteers" description={`${all.length} application${all.length === 1 ? "" : "s"} · ${VOLUNTEER_STATUSES.map((s) => `${count(s)} ${s.toLowerCase()}`).join(" · ")}`}>
        <Badge tone={open ? "success" : "neutral"}>{open ? "Form open" : "Form closed"}</Badge>
        <Button asChild variant="secondary" size="sm">
          <a href={`/api/admin/volunteers${qs ? `?${qs}` : ""}`}>
            <Download className="h-4 w-4" /> CSV
          </a>
        </Button>
      </AdminHeader>

      <form className="glass mb-6 flex flex-wrap items-center gap-3 p-4" role="search">
        <label className="block min-w-[14rem] flex-1 text-sm">
          <span className="sr-only">Search</span>
          <input name="q" defaultValue={filters.q} placeholder="Search name, email, USN, college…" className="field" />
        </label>
        {[
          { name: "team", label: "Team", options: VOLUNTEER_TEAMS.map((t) => [t, VOLUNTEER_TEAM_LABELS[t]]) },
          { name: "year", label: "Year", options: YEARS.map((y) => [y, YEAR_LABELS[y]]) },
          { name: "status", label: "Status", options: VOLUNTEER_STATUSES.map((s) => [s, s[0] + s.slice(1).toLowerCase()]) },
          { name: "availability", label: "Available", options: AVAILABILITY.map((a) => [a, AVAILABILITY_LABELS[a]]) },
        ].map((f) => (
          <label key={f.name} className="block text-sm">
            <span className="sr-only">{f.label}</span>
            <select name={f.name} defaultValue={filters[f.name as keyof typeof filters] ?? ""} className="field !w-auto">
              <option value="">{f.label}: all</option>
              {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        ))}
        <Button type="submit" variant="secondary">Filter</Button>
      </form>

      <Panel title={`Showing ${list.length}`}>
        {list.length === 0 ? (
          <p className="text-sm text-muted">No applications match.</p>
        ) : (
          <div className="space-y-3">
            {list.map((v) => (
              <details key={v.id} className="rounded-xl border border-line p-3">
                <summary className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="font-medium">{v.name}</span>
                  <span className="text-sm text-muted">{VOLUNTEER_TEAM_LABELS[v.team as keyof typeof VOLUNTEER_TEAM_LABELS] ?? v.team}{v.subRole ? ` · ${v.subRole}` : ""}</span>
                  <span className="text-xs text-muted">{[YEAR_LABELS[v.year as keyof typeof YEAR_LABELS] ?? v.year, v.branch, v.availability && `available: ${AVAILABILITY_LABELS[v.availability as keyof typeof AVAILABILITY_LABELS] ?? v.availability}`].filter(Boolean).join(" · ")}</span>
                  <span className="ml-auto flex items-center gap-2">
                    <span className="text-xs text-muted">{formatShortDate(v.createdAt)}</span>
                    <Badge tone={STATUS_TONE[v.status as keyof typeof STATUS_TONE] ?? "neutral"}>{v.status[0] + v.status.slice(1).toLowerCase()}</Badge>
                  </span>
                </summary>
                <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                  {[
                    ["Email", <a key="e" href={`mailto:${v.email}`} className="text-accent underline">{v.email}</a>],
                    ["Phone", v.phone],
                    ["USN", v.usn],
                    ["College", v.college],
                    ["Skills", v.skills],
                    ["Link", v.link ? <a key="l" href={v.link} target="_blank" rel="noopener noreferrer" className="break-all text-accent underline">{v.link}</a> : null],
                  ]
                    .filter(([, val]) => val)
                    .map(([k, val]) => (
                      <div key={k as string}>
                        <dt className="text-xs text-muted">{k}</dt>
                        <dd>{val}</dd>
                      </div>
                    ))}
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-muted">Why they want to volunteer</dt>
                    <dd className="whitespace-pre-line">{v.reason}</dd>
                  </div>
                  {readStoredAnswers(v.customAnswers).map((a) => (
                    <div key={a.id} className="sm:col-span-2">
                      <dt className="text-xs text-muted">{a.label}</dt>
                      <dd className="whitespace-pre-line">{answerText(a.value)}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-4 border-t border-line pt-4">
                  <VolunteerRowForm id={v.id} status={v.status} notes={v.notes} />
                </div>
                <details className="mt-4 rounded-xl border border-line p-3">
                  <summary className="cursor-pointer text-sm font-medium">Edit details</summary>
                  <div className="mt-4">
                    <EditVolunteerDetails
                      v={{
                        id: v.id,
                        name: v.name,
                        email: v.email,
                        phone: v.phone,
                        usn: v.usn,
                        college: v.college,
                        branch: v.branch,
                        year: v.year,
                        team: v.team,
                        subRole: v.subRole,
                        availability: v.availability,
                        skills: v.skills,
                        link: v.link,
                        reason: v.reason,
                        answers: readStoredAnswers(v.customAnswers),
                      }}
                      questions={form.custom}
                    />
                  </div>
                </details>
              </details>
            ))}
          </div>
        )}
      </Panel>
    </>
  );
}
