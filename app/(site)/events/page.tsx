import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, MapPin } from "lucide-react";
import { PageHero, Section, SectionHeading } from "@/components/ui/section";
import { Reveal } from "@/components/motion/reveal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getPublicSnapshot, splitEvents } from "@/lib/public-data";
import { eventTags, venueLine } from "@/lib/domain/event";
import { RegisterButton, SeatsLeftText } from "@/components/events/live-bits";
import { formatDate, formatShortDate, formatTime } from "@/lib/format";
import { PlannedEvents } from "@/components/events/planned-events";

export const metadata: Metadata = { alternates: { canonical: "/events/" }, title: "Events", description: "Upcoming and past events from AWS SBG SJBIT." };
export const revalidate = 30;

export default async function EventsPage() {
  const snapshot = await getPublicSnapshot();
  const { upcoming, past } = splitEvents(snapshot);
  return (
    <>
      <PageHero eyebrow="Events" title={<>Show up. <span className="text-gradient">Build something.</span></>} lead="Workshops, hackathons, talks and build nights. Seats are limited, so register early." />
      <Section>
        <SectionHeading eyebrow="Upcoming" title="Next on the calendar" />
        {upcoming.length === 0 ? (
          <p className="glass p-10 text-center text-muted">No upcoming events right now. Follow us on Instagram or join our WhatsApp community to hear first.</p>
        ) : (
          <div className="space-y-5">
            {upcoming.map((e, i) => {
              return (
                <Reveal key={e.id} delay={i * 0.05}>
                  <article className="glass glow-hover grid gap-6 p-6 sm:p-8 md:grid-cols-[140px_1fr_auto] md:items-center">
                    <div className="flex items-baseline gap-2 md:flex-col md:items-start md:gap-0">
                      <span className="font-display text-5xl font-semibold leading-none">{new Intl.DateTimeFormat("en-IN", { day: "2-digit", timeZone: "Asia/Kolkata" }).format(e.startsAt)}</span>
                      <span className="label-mono">{new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(e.startsAt)}</span>
                    </div>
                    <div>
                      <div className="flex flex-wrap gap-2">
                        {e.featured && <Badge tone="brand">Featured</Badge>}
                        {eventTags(e).map((t) => <Badge key={t}>{t}</Badge>)}
                      </div>
                      <h2 className="mt-3 text-2xl font-semibold sm:text-3xl">
                        <Link href={`/events/${e.slug}`} className="after:absolute after:inset-0 md:after:hidden hover:text-accent">{e.title}</Link>
                      </h2>
                      <p className="mt-2 text-muted">{e.tagline}</p>
                      <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
                        <span className="flex items-center gap-1.5"><CalendarDays className="h-4 w-4" /> {formatDate(e.startsAt)}, {formatTime(e.startsAt)} – {formatTime(e.endsAt)} IST</span>
                        <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4" /> {venueLine(e)}</span>
                      </p>
                    </div>
                    <div className="flex flex-col items-start gap-2 md:items-end">
                      {e.hasRegistration && <p className="text-sm text-muted"><SeatsLeftText slug={e.slug} /></p>}
                      <RegisterButton
                        slug={e.slug}
                        closed={
                          <Button asChild variant="secondary">
                            <Link href={`/events/${e.slug}`}>Details <ArrowUpRight className="h-4 w-4" /></Link>
                          </Button>
                        }
                      />
                    </div>
                  </article>
                </Reveal>
              );
            })}
          </div>
        )}
      </Section>

      {snapshot.plannedEvents.length > 0 && (
        <Section className="pt-0 sm:pt-0" id="planned">
          <SectionHeading
            eyebrow="Roadmap"
            title="What we're planning"
            lead="Our plan for the coming months. Dates and formats are tentative until each event is announced here with registration."
          />
          <PlannedEvents plans={snapshot.plannedEvents} />
        </Section>
      )}

      <Section className="pt-0 sm:pt-0">
        <SectionHeading eyebrow="Timeline" title="Past events" />
        {past.length === 0 ? (
          <p className="text-muted">Our story starts with the Launch Event. Past events will appear here.</p>
        ) : (
          <ol className="relative space-y-8 border-l border-line pl-8">
            {past.map((e) => (
              <li key={e.id} className="relative">
                <span className="absolute -left-[39px] top-1.5 h-3.5 w-3.5 rounded-full border-2 border-brand bg-bg" aria-hidden />
                <p className="label-mono">{formatShortDate(e.startsAt)}</p>
                <h3 className="mt-1 text-xl font-semibold"><Link href={`/events/${e.slug}`} className="hover:text-accent">{e.title}</Link></h3>
                <p className="mt-1 text-muted">{e.tagline}</p>
              </li>
            ))}
          </ol>
        )}
      </Section>
    </>
  );
}
