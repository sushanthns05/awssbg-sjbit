"use client";

import { useRouter } from "next/navigation";
import type { Event } from "@prisma/client";
import { ActionForm, Check, Input } from "@/components/admin/form-shell";
import { saveEventAction } from "../../actions";
import { toIstInputValue } from "@/lib/format";
import { parseJson } from "@/lib/utils";

export function EventForm({ event }: { event?: Event }) {
  const router = useRouter();
  return (
    <ActionForm
      action={saveEventAction.bind(null, event?.id ?? null)}
      submitLabel={event ? "Save event" : "Create event"}
      onSuccess={(r) => {
        if (!event && r.ok && r.data) router.push(`/admin/events/${(r.data as { id: string }).id}`);
      }}
      className="space-y-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Title" name="title" defaultValue={event?.title} required />
        <Input label="URL slug" name="slug" defaultValue={event?.slug} required pattern="[a-z0-9-]+" hint="lowercase-with-dashes; changing it breaks old links" />
      </div>
      <Input label="Tagline" name="tagline" defaultValue={event?.tagline} required />
      <label className="block text-sm">
        <span className="font-medium">Description</span>
        <textarea name="description" defaultValue={event?.description} rows={5} className="field mt-1" required />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Starts (IST)" name="startsAt" type="datetime-local" defaultValue={toIstInputValue(event?.startsAt)} required />
        <Input label="Ends (IST)" name="endsAt" type="datetime-local" defaultValue={toIstInputValue(event?.endsAt)} required />
        <Input label="Venue" name="venue" defaultValue={event?.venue ?? "SJB Institute of Technology, Bengaluru"} required />
        <Input label="Hall / room" name="venueDetail" defaultValue={event?.venueDetail ?? ""} hint="Leave blank or start with TODO to hide it" />
        <Input label="Meetup event URL" name="meetupUrl" type="url" defaultValue={event?.meetupUrl ?? ""} />
        <Input label="Tags" name="tags" defaultValue={parseJson<string[]>(event?.tags, []).join(", ")} hint="Comma separated" />
      </div>
      <p className="text-sm text-muted">
        The agenda is edited in{" "}
        <a href={event ? `/admin/agenda?event=${event.id}` : "/admin/agenda"} className="text-accent underline">
          Admin → Agenda
        </a>
        .
      </p>
      <div className="flex flex-wrap gap-6">
        <Check name="published" label="Published" defaultChecked={event?.published ?? true} />
        <Check name="featured" label="Featured on home page" defaultChecked={event?.featured} />
        <Check name="hasRegistration" label="Takes registrations" defaultChecked={event?.hasRegistration} />
      </div>
    </ActionForm>
  );
}
