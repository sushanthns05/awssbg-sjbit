"use client";

import { ArrowUpRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DeletedPerson } from "@/app/admin/actions";

/**
 * Shown after deleting registrations: Meetup has no API for removing RSVPs, so this lists who to
 * remove by hand (Meetup → event → Attendees) with a link straight to the Meetup page.
 */
export function MeetupCleanup({ people, meetupUrl, onClose }: { people: DeletedPerson[]; meetupUrl: string; onClose: () => void }) {
  if (people.length === 0) return null;
  return (
    <div role="status" className="rounded-2xl border-2 border-amber-500/50 bg-amber-500/10 p-4 text-sm">
      <div className="flex items-start justify-between gap-3">
        <p className="font-semibold">
          Deleted here. Now remove {people.length === 1 ? "this person" : `these ${people.length} people`} on Meetup too:
        </p>
        <button type="button" onClick={onClose} aria-label="Dismiss" className="rounded p-1 hover:bg-fg/10">
          <X className="h-4 w-4" />
        </button>
      </div>
      <ul className="mt-2 max-h-48 list-disc space-y-0.5 overflow-y-auto pl-5">
        {people.map((p, i) => (
          <li key={i}>
            <strong>{p.meetup}</strong> <span className="text-muted">({p.name}{p.meetupVerified ? ", RSVP was verified" : ""})</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-muted">On Meetup: open the event → <em>Attendees</em> → find the name → <em>Remove</em> (or change their RSVP to &quot;Not going&quot;).</p>
      <Button asChild size="sm" variant="secondary" className="mt-3">
        <a href={meetupUrl} target="_blank" rel="noopener noreferrer">Open Meetup <ArrowUpRight className="h-4 w-4" /></a>
      </Button>
    </div>
  );
}
