import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarDays, Clock, Hammer, Globe2, GitBranch, BadgeCheck, Zap, MapPin, Users } from "lucide-react";
import { HeroCanvas } from "@/components/home/hero-canvas";
import { Countdown } from "@/components/home/countdown";
import { Ticker } from "@/components/home/ticker";
import { TeamTracks } from "@/components/home/team-tracks";
import { ProjectCard } from "@/components/site/project-card";
import { Button } from "@/components/ui/button";
import { Section, SectionHeading } from "@/components/ui/section";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { Counter } from "@/components/motion/counter";
import { Magnetic } from "@/components/motion/magnetic";
import { focusAreas, hero, pillars } from "@/content/home";
import { site } from "@/content/site";
import { agendaFor, calendarFor, faqsFor, featuredEvent, getPublicSnapshot, speakersFor } from "@/lib/public-data";
import { AddToCalendar } from "@/components/events/add-to-calendar";
import { FaqList } from "@/components/site/faq-list";
import { VolunteerCta } from "@/components/site/volunteer-cta";
import { SpeakersGrid } from "@/components/events/speakers-grid";
import { AgendaTimeline } from "@/components/events/agenda-timeline";
import { venueLine } from "@/lib/domain/event";
import { RegisterButton, RegistrationPill, SeatsLeftText } from "@/components/events/live-bits";
import { formatDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export const revalidate = 60;

export const metadata: Metadata = { alternates: { canonical: "/" } };

const pillarIcons = { Hammer, Globe2, Github: GitBranch, BadgeCheck, Zap } as const;

export default async function HomePage() {
  const snapshot = await getPublicSnapshot();
  const event = featuredEvent(snapshot);
  const agenda = event ? agendaFor(snapshot, event.id) : [];
  const speakers = speakersFor(snapshot, event?.id);
  const faqs = faqsFor(snapshot).slice(0, 6);
  const team = snapshot.team;
  // People, not cards: club leadership roles are held by members who are also on a team.
  const members = new Set(team.filter((m) => !m.vacant).map((m) => m.name.trim().toLowerCase())).size;
  const eventsCount = snapshot.events.length;
  const projects = snapshot.projects.filter((p) => p.featured).slice(0, 3);
  const projectCount = snapshot.projects.filter((p) => !p.placeholder).length;
  const teamCounts = team.reduce<Record<string, number>>((acc, m) => {
    if (!m.vacant) acc[m.team] = (acc[m.team] ?? 0) + 1;
    return acc;
  }, {});
  const teamsWithPeople = Object.keys(teamCounts).filter((k) => k !== "LEADERSHIP").length;
  // Real numbers only, and only once they say something: a single event or project isn't a stat yet.
  const stats = [
    { label: "Core builders", value: members, note: teamsWithPeople ? `across ${teamsWithPeople} teams` : "and growing", show: members > 0 },
    { label: "Teams", value: teamsWithPeople, note: "tech, events, design, outreach, ops", show: teamsWithPeople > 1 },
    { label: "Events", value: eventsCount, note: "and counting", show: eventsCount >= 2 },
    { label: "Projects shipped", value: projectCount, note: "open source", show: projectCount >= 2 },
  ].filter((s) => s.show);

  return (
    <>
      {/* ---------------- Hero ---------------- */}
      <section className="noise relative isolate overflow-hidden pb-20 pt-32 sm:pb-28 sm:pt-44">
        <div className="bg-grid mask-fade absolute inset-0 -z-10" aria-hidden />
        <div className="absolute inset-0 -z-10 opacity-80" aria-hidden>
          <HeroCanvas />
        </div>
        <div className="absolute -top-48 left-1/2 -z-10 h-[38rem] w-[70rem] -translate-x-1/2 rounded-full bg-[linear-gradient(110deg,rgba(255,153,0,.22),rgba(172,73,252,.2),rgba(34,211,238,.16))] blur-3xl" aria-hidden />

        <div className="container">
          <div className="hero-in">
            <p className="label-mono inline-flex items-center gap-2 rounded-full border border-line/80 bg-card/60 px-3 py-1.5 backdrop-blur">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-pulse-ring rounded-full bg-brand" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-brand" />
              </span>
              {hero.eyebrow}
            </p>
          </div>
          <div className="hero-in [animation-delay:60ms]">
            <h1 className="mt-7 max-w-5xl text-[2.75rem] font-semibold leading-[1.02] sm:text-7xl lg:text-[5.5rem]">
              {hero.headlineStart} <span className="text-gradient lg:animate-gradient-pan">{hero.headlineGradient}</span> {hero.headlineEnd}
            </h1>
          </div>
          {/* The largest text in view (LCP): painted immediately, no entrance animation. */}
          <p className="mt-7 max-w-2xl text-lg leading-relaxed text-muted sm:text-xl">{hero.sub}</p>
          <div className="hero-in mt-10 flex flex-wrap items-center gap-3 [animation-delay:120ms]">
            <Magnetic>
              {event?.hasRegistration ? (
                <RegisterButton
                  slug={event.slug}
                  size="lg"
                  labels={{ register: "Register for the Launch Event", waitlist: "Join the waitlist" }}
                  closed={
                    <Button asChild size="lg">
                      <Link href={`/events/${event.slug}`}>
                        See the Launch Event <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  }
                />
              ) : (
                <Button asChild size="lg">
                  <Link href={event ? `/events/${event.slug}` : "/events"}>
                    {event ? `See ${event.title}` : "See our events"} <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              )}
            </Magnetic>
            <Magnetic>
              <Button asChild size="lg" variant="secondary">
                <Link href="/projects">See What We Build</Link>
              </Button>
            </Magnetic>
            {event && <AddToCalendar {...calendarFor(event)} size="lg" variant="ghost" />}
          </div>

          {event && (
            <div className="hero-in mt-14 flex flex-col gap-5 [animation-delay:180ms] sm:flex-row sm:items-end sm:gap-8">
              <Countdown target={event.startsAt.toISOString()} endsAt={event.endsAt.toISOString()} />
              <div className="text-sm text-muted">
                <p className="font-medium text-fg">{event.title}</p>
                <p>
                  {formatDate(event.startsAt)} · {formatTime(event.startsAt)} IST
                </p>
                {event.hasRegistration && <RegistrationPill slug={event.slug} long className="mt-2" />}
              </div>
            </div>
          )}
        </div>
      </section>

      <Ticker items={focusAreas} />

      {/* ---------------- Agenda (only once slots are published) ---------------- */}
      {event && agenda.length > 0 && (
        <Section id="agenda" className="scroll-mt-24 pb-0 sm:pb-0">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.6fr]">
            <div>
              <SectionHeading eyebrow={`${event.title} · agenda`} title="The afternoon at a glance" className="mb-6" />
              <p className="text-muted">
                {formatDate(event.startsAt)}, {formatTime(event.startsAt)} – {formatTime(event.endsAt)} IST.
              </p>
              <Button asChild variant="secondary" className="mt-6">
                <Link href={`/events/${event.slug}#agenda`}>
                  Full agenda <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
            <AgendaTimeline items={agenda} timezone={event.timezone} compact speakerPage={`/events/${event.slug}`} />
          </div>
        </Section>
      )}

      {/* ---------------- Speakers (only once someone is published) ---------------- */}
      {speakers.length > 0 && (
        <Section id="speakers" className="scroll-mt-24 pb-0 sm:pb-0">
          <SectionHeading eyebrow="Speakers" title="Who you’ll hear from" className="mb-8" />
          <SpeakersGrid speakers={speakers} timezone={event?.timezone} agendaHref={event ? `/events/${event.slug}#agenda` : "#agenda"} />
        </Section>
      )}

      {/* ---------------- Stats ---------------- */}
      {stats.length > 0 && (
      <section className="container py-16" aria-label="Community in numbers">
        <Stagger className={cn("grid grid-cols-1 gap-4", stats.length === 2 && "sm:grid-cols-2", stats.length === 3 && "sm:grid-cols-3", stats.length >= 4 && "sm:grid-cols-2 lg:grid-cols-4")}>
          {stats.map((s) => (
            <StaggerItem key={s.label} className="glass p-6">
              <p className="label-mono">{s.label}</p>
              <p className="mt-3 font-display text-5xl font-semibold">
                <Counter value={s.value} />
              </p>
              <p className="mt-1 text-sm text-muted">{s.note}</p>
            </StaggerItem>
          ))}
        </Stagger>
      </section>
      )}

      {/* ---------------- Built for Builders (bento) ---------------- */}
      <Section>
        <SectionHeading eyebrow="Built for builders" title={<>Less lecture. <span className="text-gradient">More launch.</span></>} lead="Everything we run is designed around one idea: you learn the cloud fastest when you have something real to ship." />
        <Stagger className="grid auto-rows-[minmax(180px,auto)] gap-4 md:grid-cols-6">
          {pillars.map((p, i) => {
            const Icon = pillarIcons[p.icon];
            const big = i < 2;
            return (
              <StaggerItem
                key={p.title}
                className={cn("glass glow-hover noise relative overflow-hidden p-7", big ? "md:col-span-3 md:row-span-1" : "md:col-span-2")}
              >
                {big && <div className={cn("absolute -right-20 -top-20 h-56 w-56 rounded-full blur-3xl", i === 0 ? "bg-brand/20" : "bg-violet-glow/20")} aria-hidden />}
                <span className={cn("grid h-11 w-11 place-items-center rounded-xl", big ? "bg-brand text-ink" : "bg-fg/5 text-accent")}>
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className={cn("mt-6 font-semibold", big ? "text-2xl sm:text-3xl" : "text-xl")}>{p.title}</h3>
                <p className="mt-2 max-w-md text-muted">{p.body}</p>
              </StaggerItem>
            );
          })}
        </Stagger>
      </Section>

      {/* ---------------- Teams ---------------- */}
      <Section className="pt-0 sm:pt-0">
        <SectionHeading eyebrow="Find your track" title="Five teams. One community." lead="Not everyone here writes code. Builders also design, organise, tell stories and keep the whole thing running." />
        <Reveal>
          <TeamTracks counts={teamCounts} />
        </Reveal>
      </Section>

      {/* ---------------- Featured event ---------------- */}
      {event && (
        <Section className="pt-0 sm:pt-0">
          <Reveal>
            <div className="noise relative overflow-hidden rounded-[2rem] border border-brand/30 bg-gradient-to-br from-ink-700 via-ink-800 to-ink-900 p-8 text-white sm:p-14">
              <div className="bg-grid absolute inset-0 opacity-60 [--grid:255_255_255]" aria-hidden />
              <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-brand/30 blur-3xl" aria-hidden />
              <div className="absolute -bottom-32 left-10 h-80 w-80 rounded-full bg-violet-glow/25 blur-3xl" aria-hidden />
              <div className="relative grid gap-10 lg:grid-cols-[1.3fr_1fr] lg:items-end">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-brand">Featured event</p>
                  <h2 className="mt-4 text-4xl font-semibold sm:text-6xl">{event.title}</h2>
                  <p className="mt-4 max-w-xl text-lg text-white/75">{event.tagline}</p>
                  <ul className="mt-8 grid gap-3 text-sm text-white/85 sm:grid-cols-2">
                    <li className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-brand" />{formatDate(event.startsAt)}</li>
                    <li className="flex items-center gap-2"><Clock className="h-4 w-4 text-brand" />{formatTime(event.startsAt)} – {formatTime(event.endsAt)} IST</li>
                    <li className="flex items-center gap-2"><MapPin className="h-4 w-4 shrink-0 text-brand" />{venueLine(event)}</li>
                    {event.hasRegistration && (
                      <li className="flex items-center gap-2"><Users className="h-4 w-4 text-brand" /><SeatsLeftText slug={event.slug} withTotal /></li>
                    )}
                  </ul>
                </div>
                <div className="space-y-4 lg:justify-self-end">
                  <Countdown target={event.startsAt.toISOString()} endsAt={event.endsAt.toISOString()} compact />
                  <div className="flex flex-wrap gap-3">
                    <RegisterButton slug={event.slug} size="lg" labels={{ register: "Register now", waitlist: "Join the waitlist" }} />
                    <Button asChild size="lg" variant="secondary" className="border-white/20 bg-white/5 text-white hover:bg-white/10">
                      <Link href={`/events/${event.slug}`}>Event details</Link>
                    </Button>
                  </div>
                  <p className="text-xs text-white/60">Two steps to get in: apply here, then RSVP on Meetup.</p>
                </div>
              </div>
            </div>
          </Reveal>
        </Section>
      )}

      {/* ---------------- Projects teaser ---------------- */}
      {projects.length > 0 && (
        <Section className="pt-0 sm:pt-0">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <SectionHeading eyebrow="Project showcase" title="Things we're building" className="mb-0" />
            <Button asChild variant="secondary">
              <Link href="/projects">All projects <ArrowRight className="h-4 w-4" /></Link>
            </Button>
          </div>
          <Stagger className="mt-12 grid gap-4 md:grid-cols-3">
            {projects.map((p) => (
              <StaggerItem key={p.id}>
                <ProjectCard project={p} />
              </StaggerItem>
            ))}
          </Stagger>
        </Section>
      )}

      {/* ---------------- FAQ ---------------- */}
      {faqs.length > 0 && (
        <Section id="faq" className="scroll-mt-24 pt-0 sm:pt-0">
          <div className="grid gap-10 lg:grid-cols-[1fr_2fr]">
            <div>
              <SectionHeading eyebrow="FAQ" title="Questions, answered" className="mb-6" />
              <Button asChild variant="secondary">
                <Link href="/faq">
                  All questions <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
            <FaqList faqs={faqs} />
          </div>
        </Section>
      )}

      {/* ---------------- Volunteer (while applications are open) ---------------- */}
      <section className="container pb-20 sm:pb-28" aria-label="Volunteer">
        <VolunteerCta />
      </section>

      {/* ---------------- CTA ---------------- */}
      <Section className="pt-0 sm:pt-0">
        <Reveal className="glass noise relative overflow-hidden px-8 py-16 text-center sm:px-16 sm:py-20">
          <div className="absolute inset-x-0 -top-40 mx-auto h-80 w-[40rem] rounded-full bg-gradient-to-r from-brand/25 via-violet-glow/25 to-cyan-glow/20 blur-3xl" aria-hidden />
          <p className="label-mono relative !text-accent">Become a builder</p>
          <h2 className="relative mx-auto mt-4 max-w-3xl text-4xl font-semibold sm:text-6xl">Your first deploy is closer than you think.</h2>
          <p className="relative mx-auto mt-5 max-w-xl text-lg text-muted">
            {`Workshops, hackathons and build nights at ${site.collegeShort}. Registration opens before each event.`}
          </p>
          <div className="relative mt-9 flex justify-center">
            <Magnetic>
              <Button asChild size="lg">
                <Link href="/events">
                  See upcoming events <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </Magnetic>
          </div>
        </Reveal>
      </Section>
    </>
  );
}
