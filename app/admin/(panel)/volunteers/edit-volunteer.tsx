"use client";

import { ActionForm } from "@/components/admin/form-shell";
import { CustomQuestions, answersFromFormData, plainRegister } from "@/components/forms/custom-questions";
import { answerText, type CustomQuestion, type StoredAnswer } from "@/lib/forms/config";
import { AVAILABILITY, AVAILABILITY_LABELS, VOLUNTEER_TEAMS, VOLUNTEER_TEAM_LABELS, YEARS, YEAR_LABELS } from "@/lib/validation";
import { editVolunteerAction } from "../../actions";

export type EditableVolunteer = {
  id: string;
  name: string;
  email: string;
  phone: string;
  usn: string;
  college: string;
  branch: string;
  year: string;
  team: string;
  subRole: string | null;
  availability: string;
  skills: string | null;
  link: string | null;
  reason: string;
  answers: StoredAnswer[];
};

/** Lets a superadmin correct a volunteer's answers. Status and notes are saved with their own form. */
export function EditVolunteerDetails({ v, questions }: { v: EditableVolunteer; questions: CustomQuestion[] }) {
  const current = new Set(questions.map((q) => q.id));
  const removed = v.answers.filter((a) => !current.has(a.id));
  const saved = Object.fromEntries(v.answers.map((a) => [a.id, a.value]));
  const text = (name: keyof EditableVolunteer, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block text-sm">
      <span className="font-medium">{label}</span>
      <input name={name} defaultValue={String(v[name] ?? "")} className="field mt-1" {...props} />
    </label>
  );
  const select = (name: keyof EditableVolunteer, label: string, values: readonly string[], labels: Record<string, string>) => (
    <label className="block text-sm">
      <span className="font-medium">{label}</span>
      <select name={name} defaultValue={String(v[name] ?? "")} className="field mt-1">
        {!v[name] && <option value="">—</option>}
        {values.map((x) => <option key={x} value={x}>{labels[x] ?? x}</option>)}
      </select>
    </label>
  );
  const field = (fd: FormData, k: string) => String(fd.get(k) ?? "");
  return (
    <ActionForm
      submitLabel="Save details"
      action={(fd) =>
        editVolunteerAction(v.id, {
          ...Object.fromEntries(["name", "email", "phone", "usn", "college", "branch", "year", "team", "subRole", "availability", "skills", "link", "reason"].map((k) => [k, field(fd, k)])),
          answers: answersFromFormData(fd, questions),
        })
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {text("name", "Full name", { required: true, maxLength: 100 })}
        {text("email", "Email", { type: "email", required: true, maxLength: 254 })}
        {text("phone", "Phone / WhatsApp", { type: "tel", required: true })}
        {text("usn", "USN", { required: true, maxLength: 15 })}
        {text("college", "College", { required: true, maxLength: 150 })}
        {text("branch", "Branch", { required: true, maxLength: 100 })}
        {select("year", "Year", YEARS, YEAR_LABELS)}
        {select("team", "Team", VOLUNTEER_TEAMS, VOLUNTEER_TEAM_LABELS)}
        {text("subRole", "Sub-role", { maxLength: 80 })}
        {select("availability", "Available on the day", AVAILABILITY, AVAILABILITY_LABELS)}
        {text("link", "Link", { type: "url", maxLength: 500 })}
      </div>
      <label className="mt-4 block text-sm">
        <span className="font-medium">Skills</span>
        <textarea name="skills" defaultValue={v.skills ?? ""} rows={2} maxLength={400} className="field mt-1" />
      </label>
      <label className="mt-4 block text-sm">
        <span className="font-medium">Why they want to volunteer</span>
        <textarea name="reason" defaultValue={v.reason} rows={3} maxLength={600} required className="field mt-1" />
      </label>
      {questions.length > 0 && (
        <div className="mt-4 space-y-4 border-t border-line pt-4">
          <p className="text-sm font-medium">Extra questions</p>
          <CustomQuestions questions={questions} register={plainRegister} idPrefix={`edit-${v.id}`} forAdmin defaults={saved} />
        </div>
      )}
      {removed.length > 0 && (
        <div className="mt-4 rounded-lg bg-fg/5 p-3 text-sm">
          <p className="font-medium">Answers to questions removed from the form (kept as they are)</p>
          <ul className="mt-1 space-y-1 text-muted">
            {removed.map((a) => <li key={a.id}>{a.label}: {answerText(a.value)}</li>)}
          </ul>
        </div>
      )}
    </ActionForm>
  );
}
