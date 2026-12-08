import type { AdminUser, AgendaItem, AuditLog, ContactMessage, EmailOutbox, EmailSuppression, Event, Faq, Project, Registration, Speaker, TeamMember, VolunteerApplication } from "@prisma/client";
import type { Status } from "@/lib/domain/status";
import type { TransitionOpts } from "@/lib/domain/transition";

/**
 * Domain record types. They mirror the Prisma models so the SQLite (local) and Firestore
 * (production) stores return exactly the same shapes.
 */
export type { AdminUser, AgendaItem, AuditLog, ContactMessage, EmailOutbox, EmailSuppression, Event, Faq, Project, Registration, Speaker, TeamMember, VolunteerApplication };
export type RegistrationWithEvent = Registration & { event: Event };

type Auto = "id" | "createdAt" | "updatedAt";

export type EventInput = Omit<Event, Auto | "seatsTaken" | "sjbitSeatsTaken" | "externalSeatsTaken">;
/** Required fields to create an event; everything else falls back to EVENT_DEFAULTS. */
export type EventCreate = Pick<EventInput, "slug" | "title" | "tagline" | "description" | "startsAt" | "endsAt" | "venue"> & Partial<EventInput>;
export type EventPatch = Partial<EventInput>;
export type EventSettingsData = Pick<
  Event,
  | "capacity"
  | "sjbitQuota"
  | "externalQuota"
  | "registrationOpen"
  | "registrationOpensAt"
  | "registrationClosesAt"
  | "waitlistEnabled"
  | "meetupConfirmHours"
  | "reminderHours"
  | "autoPromote"
  | "claimWindowMinutes"
  | "selfRelease"
  | "noShowRelease"
  | "noShowReleaseAt"
>;

export type NewRegistration = Omit<
  Registration,
  | Auto
  | "ticketToken"
  | "approvedAt"
  | "meetupVerifiedAt"
  | "meetupVerifiedBy"
  | "confirmedAt"
  | "checkedInAt"
  | "checkedInBy"
  | "reminderSentAt"
  | "statusReason"
  | "notes"
  | "offeredAt"
  | "offerExpiresAt"
  | "offerNonce"
  | "offerReminderSentAt"
  | "releasedAt"
>;
/** Fields an admin action may change directly (never status or seat counters). */
export type RegistrationPatch = Partial<Pick<Registration, "meetupVerifiedAt" | "meetupVerifiedBy" | "reminderSentAt" | "notes" | "offerReminderSentAt">>;

/** Personal details an admin may correct. Never status, seats, tokens or the SJBIT/other-college category. */
export type RegistrationDetails = Partial<
  Pick<
    Registration,
    | "fullName"
    | "email"
    | "phone"
    | "usn"
    | "collegeName"
    | "department"
    | "yearOfStudy"
    | "heardFrom"
    | "awsExperience"
    | "interests"
    | "meetupIdentifier"
    | "accessibilityNeeds"
    | "customAnswers"
  >
>;

export type TeamMemberInput = Omit<TeamMember, Auto>;
export type ProjectInput = Omit<Project, Auto>;
export type AuditInput = Omit<AuditLog, "id" | "createdAt">;

export type EmailInput = Pick<EmailOutbox, "dedupeKey" | "kind" | "registrationId" | "to" | "subject" | "html" | "text" | "attachments" | "nextAttemptAt">;
/** Fields the sender may change after an attempt. */
export type EmailPatch = Partial<Pick<EmailOutbox, "status" | "attempts" | "nextAttemptAt" | "lastError" | "messageId" | "sentAt">>;
/** Result of trying to reserve an email for sending. */
export type EmailClaim = { ok: true; email: EmailOutbox } | { ok: false; reason: "not_due" | "capped" | "missing" };

export type TransitionResult = { before: Status; reg: RegistrationWithEvent };

/** Simple content records handled by the generic record methods below. */
export type RecordKinds = { agenda: AgendaItem; speakers: Speaker; faqs: Faq; volunteers: VolunteerApplication };
export type RecordKind = keyof RecordKinds;
export type RecordInput<K extends RecordKind> = Omit<RecordKinds[K], Auto>;
export type VolunteerInput = RecordInput<"volunteers">;
/** Answers an admin may correct on a volunteer application (not its status or notes). */
export type VolunteerDetails = Partial<
  Pick<VolunteerApplication, "name" | "email" | "phone" | "usn" | "college" | "branch" | "year" | "team" | "subRole" | "availability" | "skills" | "link" | "reason" | "customAnswers">
>;

/**
 * Everything the app stores. Two implementations: Prisma/SQLite (local dev + tests) and Firestore
 * (production). Business rules live in lib/domain and lib/services; a store only applies them atomically.
 */
export interface DataStore {
  readonly name: "sqlite" | "firestore";

  // Events
  getEventBySlug(slug: string): Promise<Event | null>;
  getEventById(id: string): Promise<Event | null>;
  /** All events, sorted by start time (ascending). */
  listEvents(opts?: { publishedOnly?: boolean }): Promise<Event[]>;
  createEvent(data: EventCreate): Promise<Event>;
  updateEvent(id: string, data: EventPatch): Promise<Event>;
  deleteEvent(id: string): Promise<void>;
  /** Saves registration settings. With `guardCapacity`, refuses (returns false) if seats taken exceed the new capacity at write time. */
  saveEventSettings(id: string, data: EventSettingsData, guardCapacity: boolean): Promise<boolean>;

  // Registrations
  /** Creates an application. Throws AppError("DUPLICATE") if the email or USN is already registered for the event. */
  createRegistration(data: NewRegistration): Promise<RegistrationWithEvent>;
  findRegistration(id: string): Promise<RegistrationWithEvent | null>;
  findByStatusToken(token: string): Promise<RegistrationWithEvent | null>;
  findByTicketToken(token: string): Promise<RegistrationWithEvent | null>;
  findByEmailAndCode(email: string, code: string): Promise<RegistrationWithEvent | null>;
  /** All registrations for an event, oldest first. */
  listRegistrations(eventId: string): Promise<Registration[]>;
  countRegistrations(eventId: string): Promise<number>;
  updateRegistration(id: string, data: RegistrationPatch): Promise<RegistrationWithEvent>;
  /** Corrects an applicant's details. Throws AppError("DUPLICATE") if the new email or USN is already used for the event. */
  updateRegistrationDetails(id: string, data: RegistrationDetails): Promise<RegistrationWithEvent>;
  /**
   * The only way a status changes: validates the transition, takes/releases a seat atomically
   * (never exceeding capacity or quota) and detects concurrent edits.
   */
  transition(id: string, to: Status, actor: string, opts?: TransitionOpts): Promise<TransitionResult>;
  /**
   * Moves a live offer's deadline (admin "extend"). Only while the registration is OFFERED with this
   * nonce; returns false otherwise (claimed, expired or re-offered meanwhile).
   */
  extendOffer(id: string, nonce: string, until: Date): Promise<boolean>;
  /** Records that the event-day no-show release ran. Returns false if it had already run (only one caller wins). */
  markNoShowReleased(eventId: string, at: Date): Promise<boolean>;
  /** Hard delete (privacy). Releases the seat if one was held. */
  deleteRegistration(id: string): Promise<Registration>;
  /** Recomputes seat counters from registrations (repair tool). */
  reconcileSeats(eventId: string): Promise<void>;

  // Content
  listTeam(): Promise<TeamMember[]>;
  createTeamMember(data: TeamMemberInput): Promise<TeamMember>;
  updateTeamMember(id: string, data: TeamMemberInput): Promise<TeamMember>;
  deleteTeamMember(id: string): Promise<TeamMember>;
  countTeam(): Promise<number>;
  listProjects(): Promise<Project[]>;
  getProjectBySlug(slug: string): Promise<Project | null>;
  createProject(data: ProjectInput): Promise<Project>;
  updateProject(id: string, data: ProjectInput): Promise<Project>;
  deleteProject(id: string): Promise<Project>;

  // Contact messages
  /** Returns the new message's id. */
  createMessage(data: { name: string; email: string; message: string }): Promise<string>;
  listMessages(): Promise<ContactMessage[]>;
  countUnreadMessages(): Promise<number>;
  setMessageRead(id: string, read: boolean): Promise<void>;
  deleteMessage(id: string): Promise<void>;

  // Audit log
  addAudit(entry: AuditInput): Promise<void>;
  listAudit(take: number): Promise<AuditLog[]>;
  listAuditFor(entity: string, entityId: string, take: number): Promise<AuditLog[]>;

  // Admin accounts
  findAdmin(email: string): Promise<AdminUser | null>;
  listAdmins(): Promise<AdminUser[]>;
  /** Creates or updates an account. With `createOnly`, an existing account is left untouched. */
  upsertAdmin(data: { email: string; name: string; passwordHash: string }, opts?: { createOnly?: boolean }): Promise<void>;
  setAdminActive(email: string, active: boolean): Promise<void>;
  touchAdminLogin(email: string): Promise<void>;

  // Simple records (agenda items, speakers, FAQs, volunteer applications). Unsorted; services sort.
  listRecords<K extends RecordKind>(kind: K): Promise<RecordKinds[K][]>;
  findRecord<K extends RecordKind>(kind: K, id: string): Promise<RecordKinds[K] | null>;
  createRecord<K extends Exclude<RecordKind, "volunteers">>(kind: K, data: RecordInput<K>): Promise<RecordKinds[K]>;
  updateRecord<K extends RecordKind>(kind: K, id: string, data: Partial<RecordInput<K>>): Promise<RecordKinds[K]>;
  deleteRecord(kind: RecordKind, id: string): Promise<void>;
  countRecords(kind: RecordKind): Promise<number>;
  /** Creates a volunteer application. Throws AppError("DUPLICATE") if this email has already applied. */
  createVolunteer(data: VolunteerInput): Promise<VolunteerApplication>;
  /** Corrects a volunteer's answers. Throws AppError("DUPLICATE") if the new email is used by another application. */
  updateVolunteerDetails(id: string, data: VolunteerDetails): Promise<VolunteerApplication>;

  // Counters and site settings
  incrementCounter(key: string): Promise<void>;
  listCounters(): Promise<{ key: string; count: number }[]>;
  getSetting(key: string): Promise<string | null>;
  setSetting(key: string, value: string): Promise<void>;

  // Email outbox
  /** Stores an email unless one with the same dedupeKey exists; returns the stored record either way. */
  enqueueEmail(data: EmailInput): Promise<{ email: EmailOutbox; created: boolean }>;
  findEmail(id: string): Promise<EmailOutbox | null>;
  /** Newest first. */
  listEmails(take: number): Promise<EmailOutbox[]>;
  /** QUEUED, or SENDING whose lease ran out, with nextAttemptAt <= now. Oldest first. */
  listDueEmails(now: Date, take: number): Promise<EmailOutbox[]>;
  /**
   * Atomically reserves a due email for one sender: marks it SENDING until `leaseUntil` and counts it
   * against `day`, refusing once `cap` emails were reserved that day.
   */
  claimEmail(id: string, now: Date, leaseUntil: Date, day: string, cap: number): Promise<EmailClaim>;
  updateEmail(id: string, data: EmailPatch): Promise<void>;
  /** Deletes emails created before `before` (stored content has names and addresses). Returns how many. */
  deleteEmailsBefore(before: Date): Promise<number>;
  emailsOnDay(day: string): Promise<number>;
  suppressEmail(email: string, reason: string): Promise<void>;
  unsuppressEmail(email: string): Promise<void>;
  findSuppression(email: string): Promise<EmailSuppression | null>;
  listSuppressions(): Promise<EmailSuppression[]>;

  /** Increments a fixed-window rate-limit counter and returns the new count. */
  hitRateLimit(key: string, windowEnd: Date): Promise<number>;
}
