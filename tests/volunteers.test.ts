import { beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "@/lib/data";
import { volunteerSchema, type VolunteerFormInput } from "@/lib/validation";
import { isVolunteeringOpen, listVolunteers, setVolunteeringOpen, submitVolunteer, updateVolunteer, volunteersCsv } from "@/lib/services/volunteers";
import { wipe } from "./helpers";

vi.spyOn(console, "info").mockImplementation(() => undefined);
vi.spyOn(console, "log").mockImplementation(() => undefined);

const base: VolunteerFormInput = {
  name: "Asha K",
  email: "Asha@Example.com",
  phone: "+91 98765 43210",
  usn: "1jb23is001",
  college: "SJB Institute of Technology",
  branch: "ISE",
  year: "2",
  team: "TECHNICAL",
  availability: "YES",
  link: "",
  reason: "I want to learn how events are run end to end.",
  consent: true,
};
const parse = (over: Partial<VolunteerFormInput> = {}) => volunteerSchema.parse({ ...base, ...over });

describe("volunteer applications", () => {
  beforeEach(wipe);

  it("validates and normalises the form", () => {
    const d = parse();
    expect(d.email).toBe("asha@example.com");
    expect(d.usn).toBe("1JB23IS001");
    expect(d.phone).toBe("+919876543210");
    expect(volunteerSchema.safeParse({ ...base, reason: "too short" }).success).toBe(false);
    expect(volunteerSchema.safeParse({ ...base, reason: "x".repeat(601) }).success).toBe(false);
    expect(volunteerSchema.safeParse({ ...base, consent: false }).success).toBe(false);
    expect(volunteerSchema.safeParse({ ...base, team: "PR" }).success).toBe(false);
  });

  it("accepts one application per email", async () => {
    await submitVolunteer(parse());
    await expect(submitVolunteer(parse({ email: "asha@example.com", name: "Someone Else" }))).rejects.toThrow(/already applied/);
    expect(await store().countRecords("volunteers")).toBe(1);
  });

  it("refuses applications while closed", async () => {
    expect(await isVolunteeringOpen()).toBe(true);
    await setVolunteeringOpen(false, "admin@test.dev");
    await expect(submitVolunteer(parse())).rejects.toThrow(/closed/);
    await setVolunteeringOpen(true, "admin@test.dev");
    await expect(submitVolunteer(parse())).resolves.toBeTruthy();
  });

  it("filters, updates status/notes and exports CSV", async () => {
    const a = await submitVolunteer(parse());
    await submitVolunteer(parse({ email: "ravi@example.com", name: "Ravi", team: "CREATIVES", year: "3", availability: "PARTLY" }));
    expect((await listVolunteers({ team: "CREATIVES" })).map((v) => v.name)).toEqual(["Ravi"]);
    expect((await listVolunteers({ q: "1jb23" })).length).toBe(2);
    expect((await listVolunteers({ availability: "PARTLY", year: "3" })).length).toBe(1);

    await updateVolunteer(a.id, { status: "SHORTLISTED", notes: "=call first" }, "admin@test.dev");
    expect((await listVolunteers({ status: "SHORTLISTED" })).map((v) => v.id)).toEqual([a.id]);
    await expect(updateVolunteer(a.id, { status: "HIRED" as never }, "admin@test.dev")).rejects.toThrow(/Unknown status/);

    const csv = await volunteersCsv(await listVolunteers());
    expect(csv.split("\r\n")).toHaveLength(3);
    expect(csv).toContain("'=call first"); // formula injection neutralised
    expect(csv).toContain("Creatives");
  });
});
