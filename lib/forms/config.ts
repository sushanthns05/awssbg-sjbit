import { z } from "zod";

/**
 * Admin-editable content of the public registration and volunteer forms (Admin → Forms).
 * Safe to import in the browser: no server code here.
 *
 * Built-in questions can be reworded. Most can also be deleted from the form (stored as `hidden`); the ones
 * check-in, emails, seat categories and Meetup matching rely on are locked. Admins can also add their own
 * questions; answers to those are stored with each submission together with the question's wording at the time.
 */

export const FORM_KINDS = ["registration", "volunteer"] as const;
export type FormKind = (typeof FORM_KINDS)[number];
export const FORM_TITLES: Record<FormKind, string> = { registration: "Event registration", volunteer: "Volunteer application" };

/**
 * A built-in question as shipped. `required`: must be answered while it's on the form. `removable`: admins may
 * delete it from the form (otherwise `locked` says why not). `text`: a typed answer, so it can have a placeholder.
 */
export type BuiltInField = { key: string; label: string; hint?: string; placeholder?: string; required: boolean; removable: boolean; locked?: string; text: boolean };

const f = (key: string, label: string, opts: Partial<Omit<BuiltInField, "key" | "label">> = {}): BuiltInField => ({ key, label, required: true, removable: true, text: true, ...opts });
const locked = (why: string) => ({ removable: false, locked: why });

export const BUILT_IN_FIELDS: Record<FormKind, BuiltInField[]> = {
  registration: [
    f("fullName", "Full name", locked("Shown on the ticket and at check-in")),
    f("email", "Email (college or personal)", locked("Tickets and updates are emailed here")),
    f("phone", "Phone / WhatsApp", { hint: "10-digit number, with +91 if you like", ...locked("Needed to reach attendees") }),
    f("heardFrom", "How did you hear about us?", { text: false }),
    f("collegeName", "College name", { placeholder: "e.g. RV College of Engineering", ...locked("Decides the seat category") }),
    f("usn", "USN", { hint: "e.g. 1JB23CS001", ...locked("One application per USN") }),
    f("department", "Department / branch", { placeholder: "e.g. Computer Science" }),
    f("yearOfStudy", "Year of study", { text: false }),
    f("awsExperience", "Prior AWS experience", { text: false }),
    f("interests", "Areas of interest", { text: false }),
    f("meetupIdentifier", "Meetup profile name or email", {
      hint: "The name on your Meetup profile, or the email you signed up to Meetup with. Without a match you can't be confirmed.",
      ...locked("Used to match Meetup RSVPs"),
    }),
    f("accessibilityNeeds", "Dietary or accessibility needs (optional)", { required: false }),
  ],
  volunteer: [
    f("name", "Full name", locked("Needed to review the application")),
    f("email", "Email", locked("Replies are emailed here")),
    f("phone", "Phone / WhatsApp", locked("Needed to reach volunteers")),
    f("usn", "USN", locked("Needed to identify the student")),
    f("college", "College", locked("Needed to identify the student")),
    f("branch", "Branch", { placeholder: "e.g. ISE" }),
    f("year", "Year", { text: false }),
    f("team", "Preferred team", { text: false, ...locked("Applications are sorted by team") }),
    f("subRole", "Sub-role you'd like (optional)", { required: false }),
    f("availability", "Are you available on the event day?", { text: false }),
    f("skills", "Skills (optional)", { required: false, hint: "Tools, design, writing, anchoring, logistics… anything useful." }),
    f("link", "Link (optional)", { required: false, hint: "Portfolio, LinkedIn or GitHub.", placeholder: "https://" }),
    f("reason", "Why do you want to volunteer?"),
  ],
};

/** Choice lists admins can edit (registration form). Stored answers are plain text, so old answers stay readable. */
export const DEFAULT_OPTIONS = {
  heardFrom: ["Instagram", "LinkedIn", "WhatsApp", "Meetup", "Friend or classmate", "Faculty", "Poster on campus", "Other"],
  interests: [
    "Cloud Computing",
    "AI & ML",
    "DevOps",
    "Software Engineering",
    "Open Source",
    "Cybersecurity",
    "Data & Analytics",
    "Design & Media",
    "Events & Community",
  ],
};
export type OptionList = keyof typeof DEFAULT_OPTIONS;
export const OPTION_LISTS: { key: OptionList; label: string }[] = [
  { key: "heardFrom", label: "How did you hear about us? (choices)" },
  { key: "interests", label: "Areas of interest (choices)" },
];

export const QUESTION_TYPES = ["short", "long", "choice", "multi"] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];
export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  short: "Short answer",
  long: "Paragraph",
  choice: "One choice (dropdown)",
  multi: "Several choices (checkboxes)",
};
export const SHORT_MAX = 200;
export const LONG_MAX = 1000;
export const MAX_QUESTIONS = 15;

const line = (max: number) => z.string().transform((v) => v.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim()).pipe(z.string().max(max));
const optLine = (max: number) =>
  z
    .string()
    .optional()
    .transform((v) => v ?? "")
    .pipe(line(max))
    .transform((v) => v || undefined);
const optionList = z.array(line(80).pipe(z.string().min(1))).min(1, "Add at least one choice").max(30, "At most 30 choices");

export const customQuestionSchema = z
  .object({
    id: z.string().regex(/^q_[a-z0-9]{4,20}$/, "Invalid question id"),
    label: line(200).pipe(z.string().min(2, "Every question needs a label")),
    hint: optLine(300),
    type: z.enum(QUESTION_TYPES),
    options: z.array(line(80).pipe(z.string().min(1))).max(30).default([]),
    required: z.boolean().default(false),
  })
  .superRefine((q, ctx) => {
    const needsOptions = q.type === "choice" || q.type === "multi";
    if (needsOptions && q.options.length === 0) ctx.addIssue({ code: "custom", path: ["options"], message: `"${q.label}" needs at least one choice` });
    if (new Set(q.options).size !== q.options.length) ctx.addIssue({ code: "custom", path: ["options"], message: `"${q.label}" has the same choice twice` });
  })
  .transform((q) => ({ ...q, options: q.type === "choice" || q.type === "multi" ? q.options : [] }));
export type CustomQuestion = z.output<typeof customQuestionSchema>;

/** Like optLine, but an empty string is kept: it means "no help text / placeholder" rather than "use the default". */
const keepLine = (max: number) => z.union([z.undefined(), line(max)]);
const fieldOverride = z.object({ label: optLine(200), hint: keepLine(300), placeholder: keepLine(120), hidden: z.boolean().optional() });
export type FieldOverride = z.output<typeof fieldOverride>;

export const formConfigSchema = z.object({
  fields: z.record(fieldOverride).default({}),
  options: z.object({ heardFrom: optionList.optional(), interests: optionList.optional() }).default({}),
  custom: z.array(customQuestionSchema).max(MAX_QUESTIONS, `At most ${MAX_QUESTIONS} extra questions`).default([]),
});
export type FormConfig = z.output<typeof formConfigSchema>;
export type FormConfigs = Record<FormKind, FormConfig>;

export const emptyFormConfig = (): FormConfig => ({ fields: {}, options: {}, custom: [] });
export const emptyFormConfigs = (): FormConfigs => ({ registration: emptyFormConfig(), volunteer: emptyFormConfig() });

/** Checks a config for one form: only that form's built-in keys, only deletes removable ones, unique question ids. */
export function parseFormConfig(kind: FormKind, input: unknown): FormConfig {
  const cfg = formConfigSchema.parse(input);
  const known = new Map(BUILT_IN_FIELDS[kind].map((b) => [b.key, b]));
  const fields: Record<string, FieldOverride> = {};
  for (const [key, o] of Object.entries(cfg.fields)) {
    const b = known.get(key);
    if (!b) continue;
    const clean: FieldOverride = { label: o.label, hint: o.hint, placeholder: b.text ? o.placeholder : undefined, hidden: b.removable && o.hidden ? true : undefined };
    if (Object.values(clean).some((v) => v !== undefined)) fields[key] = clean;
  }
  const ids = cfg.custom.map((q) => q.id);
  if (new Set(ids).size !== ids.length) throw new z.ZodError([{ code: "custom", path: ["custom"], message: "Two questions share an id" }]);
  return { fields, options: kind === "registration" ? cfg.options : {}, custom: cfg.custom };
}

/** Reads a stored config, falling back to the defaults if it's missing or unreadable. */
export function readFormConfig(kind: FormKind, raw: string | null | undefined): FormConfig {
  if (!raw) return emptyFormConfig();
  try {
    return parseFormConfig(kind, JSON.parse(raw));
  } catch {
    return emptyFormConfig();
  }
}

/** Effective wording of one built-in field. */
export function fieldText(kind: FormKind, cfg: FormConfig | undefined, key: string) {
  const b = BUILT_IN_FIELDS[kind].find((x) => x.key === key);
  const o = cfg?.fields[key] ?? {};
  return {
    label: o.label ?? b?.label ?? key,
    hint: o.hint !== undefined ? o.hint || undefined : b?.hint,
    placeholder: o.placeholder !== undefined ? o.placeholder || undefined : b?.placeholder,
    /** Deleted from the form in admin. */
    hidden: !!(o.hidden && b?.removable),
    /** True when the label was changed in admin (some defaults depend on context, e.g. SJBIT vs other college). */
    customLabel: o.label !== undefined,
    customHint: o.hint !== undefined,
  };
}

export const optionsFor = (cfg: FormConfig | undefined, list: OptionList): string[] => cfg?.options[list] ?? DEFAULT_OPTIONS[list];

/** Built-in questions deleted from a form in admin. */
export const deletedFields = (kind: FormKind, cfg: FormConfig | undefined) => new Set(BUILT_IN_FIELDS[kind].filter((b) => fieldText(kind, cfg, b.key).hidden).map((b) => b.key));

/* ------------------------------------------------------------------ */
/* Answers to custom questions                                         */
/* ------------------------------------------------------------------ */

export type AnswerValue = string | string[];
/** As stored on a submission (JSON in `customAnswers`): the wording at the time, so answers stay readable. */
export type StoredAnswer = { id: string; label: string; value: AnswerValue };

const toList = (v: unknown) => (v === false || v === null || v === undefined || v === "" ? [] : Array.isArray(v) ? v : [v]);

/**
 * Validates answers to the custom questions. With `forAdmin`, nothing is required (a question added after
 * someone applied must not block editing their other details).
 */
export function answersSchema(custom: CustomQuestion[], forAdmin = false) {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const q of custom) {
    const required = q.required && !forAdmin;
    if (q.type === "multi") {
      shape[q.id] = z.preprocess(
        toList,
        z
          .array(z.string())
          .refine((v) => v.every((x) => q.options.includes(x)), "Choose from the list")
          .refine((v) => !required || v.length > 0, "Choose at least one"),
      );
    } else if (q.type === "choice") {
      shape[q.id] = z.preprocess(
        (v) => (typeof v === "string" ? v : ""),
        z
          .string()
          .refine((v) => v === "" || q.options.includes(v), "Choose from the list")
          .refine((v) => !required || v !== "", "Choose one"),
      );
    } else {
      const max = q.type === "long" ? LONG_MAX : SHORT_MAX;
      shape[q.id] = z.preprocess(
        (v) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim() : ""),
        z
          .string()
          .max(max, `Keep it under ${max} characters`)
          .refine((v) => !required || v !== "", "This question is required"),
      );
    }
  }
  return z.object(shape);
}

/** Answers in question order, empty ones left out, with each question's current wording. */
export function toStoredAnswers(custom: CustomQuestion[], answers: Record<string, unknown>): StoredAnswer[] {
  const out: StoredAnswer[] = [];
  for (const q of custom) {
    const v = answers[q.id];
    if (Array.isArray(v) ? v.length > 0 : typeof v === "string" && v !== "") out.push({ id: q.id, label: q.label, value: v as AnswerValue });
  }
  return out;
}

export function readStoredAnswers(raw: string | null | undefined): StoredAnswer[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as unknown;
    return Array.isArray(v) ? v.filter((a): a is StoredAnswer => !!a && typeof a.id === "string" && typeof a.label === "string" && (typeof a.value === "string" || Array.isArray(a.value))) : [];
  } catch {
    return [];
  }
}

export const answerText = (v: AnswerValue) => (Array.isArray(v) ? v.join(", ") : v);

/**
 * Merges an admin's edit into the stored answers: questions on the form now are replaced by the edit;
 * answers to questions removed since are kept as they were.
 */
export function mergeStoredAnswers(stored: StoredAnswer[], custom: CustomQuestion[], edited: Record<string, unknown>): StoredAnswer[] {
  const current = new Set(custom.map((q) => q.id));
  return [...toStoredAnswers(custom, edited), ...stored.filter((a) => !current.has(a.id))];
}

/**
 * Extra CSV columns for answers to custom questions: one per question that anyone answered, headed by the
 * question's current wording (or its wording when answered, if it was removed since).
 */
export function answerColumns(rawAnswers: (string | null | undefined)[], custom: CustomQuestion[]) {
  const labels = new Map(custom.map((q) => [q.id, q.label]));
  const order: string[] = [...custom.map((q) => q.id)];
  const answered = new Set<string>();
  for (const raw of rawAnswers) {
    for (const a of readStoredAnswers(raw)) {
      answered.add(a.id);
      if (!labels.has(a.id)) {
        labels.set(a.id, a.label);
        order.push(a.id);
      }
    }
  }
  const ids = order.filter((id) => answered.has(id));
  return {
    headers: ids.map((id) => labels.get(id)!),
    cells: (raw: string | null | undefined) => {
      const byId = new Map(readStoredAnswers(raw).map((a) => [a.id, answerText(a.value)]));
      return ids.map((id) => byId.get(id) ?? "");
    },
  };
}
