import { z } from "zod";
import { projectTags } from "@/content/projects";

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
export const HEARD_FROM = ["Instagram", "LinkedIn", "WhatsApp", "Meetup", "Friend or classmate", "Faculty", "Poster on campus", "Other"] as const;
export const EXPERIENCE = ["NONE", "BEGINNER", "INTERMEDIATE"] as const;
export const EXPERIENCE_LABELS: Record<(typeof EXPERIENCE)[number], string> = {
  NONE: "None",
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
};
export const INTERESTS = [
  "Cloud Computing",
  "AI & ML",
  "DevOps",
  "Software Engineering",
  "Open Source",
  "Cybersecurity",
  "Data & Analytics",
  "Design & Media",
  "Events & Community",
] as const;

export const SJBIT_NAME = "SJB Institute of Technology";

export const registrationSchema = z
  .object({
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
      .pipe(z.string().max(15).regex(/^[0-9A-Z]*$/, "USN should only contain letters and numbers"))
      .transform((v) => v || undefined),
    collegeName: optionalText(150),
    department: text(2, 100),
    yearOfStudy: z.enum(YEARS, { errorMap: () => ({ message: "Choose your year" }) }),
    heardFrom: z.enum(HEARD_FROM, { errorMap: () => ({ message: "Tell us how you heard about us" }) }),
    awsExperience: z.enum(EXPERIENCE, { errorMap: () => ({ message: "Choose your AWS experience" }) }),
    interests: z.array(z.enum(INTERESTS)).min(1, "Pick at least one interest").max(INTERESTS.length),
    meetupIdentifier: text(2, 120),
    accessibilityNeeds: optionalText(500),
    consent: z.literal(true, { errorMap: () => ({ message: "You must agree to continue" }) }),
    /** Honeypot: real users never see or fill this. */
    website: z.string().max(200).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.isSjbit && !v.usn) ctx.addIssue({ code: "custom", path: ["usn"], message: "USN is required for SJBIT students" });
    if (v.isSjbit && v.usn && v.usn.length < 6) ctx.addIssue({ code: "custom", path: ["usn"], message: "Enter your full USN" });
    if (!v.isSjbit && (!v.collegeName || v.collegeName.length < 2))
      ctx.addIssue({ code: "custom", path: ["collegeName"], message: "Enter your college name" });
  });

export type RegistrationInput = z.input<typeof registrationSchema>;
export type RegistrationData = z.output<typeof registrationSchema>;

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
  tier: z.enum(["LEADER", "LEAD", "CO_LEAD", "MEMBER"]),
  title: text(1, 120),
  photo: pathOrUrlOrEmpty,
  linkedin: urlOrEmpty,
  github: urlOrEmpty,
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
  agenda: z.array(agendaItem).max(30),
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
    overrideCapacity: z.boolean(),
  })
  .refine((v) => !v.registrationOpensAt || !v.registrationClosesAt || v.registrationOpensAt < v.registrationClosesAt, {
    message: "Opening time must be before closing time",
    path: ["registrationClosesAt"],
  });
