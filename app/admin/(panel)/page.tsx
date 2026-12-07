import Link from "next/link";
import { requireAdminPage } from "@/lib/auth";
import { resolveAdminEvent } from "@/lib/admin-event";
import { registrationStats } from "@/lib/repo/registrations";
import { seatsLeft } from "@/lib/domain/event";
import { STATUSES, statusMeta } from "@/lib/domain/status";
import { YEAR_LABELS } from "@/lib/validation";
import { formatEventWindow } from "@/lib/format";
import { AdminHeader, Panel, Stat } from "@/components/admin/ui";
import { BarList, DailyChart } from "@/components/admin/charts";
import { EventPicker } from "@/components/admin/event-picker";
import { ActionButton } from "@/components/admin/action-button";
import { NewMessages } from "@/components/admin/new-messages";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { reconcileSeatsAction, runJobsAction } from "../actions";
import { utmStats } from "@/lib/services/tracking";
import { QrCode } from "lucide-react";

export default async function Overview({ searchParams }: { searchParams: Promise<{ event?: string; denied?: string }> }) {
  const admin = await requireAdminPage();
  const sp = await searchParams;
  const { event, events } = await resolveAdminEvent(sp.event);
  const messages = admin.role === "SUPERADMIN" ? <NewMessages /> : null;
  if (!event) {
    return (
      <>
        {messages}
        <AdminHeader title="Overview" description="No events with registration yet. Create one under Events & seats." />
      </>
    );
  }
  const [s, utm] = await Promise.all([registrationStats(event.id), utmStats()]);
  const qrVisits = utm.sources.find((x) => x.source === "qr");
  const n = (k: keyof typeof s.byStatus) => s.byStatus[k] ?? 0;
  const total = Object.values(s.byStatus).reduce((a, b) => a + (b ?? 0), 0);

  return (
    <>
      {sp.denied && <p role="alert" className="mb-6 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm">That page is for superadmins only.</p>}
      {messages}
      <AdminHeader title="Overview" description={`${event.title} · ${formatEventWindow(event.startsAt, event.endsAt)}`}>
        <EventPicker events={events} value={event.id} />
        <Badge tone={event.registrationOpen ? "success" : "neutral"}>{event.registrationOpen ? "Registration open" : "Registration closed"}</Badge>
      </AdminHeader>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Applications" value={total} sub={`${n("PENDING_REVIEW")} awaiting review`} />
        <Stat label="Seats" value={`${event.seatsTaken}/${event.capacity}`} sub={`${seatsLeft(event)} remaining`} tone="brand" />
        <Stat label="Approved (not RSVP'd)" value={n("APPROVED")} sub="Need Meetup RSVP" tone="warn" />
        <Stat label="Confirmed" value={n("CONFIRMED") + n("CHECKED_IN")} sub={`${n("CHECKED_IN")} checked in`} tone="success" />
        <Stat label="Waitlist" value={n("WAITLISTED")} sub={n("OFFERED") ? `${n("OFFERED")} seat offer(s) open` : undefined} />
        <Stat label="Checked in" value={n("CHECKED_IN")} />
        <Stat label="Rejected / cancelled" value={n("REJECTED") + n("CANCELLED")} />
        <Stat label="No-shows" value={n("NO_SHOW")} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Panel title="Applications per day (last 3 weeks)"><DailyChart dates={s.createdAt} /></Panel>
        <Panel title="By status">
          <ul className="grid grid-cols-2 gap-2 text-sm">
            {STATUSES.map((st) => (
              <li key={st} className="flex items-center justify-between rounded-lg bg-fg/5 px-3 py-2">
                <Link href={`/admin/registrations?event=${event.id}&status=${st}`} className="hover:underline">{statusMeta[st].label.replace(" — RSVP on Meetup", "")}</Link>
                <span className="font-mono">{n(st)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel title="Registration QR" className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-3xl font-semibold">{qrVisits?.count ?? 0}</p>
            <p className="text-sm text-muted">
              visits from the promo QR (utm_source=qr)
              {qrVisits && qrVisits.media.length > 0 && <> · {qrVisits.media.map((m) => `${m.medium}: ${m.count}`).join(", ")}</>}
            </p>
            {utm.sources.length > (qrVisits ? 1 : 0) && (
              <p className="mt-1 text-xs text-muted">
                All tagged visits: {utm.total} ({utm.sources.map((x) => `${x.source}: ${x.count}`).join(", ")})
              </p>
            )}
          </div>
          <Button asChild variant="secondary" size="sm">
            <a href={`/events/${event.slug}/qr`} target="_blank" rel="noopener noreferrer">
              <QrCode className="h-4 w-4" /> Download promo QR
            </a>
          </Button>
        </div>
      </Panel>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Panel title="By college"><BarList label="Applications by college" data={s.byCollege} /></Panel>
        <Panel title="By year"><BarList label="Applications by year" data={s.byYear.map((y) => ({ ...y, label: YEAR_LABELS[y.label as keyof typeof YEAR_LABELS] ?? y.label }))} /></Panel>
        <Panel title="By branch"><BarList label="Applications by branch" data={s.byDept} /></Panel>
      </div>

      {admin.role === "SUPERADMIN" && (
        <Panel title="Maintenance" className="mt-6">
          <p className="mb-4 text-sm text-muted">
            Reminders go out {event.reminderHours} h after approval; unconfirmed approvals {event.meetupConfirmHours ? `expire after ${event.meetupConfirmHours} h` : "never expire"}. These run automatically via the cron endpoint; you can also run them now.
          </p>
          <div className="flex flex-wrap gap-3">
            <ActionButton variant="secondary" size="sm" action={runJobsAction}>Send reminders &amp; expire now</ActionButton>
            <ActionButton variant="secondary" size="sm" action={reconcileSeatsAction.bind(null, event.id)}>Recalculate seat counters</ActionButton>
            <Button asChild size="sm" variant="ghost"><Link href={`/admin/events/${event.id}`}>Change seat limit →</Link></Button>
          </div>
        </Panel>
      )}
    </>
  );
}
