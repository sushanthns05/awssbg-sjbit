import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/auth";
import { getEventById } from "@/lib/repo/events";
import { seatsLeft } from "@/lib/domain/event";
import { AdminHeader, Panel, Stat } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/action-button";
import { Button } from "@/components/ui/button";
import { EventForm } from "../event-form";
import { SettingsForm } from "../settings-form";
import { deleteEventAction } from "../../../actions";

export default async function EditEvent({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage("SUPERADMIN");
  const event = await getEventById((await params).id);
  if (!event) notFound();
  return (
    <>
      <AdminHeader title={event.title}>
        <Button asChild variant="secondary" size="sm"><Link href={`/events/${event.slug}`} target="_blank">View public page</Link></Button>
        {event.hasRegistration && (
          <Button asChild variant="secondary" size="sm"><Link href={`/events/${event.slug}/qr`} target="_blank">Download promo QR</Link></Button>
        )}
        <Button asChild variant="secondary" size="sm"><Link href={`/admin/agenda?event=${event.id}`}>Agenda</Link></Button>
        <ActionButton size="sm" variant="danger" confirm="Delete this event? Only possible when it has no registrations." action={deleteEventAction.bind(null, event.id)}>Delete</ActionButton>
      </AdminHeader>
      {event.hasRegistration && (
        <>
          <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Capacity" value={event.capacity} />
            <Stat label="Seats taken" value={event.seatsTaken} sub="Approved + confirmed + checked in" tone="brand" />
            <Stat label="Remaining" value={seatsLeft(event)} />
            <Stat label="SJBIT / outside" value={`${event.sjbitSeatsTaken} / ${event.externalSeatsTaken}`} />
          </div>
          <Panel title="Registration & seat limits" className="mb-6"><SettingsForm event={event} /></Panel>
        </>
      )}
      <Panel title="Event details"><EventForm event={event} /></Panel>
    </>
  );
}
