import { Download } from "lucide-react";
import { requireAdminPage } from "@/lib/auth";
import { resolveAdminEvent } from "@/lib/admin-event";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { EventPicker } from "@/components/admin/event-picker";
import { Button } from "@/components/ui/button";

export default async function ExportPage({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  await requireAdminPage("SUPERADMIN");
  const { event, events } = await resolveAdminEvent((await searchParams).event);
  if (!event) return <AdminHeader title="Export" description="No events with registration yet." />;
  const items = [
    { type: "all", title: "All applicants", body: "Every application with all fields and timestamps." },
    { type: "confirmed", title: "Confirmed list", body: "Confirmed and checked-in attendees — the door list." },
    { type: "checkins", title: "Check-in list", body: "Who checked in, when, and by which volunteer." },
  ];
  return (
    <>
      <AdminHeader title="Export" description={`CSV downloads for ${event.title}. Exports are logged in the audit log.`}>
        <EventPicker events={events} value={event.id} />
      </AdminHeader>
      <div className="grid gap-4 md:grid-cols-3">
        {items.map((i) => (
          <Panel key={i.type} title={i.title}>
            <p className="text-sm text-muted">{i.body}</p>
            <Button asChild variant="secondary" className="mt-4"><a href={`/api/admin/export?event=${event.id}&type=${i.type}`}><Download className="h-4 w-4" /> Download CSV</a></Button>
          </Panel>
        ))}
      </div>
    </>
  );
}
