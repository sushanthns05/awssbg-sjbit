import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Clock, MapPin, Mic2, Search } from "lucide-react";
import { Section } from "@/components/ui/section";
import { Reveal } from "@/components/motion/reveal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Countdown } from "@/components/home/countdown";
import { LiveSeats } from "@/components/events/live-seats";
import { TwoStepRule } from "@/components/events/two-steps";
import { agendaFor, calendarFor, faqsFor, getPublicSnapshot, speakersFor } from "@/lib/public-data";
import { AddToCalendar } from "@/components/events/add-to-calendar";
import { FaqList } from "@/components/site/faq-list";
import { registrationQr } from "@/lib/promo-qr";
import { VolunteerCta } from "@/components/site/volunteer-cta";
import { SpeakersGrid } from "@/components/events/speakers-grid";
import { AgendaTimeline } from "@/components/events/agenda-timeline";
import { eventTags, registrationState } from "@/lib/domain/event";
import { RegisterButton } from "@/components/events/live-bits";
import { StickyRegisterBar } from "@/components/events/sticky-cta";
import { formatDate, formatTime } from "@/lib/format";
import { site } from "@/content/site";
import { cn, siteUrl } from "@/lib/utils";

export const revalidate = 60;

type Props = { params: Promise<{ slug: string }> };

const findEvent = async (slug: string) => (await getPublicSnapshot()).events.find((e) => e.slug === slug) ?? null;

export async function generateStaticParams() {
  return (await getPublicSnapshot()).events.map((e) => ({ slug: e.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const e = await findEvent((await params).slug);
  if (!e) return { title: "Event not found" };
  return {
    title: e.title,
    description: `${e.tagline} ${formatDate(e.startsAt)}, ${formatTime(e.startsAt)} IST at ${e.venue}.`,
    alternates: { canonical: `/events/${e.slug}/` },
    openGraph: { type: "website", title: e.title, description: e.tagline, url: `/events/${e.slug}/` },
    twitter: { card: "summary_large_image", title: e.title, description: e.tagline },
  };
}

export default async function EventPage({ params }: Props) {
  const snapshot = await getPublicSnapshot();
  const { slug } = await params;
  const event = snapshot.events.find((e) => e.slug === slug);
  if (!event) notFound();
  const agenda = agendaFor(snapshot, event.id);
  const speakers = speakersFor(snapshot, event.id);
  const faqs = event.hasRegistration ? faqsFor(snapshot, ["EVENT", "REGISTRATION"]) : [];
  const venueDetail = event.venueDetail && !event.venueDetail.startsWith("TODO") ? event.venueDetail : null;
  const upcoming = event.endsAt > new Date();
  const qr = event.hasRegistration && upcoming ? await registrationQr(event.slug, "event_page") : null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    description: event.description,
    startDate: event.startsAt.toISOString(),
    endDate: event.endsAt.toISOString(),
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    eventStatus: "https://schema.org/EventScheduled",
    url: siteUrl(`/events/${event.slug}/`),
    location: {
      "@type": "Place",
      name: venueDetail ? `${venueDetail}, ${event.venue}` : event.venue,
      address: { "@type": "PostalAddress", streetAddress: site.address.lines.slice(0, 2).join(", "), addressLocality: "Bengaluru", addressRegion: "Karnataka", postalCode: "560060", addressCountry: "IN" },
    },
    organizer: { "@type": "Organization", name: site.name, url: siteUrl("/") },
    isAccessibleForFree: true,
    // Free entry. Availability as of the last publish (the site rebuilds whenever registration changes).
    ...(event.hasRegistration && {
      offers: {
        "@type": "Offer",
        price: 0,
        priceCurrency: "INR",
        url: siteUrl(`/events/${event.slug}/register/`),
        availability: (() => {
          const s = registrationState(event);
          if (s.open) return s.mode === "waitlist" ? "https://schema.org/LimitedAvailability" : "https://schema.org/InStock";
          if (s.reason === "full") return "https://schema.org/SoldOut";
          if (s.reason === "not_yet") return "https://schema.org/PreOrder";
          return undefined; // closed for now: say nothing rather than something misleading
        })(),
        ...(event.registrationOpensAt && { validFrom: event.registrationOpensAt.toISOString() }),
      },
    }),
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
            {upcoming && !event.hasRegistration && <AddToCalendar {...calendarFor(event)} className="mt-8" />}
          </Reveal>

          {event.hasRegistration && (
            <Reveal delay={0.1} className="glass h-fit space-y-6 p-6 sm:p-8 lg:sticky lg:top-28">
              <LiveSeats slug={event.slug} />
              <RegisterButton slug={event.slug} size="lg" className="w-full" labels={{ register: "Register — Step 1", waitlist: "Join the waitlist" }} />
              {/* The sticky phone bar appears once this point scrolls off the top. */}
              <span id="event-register-card" className="block h-0" aria-hidden />
              <div className="grid grid-cols-2 gap-2">
                <AddToCalendar {...calendarFor(event)} size="sm" />
                <Button asChild variant="secondary" size="sm"><Link href={`/events/${event.slug}/status`}><Search className="h-4 w-4" /> My status</Link></Button>
              </div>
              {qr && (
                <div className="hidden items-center gap-4 rounded-xl border border-line p-3 lg:flex">
                  <div className="w-24 shrink-0 overflow-hidden rounded-lg" role="img" aria-label="Registration QR code" dangerouslySetInnerHTML={{ __html: qr.svg }} />
                  <p className="text-xs leading-relaxed text-muted">
                    <span className="block font-medium text-fg">Registration QR</span>
                    On a laptop? Scan to open the form on your phone.
                  </p>
                </div>
              )}
              <p className="text-xs leading-relaxed text-muted">
                Entry is only for <strong className="text-fg">Confirmed</strong> attendees: apply here <em>and</em> RSVP on Meetup (the
                registration form links you there).
              </p>
            </Reveal>
          )}
        </div>
      </div>

      {/* Order: about the event, who's speaking, how to get in, then the agenda and FAQ. */}
      <Section className={speakers.length > 0 || event.hasRegistration || agenda.length > 0 ? "pb-0 sm:pb-0" : undefined}>
        <Reveal className="max-w-3xl">
          <h2 className="text-2xl font-semibold">About this event</h2>
          <p className="mt-4 whitespace-pre-line text-lg leading-relaxed text-muted">{event.description}</p>
        </Reveal>
      </Section>

      {speakers.length > 0 && (
        <Section id="speakers" className={cn("scroll-mt-24", (event.hasRegistration || agenda.length > 0) && "pb-0 sm:pb-0")}>
          <div className="relative isolate overflow-hidden rounded-[2rem] border border-line/70 bg-gradient-to-b from-card/80 to-bg px-5 py-14 sm:px-10 sm:py-20">
            {/* Backdrop: grid, colour washes and a faint oversized word. */}
            <div className="bg-grid mask-fade absolute inset-0 -z-10" aria-hidden />
            <div className="absolute -top-32 left-1/2 -z-10 h-72 w-[48rem] max-w-full -translate-x-1/2 rounded-full bg-[linear-gradient(110deg,rgba(255,153,0,.22),rgba(172,73,252,.18),rgba(34,211,238,.14))] blur-3xl" aria-hidden />
            <div className="absolute -bottom-24 -left-20 -z-10 h-64 w-64 rounded-full bg-violet-glow/15 blur-3xl" aria-hidden />
            <div className="absolute -bottom-24 -right-20 -z-10 h-64 w-64 rounded-full bg-cyan-glow/10 blur-3xl" aria-hidden />
            <p className="pointer-events-none absolute inset-x-0 top-6 -z-10 select-none text-center font-display text-[18vw] font-bold leading-none tracking-tighter text-fg/[0.03] sm:text-[9rem]" aria-hidden>
              SPEAKERS
            </p>

            <Reveal className="mx-auto mb-12 max-w-2xl text-center">
              <p className="label-mono inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand/10 px-3 py-1.5 !text-accent">
                <Mic2 className="h-3.5 w-3.5" aria-hidden /> Speakers · {event.title}
              </p>
              <h2 className="mt-5 text-4xl font-semibold sm:text-5xl">
                Who you&rsquo;ll <span className="text-gradient">hear from</span>
              </h2>
              <p className="mt-4 text-muted">Builders from the industry sharing what they work on. Tap a card to read their bio.</p>
              <div className="mx-auto mt-6 flex items-center justify-center gap-2" aria-hidden>
                <span className="h-px w-12 bg-gradient-to-r from-transparent to-brand" />
                <span className="h-1.5 w-1.5 rotate-45 bg-brand" />
                <span className="h-px w-12 bg-gradient-to-l from-transparent to-violet-glow" />
              </div>
            </Reveal>
            <SpeakersGrid speakers={speakers} timezone={event.timezone} agendaHref="#agenda" />
          </div>
        </Section>
      )}

      {event.hasRegistration && (
        <Section className={agenda.length > 0 ? "pb-0 sm:pb-0" : undefined}>
          <h2 className="mb-6 text-2xl font-semibold">How to get in</h2>
          <TwoStepRule />
        </Section>
      )}

      {agenda.length > 0 && (
        <Section id="agenda" className="scroll-mt-24">
          <div className="grid gap-10 lg:grid-cols-[1fr_2fr]">
            <div>
              <p className="label-mono !text-accent">Agenda</p>
              <h2 className="mt-3 text-3xl font-semibold sm:text-4xl">How the afternoon runs</h2>
              <p className="mt-3 text-muted">
                {formatTime(event.startsAt)} – {formatTime(event.endsAt)} IST.
              </p>
            </div>
            <AgendaTimeline items={agenda} timezone={event.timezone} />
          </div>
        </Section>
      )}

      {faqs.length > 0 && (
        <Section id="faq" className="scroll-mt-24 pt-0 sm:pt-0">
          <div className="grid gap-10 lg:grid-cols-[1fr_2fr]">
            <div>
              <p className="label-mono !text-accent">FAQ</p>
              <h2 className="mt-3 text-3xl font-semibold sm:text-4xl">Before you come</h2>
              <Link href="/faq" className="mt-2 inline-flex min-h-11 items-center text-sm text-accent underline underline-offset-4">
                All questions
              </Link>
            </div>
            <FaqList faqs={faqs} />
          </div>
        </Section>
      )}

      {upcoming && (
        <section className="container pb-20 sm:pb-28" aria-label="Volunteer">
          <VolunteerCta title={`Help run ${event.title}`} />
        </section>
      )}
      {event.hasRegistration && <StickyRegisterBar slug={event.slug} watchId="event-register-card" />}
    </>
  );
}
