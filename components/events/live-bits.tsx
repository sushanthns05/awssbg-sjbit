"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { useSeat, type SeatInfo } from "@/components/site/live-data";
import { cn } from "@/lib/utils";

/**
 * Every public place that shows registration status reads it from here, so the banner, seat meter,
 * buttons and header can never disagree. The state itself is computed on the server
 * (registrationState in lib/domain/event.ts) and kept live by <LiveProvider>.
 */
export type Phase = "open" | "waitlist" | "full" | "closed" | "not_yet" | "ended" | "disabled";

export function phaseOf(s: SeatInfo | undefined): Phase | undefined {
  if (!s) return undefined;
  if (s.state.open) return s.state.mode === "waitlist" ? "waitlist" : "open";
  return s.state.reason;
}

/** True while the event takes applications (seats or waitlist). */
export const isTakingApplications = (p: Phase | undefined) => p === "open" || p === "waitlist";
/** True when a seat count means something to visitors. */
export const showsSeats = (p: Phase | undefined) => p === "open" || p === "waitlist" || p === "full";

export const PHASE: Record<Phase, { badge: string; title: string; tone: "live" | "warn" | "muted" }> = {
  open: { badge: "Open", title: "Registrations are open", tone: "live" },
  waitlist: { badge: "Waitlist", title: "Seats are full — the waitlist is open", tone: "warn" },
  full: { badge: "Full", title: "All seats are taken", tone: "muted" },
  closed: { badge: "Closed", title: "Registrations are closed", tone: "muted" },
  not_yet: { badge: "Soon", title: "Registrations open soon", tone: "muted" },
  ended: { badge: "Ended", title: "This event has ended", tone: "muted" },
  disabled: { badge: "Free entry", title: "No registration needed", tone: "muted" },
};

export function useRegistration(slug: string) {
  const seat = useSeat(slug);
  return { seat, phase: phaseOf(seat) };
}

/** Small status pill: a pulsing green dot only while registrations are actually open. */
export function RegistrationPill({ slug, className, long = false }: { slug: string; className?: string; long?: boolean }) {
  const { phase } = useRegistration(slug);
  if (!phase) return null;
  const meta = PHASE[phase];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] uppercase tracking-widest",
        meta.tone === "live" && "border-emerald-500/40 text-emerald-700 dark:text-emerald-300",
        meta.tone === "warn" && "border-amber-500/40 text-amber-700 dark:text-amber-300",
        meta.tone === "muted" && "border-line text-muted",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          meta.tone === "live" && "animate-pulse bg-emerald-500",
          meta.tone === "warn" && "bg-amber-500",
          meta.tone === "muted" && "bg-muted/60",
        )}
      />
      {long ? meta.title : meta.badge}
    </span>
  );
}

/** "42 of 180 seats left" while seats matter; otherwise the reason registrations aren't taken. */
export function SeatsLeftText({ slug, withTotal = false }: { slug: string; withTotal?: boolean }) {
  const { seat, phase } = useRegistration(slug);
  if (!seat || !phase) return null;
  if (!showsSeats(phase)) return <>{PHASE[phase].title}</>;
  return (
    <>
      {seat.seatsLeft}
      {withTotal ? ` of ${seat.capacity}` : ""} seats left
    </>
  );
}

/** "Register" / "Join waitlist" button while registration is open; otherwise `closed` (or nothing). */
export function RegisterButton({
  slug,
  labels = { register: "Register", waitlist: "Join waitlist" },
  closed = null,
  ...props
}: Omit<ButtonProps, "asChild"> & { slug: string; labels?: { register: string; waitlist: string }; closed?: React.ReactNode }) {
  const { phase } = useRegistration(slug);
  if (!isTakingApplications(phase)) return <>{closed}</>;
  return (
    <Button asChild {...props}>
      <Link href={`/events/${slug}/register`}>
        {phase === "waitlist" ? labels.waitlist : labels.register} <ArrowUpRight className="h-4 w-4" />
      </Link>
    </Button>
  );
}

/**
 * The header's call to action: "Register" / "Join waitlist" while applications are open,
 * otherwise a plain link to the event page.
 */
export function EventCta({ slug, short, long, ...props }: Omit<ButtonProps, "asChild"> & { slug: string; short?: boolean; long?: boolean }) {
  const { phase } = useRegistration(slug);
  const taking = isTakingApplications(phase);
  const label = taking ? (phase === "waitlist" ? "Join waitlist" : "Register") : "Launch Event";
  return (
    <Button asChild variant={taking ? "primary" : "secondary"} {...props}>
      <Link href={taking ? `/events/${slug}/register` : `/events/${slug}`}>
        {long ? (taking ? `${label} for the Launch Event` : "See the Launch Event") : label}
        {!short && <ArrowUpRight className="h-4 w-4" />}
      </Link>
    </Button>
  );
}
