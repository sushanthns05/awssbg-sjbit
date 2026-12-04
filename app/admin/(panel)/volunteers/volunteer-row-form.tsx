"use client";

import { ActionForm } from "@/components/admin/form-shell";
import { VOLUNTEER_STATUSES } from "@/lib/validation";
import { updateVolunteerAction } from "../../actions";

export function VolunteerRowForm({ id, status, notes }: { id: string; status: string; notes: string | null }) {
  return (
    <ActionForm action={updateVolunteerAction.bind(null, id)} submitLabel="Save" className="grid gap-3 sm:grid-cols-[12rem_1fr]">
      <label className="block text-sm">
        <span className="font-medium">Status</span>
        <select name="status" defaultValue={status} className="field mt-1">
          {VOLUNTEER_STATUSES.map((s) => (
            <option key={s} value={s}>{s[0] + s.slice(1).toLowerCase()}</option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        <span className="font-medium">Notes (internal)</span>
        <textarea name="notes" defaultValue={notes ?? ""} rows={2} maxLength={2000} className="field mt-1" />
      </label>
    </ActionForm>
  );
}
