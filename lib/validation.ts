import { z } from "zod";
import { projectTags } from "@/content/projects";
import { FAQ_CATEGORIES } from "@/content/faq";
import { AGENDA_TYPES } from "@/lib/domain/agenda";
import { answersSchema, DEFAULT_OPTIONS, deletedFields, type FormConfig } from "@/lib/forms/config";

/** Trim and strip control characters (keeps newlines and tabs for free text). */
const clean = (v: string) => v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
const text = (min: number, max: number) => z.string().transform(clean).pipe(z.string().min(min).max(max));
const optionalText = (max: number) =>
  z
    .string()
    .optional()
    .transform((v) => (v ? clean(v) : ""))
    .pipe(z.string().max(max))
    .transform((v) => v || undefined);

export const YEARS = ["1", "2", "3", "4", "PG", "Other"] as const;
export const YEAR_LABELS: Record<(typeof YEARS)[number], string> = {
  "1": "1st year",
  "2": "2nd year",
  "3": "3rd year",
  "4": "4th year",
  PG: "Postgraduate",
  Other: "Other",
};
/** Default choices; admins can change them in Admin → Forms (see lib/forms/config.ts). */
export const HEARD_FROM = DEFAULT_OPTIONS.heardFrom;
export const EXPERIENCE = ["NONE", "BEGINNER", "INTERMEDIATE"] as const;
export const EXPERIENCE_LABELS: Record<(typeof EXPERIENCE)[number], string> = {
  NONE: "None",
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
};
export const INTERESTS = DEFAULT_OPTIONS.interests;

export const SJBIT_NAME = "SJB Institute of Technology";

const registrationFields = z.object({
  fullName: text(2, 100),
  email: z.string().transform((v) => clean(v).toLowerCase()).pipe(z.string().email("Enter a valid email").max(254)),
  phone: z
    .string()
    .transform((v) => clean(v).replace(/[\s-]/g, ""))
    .pipe(z.string().regex(/^\+?\d{10,14}$/, "Enter a valid phone/WhatsApp number")),
  isSjbit: z.boolean(),
  usn: z
    .string()
    .optional()
    .transform((v) => (v ? clean(v).toUpperCase().replace(/\s/g, "") : ""))
    .pipe(
      z
        .string()
        .min(1, "Enter your USN")
        .min(6, "Enter your full USN")
        .max(15, "USN is too long")
        .regex(/^[0-9A-Z]*$/, "USN should only contain letters and numbers"),
    )
    // Keeps the output type in line with the form's input type (always set at runtime).
    .transform((v) => v || undefined),
  collegeName: optionalText(150),
  department: text(2, 100),
  yearOfStudy: z.enum(YEARS, { errorMap: () => ({ message: "Choose your year" }) }),
  // Choices are editable in Admin → Forms; the server checks the answer against the current list.
  heardFrom: z.string().transform(clean).pipe(z.string().min(1, "Tell us how you heard about us").max(80)),
  awsExperience: z.enum(EXPERIENCE, { errorMap: () => ({ message: "Choose your AWS experience" }) }),
  interests: z.array(z.string().max(80)).min(1, "Pick at least one interest").max(30),
  meetupIdentifier: text(2, 120),
  accessibilityNeeds: optionalText(500),
  consent: z.literal(true, { errorMap: () => ({ message: "You must agree to continue" }) }),
  /** Honeypot: real users never see or fill this. */
  website: z.string().max(200).optional(),
});

const collegeRule = (v: { isSjbit: boolean; collegeName?: string }, ctx: z.RefinementCtx) => {
  if (!v.isSjbit && (!v.collegeName || v.collegeName.length < 2)) ctx.addIssue({ code: "custom", path: ["collegeName"], message: "Enter your college name" });
};

/** A question deleted in Admin → Forms: whatever arrives is ignored. */
const dropped = z.unknown().optional().transform((): undefined => undefined);
// Typed as adding nothing, so the fields keep their types; the result types below say which may be missing.
const dropFields = (keys: Iterable<string>) => Object.fromEntries([...keys].map((k) => [k, dropped])) as Record<never, z.ZodTypeAny>;
/** For admin corrections: a blank answer to a question that can be deleted from the form is allowed. */
const blankOk = <T extends z.ZodTypeAny>(s: T) => z.preprocess((v) => (v === "" || v === null ? undefined : v), s.optional());

/** Questions admins may delete from the registration form; stored as "" (or "[]") when missing. */
type RegistrationOptional = "heardFrom" | "department" | "yearOfStudy" | "awsExperience" | "interests" | "accessibilityNeeds";
type RegistrationFull = z.output<typeof registrationFields>;
export type RegistrationInput = z.input<typeof registrationFields>;
export type RegistrationData = Omit<RegistrationFull, RegistrationOptional> & Partial<Pick<RegistrationFull, RegistrationOptional>>;

/** The registration check for the form as configured: questions deleted in Admin → Forms aren't required. */
export function registrationSchemaFor(cfg?: FormConfig): z.ZodType<RegistrationData, z.ZodTypeDef, RegistrationInput> {
  return registrationFields.extend(dropFields(deletedFields("registration", cfg))).superRefine(collegeRule) as never;
}
export const registrationSchema = registrationSchemaFor();

/** The public form's own check: the questions it shows plus answers to its extra questions. */
export const registrationFormSchema = (cfg: FormConfig) =>
  // `answers` defaults to {}: with no extra questions on the form nothing fills it in, and a required
  // `answers` would fail on a field nobody can see, blocking every submission without a message.
  registrationFields.extend({ ...dropFields(deletedFields("registration", cfg)), answers: answersSchema(cfg.custom).default({}) }).superRefine(collegeRule);

/** Answers to the extra questions from Admin → Forms; checked against the current form by the service. */
export const answersInput = z.record(z.union([z.string().max(2000), z.array(z.string().max(200)).max(30), z.boolean(), z.null()])).default({});

/**
 * Admin correction of an application. The SJBIT/other-college choice decides the seat category, so it
 * can't be edited here; the college name only applies to other colleges.
 */
export const registrationEditSchema = registrationFields.pick({ fullName: true, email: true, phone: true, usn: true, meetupIdentifier: true, accessibilityNeeds: true }).extend({
  department: blankOk(text(2, 100)),
  yearOfStudy: blankOk(z.enum(YEARS)),
  heardFrom: blankOk(z.string().transform(clean).pipe(z.string().max(80))),
  awsExperience: blankOk(z.enum(EXPERIENCE)),
  interests: z.array(z.string().max(80)).max(30).default([]),
  collegeName: optionalText(150),
  answers: answersInput,
});
export type RegistrationEditData = z.output<typeof registrationEditSchema>;

export const statusLookupSchema = z.object({
  email: z.string().transform((v) => clean(v).toLowerCase()).pipe(z.string().email("Enter a valid email")),
  code: z
    .string()
    .transform((v) => clean(v).toUpperCase())
    .pipe(z.string().regex(/^SBG-[A-Z0-9]{6}$/, "Codes look like SBG-AB12CD")),
});

export const contactSchema = z.object({
  name: text(2, 100),
  email: z.string().transform((v) => clean(v).toLowerCase()).pipe(z.string().email("Enter a valid email").max(254)),
  message: text(10, 3000),
  website: z.string().max(200).optional(),
});
export type ContactInput = z.input<typeof contactSchema>;

const urlOrEmpty = z
  .string()
  .transform((v) => clean(v))
  .pipe(z.union([z.literal(""), z.string().url().max(500)]))
  .transform((v) => v || null);

/** A profile link that may be pasted without the scheme ("linkedin.com/in/…" → "https://linkedin.com/in/…"). */
const profileUrlOrEmpty = z
  .string()
  .transform((v) => {
    const c = clean(v);
    return c && !/^[a-z][a-z0-9+.-]*:\/\//i.test(c) ? `https://${c}` : c;
  })
  .pipe(z.union([z.literal(""), z.string().url().max(500).regex(/^https?:\/\//i, "Use a web link (https://…)")]))
  .transform((v) => v || null);

const pathOrUrlOrEmpty = z
  .string()
  .transform((v) => clean(v))
  .pipe(z.union([z.literal(""), z.string().regex(/^\/[\w\-./]+$/, "Use a /public path like /team/name.jpg"), z.string().url().max(500)]))
  .transform((v) => v || null);

const list = z
  .string()
  .transform((v) =>
    v
      .split(",")
      .map((s) => clean(s))
      .filter(Boolean),
  );

export const teamMemberSchema = z.object({
  name: text(1, 100),
  team: z.enum(["LEADERSHIP", "TECHNICAL", "EVENTS_PR", "CREATIVE", "SOCIAL", "OPERATIONS"]),
  tier: z.enum(["LEADER", "STUDENT_CO_LEAD", "SECRETARY", "LEAD", "CO_LEAD", "MEMBER"]),
  title: text(1, 120),
  photo: pathOrUrlOrEmpty,
  linkedin: profileUrlOrEmpty,
  github: profileUrlOrEmpty,
  email: z
    .string()
    .transform((v) => clean(v))
    .pipe(z.union([z.literal(""), z.string().email().max(254)]))
    .transform((v) => v || null),
  vacant: z.boolean(),
  order: z.coerce.number().int().min(0).max(999),
});

export const projectSchema = z.object({
  slug: z.string().transform(clean).pipe(z.string().regex(/^[a-z0-9-]{2,80}$/, "lowercase letters, numbers and dashes")),
  title: text(2, 120),
  description: text(10, 600),
  tags: list.pipe(z.array(z.enum(projectTags))),
  tech: list.pipe(z.array(z.string().max(40)).max(12)),
  contributors: list.pipe(z.array(z.string().max(60)).max(30)),
  githubUrl: urlOrEmpty,
  demoUrl: urlOrEmpty,
  featured: z.boolean(),
  placeholder: z.boolean(),
  order: z.coerce.number().int().min(0).max(999),
});

const agendaItem = z.object({ time: z.string().max(20), title: z.string().max(120), detail: z.string().max(300).optional() });

export const eventSchema = z.object({
  slug: z.string().transform(clean).pipe(z.string().regex(/^[a-z0-9-]{2,80}$/, "lowercase letters, numbers and dashes")),
  title: text(2, 120),
  tagline: text(2, 200),
  description: text(10, 4000),
  startsAt: z.date(),
  endsAt: z.date(),
  venue: text(2, 200),
  venueDetail: optionalText(200),
  meetupUrl: urlOrEmpty,
  tags: list.pipe(z.array(z.string().max(30)).max(10)),
  /** Legacy free-text agenda; the timeline now lives in AgendaItem (Admin → Agenda). */
  agenda: z.array(agendaItem).max(30).optional(),
  featured: z.boolean(),
  published: z.boolean(),
  hasRegistration: z.boolean(),
});

export const eventSettingsSchema = z
  .object({
    capacity: z.coerce.number().int().min(0).max(100000),
    sjbitQuota: z.coerce.number().int().min(0).max(100000).nullable(),
    externalQuota: z.coerce.number().int().min(0).max(100000).nullable(),
    registrationOpen: z.boolean(),
    registrationOpensAt: z.date().nullable(),
    registrationClosesAt: z.date().nullable(),
    waitlistEnabled: z.boolean(),
    meetupConfirmHours: z.coerce.number().int().min(1).max(24 * 60).nullable(),
    reminderHours: z.coerce.number().int().min(1).max(24 * 30),
    autoPromote: z.boolean().default(false),
    claimWindowMinutes: z.coerce.number().int().min(15, "Claim window must be at least 15 minutes").max(7 * 24 * 60).default(120),
    selfRelease: z.boolean().default(false),
    noShowRelease: z.boolean().default(false),
    noShowReleaseAt: z.date().nullable().default(null),
    overrideCapacity: z.boolean(),
  })
  .refine((v) => !v.registrationOpensAt || !v.registrationClosesAt || v.registrationOpensAt < v.registrationClosesAt, {
    message: "Opening time must be before closing time",
    path: ["registrationClosesAt"],
  });

/* ------------------------- Launch-event content ------------------------- */

const hhmm = z.string().transform(clean).pipe(z.string().regex(/^([01]?\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM, e.g. 13:30"));
const optionalId = z
  .string()
  .optional()
  .transform((v) => (v ? clean(v) : ""))
  .pipe(z.string().max(64))
  .transform((v) => v || null);

export const agendaItemSchema = z.object({
  eventId: z.string().min(1).max(64),
  start: hhmm,
  end: hhmm,
  title: text(2, 120),
  description: optionalText(600),
  type: z.enum(AGENDA_TYPES),
  speakerId: optionalId,
  location: optionalText(120),
  published: z.boolean(),
});
export type AgendaItemData = z.output<typeof agendaItemSchema>;

export const speakerSchema = z.object({
  name: text(2, 100),
  role: text(2, 120),
  organization: optionalText(120),
  bio: optionalText(1200),
  talkTitle: optionalText(160),
  tags: list.pipe(z.array(z.string().max(30)).max(8)),
  linkedin: urlOrEmpty,
  github: urlOrEmpty,
  featured: z.boolean(),
  published: z.boolean(),
  order: z.coerce.number().int().min(0).max(999),
});
export type SpeakerData = z.output<typeof speakerSchema>;

export const faqSchema = z.object({
  question: text(5, 200),
  answer: text(5, 2000),
  category: z.enum(FAQ_CATEGORIES),
  order: z.coerce.number().int().min(0).max(999),
  published: z.boolean(),
});
export type FaqData = z.output<typeof faqSchema>;

export const VOLUNTEER_TEAMS = ["TECHNICAL", "CORPORATE", "CREATIVES"] as const;
export const VOLUNTEER_TEAM_LABELS: Record<(typeof VOLUNTEER_TEAMS)[number], string> = { TECHNICAL: "Technical", CORPORATE: "Corporate", CREATIVES: "Creatives" };
export const AVAILABILITY = ["YES", "PARTLY", "NO"] as const;
export const AVAILABILITY_LABELS: Record<(typeof AVAILABILITY)[number], string> = { YES: "Yes, the whole event", PARTLY: "Partly", NO: "No" };
export const VOLUNTEER_STATUSES = ["NEW", "SHORTLISTED", "ACCEPTED", "REJECTED"] as const;
export type VolunteerStatus = (typeof VOLUNTEER_STATUSES)[number];

const volunteerFields = z.object({
  name: z.string().transform(clean).pipe(z.string().min(2, "Enter your name").max(100)),
  email: z.string().transform((v) => clean(v).toLowerCase()).pipe(z.string().email("Enter a valid email").max(254)),
  phone: z
    .string()
    .transform((v) => clean(v).replace(/[\s-]/g, ""))
    .pipe(z.string().regex(/^\+?\d{10,14}$/, "Enter a valid phone/WhatsApp number")),
  usn: z
    .string()
    .transform((v) => clean(v).toUpperCase().replace(/\s/g, ""))
    .pipe(z.string().min(1, "Enter your USN").min(6, "Enter your full USN").max(15).regex(/^[0-9A-Z]*$/, "USN should only contain letters and numbers")),
  college: z.string().transform(clean).pipe(z.string().min(2, "Enter your college").max(150)),
  branch: z.string().transform(clean).pipe(z.string().min(2, "Enter your branch").max(100)),
  year: z.enum(YEARS, { errorMap: () => ({ message: "Choose your year" }) }),
  team: z.enum(VOLUNTEER_TEAMS, { errorMap: () => ({ message: "Choose a team" }) }),
  subRole: optionalText(80),
  availability: z.enum(AVAILABILITY, { errorMap: () => ({ message: "Tell us if you're free on the day" }) }),
  skills: optionalText(400),
  link: urlOrEmpty,
  reason: z.string().transform(clean).pipe(z.string().min(20, "Tell us a bit more (at least 20 characters)").max(600, "Keep it under 600 characters")),
  consent: z.literal(true, { errorMap: () => ({ message: "You must agree to continue" }) }),
  /** Honeypot: real users never see or fill this. */
  website: z.string().max(200).optional(),
});
/** Questions admins may delete from the volunteer form; stored as "" (or null) when missing. */
type VolunteerOptional = "branch" | "year" | "subRole" | "availability" | "skills" | "link" | "reason";
type VolunteerFull = z.output<typeof volunteerFields>;
export type VolunteerFormInput = z.input<typeof volunteerFields>;
export type VolunteerFormData = Omit<VolunteerFull, VolunteerOptional> & Partial<Pick<VolunteerFull, VolunteerOptional>>;

/** The volunteer check for the form as configured: questions deleted in Admin → Forms aren't required. */
export function volunteerSchemaFor(cfg?: FormConfig): z.ZodType<VolunteerFormData, z.ZodTypeDef, VolunteerFormInput> {
  return volunteerFields.extend(dropFields(deletedFields("volunteer", cfg))) as never;
}
export const volunteerSchema = volunteerSchemaFor();
export const volunteerFormSchema = (cfg: FormConfig) => volunteerFields.extend({ ...dropFields(deletedFields("volunteer", cfg)), answers: answersSchema(cfg.custom).default({}) });

/** Admin correction of a volunteer application (the 20-character minimum for "why" only applies to applicants). */
export const volunteerEditSchema = volunteerFields.omit({ consent: true, website: true }).extend({
  branch: blankOk(z.string().transform(clean).pipe(z.string().min(2, "Enter the branch").max(100))),
  year: blankOk(z.enum(YEARS)),
  availability: blankOk(z.enum(AVAILABILITY)),
  reason: blankOk(z.string().transform(clean).pipe(z.string().max(600, "Keep it under 600 characters"))),
  answers: answersInput,
});
export type VolunteerEditData = z.output<typeof volunteerEditSchema>;
