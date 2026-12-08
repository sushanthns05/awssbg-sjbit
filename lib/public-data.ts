import { cache } from "react";
import { readFileSync } from "node:fs";
import type { AgendaItem, Event, Faq, Project, Speaker, TeamMember } from "@prisma/client";
import { store } from "@/lib/data";
import { registrationState } from "@/lib/domain/event";
import { launchEvent } from "@/content/launch-event";
import { otherEvents } from "@/content/events";
import { members } from "@/content/team";
import { projects as contentProjects } from "@/content/projects";
import { withTeamPhotos } from "@/lib/team-photos";
import { faqSeeds } from "@/content/faq";
import { sortAgenda } from "@/lib/domain/agenda";
import type { AgendaView } from "@/components/events/agenda-timeline";
import type { SpeakerView } from "@/components/events/speakers-grid";
import type { FaqView } from "@/components/site/faq-list";
import { sortFaqs } from "@/lib/services/faq";
import { isVolunteeringOpen } from "@/lib/services/volunteers";
import { listPlannedEvents } from "@/lib/services/planned-events";
import { plannedEventDefaults, type PlannedEvent } from "@/content/planned-events";
import { parseJson, siteUrl } from "@/lib/utils";
import { buildIcs, googleCalendarUrl } from "@/lib/ics";
import { emptyFormConfigs, readFormConfig, type FormConfigs } from "@/lib/forms/config";
import { getFormConfigs } from "@/lib/services/forms";

/**
 * Everything the public pages render. On the full server (Render) it comes straight from the
 * database. In the static Firebase build, scripts/build-frontend.mjs fetches it from the backend once
 * and saves it to SNAPSHOT_FILE; if the backend couldn't be reached, /content is used instead. Live values (seats, registration window, Meetup
 * links) are refreshed in the browser from /api/public/live either way.
 */
export type PublicSnapshot = {
  events: Event[];
  team: TeamMember[];
  projects: Project[];
  /** Published agenda items of published events, in timeline order. */
  agenda: AgendaItem[];
  /** Published speakers, by `order`. */
  speakers: Speaker[];
  /** Published FAQs, by category and `order`. */
  faqs: Faq[];
  showMeetup: boolean;
  /** Volunteer applications open (Admin → Settings). Refreshed live in the browser. */
  volunteerOpen: boolean;
  /** Tentative event roadmap (Admin → Planned events). */
  plannedEvents: PlannedEvent[];
  /** Wording and extra questions of the registration and volunteer forms (Admin → Forms). Refreshed live in the browser. */
  forms: FormConfigs;
};

const byOrder = <T extends { order: number; createdAt: Date }>(list: T[]) => [...list].sort((a, b) => a.order - b.order || +a.createdAt - +b.createdAt);

export const IS_STATIC_EXPORT = process.env.NEXT_PUBLIC_STATIC_EXPORT === "1";

export function computeShowMeetup(events: Event[], now = new Date()) {
  return events.some((e) => e.published && registrationState(e, now).open);
}

export async function snapshotFromDb(): Promise<PublicSnapshot> {
  const [events, team, projects, agenda, speakers, faqs] = await Promise.all([
    store().listEvents({ publishedOnly: true }),
    store().listTeam(),
    store().listProjects(),
    store().listRecords("agenda"),
    store().listRecords("speakers"),
    store().listRecords("faqs"),
  ]);
  const [volunteerOpen, plannedEvents, forms] = await Promise.all([isVolunteeringOpen(), listPlannedEvents(), getFormConfigs()]);
  const eventIds = new Set(events.map((e) => e.id));
  return {
    events,
    team,
    projects,
    agenda: sortAgenda(agenda.filter((a) => a.published && eventIds.has(a.eventId))),
    speakers: byOrder(speakers.filter((s) => s.published)),
    faqs: sortFaqs(faqs.filter((f) => f.published)),
    showMeetup: computeShowMeetup(events),
    volunteerOpen,
    plannedEvents,
    forms,
  };
}

const DATE_KEYS = ["startsAt", "endsAt", "startTime", "endTime", "registrationOpensAt", "registrationClosesAt", "createdAt", "updatedAt"] as const;
function revive<T extends Record<string, unknown>>(o: T): T {
  const out: Record<string, unknown> = { ...o };
  for (const k of DATE_KEYS) if (typeof out[k] === "string") out[k] = new Date(out[k] as string);
  return out as T;
}

function snapshotFromFile(file: string): PublicSnapshot {
  const d = JSON.parse(readFileSync(file, "utf8")) as PublicSnapshot;
  // Older backends don't send agenda/speakers/faqs yet; treat them as empty.
  return {
    events: d.events.map(revive),
    team: d.team.map(revive),
    projects: d.projects.map(revive),
    agenda: (d.agenda ?? []).map(revive),
    speakers: (d.speakers ?? []).map(revive),
    faqs: (d.faqs ?? []).map(revive),
    showMeetup: d.showMeetup,
    volunteerOpen: d.volunteerOpen ?? true,
    plannedEvents: d.plannedEvents ?? plannedEventDefaults,
    forms: {
      registration: readFormConfig("registration", d.forms ? JSON.stringify(d.forms.registration) : null),
      volunteer: readFormConfig("volunteer", d.forms ? JSON.stringify(d.forms.volunteer) : null),
    },
  };
}

function snapshotFromContent(): PublicSnapshot {
  const epoch = new Date(0);
  const baseEvent = {
    timezone: "Asia/Kolkata",
    venueDetail: null,
    mapUrl: null,
    meetupUrl: null,
    agenda: "[]",
    coverImage: null,
    featured: false,
    published: true,
    hasRegistration: false,
    registrationOpen: false,
    registrationOpensAt: null,
    registrationClosesAt: null,
    waitlistEnabled: true,
    capacity: 0,
    sjbitQuota: null,
    externalQuota: null,
    meetupConfirmHours: null,
    reminderHours: 48,
    autoPromote: false,
    claimWindowMinutes: 120,
    selfRelease: false,
    noShowRelease: false,
    noShowReleaseAt: null,
    noShowReleasedAt: null,
    seatsTaken: 0,
    sjbitSeatsTaken: 0,
    externalSeatsTaken: 0,
    createdAt: epoch,
    updatedAt: epoch,
  };
  const events: Event[] = [
    {
      ...baseEvent,
      id: launchEvent.slug,
      slug: launchEvent.slug,
      title: launchEvent.title,
      tagline: launchEvent.tagline,
      description: launchEvent.description,
      startsAt: new Date(launchEvent.startsAt),
      endsAt: new Date(launchEvent.endsAt),
      venue: launchEvent.venue,
      venueDetail: launchEvent.venueDetail,
      meetupUrl: launchEvent.meetupUrl,
      agenda: JSON.stringify(launchEvent.agenda),
      tags: JSON.stringify(launchEvent.tags),
      featured: true,
      hasRegistration: true,
      registrationOpen: true,
      capacity: launchEvent.capacity,
      meetupConfirmHours: launchEvent.meetupConfirmHours,
    },
    ...otherEvents.map((e) => ({ ...baseEvent, ...e, id: e.slug, startsAt: new Date(e.startsAt), endsAt: new Date(e.endsAt), tags: JSON.stringify(e.tags) })),
  ];
  const order = new Map<string, number>();
  const team: TeamMember[] = members.map((m) => {
    const n = order.get(m.team) ?? 0;
    order.set(m.team, n + 1);
    return { id: `${m.team}-${n}`, name: m.name, team: m.team, tier: m.tier, title: m.title, photo: m.photo ?? null, linkedin: m.linkedin ?? null, github: m.github ?? null, email: m.email ?? null, vacant: m.vacant ?? false, order: n, createdAt: epoch, updatedAt: epoch };
  });
  const projects: Project[] = contentProjects.map((p, i) => ({
    id: p.slug,
    slug: p.slug,
    title: p.title,
    description: p.description,
    tags: JSON.stringify(p.tags),
    tech: JSON.stringify(p.tech),
    githubUrl: p.githubUrl ?? null,
    demoUrl: p.demoUrl ?? null,
    contributors: JSON.stringify(p.contributors),
    featured: p.featured ?? false,
    placeholder: p.placeholder ?? false,
    order: i,
    createdAt: epoch,
    updatedAt: epoch,
  }));
  // Agenda and speakers are seeded unpublished, so there is nothing to show without the backend.
  // FAQs whose answers still need confirming (TODO) stay hidden.
  const faqs: Faq[] = faqSeeds
    .filter((f) => !/TODO/.test(f.question + f.answer))
    .map((f, i) => ({ id: `faq-${i}`, question: f.question, answer: f.answer, category: f.category, order: i, published: true, createdAt: epoch, updatedAt: epoch }));
  return { events, team, projects, agenda: [], speakers: [], faqs, showMeetup: computeShowMeetup(events), volunteerOpen: true, plannedEvents: plannedEventDefaults, forms: emptyFormConfigs() };
}

export const getPublicSnapshot = cache(async (): Promise<PublicSnapshot> => {
  const file = process.env.SNAPSHOT_FILE;
  const s = !IS_STATIC_EXPORT ? await snapshotFromDb() : file ? snapshotFromFile(file) : snapshotFromContent();
  // Members without a photo set in the admin get the one from /Pictures, if there is one.
  return { ...s, team: withTeamPhotos(s.team) };
});

/* ---------- derived helpers used by pages ---------- */

export function featuredEvent(s: PublicSnapshot, now = new Date()) {
  const upcoming = s.events.filter((e) => e.endsAt > now).sort((a, b) => +a.startsAt - +b.startsAt);
  return upcoming.find((e) => e.featured) ?? upcoming[0] ?? null;
}

export function splitEvents(s: PublicSnapshot, now = new Date()) {
  return {
    upcoming: s.events.filter((e) => e.endsAt > now).sort((a, b) => +a.startsAt - +b.startsAt),
    past: s.events.filter((e) => e.endsAt <= now).sort((a, b) => +b.startsAt - +a.startsAt),
  };
}

/** Agenda of one event as plain values for the client timeline, with its linked speakers. */
export function agendaFor(s: PublicSnapshot, eventId: string): AgendaView[] {
  const speakers = new Map(s.speakers.map((sp) => [sp.id, sp]));
  return s.agenda
    .filter((a) => a.eventId === eventId)
    .map((a) => {
      const sp = a.speakerId ? speakers.get(a.speakerId) : undefined;
      return {
        id: a.id,
        start: a.startTime.toISOString(),
        end: a.endTime.toISOString(),
        title: a.title,
        description: a.description,
        type: a.type,
        location: a.location,
        speaker: sp ? { id: sp.id, name: sp.name, organization: sp.organization } : null,
      };
    });
}

/**
 * Published speakers as plain values for the client grid. With `eventId`, each speaker carries their
 * published agenda slot in that event (if any).
 */
export function speakersFor(s: PublicSnapshot, eventId?: string): SpeakerView[] {
  const slots = new Map(s.agenda.filter((a) => a.speakerId && (!eventId || a.eventId === eventId)).map((a) => [a.speakerId!, a]));
  return s.speakers.map((sp) => {
    const slot = slots.get(sp.id);
    return {
      id: sp.id,
      name: sp.name,
      role: sp.role,
      organization: sp.organization,
      photo: sp.photo,
      bio: sp.bio,
      talkTitle: sp.talkTitle,
      tags: parseJson<string[]>(sp.tags, []),
      linkedin: sp.linkedin,
      github: sp.github,
      featured: sp.featured,
      slot: slot ? { start: slot.startTime.toISOString(), end: slot.endTime.toISOString(), title: slot.title } : null,
    };
  });
}

/** Published FAQs as plain values. Anything still marked TODO is left out even if it was published. */
export function faqsFor(s: PublicSnapshot, categories?: string[]): FaqView[] {
  return s.faqs
    .filter((f) => !/TODO/.test(f.question + f.answer) && (!categories || categories.includes(f.category)))
    .map((f) => ({ id: f.id, question: f.question, answer: f.answer, category: f.category }));
}

/** Props for the "Add to calendar" menu: the .ics text and a Google Calendar link, both pointing at the event page. */
export function calendarFor(e: Event) {
  const url = siteUrl(`/events/${e.slug}`);
  return { ics: buildIcs(e, url), google: googleCalendarUrl(e, url), fileName: `${e.slug}.ics` };
}
