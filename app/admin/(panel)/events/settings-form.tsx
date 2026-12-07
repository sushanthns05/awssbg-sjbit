"use client";

import type { Event } from "@prisma/client";
import { ActionForm, Check, Input } from "@/components/admin/form-shell";
import { eventSettingsAction } from "../../actions";
import { toIstInputValue } from "@/lib/format";

export function SettingsForm({ event }: { event: Event }) {
  return (
    <ActionForm action={eventSettingsAction.bind(null, event.id)} submitLabel="Save registration settings" className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <Input label="Total seat capacity" name="capacity" type="number" min={0} defaultValue={event.capacity} required hint={`${event.seatsTaken} seats currently taken`} />
        <Input label="SJBIT quota (optional)" name="sjbitQuota" type="number" min={0} defaultValue={event.sjbitQuota ?? ""} hint={`${event.sjbitSeatsTaken} used · blank = no separate quota`} />
        <Input label="Outside-college quota (optional)" name="externalQuota" type="number" min={0} defaultValue={event.externalQuota ?? ""} hint={`${event.externalSeatsTaken} used · blank = no separate quota`} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Registration opens (IST, optional)" name="registrationOpensAt" type="datetime-local" defaultValue={toIstInputValue(event.registrationOpensAt)} />
        <Input label="Registration closes (IST, optional)" name="registrationClosesAt" type="datetime-local" defaultValue={toIstInputValue(event.registrationClosesAt)} />
        <Input label="Meetup RSVP deadline after approval (hours)" name="meetupConfirmHours" type="number" min={1} defaultValue={event.meetupConfirmHours ?? ""} hint="Unconfirmed approvals expire and free the seat. Blank = never." />
        <Input label="Reminder after approval (hours)" name="reminderHours" type="number" min={1} defaultValue={event.reminderHours} />
      </div>
      <div className="flex flex-wrap gap-6">
        <Check name="registrationOpen" label="Registrations open" defaultChecked={event.registrationOpen} />
        <Check name="waitlistEnabled" label="Waitlist when full" defaultChecked={event.waitlistEnabled} hint="Off = form closes when seats run out" />
      </div>
      <fieldset className="space-y-4 rounded-xl border border-line p-4">
        <legend className="px-1 text-sm font-semibold">Smart waitlist</legend>
        <div className="flex flex-wrap gap-6">
          <Check name="autoPromote" label="Auto-offer freed seats to the waitlist" defaultChecked={event.autoPromote} hint="In waitlist order, with a timed claim link. Off = you promote by hand." />
          <Check name="selfRelease" label={`"Release my seat" on the status page`} defaultChecked={event.selfRelease} hint="Approved/confirmed attendees can give their seat back until the start." />
          <Check name="noShowRelease" label="Event-day no-show release" defaultChecked={event.noShowRelease} hint="Confirmed but not checked in by the time below → No-show; seats go to people waiting at the venue." />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Claim window (minutes)" name="claimWindowMinutes" type="number" min={15} max={10080} defaultValue={event.claimWindowMinutes} required hint="How long an offered seat is held. Offers never run past the start." />
          <Input
            label="Release unclaimed seats at (IST)"
            name="noShowReleaseAt"
            type="datetime-local"
            defaultValue={toIstInputValue(event.noShowReleaseAt)}
            hint={event.noShowReleasedAt ? `Already ran at ${toIstInputValue(event.noShowReleasedAt).replace("T", " ")} IST` : "Blank = 15 minutes after the start."}
          />
        </div>
      </fieldset>
      <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
        <Check name="overrideCapacity" label="Override: allow capacity/quota below seats already approved" hint="Nobody loses their seat; new approvals stop until enough seats free up." />
      </div>
    </ActionForm>
  );
}
