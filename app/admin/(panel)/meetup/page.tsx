import { requireAdminPage } from "@/lib/auth";
import { resolveAdminEvent } from "@/lib/admin-event";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { EventPicker } from "@/components/admin/event-picker";
import { MeetupImporter } from "./importer";

export default async function MeetupPage({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  await requireAdminPage("SUPERADMIN");
  const { event, events } = await resolveAdminEvent((await searchParams).event);
  if (!event) return <AdminHeader title="Meetup import" description="No events with registration yet." />;
  return (
    <>
      <AdminHeader title="Meetup import" description={`Verify RSVPs for ${event.title} from a Meetup attendee export.`}>
        <EventPicker events={events} value={event.id} />
      </AdminHeader>
      <Panel title="How it works" className="mb-6">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
          <li>On Meetup, open the event → <em>Attendees</em> → <em>Download</em> (CSV). Meetup has no free API for this, so we use the export.</li>
          <li>Upload it below and click <strong>Preview</strong>. Rows are matched by email, then by the Meetup name/email applicants gave us, then by exact full name.</li>
          <li>Click <strong>Apply</strong>: matched <em>Approved</em> applicants become <em>Confirmed</em> (QR ticket emailed). Matched pending/waitlisted applicants are stored as verified and confirmed automatically when approved.</li>
          <li>Resolve unmatched or ambiguous rows by hand from Applications (tick &quot;Meetup RSVP verified&quot;).</li>
        </ol>
      </Panel>
      <MeetupImporter eventId={event.id} />
    </>
  );
}
