import type { EventInput } from "./types";

/** Defaults for optional event fields (mirror the Prisma schema defaults). */
export const EVENT_DEFAULTS: Omit<EventInput, "slug" | "title" | "tagline" | "description" | "startsAt" | "endsAt" | "venue"> = {
  timezone: "Asia/Kolkata",
  venueDetail: null,
  mapUrl: null,
  meetupUrl: null,
  agenda: "[]",
  tags: "[]",
  coverImage: null,
  featured: false,
  published: true,
  hasRegistration: false,
  registrationOpen: false,
  registrationOpensAt: null,
  registrationClosesAt: null,
  waitlistEnabled: true,
  capacity: 100,
  sjbitQuota: null,
  externalQuota: null,
  meetupConfirmHours: null,
  reminderHours: 48,
};
