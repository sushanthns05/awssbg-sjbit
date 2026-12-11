import { redirect } from "next/navigation";
import { getDoorSession } from "@/lib/checkin-session";
import { resolveAdminEvent } from "@/lib/admin-event";
import { listAllForEvent } from "@/lib/repo/registrations";
import { seatsLeft } from "@/lib/domain/event";
import { Logo } from "@/components/site/logo";
import { EventPicker } from "@/components/admin/event-picker";
import { CheckInConsole } from "@/components/checkin/check-in-console";
import { SignOutButton } from "./sign-out-button";

export const dynamic = "force-dynamic";

export default async function DoorCheckInPage({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  const door = await getDoorSession();
  if (!door) redirect("/checkin/login");
  const { event, events } = await resolveAdminEvent((await searchParams).event);
  const regs = event ? await listAllForEvent(event.id, ["CHECKED_IN", "CONFIRMED"]) : [];
  const checkedIn = regs.filter((r) => r.status === "CHECKED_IN").length;
  const free = event ? seatsLeft(event) : 0;

  return (
    <main className="container py-6 sm:py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <Logo />
        <div className="flex items-center gap-3 text-sm">
          <span className="text-muted">
            Signed in as <strong className="text-fg">{door.username}</strong>
          </span>
          <SignOutButton />
        </div>
      </header>

      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Door check-in</h1>
          {event ? (
            <p className="mt-1 text-muted">
              {event.title} · {checkedIn} checked in · {regs.length - checkedIn} confirmed still to arrive · {free} free seat{free === 1 ? "" : "s"}
            </p>
          ) : (
            <p className="mt-1 text-muted">No event has registration yet.</p>
          )}
        </div>
        {event && <EventPicker events={events} value={event.id} />}
      </div>

      {event && <CheckInConsole eventId={event.id} freeSeats={free} mode="door" />}
    </main>
  );
}
