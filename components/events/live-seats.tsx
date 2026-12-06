"use client";

import { PHASE, RegistrationPill, showsSeats, useRegistration } from "./live-bits";

/**
 * Registration status and seats-left meter, kept live by <LiveProvider>. The seat count only shows
 * while it means something (open, waitlist or full); otherwise it says why registrations aren't taken.
 */
export function LiveSeats({ slug }: { slug: string }) {
  const { seat: info, phase } = useRegistration(slug);
  if (!info || !phase) return null;

  if (!showsSeats(phase)) {
    return (
      <div aria-live="polite">
        <div className="flex items-start justify-between gap-3">
          <p className="font-display text-2xl font-semibold">{PHASE[phase].title}</p>
          <RegistrationPill slug={slug} className="shrink-0" />
        </div>
        {phase === "closed" || phase === "not_yet" ? (
          <p className="mt-2 text-sm text-muted">{info.capacity} seats. Watch this page or our socials for when registrations open.</p>
        ) : null}
      </div>
    );
  }

  const pct = info.capacity ? Math.round(((info.capacity - info.seatsLeft) / info.capacity) * 100) : 100;
  const low = phase === "open" && info.seatsLeft <= Math.max(5, info.capacity * 0.1);
  return (
    <div aria-live="polite">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-display text-3xl font-semibold tabular-nums">
          {info.seatsLeft}
          <span className="ml-1 text-base font-normal text-muted">/ {info.capacity} seats left</span>
        </p>
        <RegistrationPill slug={slug} className="shrink-0" />
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-fg/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Seats taken">
        <div className="h-full rounded-full bg-gradient-to-r from-brand to-violet-glow transition-all duration-700" style={{ width: `${pct}%` }} />
      </div>
      {phase === "waitlist" && <p className="mt-2 text-sm font-medium text-amber-700 dark:text-amber-300">All seats are taken — new applications join the waitlist.</p>}
      {phase === "full" && <p className="mt-2 text-sm font-medium text-muted">All seats are taken and the waitlist is closed.</p>}
      {low && <p className="mt-2 text-sm font-medium text-accent">Filling fast.</p>}
    </div>
  );
}
