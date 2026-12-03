import Link from "next/link";
import { requireAdminPage } from "@/lib/auth";
import { listAllEvents } from "@/lib/repo/events";
import { formatShortDate } from "@/lib/format";
import { AdminHeader } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default async function EventsAdmin() {
  await requireAdminPage("SUPERADMIN");
  const events = await listAllEvents();
  return (
    <>
      <AdminHeader title="Events & seats" description="Edit event details, seat limits and registration windows.">
        <Button asChild><Link href="/admin/events/new">New event</Link></Button>
      </AdminHeader>
      <div className="glass divide-y divide-line">
        {events.map((e) => (
          <Link key={e.id} href={`/admin/events/${e.id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-fg/[0.03]">
            <div>
              <p className="font-medium">{e.title}</p>
              <p className="text-xs text-muted">{formatShortDate(e.startsAt)} · /events/{e.slug}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {e.hasRegistration && <span className="font-mono">{e.seatsTaken}/{e.capacity} seats</span>}
              {e.featured && <Badge tone="brand">Featured</Badge>}
              {!e.published && <Badge>Draft</Badge>}
              {e.hasRegistration && <Badge tone={e.registrationOpen ? "success" : "neutral"}>{e.registrationOpen ? "Open" : "Closed"}</Badge>}
            </div>
          </Link>
        ))}
        {events.length === 0 && <p className="p-8 text-center text-muted">No events yet.</p>}
      </div>
    </>
  );
}
