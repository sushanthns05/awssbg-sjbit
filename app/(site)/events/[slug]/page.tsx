import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, CalendarDays, CalendarPlus, Clock, MapPin, Search } from "lucide-react";
import { Section } from "@/components/ui/section";
import { Reveal } from "@/components/motion/reveal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Countdown } from "@/components/home/countdown";
import { LiveSeats } from "@/components/events/live-seats";
import { TwoStepRule } from "@/components/events/two-steps";
import { getEventBySlug } from "@/lib/repo/events";
import { eventAgenda, eventTags, publicSeatInfo } from "@/lib/domain/event";
import { formatDate, formatTime } from "@/lib/format";
import { site } from "@/content/site";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const e = await getEventBySlug((await params).slug);
  if (!e) return { title: "Event not found" };
  return { title: e.title, description: `${e.tagline} ${formatDate(e.startsAt)}, ${formatTime(e.startsAt)} IST at ${e.venue}.`, openGraph: { title: e.title, description: e.tagline } };
}

export default async function EventPage({ params }: Props) {
  const event = await getEventBySlug((await params).slug);
  if (!event || !event.published) notFound();
  const seat = publicSeatInfo(event);
  const agenda = eventAgenda(event);
  const venueDetail = event.venueDetail && !event.venueDetail.startsWith("TODO") ? event.venueDetail : null;
  const upcoming = event.endsAt > new Date();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    description: event.description,
    startDate: event.startsAt.toISOString(),
    endDate: event.endsAt.toISOString(),
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    eventStatus: "https://schema.org/EventScheduled",
    location: { "@type": "Place", name: event.venue, address: site.address.lines.join(", ") },
    organizer: { "@type": "Organization", name: site.name },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <div className="relative overflow-hidden border-b border-line/60">
        <div className="bg-grid mask-fade pointer-events-none absolute inset-0" aria-hidden />
        <div className="pointer-events-none absolute -top-40 right-0 h-96 w-96 rounded-full bg-brand/20 blur-3xl" aria-hidden />
        <div className="container relative grid gap-12 pb-16 pt-32 sm:pt-40 lg:grid-cols-[1.4fr_1fr]">
          <Reveal>
            <div className="flex flex-wrap gap-2">{eventTags(event).map((t) => <Badge key={t} tone="brand">{t}</Badge>)}</div>
            <h1 className="mt-5 text-4xl font-semibold leading-[1.05] sm:text-6xl">{event.title}</h1>
            <p className="mt-4 text-xl text-muted">{event.tagline}</p>
            <ul className="mt-8 space-y-3 text-[15px]">
              <li className="flex items-center gap-3"><CalendarDays className="h-5 w-5 text-accent" />{formatDate(event.startsAt)}</li>
              <li className="flex items-center gap-3"><Clock className="h-5 w-5 text-accent" />{formatTime(event.startsAt)} – {formatTime(event.endsAt)} IST</li>
              <li className="flex items-center gap-3"><MapPin className="h-5 w-5 text-accent" />{venueDetail ? `${venueDetail}, ` : ""}{event.venue}{!venueDetail && <span className="text-muted">&nbsp;(hall to be announced)</span>}</li>
            </ul>
            {upcoming && <div className="mt-8"><Countdown target={event.startsAt.toISOString()} endsAt={event.endsAt.toISOString()} /></div>}
          </Reveal>

          {event.hasRegistration && (
            <Reveal delay={0.1} className="glass h-fit space-y-6 p-6 sm:p-8 lg:sticky lg:top-28">
              <LiveSeats slug={event.slug} initial={seat} />
              {seat.state.open ? (
                <Button asChild size="lg" className="w-full">
                  <Link href={`/events/${event.slug}/register`}>{seat.state.mode === "waitlist" ? "Join the waitlist" : "Register — Step 1"} <ArrowUpRight className="h-4 w-4" /></Link>
                </Button>
              ) : (
                <p className="rounded-xl border border-line bg-fg/5 p-4 text-center text-sm font-medium">
                  {{ disabled: "No registration needed.", closed: "Registrations are closed.", not_yet: "Registrations open soon.", ended: "This event has ended.", full: "All seats are taken." }[seat.state.reason]}
                </p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <Button asChild variant="secondary" size="sm"><a href={`/api/events/${event.slug}/ics`}><CalendarPlus className="h-4 w-4" /> Calendar</a></Button>
                <Button asChild variant="secondary" size="sm"><Link href={`/events/${event.slug}/status`}><Search className="h-4 w-4" /> My status</Link></Button>
              </div>
              <p className="text-xs leading-relaxed text-muted">
                Entry is only for <strong className="text-fg">Confirmed</strong> attendees: apply here <em>and</em> RSVP on{" "}
                {seat.state.open ? (
                  <a className="font-medium text-accent underline-offset-2 hover:underline" href={event.meetupUrl ?? site.meetupUrl} target="_blank" rel="noopener noreferrer">Meetup</a>
                ) : (
                  "Meetup"
                )}
                .
              </p>
            </Reveal>
          )}
        </div>
      </div>

      {event.hasRegistration && (
        <Section className="pb-0 sm:pb-0">
          <h2 className="mb-6 text-2xl font-semibold">How to get in</h2>
          <TwoStepRule />
        </Section>
      )}

      <Section className="grid gap-12 lg:grid-cols-[1fr_1.2fr]">
        <Reveal>
          <h2 className="text-2xl font-semibold">About this event</h2>
          <p className="mt-4 whitespace-pre-line text-lg leading-relaxed text-muted">{event.description}</p>
        </Reveal>
        {agenda.length > 0 && (
          <Reveal delay={0.05}>
            <h2 className="text-2xl font-semibold">Agenda</h2>
            <ol className="relative mt-6 space-y-6 border-l border-line pl-8">
              {agenda.map((a, i) => (
                <li key={i} className="relative">
                  <span className="absolute -left-[39px] top-1 h-3.5 w-3.5 rounded-full border-2 border-brand bg-bg" aria-hidden />
                  <p className="font-mono text-sm text-accent">{a.time}</p>
                  <p className="mt-1 font-semibold">{a.title}</p>
                  {a.detail && !a.detail.startsWith("TODO") && <p className="mt-1 text-sm text-muted">{a.detail}</p>}
                </li>
              ))}
            </ol>
          </Reveal>
        )}
      </Section>
    </>
  );
}
