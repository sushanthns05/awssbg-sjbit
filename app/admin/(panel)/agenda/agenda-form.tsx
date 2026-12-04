"use client";

import { ActionForm, Check, Input } from "@/components/admin/form-shell";
import { AGENDA_TYPES, AGENDA_TYPE_LABELS } from "@/lib/domain/agenda";
import { saveAgendaItemAction } from "../../actions";

export type AgendaFormItem = {
  id: string;
  start: string;
  end: string;
  title: string;
  description: string | null;
  type: string;
  speakerId: string | null;
  location: string | null;
  published: boolean;
};

export function AgendaForm({ eventId, item, speakers }: { eventId: string; item?: AgendaFormItem; speakers: { id: string; name: string }[] }) {
  return (
    <ActionForm action={saveAgendaItemAction.bind(null, item?.id ?? null)} submitLabel={item ? "Save" : "Add item"} resetOnSuccess={!item} className="space-y-3">
      <input type="hidden" name="eventId" value={eventId} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Input label="Start (IST)" name="start" type="time" defaultValue={item?.start} required />
        <Input label="End (IST)" name="end" type="time" defaultValue={item?.end} required />
        <label className="block text-sm">
          <span className="font-medium">Type</span>
          <select name="type" defaultValue={item?.type ?? "TALK"} className="field mt-1">
            {AGENDA_TYPES.map((t) => (
              <option key={t} value={t}>{AGENDA_TYPE_LABELS[t]}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="font-medium">Speaker</span>
          <select name="speakerId" defaultValue={item?.speakerId ?? ""} className="field mt-1">
            <option value="">None</option>
            {speakers.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </label>
        <div className="sm:col-span-2"><Input label="Title" name="title" defaultValue={item?.title} required maxLength={120} /></div>
        <div className="sm:col-span-2"><Input label="Location (optional)" name="location" defaultValue={item?.location ?? ""} maxLength={120} hint="e.g. the hall name; leave blank or TODO to hide" /></div>
      </div>
      <label className="block text-sm">
        <span className="font-medium">Description (optional)</span>
        <textarea name="description" defaultValue={item?.description ?? ""} rows={3} maxLength={600} className="field mt-1" />
      </label>
      <Check name="published" label="Published (shown on the site)" defaultChecked={item?.published ?? false} hint="Items with TODO in the title should stay as drafts." />
    </ActionForm>
  );
}
