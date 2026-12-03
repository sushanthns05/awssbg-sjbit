import { cache } from "react";
import { readFileSync } from "node:fs";
import type { Event, Project, TeamMember } from "@prisma/client";
import { store } from "@/lib/data";
import { registrationState } from "@/lib/domain/event";
import { launchEvent } from "@/content/launch-event";
import { otherEvents } from "@/content/events";
import { members } from "@/content/team";
import { projects as contentProjects } from "@/content/projects";
import { withTeamPhotos } from "@/lib/team-photos";

/**
 * Everything the public pages render. On the full server (Render) it comes straight from the
 * database. In the static Firebase build, scripts/build-frontend.mjs fetches it from the backend once
 * and saves it to SNAPSHOT_FILE; if the backend couldn't be reached, /content is used instead. Live values (seats, registration window, Meetup
 * links) are refreshed in the browser from /api/public/live either way.
 */
export type PublicSnapshot = { events: Event[]; team: TeamMember[]; projects: Project[]; showMeetup: boolean };

export const IS_STATIC_EXPORT = process.env.NEXT_PUBLIC_STATIC_EXPORT === "1";

export function computeShowMeetup(events: Event[], now = new Date()) {
  return events.some((e) => e.published && registrationState(e, now).open);
}

export async function snapshotFromDb(): Promise<PublicSnapshot> {
  const [events, team, projects] = await Promise.all([store().listEvents({ publishedOnly: true }), store().listTeam(), store().listProjects()]);
  return { events, team, projects, showMeetup: computeShowMeetup(events) };
}

const DATE_KEYS = ["startsAt", "endsAt", "registrationOpensAt", "registrationClosesAt", "createdAt", "updatedAt"] as const;
function revive<T extends Record<string, unknown>>(o: T): T {
  const out: Record<string, unknown> = { ...o };
  for (const k of DATE_KEYS) if (typeof out[k] === "string") out[k] = new Date(out[k] as string);
  return out as T;
}

function snapshotFromFile(file: string): PublicSnapshot {
  const d = JSON.parse(readFileSync(file, "utf8")) as PublicSnapshot;
  return { events: d.events.map(revive), team: d.team.map(revive), projects: d.projects.map(revive), showMeetup: d.showMeetup };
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
  return { events, team, projects, showMeetup: computeShowMeetup(events) };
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
