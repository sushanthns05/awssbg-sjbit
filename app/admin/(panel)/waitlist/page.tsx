import Link from "next/link";
import { requireAdminPage } from "@/lib/auth";
import { resolveAdminEvent } from "@/lib/admin-event";
import { listAllForEvent } from "@/lib/repo/registrations";
import { seatsLeft } from "@/lib/domain/event";
import { formatDateTime } from "@/lib/format";
import { noShowReleaseTime, offerDeadline, waitlistQueue } from "@/lib/services/waitlist";
import { AdminHeader, Panel, Stat } from "@/components/admin/ui";
import { EventPicker } from "@/components/admin/event-picker";
import { ActionButton } from "@/components/admin/action-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cancelOfferAction, extendOfferAction, fillSeatsAction, offerSeatAction, requeueAction, runWaitlistJobAction } from "../../actions";

export const dynamic = "force-dynamic";

function timeLeft(until: Date, now: Date) {
  const min = Math.round((until.getTime() - now.getTime()) / 60_000);
  if (min <= 0) return "ended (expires on the next job run)";
  return min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min left` : `${min} min left`;
}

const On = ({ on }: { on: boolean }) => <Badge tone={on ? "success" : "neutral"}>{on ? "On" : "Off"}</Badge>;

export default async function WaitlistPage({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  await requireAdminPage("SUPERADMIN");
  const { event, events } = await resolveAdminEvent((await searchParams).event);
  if (!event) return <AdminHeader title="Waitlist" description="No events with registration yet." />;
  const now = new Date();
  const [queue, others] = await Promise.all([waitlistQueue(event.id), listAllForEvent(event.id, ["OFFERED", "EXPIRED"])]);
  const offers = others.filter((r) => r.status === "OFFERED").sort((a, b) => +(a.offerExpiresAt ?? 0) - +(b.offerExpiresAt ?? 0));
  const expired = others.filter((r) => r.status === "EXPIRED").sort((a, b) => +b.updatedAt - +a.updatedAt);
  const canOffer = !!offerDeadline(event, now);
  const free = seatsLeft(event);

  return (
    <>
      <AdminHeader title="Waitlist" description={`${event.title} · ${event.seatsTaken}/${event.capacity} seats held (offers included) · ${free} free`}>
        <EventPicker events={events} value={event.id} />
      </AdminHeader>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Waiting" value={queue.length} />
        <Stat label="Live offers" value={offers.length} tone="warn" />
        <Stat label="Free seats" value={free} tone="brand" />
        <Stat label="Expired offers" value={expired.length} />
      </div>

      <Panel title="Settings for this event" className="mt-6">
        <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="text-muted">Auto-offer freed seats</dt><dd className="mt-1"><On on={event.autoPromote} /></dd></div>
          <div><dt className="text-muted">Claim window</dt><dd className="mt-1 font-medium">{event.claimWindowMinutes} minutes</dd></div>
          <div><dt className="text-muted">&quot;Release my seat&quot;</dt><dd className="mt-1"><On on={event.selfRelease} /></dd></div>
          <div>
            <dt className="text-muted">No-show release</dt>
            <dd className="mt-1"><On on={event.noShowRelease} />{" "}
              {(event.noShowRelease || event.noShowReleasedAt) && (
                <span className="ml-1 text-xs text-muted">{event.noShowReleasedAt ? `ran ${formatDateTime(event.noShowReleasedAt)}` : `at ${formatDateTime(noShowReleaseTime(event))} IST`}</span>
              )}</dd>
          </div>
        </dl>
        <div className="mt-5 flex flex-wrap gap-3">
          <ActionButton size="sm" disabled={!canOffer || free === 0 || queue.length === 0} action={fillSeatsAction.bind(null, event.id)}>Offer all free seats now</ActionButton>
          <ActionButton size="sm" variant="secondary" action={runWaitlistJobAction}>Run waitlist job now</ActionButton>
          <Button asChild size="sm" variant="ghost"><Link href={`/admin/events/${event.id}`}>Change these settings →</Link></Button>
        </div>
        {!canOffer && event.endsAt > now && <p className="mt-3 text-sm text-muted">The event is about to start or has started: seats are no longer offered by email. Admit people waiting at the venue from Check-in.</p>}
      </Panel>

      <Panel title={`Live offers (${offers.length})`} className="mt-6">
        {offers.length === 0 ? (
          <p className="text-sm text-muted">No open offers right now.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Seats offered and waiting to be claimed</caption>
              <thead className="text-xs text-muted"><tr><th scope="col" className="py-2 pr-4">Applicant</th><th scope="col" className="py-2 pr-4">Offered</th><th scope="col" className="py-2 pr-4">Expires</th><th scope="col" className="py-2 pr-4">Meetup</th><th scope="col" className="py-2">Actions</th></tr></thead>
              <tbody className="divide-y divide-line">
                {offers.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 pr-4"><Link href={`/admin/registrations/${r.id}`} className="font-medium hover:underline">{r.fullName}</Link><p className="text-xs text-muted">{r.applicationCode}</p></td>
                    <td className="py-3 pr-4">{r.offeredAt ? formatDateTime(r.offeredAt) : "—"}</td>
                    <td className="py-3 pr-4">{r.offerExpiresAt ? <>{formatDateTime(r.offerExpiresAt)}<p className="text-xs text-muted">{timeLeft(r.offerExpiresAt, now)}{r.offerReminderSentAt ? " · reminder sent" : ""}</p></> : "—"}</td>
                    <td className="py-3 pr-4"><Badge tone={r.meetupVerifiedAt ? "success" : "neutral"}>{r.meetupVerifiedAt ? "Verified" : "Not yet"}</Badge></td>
                    <td className="py-3">
                      <div className="flex flex-wrap gap-2">
                        <ActionButton size="sm" variant="secondary" action={extendOfferAction.bind(null, r.id, 30)}>+30 min</ActionButton>
                        <ActionButton size="sm" variant="secondary" action={extendOfferAction.bind(null, r.id, 120)}>+2 h</ActionButton>
                        <ActionButton size="sm" variant="danger" confirm={`Withdraw the offer to ${r.fullName}? The seat goes to the next person.`} action={cancelOfferAction.bind(null, r.id)}>Cancel offer</ActionButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel title={`Waitlist in order (${queue.length})`} className="mt-6">
        {queue.length === 0 ? (
          <p className="text-sm text-muted">Nobody is on the waitlist.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Waitlisted applicants in the order seats are offered</caption>
              <thead className="text-xs text-muted"><tr><th scope="col" className="py-2 pr-4">#</th><th scope="col" className="py-2 pr-4">Applicant</th><th scope="col" className="py-2 pr-4">College</th><th scope="col" className="py-2 pr-4">Joined</th><th scope="col" className="py-2 pr-4">Meetup</th><th scope="col" className="py-2">Action</th></tr></thead>
              <tbody className="divide-y divide-line">
                {queue.map((r, i) => (
                  <tr key={r.id}>
                    <td className="py-3 pr-4 font-mono font-semibold">{i + 1}</td>
                    <td className="py-3 pr-4"><Link href={`/admin/registrations/${r.id}`} className="font-medium hover:underline">{r.fullName}</Link><p className="text-xs text-muted">{r.applicationCode}</p></td>
                    <td className="py-3 pr-4">{r.collegeName}</td>
                    <td className="py-3 pr-4">{formatDateTime(r.createdAt)}</td>
                    <td className="py-3 pr-4"><Badge tone={r.meetupVerifiedAt ? "success" : "neutral"}>{r.meetupVerifiedAt ? "Verified" : "Not yet"}</Badge></td>
                    <td className="py-3"><ActionButton size="sm" disabled={!canOffer || free === 0} confirm={`Offer a seat to ${r.fullName}? They get an email with a ${event.claimWindowMinutes}-minute claim link.`} action={offerSeatAction.bind(null, r.id)}>Offer seat</ActionButton></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {free === 0 && queue.length > 0 && <p className="mt-3 text-sm text-muted">No free seats: a seat must be released, removed or added (raise capacity) before anyone can be offered one.</p>}
      </Panel>

      <Panel title={`Expired offers (${expired.length})`} className="mt-6">
        {expired.length === 0 ? (
          <p className="text-sm text-muted">No expired offers.</p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {expired.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <Link href={`/admin/registrations/${r.id}`} className="font-medium hover:underline">{r.fullName}</Link>
                  <p className="text-xs text-muted">{r.applicationCode} · {r.statusReason ?? "Expired"} · {formatDateTime(r.updatedAt)}</p>
                </div>
                <ActionButton size="sm" variant="secondary" action={requeueAction.bind(null, r.id)}>Back on the waitlist</ActionButton>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
