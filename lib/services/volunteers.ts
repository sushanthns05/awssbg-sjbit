import type { VolunteerApplication } from "@prisma/client";
import { store } from "@/lib/data";
import { AppError } from "@/lib/errors";
import { audit } from "@/lib/repo/audit";
import { queueEmail } from "@/lib/email/outbox";
import { volunteerReceivedEmail } from "@/lib/email/volunteer";
import { toCsv } from "@/lib/csv";
import { AVAILABILITY_LABELS, VOLUNTEER_STATUSES, VOLUNTEER_TEAM_LABELS, YEAR_LABELS, volunteerEditSchema, type VolunteerFormData, type VolunteerStatus } from "@/lib/validation";
import type { VolunteerDetails } from "@/lib/data";
import { answerColumns, answersSchema, mergeStoredAnswers, readStoredAnswers } from "@/lib/forms/config";
import { checkSubmission, getFormConfig } from "@/lib/services/forms";

/** Site setting that opens/closes volunteer applications ("true"/"false"). Open unless an admin closes it. */
export const VOLUNTEER_OPEN_KEY = "volunteer.applicationsOpen";

export async function isVolunteeringOpen() {
  return (await store().getSetting(VOLUNTEER_OPEN_KEY)) !== "false";
}

export async function setVolunteeringOpen(open: boolean, actor: string) {
  await store().setSetting(VOLUNTEER_OPEN_KEY, open ? "true" : "false");
  await audit(actor, open ? "volunteer.open" : "volunteer.close", "SiteSetting", VOLUNTEER_OPEN_KEY);
}

/** Saves a public volunteer application (one per email) and emails a confirmation (console without a provider). */
export async function submitVolunteer(d: VolunteerFormData, answers: unknown = {}) {
  if (!(await isVolunteeringOpen())) throw new AppError("CLOSED", "Volunteer applications are closed right now.");
  const customAnswers = checkSubmission("volunteer", await getFormConfig("volunteer"), {}, answers);
  const v = await store().createVolunteer({
    name: d.name,
    email: d.email,
    phone: d.phone,
    usn: d.usn,
    college: d.college,
    branch: d.branch ?? "",
    year: d.year ?? "",
    team: d.team,
    subRole: d.subRole ?? null,
    availability: d.availability ?? "",
    skills: d.skills ?? null,
    link: d.link ?? null,
    reason: d.reason ?? "",
    customAnswers,
    consentAt: new Date(),
    status: "NEW",
    notes: null,
  });
  try {
    await queueEmail({ kind: "volunteer", dedupeKey: `volunteer:${v.id}`, mail: volunteerReceivedEmail(v) });
  } catch (e) {
    console.error("Volunteer confirmation email failed", e);
  }
  return v;
}

export type VolunteerFilters = { q?: string; team?: string; year?: string; status?: string; availability?: string };

/** Newest first, filtered in memory (no composite indexes needed). */
export async function listVolunteers(f: VolunteerFilters = {}): Promise<VolunteerApplication[]> {
  const q = f.q?.trim().toLowerCase();
  return (await store().listRecords("volunteers"))
    .filter(
      (v) =>
        (!f.team || v.team === f.team) &&
        (!f.year || v.year === f.year) &&
        (!f.status || v.status === f.status) &&
        (!f.availability || v.availability === f.availability) &&
        (!q || [v.name, v.email, v.usn, v.college, v.phone, v.subRole ?? ""].some((s) => s.toLowerCase().includes(q))),
    )
    .sort((a, b) => +b.createdAt - +a.createdAt);
}

export async function updateVolunteer(id: string, patch: { status?: VolunteerStatus; notes?: string | null }, actor: string) {
  if (patch.status && !(VOLUNTEER_STATUSES as readonly string[]).includes(patch.status)) throw new AppError("VALIDATION", "Unknown status");
  const before = await store().findRecord("volunteers", id);
  if (!before) throw new AppError("NOT_FOUND", "Application not found");
  const v = await store().updateRecord("volunteers", id, patch);
  if (patch.status && patch.status !== before.status) await audit(actor, "volunteer.status", "VolunteerApplication", id, { from: before.status, to: patch.status });
  if (patch.notes !== undefined && patch.notes !== before.notes) await audit(actor, "volunteer.notes", "VolunteerApplication", id);
  return v;
}

/** Saves an admin's corrections to a volunteer's answers (status and notes have their own form). */
export async function editVolunteerDetails(id: string, input: unknown, actor: string) {
  const v = await store().findRecord("volunteers", id);
  if (!v) throw new AppError("NOT_FOUND", "Application not found");
  const d = volunteerEditSchema.parse(input);
  const cfg = await getFormConfig("volunteer");
  const answers = answersSchema(cfg.custom, true).parse(d.answers);
  const next: VolunteerDetails = {
    name: d.name,
    email: d.email,
    phone: d.phone,
    usn: d.usn,
    college: d.college,
    branch: d.branch ?? "",
    year: d.year ?? "",
    team: d.team,
    subRole: d.subRole ?? null,
    availability: d.availability ?? "",
    skills: d.skills ?? null,
    link: d.link ?? null,
    reason: d.reason ?? "",
    customAnswers: JSON.stringify(mergeStoredAnswers(readStoredAnswers(v.customAnswers), cfg.custom, answers)),
  };
  const changed = (Object.keys(next) as (keyof VolunteerDetails)[]).filter((k) => next[k] !== v[k]);
  if (changed.length === 0) return { volunteer: v, changed };
  const patch = Object.fromEntries(changed.map((k) => [k, next[k]])) as VolunteerDetails;
  const saved = await store().updateVolunteerDetails(id, patch);
  await audit(actor, "volunteer.edit", "VolunteerApplication", id, { fields: changed });
  return { volunteer: saved, changed };
}

export async function volunteersCsv(list: VolunteerApplication[]) {
  const label = <T extends Record<string, string>>(map: T, k: string) => map[k as keyof T] ?? k;
  const extra = answerColumns(list.map((v) => v.customAnswers), (await getFormConfig("volunteer")).custom);
  return toCsv(
    ["Status", "Name", "Email", "Phone", "USN", "College", "Branch", "Year", "Team", "Sub-role", "Available on the day", "Skills", "Link", "Why", ...extra.headers, "Notes", "Applied at"],
    list.map((v) => [
      v.status,
      v.name,
      v.email,
      v.phone,
      v.usn,
      v.college,
      v.branch,
      label(YEAR_LABELS, v.year),
      label(VOLUNTEER_TEAM_LABELS, v.team),
      v.subRole,
      label(AVAILABILITY_LABELS, v.availability),
      v.skills,
      v.link,
      v.reason,
      ...extra.cells(v.customAnswers),
      v.notes,
      v.createdAt,
    ]),
  );
}
