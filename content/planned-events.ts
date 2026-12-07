/**
 * "What we're planning": the community's tentative event roadmap, shown on /events.
 * These are only the starting values. Once anything is changed in Admin → Planned events, the list
 * lives in the database (site setting "plannedEvents") and this file is no longer used.
 */
export const PLANNED_TYPES = ["LAUNCH", "WORKSHOP", "HACKATHON", "COMMUNITY_DAY", "TALK", "OTHER"] as const;
export type PlannedType = (typeof PLANNED_TYPES)[number];
export const PLANNED_TYPE_LABELS: Record<PlannedType, string> = {
  LAUNCH: "Launch",
  WORKSHOP: "Workshop",
  HACKATHON: "Hackathon",
  COMMUNITY_DAY: "Community day",
  TALK: "Talk",
  OTHER: "Event",
};

/** "" = not decided yet (no badge). */
export const PLANNED_FORMATS = ["", "ONLINE", "OFFLINE", "HYBRID"] as const;
export type PlannedFormat = (typeof PLANNED_FORMATS)[number];
export const PLANNED_FORMAT_LABELS: Record<PlannedFormat, string> = { "": "Not decided", ONLINE: "Online", OFFLINE: "Offline", HYBRID: "Online + offline" };

export type PlannedEvent = {
  id: string;
  title: string;
  type: PlannedType;
  format: PlannedFormat;
  /** Free text, e.g. "14 Dec 2026 · 10:30 AM – 12:45 PM" or "January 2027". Empty = "Date to be announced". */
  when: string;
  description: string;
  /** Optional page to link to, e.g. "/events/aws-launch-event". */
  link: string;
  /** Unconfirmed plans are labelled "Tentative". */
  confirmed: boolean;
};

const plan = (id: string, title: string, type: PlannedType, format: PlannedFormat, extra: Partial<PlannedEvent> = {}): PlannedEvent => ({
  id,
  title,
  type,
  format,
  when: "",
  description: "",
  link: "",
  confirmed: false,
  ...extra,
});

/** Suggested by the Student Leader (7 Dec 2026). */
export const plannedEventDefaults: PlannedEvent[] = [
  plan("launch", "AWS SBG Launch Event", "LAUNCH", "OFFLINE", {
    when: "14 Dec 2026 · 10:30 AM – 12:45 PM",
    link: "/events/aws-launch-event",
    confirmed: true,
  }),
  plan("workshop-online-1", "Workshop", "WORKSHOP", "ONLINE"),
  plan("workshop-offline-1", "Workshop", "WORKSHOP", "OFFLINE"),
  plan("hackathon-1", "Hackathon", "HACKATHON", "OFFLINE"),
  plan("workshop-offline-2", "Workshop", "WORKSHOP", "OFFLINE"),
  plan("community-day", "Student Community Day", "COMMUNITY_DAY", ""),
];
