import { requireAdminPage } from "@/lib/auth";
import { resolveAdminEvent } from "@/lib/admin-event";
import { prisma } from "@/lib/db";
import { AdminHeader } from "@/components/admin/ui";
import { EventPicker } from "@/components/admin/event-picker";
import { CheckInConsole } from "./console";

export default async function CheckInPage({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  await requireAdminPage("VOLUNTEER");
  const { event, events } = await resolveAdminEvent((await searchParams).event);
  if (!event) return <AdminHeader title="Check-in" description="No events with registration yet." />;
  const [checkedIn, confirmed] = await Promise.all([
    prisma.registration.count({ where: { eventId: event.id, status: "CHECKED_IN" } }),
    prisma.registration.count({ where: { eventId: event.id, status: "CONFIRMED" } }),
  ]);
  return (
    <>
      <AdminHeader title="Check-in" description={`${event.title} · ${checkedIn} checked in · ${confirmed} confirmed still to arrive`}>
        <EventPicker events={events} value={event.id} />
      </AdminHeader>
      <CheckInConsole eventId={event.id} />
    </>
  );
}
