"use client";

import { useEffect, useState } from "react";
import type { RegistrationState } from "@/lib/domain/event";

type Info = { capacity: number; seatsLeft: number; state: RegistrationState };

/** Seats-left meter that refreshes every 20 s (and when the tab regains focus). */
export function LiveSeats({ slug, initial }: { slug: string; initial: Info }) {
  const [info, setInfo] = useState(initial);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch(`/api/events/${slug}/seats`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: Info | null) => alive && d && setInfo(d))
        .catch(() => undefined);
    const id = setInterval(load, 20_000);
    window.addEventListener("focus", load);
    return () => {
      alive = false;
      clearInterval(id);
      window.removeEventListener("focus", load);
    };
  }, [slug]);

  const pct = info.capacity ? Math.round(((info.capacity - info.seatsLeft) / info.capacity) * 100) : 100;
  const low = info.seatsLeft > 0 && info.seatsLeft <= Math.max(5, info.capacity * 0.1);
  return (
    <div aria-live="polite">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-display text-3xl font-semibold tabular-nums">
          {info.seatsLeft}
          <span className="ml-1 text-base font-normal text-muted">/ {info.capacity} seats left</span>
        </p>
        <span className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-widest text-muted">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> Live
        </span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-fg/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Seats taken">
        <div className="h-full rounded-full bg-gradient-to-r from-brand to-violet-glow transition-all duration-700" style={{ width: `${pct}%` }} />
      </div>
      {info.seatsLeft === 0 && info.state.open && <p className="mt-2 text-sm font-medium text-amber-700 dark:text-amber-300">All seats are taken — new applications join the waitlist.</p>}
      {low && <p className="mt-2 text-sm font-medium text-accent">Filling fast.</p>}
    </div>
  );
}
