import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, MapPin } from "lucide-react";
import { Section } from "@/components/ui/section";
import { LiveSeats } from "@/components/events/live-seats";
import { getEventBySlug } from "@/lib/repo/events";
import { publicSeatInfo, venueLine } from "@/lib/domain/event";
import { formatDate, formatTime } from "@/lib/format";
import { site } from "@/content/site";
import { RegistrationForm } from "./registration-form";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const e = await getEventBySlug((await params).slug);
  return { title: e ? `Register: ${e.title}` : "Register", robots: { index: false } };
}

export default async function RegisterPage({ params }: Props) {
  const event = await getEventBySlug((await params).slug);
  if (!event || !event.published || !event.hasRegistration) notFound();
  const seat = publicSeatInfo(event);

  return (
    <Section className="pt-28 sm:pt-36">
      <Link href={`/events/${event.slug}`} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
        <ArrowLeft className="h-4 w-4" /> {event.title}
      </Link>
      <div className="mt-6 grid gap-10 lg:grid-cols-[1fr_320px]">
        <div>
          <h1 className="text-4xl font-semibold sm:text-5xl">Register for {event.title}</h1>
          <p className="mt-3 text-lg text-muted">Takes about 3 minutes. Fields marked <span className="text-accent">*</span> are required.</p>
          <div className="mt-10">
            {seat.state.open ? (
              <RegistrationForm slug={event.slug} meetupUrl={event.meetupUrl ?? site.meetupUrl} waitlist={seat.state.mode === "waitlist"} />
            ) : (
              <div className="glass p-10 text-center">
                <h2 className="text-2xl font-semibold">
                  {{ disabled: "This event has no registration", closed: "Registrations are closed", not_yet: "Registrations haven't opened yet", ended: "This event has ended", full: "All seats are taken" }[seat.state.reason]}
                </h2>
                <p className="mt-3 text-muted">
                  Already applied? <Link href={`/events/${event.slug}/status`} className="font-medium text-accent hover:underline">Check your status</Link>.
                </p>
              </div>
            )}
          </div>
        </div>
        <aside className="h-fit space-y-5 lg:sticky lg:top-28">
          <div className="glass space-y-5 p-6">
            <LiveSeats slug={event.slug} initial={seat} />
            <ul className="space-y-2 border-t border-line/70 pt-4 text-sm text-muted">
              <li className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-accent" /> {formatDate(event.startsAt)}, {formatTime(event.startsAt)} – {formatTime(event.endsAt)} IST</li>
              <li className="flex items-center gap-2"><MapPin className="h-4 w-4 shrink-0 text-accent" /> {venueLine(event)}</li>
            </ul>
          </div>
          <p className="px-1 text-sm text-muted">
            Already applied? <Link href={`/events/${event.slug}/status`} className="font-medium text-accent hover:underline">Check your status</Link>
          </p>
        </aside>
      </div>
    </Section>
  );
}
