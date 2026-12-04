import Link from "next/link";
import { ArrowDown, ArrowUp } from "lucide-react";
import { requireAdminPage } from "@/lib/auth";
import { listAllEvents } from "@/lib/repo/events";
import { store } from "@/lib/data";
import { listAgenda } from "@/lib/services/agenda";
import { AGENDA_TYPE_LABELS, hhmmInZone, isAgendaType } from "@/lib/domain/agenda";
import { formatEventWindow } from "@/lib/format";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/action-button";
import { EventPicker } from "@/components/admin/event-picker";
import { Badge } from "@/components/ui/badge";
import { AgendaForm } from "./agenda-form";
import { deleteAgendaItemAction, moveAgendaItemAction, setAgendaPublishedAction } from "../../actions";

export default async function AgendaAdmin({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  await requireAdminPage("SUPERADMIN");
  const { event: wanted } = await searchParams;
  const events = await listAllEvents();
  const event = events.find((e) => e.id === wanted) ?? events.find((e) => e.featured) ?? events[0];
  if (!event) {
    return (
      <>
        <AdminHeader title="Agenda" description="Create an event first." />
        <Link href="/admin/events/new" className="text-accent underline">New event</Link>
      </>
    );
  }
  const [items, speakers] = await Promise.all([listAgenda(event.id), store().listRecords("speakers")]);
  const speakerName = new Map(speakers.map((s) => [s.id, s.name]));
  const speakerOptions = speakers.map((s) => ({ id: s.id, name: s.published ? s.name : `${s.name} (draft)` }));
  const tz = event.timezone;

  return (
    <>
      <AdminHeader
        title="Agenda"
        description={`${event.title}: ${formatEventWindow(event.startsAt, event.endsAt, tz)}. Times are in IST; items must not overlap and must stay inside the event window.`}
      >
        <EventPicker events={events.map((e) => ({ id: e.id, title: e.title }))} value={event.id} />
      </AdminHeader>
      <p className="mb-4 text-sm text-muted">
        Only published items appear on the event page and the home page. The section is hidden while nothing is published.
        {!event.published && " This event itself is a draft, so its agenda isn't shown yet."}
      </p>

      <Panel title="Add an item" className="mb-6">
        <AgendaForm eventId={event.id} speakers={speakerOptions} />
      </Panel>

      <Panel title={`Timeline (${items.length})`}>
        {items.length === 0 ? (
          <p className="text-sm text-muted">No agenda items yet.</p>
        ) : (
          <ol className="space-y-3">
            {items.map((a, i) => (
              <li key={a.id}>
                <details className="rounded-xl border border-line p-3">
                  <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-mono text-sm text-accent">{hhmmInZone(a.startTime, tz)}–{hhmmInZone(a.endTime, tz)}</span>
                    <span className="font-medium">{a.title}</span>
                    <span className="text-xs text-muted">{isAgendaType(a.type) ? AGENDA_TYPE_LABELS[a.type] : a.type}</span>
                    {a.speakerId && <span className="text-xs text-muted">· {speakerName.get(a.speakerId) ?? "missing speaker"}</span>}
                    <span className="ml-auto">{a.published ? <Badge tone="success">Published</Badge> : <Badge>Draft</Badge>}</span>
                  </summary>
                  <div className="mt-4">
                    <AgendaForm
                      eventId={event.id}
                      speakers={speakerOptions}
                      item={{
                        id: a.id,
                        start: hhmmInZone(a.startTime, tz),
                        end: hhmmInZone(a.endTime, tz),
                        title: a.title,
                        description: a.description,
                        type: a.type,
                        speakerId: a.speakerId,
                        location: a.location,
                        published: a.published,
                      }}
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <ActionButton size="sm" variant="ghost" disabled={i === 0} action={moveAgendaItemAction.bind(null, a.id, "up")} aria-label={`Move ${a.title} earlier`}>
                      <ArrowUp className="h-4 w-4" /> Earlier
                    </ActionButton>
                    <ActionButton size="sm" variant="ghost" disabled={i === items.length - 1} action={moveAgendaItemAction.bind(null, a.id, "down")} aria-label={`Move ${a.title} later`}>
                      <ArrowDown className="h-4 w-4" /> Later
                    </ActionButton>
                    <ActionButton size="sm" variant="ghost" action={setAgendaPublishedAction.bind(null, a.id, !a.published)}>
                      {a.published ? "Unpublish" : "Publish"}
                    </ActionButton>
                    <ActionButton size="sm" variant="ghost" confirm={`Remove “${a.title}”?`} action={deleteAgendaItemAction.bind(null, a.id)}>
                      Remove
                    </ActionButton>
                  </div>
                </details>
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </>
  );
}
