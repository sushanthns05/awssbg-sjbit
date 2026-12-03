"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { useSeat } from "@/components/site/live-data";

const CLOSED_TEXT = {
  disabled: "No registration needed.",
  closed: "Registrations are closed.",
  not_yet: "Registrations open soon.",
  ended: "This event has ended.",
  full: "All seats are taken.",
} as const;

export function SeatsLeftText({ slug, withTotal = false }: { slug: string; withTotal?: boolean }) {
  const s = useSeat(slug);
  if (!s) return null;
  return (
    <>
      {s.seatsLeft}
      {withTotal ? ` of ${s.capacity}` : ""} seats left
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
  const s = useSeat(slug);
  if (!s?.state.open) return <>{closed}</>;
  return (
    <Button asChild {...props}>
      <Link href={`/events/${slug}/register`}>
        {s.state.mode === "waitlist" ? labels.waitlist : labels.register} <ArrowUpRight className="h-4 w-4" />
      </Link>
    </Button>
  );
}

export function ClosedNotice({ slug, className }: { slug: string; className?: string }) {
  const s = useSeat(slug);
  if (!s || s.state.open) return null;
  return <p className={className}>{CLOSED_TEXT[s.state.reason]}</p>;
}
