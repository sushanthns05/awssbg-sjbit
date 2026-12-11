import Link from "next/link";
import { requireAdminPage } from "@/lib/auth";
import { isVolunteeringOpen } from "@/lib/services/volunteers";
import { listEventsWithRegistration } from "@/lib/repo/events";
import { registrationState, type RegistrationState } from "@/lib/domain/event";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/action-button";
import { Badge } from "@/components/ui/badge";
import { disableCheckinLoginAction, setRegistrationOpenAction, setVolunteeringOpenAction, signOutCheckinDevicesAction } from "../../actions";
import { getCheckinLogin } from "@/lib/checkin-auth";
import { apiUrl } from "@/lib/utils";
import { formatDateTime } from "@/lib/format";
import { CheckinLoginForm } from "./checkin-login-form";

/** Why the public form is shut even though the switch is on. */
const CLOSED_BECAUSE: Record<Exclude<RegistrationState, { open: true }>["reason"], string> = {
  disabled: "registration is turned off for this event",
  closed: "the closing date set in the event's registration settings has passed",
  not_yet: "the opening date set in the event's registration settings hasn't arrived yet",
  ended: "the event has ended",
  full: "all seats are taken and the waitlist is off",
};

export default async function SettingsAdmin() {
  await requireAdminPage("SUPERADMIN");
  const [volunteerOpen, events, door] = await Promise.all([isVolunteeringOpen(), listEventsWithRegistration(), getCheckinLogin()]);
  const doorUrl = apiUrl("/checkin");
  return (
    <>
      <AdminHeader title="Settings" description="Site-wide switches. Changes show on the public site within a minute." />

      <Panel title="Event registration" className="mb-6">
        {events.length === 0 && <p className="text-sm text-muted">No event has registration turned on.</p>}
        <ul className="divide-y divide-line">
          {events.map((e) => {
            const state = registrationState(e);
            const on = e.registrationOpen;
            return (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0">
                <div>
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {e.title} <Badge tone={on ? "success" : "neutral"}>{on ? "Open" : "Closed"}</Badge>
                  </p>
                  <p className="mt-1 text-sm text-muted">
                    {on && !state.open
                      ? `Switched on, but the form is still shut because ${CLOSED_BECAUSE[state.reason]}.`
                      : on
                        ? "People can register on the event page."
                        : "The event page shows “registration closed”. Existing registrations aren't affected."}{" "}
                    <Link href={`/admin/events/${e.id}`} className="text-accent underline">Seats and dates</Link>
                  </p>
                </div>
                <ActionButton
                  variant={on ? "secondary" : "primary"}
                  action={setRegistrationOpenAction.bind(null, e.id, !on)}
                  confirm={on ? `Close registration for ${e.title}?` : `Open registration for ${e.title}?`}
                >
                  {on ? "Close registration" : "Open registration"}
                </ActionButton>
              </li>
            );
          })}
        </ul>
      </Panel>

      <Panel title="Volunteer applications">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 font-medium">
              The volunteer form is <Badge tone={volunteerOpen ? "success" : "neutral"}>{volunteerOpen ? "Open" : "Closed"}</Badge>
            </p>
            <p className="mt-1 text-sm text-muted">
              When closed, /volunteer shows a “closed” notice instead of the form and the volunteer call-outs are hidden. Applications so far stay in{" "}
              <Link href="/admin/volunteers" className="text-accent underline">Volunteers</Link>.
            </p>
          </div>
          <ActionButton
            variant={volunteerOpen ? "secondary" : "primary"}
            action={setVolunteeringOpenAction.bind(null, !volunteerOpen)}
            confirm={volunteerOpen ? "Close volunteer applications?" : undefined}
          >
            {volunteerOpen ? "Close applications" : "Open applications"}
          </ActionButton>
        </div>
      </Panel>

      <Panel title="Door check-in login" className="mt-6">
        <p className="text-sm text-muted">
          A separate login for the people scanning tickets at the entrance. It opens only the ticket scanner at{" "}
          <a href={doorUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline">{doorUrl}</a>{" "}
          (scan, search by name, check in), never the admin dashboard. Check-ins are recorded as &ldquo;&lt;login ID&gt; (door check-in)&rdquo;.
        </p>
        <p className="mt-3 flex flex-wrap items-center gap-2 text-sm font-medium">
          {door ? (
            <>
              <Badge tone="success">On</Badge> Login ID <code className="rounded bg-fg/10 px-1.5 py-0.5">{door.username}</code>
              <span className="font-normal text-muted">· last changed {formatDateTime(new Date(door.updatedAt))} by {door.updatedBy}</span>
            </>
          ) : (
            <>
              <Badge>Off</Badge> <span className="font-normal text-muted">Not set up yet: nobody can sign in to the door page.</span>
            </>
          )}
        </p>
        <div className="mt-5">
          <CheckinLoginForm username={door?.username ?? null} />
        </div>
        {door && (
          <div className="mt-5 flex flex-wrap gap-3 border-t border-line pt-5">
            <ActionButton variant="secondary" action={signOutCheckinDevicesAction} confirm="Sign out every phone using the door check-in login? They'll need the password again.">
              Sign out all door devices
            </ActionButton>
            <ActionButton variant="secondary" action={disableCheckinLoginAction} confirm="Turn off the door check-in login? Nobody can use the door page until you set it up again.">
              Turn off door login
            </ActionButton>
          </div>
        )}
      </Panel>
    </>
  );
}
