"use client";

import { ActionForm, Check, Input } from "@/components/admin/form-shell";
import { PLANNED_FORMATS, PLANNED_FORMAT_LABELS, PLANNED_TYPES, PLANNED_TYPE_LABELS, type PlannedEvent } from "@/content/planned-events";
import { savePlannedEventAction } from "../../actions";

export function PlannedEventForm({ p }: { p?: PlannedEvent }) {
  return (
    <ActionForm action={savePlannedEventAction.bind(null, p?.id ?? null)} submitLabel={p ? "Save" : "Add planned event"} resetOnSuccess={!p} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <Input label="Title" name="title" defaultValue={p?.title} required maxLength={120} placeholder="Workshop" />
        <label className="block text-sm">
          <span className="font-medium">Type</span>
          <select name="type" defaultValue={p?.type ?? "WORKSHOP"} className="field mt-1">
            {PLANNED_TYPES.map((t) => (
              <option key={t} value={t}>{PLANNED_TYPE_LABELS[t]}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="font-medium">Format</span>
          <select name="format" defaultValue={p?.format ?? ""} className="field mt-1">
            {PLANNED_FORMATS.map((f) => (
              <option key={f} value={f}>{PLANNED_FORMAT_LABELS[f]}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="When" name="when" defaultValue={p?.when} maxLength={80} placeholder="January 2027" hint='Any text. Leave empty to show "Date to be announced".' />
        <Input label="Link (optional)" name="link" defaultValue={p?.link} maxLength={300} placeholder="/events/aws-launch-event" hint="A page on this site (starting with /) or an https:// link." />
      </div>
      <label className="block text-sm">
        <span className="font-medium">Short description (optional)</span>
        <textarea name="description" defaultValue={p?.description} rows={2} maxLength={400} className="field mt-1" />
      </label>
      <Check name="confirmed" label="Confirmed" defaultChecked={p?.confirmed ?? false} hint='Unconfirmed plans are labelled "Tentative" on the site.' />
    </ActionForm>
  );
}
