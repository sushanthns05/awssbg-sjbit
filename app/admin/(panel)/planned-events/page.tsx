import type { Metadata } from "next";
import { ArrowDown, ArrowUp } from "lucide-react";
import { requireAdminPage } from "@/lib/auth";
import { listPlannedEvents } from "@/lib/services/planned-events";
import { PLANNED_FORMAT_LABELS, PLANNED_TYPE_LABELS } from "@/content/planned-events";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/action-button";
import { Badge } from "@/components/ui/badge";
import { PlannedEventForm } from "./planned-event-form";
import { deletePlannedEventAction, movePlannedEventAction } from "../../actions";

export const metadata: Metadata = { title: "Planned events" };

export default async function PlannedEventsAdmin() {
  await requireAdminPage("SUPERADMIN");
  const plans = await listPlannedEvents();
  return (
    <>
      <AdminHeader
        title="Planned events"
        description={`The roadmap shown on /events under "What we're planning". Changes go live on the public site after the next publish (a few minutes).`}
      />
      <Panel title="Add a planned event" className="mb-6">
        <PlannedEventForm />
      </Panel>
      <Panel title={`Roadmap (${plans.length})`}>
        {plans.length === 0 ? (
          <p className="text-sm text-muted">Nothing planned yet. The section is hidden on the site while the list is empty.</p>
        ) : (
          <ol className="space-y-3">
            {plans.map((p, i) => (
              <li key={p.id}>
                <details className="rounded-xl border border-line p-3">
                  <summary className="flex cursor-pointer flex-wrap items-center gap-3">
                    <span className="font-mono text-xs text-muted">{i + 1}</span>
                    <span className="font-medium">{p.title}</span>
                    <span className="text-xs text-muted">
                      {PLANNED_TYPE_LABELS[p.type]}
                      {p.format ? ` · ${PLANNED_FORMAT_LABELS[p.format]}` : ""} · {p.when || "Date to be announced"}
                    </span>
                    <span className="ml-auto">{p.confirmed ? <Badge tone="success">Confirmed</Badge> : <Badge tone="warn">Tentative</Badge>}</span>
                  </summary>
                  <div className="mt-4">
                    <PlannedEventForm p={p} />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <ActionButton size="sm" variant="ghost" disabled={i === 0} action={movePlannedEventAction.bind(null, p.id, "up")}>
                      <ArrowUp className="h-4 w-4" /> Move up
                    </ActionButton>
                    <ActionButton size="sm" variant="ghost" disabled={i === plans.length - 1} action={movePlannedEventAction.bind(null, p.id, "down")}>
                      <ArrowDown className="h-4 w-4" /> Move down
                    </ActionButton>
                    <ActionButton size="sm" variant="ghost" confirm={`Remove "${p.title}" from the roadmap?`} action={deletePlannedEventAction.bind(null, p.id)}>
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
