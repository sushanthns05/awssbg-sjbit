import { requireAdminPage } from "@/lib/auth";
import { resolveAdminEvent } from "@/lib/admin-event";
import { listAllForEvent } from "@/lib/repo/registrations";
import { seatsLeft } from "@/lib/domain/event";
import { AdminHeader } from "@/components/admin/ui";
import { EventPicker } from "@/components/admin/event-picker";
import { CheckInConsole } from "@/components/checkin/check-in-console";

export default async function CheckInPage({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  await requireAdminPage("VOLUNTEER");
  const { event, events } = await resolveAdminEvent((await searchParams).event);
  if (!event) return <AdminHeader title="Check-in" description="No events with registration yet." />;
  const regs = await listAllForEvent(event.id, ["CHECKED_IN", "CONFIRMED"]);
  const checkedIn = regs.filter((r) => r.status === "CHECKED_IN").length;
  const confirmed = regs.length - checkedIn;
  return (
    <>
      <AdminHeader title="Check-in" description={`${event.title} · ${checkedIn} checked in · ${confirmed} confirmed still to arrive · ${seatsLeft(event)} free seat${seatsLeft(event) === 1 ? "" : "s"}`}>
        <EventPicker events={events} value={event.id} />
      </AdminHeader>
      <CheckInConsole eventId={event.id} freeSeats={seatsLeft(event)} />
    </>
  );
}
