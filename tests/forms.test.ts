import { beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";
import { store } from "@/lib/data";
import { SLUG, wipe } from "./helpers";
import { registrationSchema, registrationSchemaFor, volunteerSchema, volunteerSchemaFor, type RegistrationInput } from "@/lib/validation";
import { applyDataUpdates, dataUpdates } from "@/lib/data-updates";
import { editRegistrationDetails, submitApplication } from "@/lib/services/registrations";
import { editVolunteerDetails, listVolunteers, submitVolunteer, volunteersCsv } from "@/lib/services/volunteers";
import { formConfigKey, getFormConfig, saveFormConfig } from "@/lib/services/forms";
import { answerColumns, deletedFields, fieldText, optionsFor, parseFormConfig, readStoredAnswers } from "@/lib/forms/config";
import { errorResponse } from "@/lib/http";
import { snapshotFromDb } from "@/lib/public-data";

vi.spyOn(console, "info").mockImplementation(() => undefined);
vi.spyOn(console, "log").mockImplementation(() => undefined);

const ADMIN = "admin@test.dev";
const TSHIRT = { id: "q_tshirt", label: "T-shirt size", type: "choice", options: ["S", "M", "L"], required: true };
const LAPTOP = { id: "q_laptop", label: "Will you bring a laptop?", hint: "For the hands-on lab", type: "short", required: false };
const TOPICS = { id: "q_topics", label: "Topics you'd like", type: "multi", options: ["Serverless", "GenAI"], required: false };

async function openEvent() {
  await wipe();
  return store().createEvent({
    slug: SLUG,
    title: "Test Event",
    tagline: "t",
    description: "d",
    startsAt: new Date(Date.now() + 7 * 86_400_000),
    endsAt: new Date(Date.now() + 7 * 86_400_000 + 3 * 3_600_000),
    venue: "SJBIT",
    hasRegistration: true,
    registrationOpen: true,
    waitlistEnabled: true,
    capacity: 10,
  });
}

let n = 0;
function input(over: Partial<RegistrationInput> = {}) {
  n++;
  return registrationSchema.parse({
    fullName: `Student ${n}`,
    email: `student${n}@example.com`,
    phone: "+91 98765 43210",
    isSjbit: true,
    usn: `1JB23CS${String(n).padStart(3, "0")}`,
    department: "CSE",
    yearOfStudy: "2",
    heardFrom: "Instagram",
    awsExperience: "NONE",
    interests: ["Cloud Computing"],
    meetupIdentifier: `student${n}@example.com`,
    consent: true,
    ...over,
  });
}

const editInput = (r: { fullName: string; email: string; phone: string; usn: string | null; collegeName: string; department: string; yearOfStudy: string; heardFrom: string; awsExperience: string; interests: string; meetupIdentifier: string }, over: Record<string, unknown> = {}) => ({
  fullName: r.fullName,
  email: r.email,
  phone: r.phone,
  usn: r.usn ?? "",
  collegeName: r.collegeName,
  department: r.department,
  yearOfStudy: r.yearOfStudy,
  heardFrom: r.heardFrom,
  awsExperience: r.awsExperience,
  interests: JSON.parse(r.interests) as string[],
  meetupIdentifier: r.meetupIdentifier,
  accessibilityNeeds: "",
  answers: {},
  ...over,
});

const volunteer = {
  name: "Asha K",
  email: "asha@example.com",
  phone: "+91 98765 43210",
  usn: "1JB23IS001",
  college: "SJB Institute of Technology",
  branch: "ISE",
  year: "2",
  team: "TECHNICAL",
  availability: "YES",
  link: "",
  reason: "I want to learn how events are run end to end.",
  consent: true,
} as const;

describe("form content (Admin → Forms)", () => {
  beforeEach(wipe);

  it("keeps only valid changes: own fields, optional ones hidden, choices on registration only", () => {
    const cfg = parseFormConfig("registration", {
      fields: { fullName: { label: "Your name", hidden: true }, accessibilityNeeds: { hidden: true }, bogus: { label: "x" }, heardFrom: { placeholder: "ignored" } },
      options: { heardFrom: ["Instagram", "College fest"] },
      custom: [TSHIRT],
    });
    expect(cfg.fields.fullName).toEqual({ label: "Your name" }); // required: can't be hidden
    expect(cfg.fields.accessibilityNeeds).toEqual({ hidden: true });
    expect(cfg.fields.bogus).toBeUndefined();
    expect(cfg.fields.heardFrom).toBeUndefined(); // a select has no placeholder
    expect(optionsFor(cfg, "heardFrom")).toEqual(["Instagram", "College fest"]);
    expect(optionsFor(cfg, "interests")).toContain("Cloud Computing");
    expect(fieldText("registration", cfg, "fullName")).toMatchObject({ label: "Your name", hidden: false, customLabel: true });
    expect(fieldText("registration", cfg, "phone").label).toBe("Phone / WhatsApp");
    expect(parseFormConfig("volunteer", { options: { heardFrom: ["A"] } }).options).toEqual({});

    expect(() => parseFormConfig("registration", { custom: [{ ...TSHIRT, options: [] }] })).toThrow(/at least one choice/);
    expect(() => parseFormConfig("registration", { custom: [TSHIRT, TSHIRT] })).toThrow(/share an id/);
    expect(() => parseFormConfig("registration", { custom: [{ ...TSHIRT, label: "" }] })).toThrow(/needs a label/);
    expect(() => parseFormConfig("registration", { custom: [{ ...TSHIRT, id: "../x" }] })).toThrow();
    expect(parseFormConfig("registration", { custom: [{ ...LAPTOP, options: ["leftover"] }] }).custom[0]!.options).toEqual([]);
  });

  it("saves, audits and serves the content; unreadable settings fall back to the defaults", async () => {
    await saveFormConfig("volunteer", { fields: { reason: { label: "Why us?" } }, custom: [LAPTOP] }, ADMIN);
    expect((await getFormConfig("volunteer")).fields.reason!.label).toBe("Why us?");
    expect((await snapshotFromDb()).forms.volunteer.custom.map((q) => q.id)).toEqual(["q_laptop"]);
    const log = (await store().listAudit(5)).find((a) => a.action === "form.update")!;
    expect(log).toMatchObject({ actorEmail: ADMIN, entity: "Form", entityId: "volunteer" });

    await store().setSetting(formConfigKey("volunteer"), "{not json");
    expect(await getFormConfig("volunteer")).toEqual({ fields: {}, options: {}, custom: [] });
  });

  it("deletes only questions that aren't needed to run the event, and keeps an emptied help text empty", () => {
    const reg = parseFormConfig("registration", {
      fields: { heardFrom: { hidden: true }, interests: { hidden: true }, email: { hidden: true }, usn: { hidden: true }, phone: { hint: "" } },
    });
    expect([...deletedFields("registration", reg)].sort()).toEqual(["heardFrom", "interests"]);
    expect(fieldText("registration", reg, "phone").hint).toBeUndefined();
    const vol = parseFormConfig("volunteer", { fields: { team: { hidden: true }, reason: { hidden: true }, skills: { hidden: true } } });
    expect([...deletedFields("volunteer", vol)].sort()).toEqual(["reason", "skills"]);
  });

  it("the deploy update deletes the dietary question and keeps the other edits", async () => {
    await saveFormConfig("registration", { fields: { fullName: { label: "Your name" } }, custom: [TSHIRT] }, ADMIN);
    const update = dataUpdates.find((u) => u.id === "2026-12-08-delete-dietary-question")!;
    expect(await applyDataUpdates([update])).toEqual([update.id]);
    const cfg = await getFormConfig("registration");
    expect(cfg.fields).toEqual({ fullName: { label: "Your name" }, accessibilityNeeds: { hidden: true } });
    expect(cfg.custom.map((q) => q.id)).toEqual(["q_tshirt"]);
    expect(await applyDataUpdates([update])).toEqual([]); // runs once
  });
});

describe("submissions with extra questions", () => {
  beforeEach(openEvent);

  it("checks and stores answers to extra questions with their wording", async () => {
    await saveFormConfig("registration", { custom: [TSHIRT, LAPTOP, TOPICS] }, ADMIN);
    await expect(submitApplication(SLUG, input(), new Date(), {})).rejects.toBeInstanceOf(ZodError);
    await expect(submitApplication(SLUG, input(), new Date(), { q_tshirt: "XXL" })).rejects.toThrow(/Choose from the list/);

    const r = await submitApplication(SLUG, input(), new Date(), { q_tshirt: "M", q_laptop: "  yes  ", q_topics: "GenAI", q_unknown: "dropped" });
    expect(readStoredAnswers(r.customAnswers)).toEqual([
      { id: "q_tshirt", label: "T-shirt size", value: "M" },
      { id: "q_laptop", label: "Will you bring a laptop?", value: "yes" },
      { id: "q_topics", label: "Topics you'd like", value: ["GenAI"] },
    ]);
  });

  it("reports a missing answer under answers.<id> so the form can show it by the question", async () => {
    await saveFormConfig("registration", { custom: [TSHIRT] }, ADMIN);
    const err = await submitApplication(SLUG, input(), new Date(), {}).catch((e: unknown) => e);
    const body = (await errorResponse(err).json()) as { fields: Record<string, string[]> };
    expect(body.fields).toEqual({ "answers.q_tshirt": ["Choose one"] });
  });

  it("checks the editable choice lists against the form as it is now", async () => {
    await saveFormConfig("registration", { options: { heardFrom: ["College fest", "Other"], interests: ["Serverless"] } }, ADMIN);
    await expect(submitApplication(SLUG, input())).rejects.toThrow(/choices changed/);
    const r = await submitApplication(SLUG, input({ heardFrom: "College fest", interests: ["Serverless"] }));
    expect(r.heardFrom).toBe("College fest");
    expect(r.customAnswers).toBe("[]");
  });

  it("accepts a submission without the deleted questions and stores them blank", async () => {
    const cfg = await saveFormConfig(
      "registration",
      { fields: { heardFrom: { hidden: true }, department: { hidden: true }, yearOfStudy: { hidden: true }, awsExperience: { hidden: true }, interests: { hidden: true }, accessibilityNeeds: { hidden: true } } },
      ADMIN,
    );
    const data = registrationSchemaFor(cfg).parse({
      fullName: "Kiran R",
      email: "kiran@example.com",
      phone: "+91 98765 43210",
      isSjbit: true,
      usn: "1JB23CS900",
      meetupIdentifier: "kiran@example.com",
      heardFrom: "Something stale",
      accessibilityNeeds: "dropped",
      consent: true,
    });
    const r = await submitApplication(SLUG, data);
    expect(r).toMatchObject({ heardFrom: "", department: "", yearOfStudy: "", awsExperience: "", interests: "[]", accessibilityNeeds: null });

    const vcfg = await saveFormConfig("volunteer", { fields: { branch: { hidden: true }, year: { hidden: true }, availability: { hidden: true }, reason: { hidden: true } } }, ADMIN);
    const { branch: _b, year: _y, availability: _a, reason: _r, ...rest } = volunteer;
    const v = await submitVolunteer(volunteerSchemaFor(vcfg).parse(rest));
    expect(v).toMatchObject({ branch: "", year: "", availability: "", reason: "" });
    expect(() => volunteerSchema.parse(rest)).toThrow(); // still required while the questions are on the form
  });

  it("stores volunteer answers and adds a CSV column per question", async () => {
    await saveFormConfig("volunteer", { custom: [TSHIRT, TOPICS] }, ADMIN);
    await expect(submitVolunteer(volunteerSchema.parse(volunteer), {})).rejects.toBeInstanceOf(ZodError);
    await submitVolunteer(volunteerSchema.parse(volunteer), { q_tshirt: "L", q_topics: ["Serverless", "GenAI"] });
    const csv = await volunteersCsv(await listVolunteers());
    const [header, row] = csv.replace(/^﻿/, "").split("\r\n");
    expect(header).toContain("T-shirt size,Topics you'd like,Notes");
    expect(row).toContain("L,\"Serverless, GenAI\"");
  });

  it("keeps CSV columns for answers to removed questions, headed by their old wording", () => {
    const answers = [JSON.stringify([{ id: "q_old", label: "Old question", value: "kept" }]), "[]", null];
    const cols = answerColumns(answers, [{ id: "q_new", label: "New question", type: "short", options: [], required: false, hint: undefined }]);
    expect(cols.headers).toEqual(["Old question"]); // nobody answered the new one yet
    expect(answers.map((a) => cols.cells(a))).toEqual([["kept"], [""], [""]]);
  });
});

describe("admin corrections to submitted answers", () => {
  beforeEach(openEvent);

  it("saves only changed fields, keeps status and seat category, and audits the field names", async () => {
    const r = await submitApplication(SLUG, input());
    const out = await editRegistrationDetails(r.id, editInput(r, { fullName: "Asha Rao", department: "ISE" }), ADMIN);
    expect(out.changed.sort()).toEqual(["department", "fullName"]);
    expect(out.reg).toMatchObject({ fullName: "Asha Rao", department: "ISE", status: r.status, seatCategory: "SJBIT", collegeName: r.collegeName });
    const log = (await store().listAuditFor("Registration", r.id, 5)).find((a) => a.action === "registration.edit")!;
    expect(JSON.parse(log.details ?? "{}")).toEqual({ fields: ["fullName", "department"] });

    expect((await editRegistrationDetails(r.id, editInput(out.reg), ADMIN)).changed).toEqual([]);
    // The college of an SJBIT seat isn't editable here.
    expect((await editRegistrationDetails(r.id, editInput(out.reg, { collegeName: "Elsewhere" }), ADMIN)).reg.collegeName).toBe(r.collegeName);
  });

  it("moves the one-per-event email and USN checks with an edit", async () => {
    const a = await submitApplication(SLUG, input());
    const b = await submitApplication(SLUG, input());
    await expect(editRegistrationDetails(a.id, editInput(a, { email: b.email }), ADMIN)).rejects.toMatchObject({ code: "DUPLICATE" });
    await expect(editRegistrationDetails(a.id, editInput(a, { usn: b.usn }), ADMIN)).rejects.toMatchObject({ code: "DUPLICATE" });

    const moved = await editRegistrationDetails(a.id, editInput(a, { email: "New@Example.com", usn: "1jb23cs900" }), ADMIN);
    expect(moved.reg).toMatchObject({ email: "new@example.com", usn: "1JB23CS900" });
    // The old email and USN are free again; the new ones are taken.
    await expect(submitApplication(SLUG, input({ email: a.email, usn: a.usn! }))).resolves.toBeTruthy();
    await expect(submitApplication(SLUG, input({ email: "new@example.com" }))).rejects.toMatchObject({ code: "DUPLICATE" });
    await expect(submitApplication(SLUG, input({ usn: "1JB23CS900" }))).rejects.toMatchObject({ code: "DUPLICATE" });
  });

  it("edits answers to current questions, keeps answers to removed ones, and never requires new ones", async () => {
    await saveFormConfig("registration", { custom: [{ ...TSHIRT, required: false }, LAPTOP] }, ADMIN);
    const r = await submitApplication(SLUG, input(), new Date(), { q_tshirt: "S", q_laptop: "Yes" });
    await saveFormConfig("registration", { custom: [TSHIRT, TOPICS] }, ADMIN); // laptop removed, t-shirt now required
    const out = await editRegistrationDetails(r.id, editInput(r, { answers: { q_tshirt: "", q_topics: ["Serverless"] } }), ADMIN);
    expect(readStoredAnswers(out.reg.customAnswers)).toEqual([
      { id: "q_topics", label: "Topics you'd like", value: ["Serverless"] },
      { id: "q_laptop", label: "Will you bring a laptop?", value: "Yes" },
    ]);
    await expect(editRegistrationDetails(r.id, editInput(r, { answers: { q_tshirt: "XXL" } }), ADMIN)).rejects.toThrow(/Choose from the list/);
  });

  it("corrects a volunteer application and moves its one-per-email check", async () => {
    await saveFormConfig("volunteer", { custom: [LAPTOP] }, ADMIN);
    const a = await submitVolunteer(volunteerSchema.parse(volunteer), { q_laptop: "No" });
    await submitVolunteer(volunteerSchema.parse({ ...volunteer, email: "ravi@example.com", usn: "1JB23IS002" }));
    const edit = { ...volunteer, link: "", subRole: "", skills: "", answers: { q_laptop: "Yes" } };
    await expect(editVolunteerDetails(a.id, { ...edit, email: "ravi@example.com" }, ADMIN)).rejects.toMatchObject({ code: "DUPLICATE" });

    const out = await editVolunteerDetails(a.id, { ...edit, email: "asha.k@example.com", team: "CREATIVES", reason: "Short" }, ADMIN);
    expect(out.changed.sort()).toEqual(["customAnswers", "email", "reason", "team"]);
    expect(out.volunteer).toMatchObject({ email: "asha.k@example.com", team: "CREATIVES", status: "NEW" });
    expect(readStoredAnswers(out.volunteer.customAnswers)).toEqual([{ id: "q_laptop", label: "Will you bring a laptop?", value: "Yes" }]);
    await expect(submitVolunteer(volunteerSchema.parse(volunteer))).resolves.toBeTruthy(); // old email free again
    await expect(submitVolunteer(volunteerSchema.parse({ ...volunteer, email: "asha.k@example.com" }))).rejects.toThrow(/already applied/);
  });
});
