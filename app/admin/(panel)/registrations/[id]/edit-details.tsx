"use client";

import { ActionForm } from "@/components/admin/form-shell";
import { CustomQuestions, answersFromFormData, plainRegister } from "@/components/forms/custom-questions";
import { answerText, type CustomQuestion, type StoredAnswer } from "@/lib/forms/config";
import { EXPERIENCE, EXPERIENCE_LABELS, YEARS, YEAR_LABELS } from "@/lib/validation";
import { editRegistrationAction } from "../../../actions";

export type EditableRegistration = {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  usn: string | null;
  collegeName: string;
  sjbit: boolean;
  department: string;
  yearOfStudy: string;
  heardFrom: string;
  awsExperience: string;
  interests: string[];
  meetupIdentifier: string;
  accessibilityNeeds: string | null;
  answers: StoredAnswer[];
};

const withCurrent = (list: string[], current: string[]) => [...list, ...current.filter((c) => c && !list.includes(c))];

/** Lets a superadmin correct what an applicant submitted. Status, seat and tickets are not touched. */
export function EditRegistrationDetails({ r, heardFromOptions, interestOptions, questions }: { r: EditableRegistration; heardFromOptions: string[]; interestOptions: string[]; questions: CustomQuestion[] }) {
  const current = new Set(questions.map((q) => q.id));
  const removed = r.answers.filter((a) => !current.has(a.id));
  const saved = Object.fromEntries(r.answers.map((a) => [a.id, a.value]));
  const text = (name: keyof EditableRegistration, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block text-sm">
      <span className="font-medium">{label}</span>
      <input name={name} defaultValue={String(r[name] ?? "")} className="field mt-1" {...props} />
    </label>
  );
  return (
    <ActionForm
      submitLabel="Save details"
      action={(fd) =>
        editRegistrationAction(r.id, {
          fullName: fd.get("fullName"),
          email: fd.get("email"),
          phone: fd.get("phone"),
          usn: fd.get("usn"),
          collegeName: r.sjbit ? undefined : fd.get("collegeName"),
          department: fd.get("department"),
          yearOfStudy: fd.get("yearOfStudy"),
          heardFrom: fd.get("heardFrom"),
          awsExperience: fd.get("awsExperience"),
          interests: fd.getAll("interests").map(String),
          meetupIdentifier: fd.get("meetupIdentifier"),
          accessibilityNeeds: fd.get("accessibilityNeeds"),
          answers: answersFromFormData(fd, questions),
        })
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {text("fullName", "Full name", { required: true, maxLength: 100 })}
        {text("email", "Email", { type: "email", required: true, maxLength: 254 })}
        {text("phone", "Phone / WhatsApp", { type: "tel", required: true })}
        {text("usn", "USN", { required: true, maxLength: 15 })}
        {r.sjbit ? (
          <p className="text-sm">
            <span className="block font-medium">College</span>
            <span className="mt-2 block text-muted">{r.collegeName} (SJBIT seat; the seat category can&apos;t be changed here)</span>
          </p>
        ) : (
          text("collegeName", "College name", { required: true, maxLength: 150 })
        )}
        {text("department", "Department / branch", { required: true, maxLength: 100 })}
        <label className="block text-sm">
          <span className="font-medium">Year of study</span>
          <select name="yearOfStudy" defaultValue={r.yearOfStudy} className="field mt-1">
            {!r.yearOfStudy && <option value="">—</option>}
            {YEARS.map((y) => <option key={y} value={y}>{YEAR_LABELS[y]}</option>)}
          </select>
        </label>
        <label className="block text-sm">
          <span className="font-medium">Heard from</span>
          <select name="heardFrom" defaultValue={r.heardFrom} className="field mt-1">
            {!r.heardFrom && <option value="">—</option>}
            {withCurrent(heardFromOptions, [r.heardFrom]).map((h) => <option key={h} value={h}>{h}</option>)}
          </select>
        </label>
        <label className="block text-sm">
          <span className="font-medium">AWS experience</span>
          <select name="awsExperience" defaultValue={r.awsExperience} className="field mt-1">
            {!r.awsExperience && <option value="">—</option>}
            {EXPERIENCE.map((x) => <option key={x} value={x}>{EXPERIENCE_LABELS[x]}</option>)}
          </select>
        </label>
        {text("meetupIdentifier", "Meetup profile name or email", { required: true, maxLength: 120 })}
      </div>
      <fieldset className="mt-4">
        <legend className="text-sm font-medium">Interests</legend>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
          {withCurrent(interestOptions, r.interests).map((i) => (
            <label key={i} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="interests" value={i} defaultChecked={r.interests.includes(i)} className="h-4 w-4 accent-[#FF9900]" />
              {i}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="mt-4 block text-sm">
        <span className="font-medium">Dietary / accessibility needs</span>
        <textarea name="accessibilityNeeds" defaultValue={r.accessibilityNeeds ?? ""} rows={2} maxLength={500} className="field mt-1" />
      </label>
      {questions.length > 0 && (
        <div className="mt-4 space-y-4 border-t border-line pt-4">
          <p className="text-sm font-medium">Extra questions</p>
          <CustomQuestions questions={questions} register={plainRegister} idPrefix={`edit-${r.id}`} forAdmin defaults={saved} />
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
      <p className="mt-4 text-xs text-muted">
        Status, seat and ticket stay as they are. With a new email, they check their status with that email from now on; emails already sent aren&apos;t resent.
        Changing the Meetup name doesn&apos;t undo a Meetup match already recorded.
      </p>
    </ActionForm>
  );
}
