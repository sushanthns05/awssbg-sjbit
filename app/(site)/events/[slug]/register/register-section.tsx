"use client";

import Link from "next/link";
import { useSeat } from "@/components/site/live-data";
import { RegistrationForm } from "./registration-form";

const CLOSED = {
  disabled: "This event has no registration",
  closed: "Registrations are closed",
  not_yet: "Registrations haven't opened yet",
  ended: "This event has ended",
  full: "All seats are taken",
} as const;

/** Shows the form while registration is open (live), otherwise why it's closed. */
export function RegisterSection({ slug, meetupUrl }: { slug: string; meetupUrl: string }) {
  const seat = useSeat(slug);
  if (seat?.state.open) return <RegistrationForm slug={slug} meetupUrl={meetupUrl} waitlist={seat.state.mode === "waitlist"} />;
  return (
    <div className="glass p-10 text-center">
      <h2 className="text-2xl font-semibold">{CLOSED[seat && !seat.state.open ? seat.state.reason : "closed"]}</h2>
      <p className="mt-3 text-muted">
        Already applied?{" "}
        <Link href={`/events/${slug}/status`} className="font-medium text-accent hover:underline">
          Check your status
        </Link>
        .
      </p>
    </div>
  );
}
