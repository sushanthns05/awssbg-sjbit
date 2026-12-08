import { ZodError } from "zod";
import { store } from "@/lib/data";
import { audit } from "@/lib/repo/audit";
import {
  answersSchema,
  FORM_KINDS,
  optionsFor,
  parseFormConfig,
  readFormConfig,
  toStoredAnswers,
  type FormConfig,
  type FormConfigs,
  type FormKind,
} from "@/lib/forms/config";

/** Site setting holding one form's admin-edited content (JSON). Missing = the built-in wording. */
export const formConfigKey = (kind: FormKind) => `form.${kind}`;

export async function getFormConfig(kind: FormKind): Promise<FormConfig> {
  return readFormConfig(kind, await store().getSetting(formConfigKey(kind)));
}

export async function getFormConfigs(): Promise<FormConfigs> {
  const [registration, volunteer] = await Promise.all(FORM_KINDS.map((k) => getFormConfig(k)));
  return { registration: registration!, volunteer: volunteer! };
}

/** Validates and saves a form's content; records which parts changed in the audit log. */
export async function saveFormConfig(kind: FormKind, input: unknown, actor: string): Promise<FormConfig> {
  const next = parseFormConfig(kind, input);
  const before = await getFormConfig(kind);
  await store().setSetting(formConfigKey(kind), JSON.stringify(next));
  const ids = (c: FormConfig) => new Set(c.custom.map((q) => q.id));
  const [was, now] = [ids(before), ids(next)];
  await audit(actor, "form.update", "Form", kind, {
    questionsAdded: [...now].filter((id) => !was.has(id)).length,
    questionsRemoved: [...was].filter((id) => !now.has(id)).length,
    questions: next.custom.length,
    fieldsEdited: Object.keys(next.fields).length,
    fieldsDeleted: Object.values(next.fields).filter((f) => f.hidden).length,
  });
  return next;
}

/** A ZodError whose field is `answers.<id>`, so the public form can show it next to the question. */
const fieldError = (path: string[], message: string) => new ZodError([{ code: "custom", path, message }]);

/**
 * Checks a public submission's answers to the custom questions (and, for registration, the editable
 * choice lists) against the form as it is now. Returns the answers ready to store.
 */
export function checkSubmission(kind: FormKind, cfg: FormConfig, data: { heardFrom?: string; interests?: string[] }, answers: unknown): string {
  if (kind === "registration") {
    const heard = optionsFor(cfg, "heardFrom");
    if (data.heardFrom !== undefined && !heard.includes(data.heardFrom)) throw fieldError(["heardFrom"], "The choices changed. Please choose again.");
    const interests = optionsFor(cfg, "interests");
    if (data.interests && !data.interests.every((i) => interests.includes(i))) throw fieldError(["interests"], "The choices changed. Please pick again.");
  }
  const parsed = answersSchema(cfg.custom).safeParse(answers ?? {});
  if (!parsed.success) {
    const issue = parsed.error.issues[0]!;
    throw fieldError(["answers", String(issue.path[0] ?? "")], issue.message);
  }
  return JSON.stringify(toStoredAnswers(cfg.custom, parsed.data));
}
