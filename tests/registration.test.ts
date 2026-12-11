import { beforeEach, describe, expect, it, vi } from "vitest";
import { store, type EventPatch } from "@/lib/data";
import { patchEvent, reg, registrations, SLUG, testEvent, wipe } from "./helpers";
import { AppError } from "@/lib/errors";
import { registrationSchema, type RegistrationInput } from "@/lib/validation";
import {
  bulkApproveFirstN,
  changeStatus,
  checkIn,
  eraseRegistration,
  markMeetupVerified,
  promoteNextFromWaitlist,
  runScheduledJobs,
  setRegistrationOpen,
  submitApplication,
  updateEventSettings,
  waitlistPosition,
  type EventSettings,
} from "@/lib/services/registrations";
import { applyTransition } from "@/lib/repo/registrations";
import { CsvMeetupVerifier } from "@/lib/meetup/verifier";

vi.spyOn(console, "info").mockImplementation(() => undefined);

const ADMIN = "admin@test.dev";

async function resetEvent(overrides: EventPatch = {}) {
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
      capacity: 3,
      ...overrides,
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

const settings = (over: Partial<EventSettings>): EventSettings => ({
  capacity: 3,
  sjbitQuota: null,
  externalQuota: null,
  registrationOpen: true,
  registrationOpensAt: null,
  registrationClosesAt: null,
  waitlistEnabled: true,
  meetupConfirmHours: null,
  reminderHours: 48,
  overrideCapacity: false,
  ...over,
});

const seats = async () => (await testEvent()).seatsTaken;


describe("validation", () => {
  it("requires a USN from everyone and a college name from other colleges", () => {
    const base = { ...input(), consent: true as const };
    expect(registrationSchema.safeParse({ ...base, usn: "" }).success).toBe(false);
    expect(registrationSchema.safeParse({ ...base, isSjbit: false, collegeName: "" }).success).toBe(false);
    expect(registrationSchema.safeParse({ ...base, isSjbit: false, usn: "", collegeName: "RVCE" }).success).toBe(false);
    expect(registrationSchema.safeParse({ ...base, isSjbit: false, usn: "1RV23CS001", collegeName: "RVCE" }).success).toBe(true);
  });

  it("normalises email and USN", () => {
    const d = input({ email: "  MiXeD@Example.COM ", usn: "1jb23cs999" });
    expect(d.email).toBe("mixed@example.com");
    expect(d.usn).toBe("1JB23CS999");
  });

  it("rejects missing consent", () => {
    expect(registrationSchema.safeParse({ ...input(), consent: false }).success).toBe(false);
  });
});

describe("submitting applications", () => {
  beforeEach(() => resetEvent());

  it("creates a PENDING_REVIEW application with a code and status token", async () => {
    const r = await submitApplication(SLUG, input());
    expect(r.status).toBe("PENDING_REVIEW");
    expect(r.applicationCode).toMatch(/^SBG-[A-Z0-9]{6}$/);
    expect(r.statusToken.length).toBeGreaterThan(30);
    expect(r.collegeName).toBe("SJB Institute of Technology");
    expect(r.seatCategory).toBe("SJBIT");
  });

  it("prevents duplicate applications by email and by USN", async () => {
    const first = input();
    await submitApplication(SLUG, first);
    await expect(submitApplication(SLUG, { ...input(), email: first.email })).rejects.toMatchObject({ code: "DUPLICATE" });
    await expect(submitApplication(SLUG, { ...input(), usn: first.usn })).rejects.toMatchObject({ code: "DUPLICATE" });
  });

  it("enforces uniqueness in the database even if the pre-check is bypassed (race)", async () => {
    const d = input();
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => submitApplication(SLUG, d)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await registrations()).toHaveLength(1);
  });

  it("waitlists automatically when all seats are taken, or refuses when waitlist is off", async () => {
    await resetEvent({ capacity: 1 });
    const a = await submitApplication(SLUG, input());
    await changeStatus(a.id, "APPROVED", ADMIN);
    const b = await submitApplication(SLUG, input());
    expect(b.status).toBe("WAITLISTED");
    await patchEvent({ waitlistEnabled: false });
    await expect(submitApplication(SLUG, input())).rejects.toMatchObject({ code: "FULL" });
  });

  it("refuses when registrations are closed or outside the window", async () => {
    await patchEvent({ registrationOpen: false });
    await expect(submitApplication(SLUG, input())).rejects.toMatchObject({ code: "CLOSED" });
    await patchEvent({ registrationOpen: true, registrationOpensAt: new Date(Date.now() + 3_600_000) });
    await expect(submitApplication(SLUG, input())).rejects.toMatchObject({ code: "CLOSED" });
  });
});

describe("seat allocation", () => {
  beforeEach(() => resetEvent({ capacity: 3 }));

  it("never over-allocates under concurrent approvals", async () => {
    const regs = [];
    for (let i = 0; i < 12; i++) regs.push(await submitApplication(SLUG, input()));
    const results = await Promise.allSettled(regs.map((r) => changeStatus(r.id, "APPROVED", ADMIN)));
    const ok = results.filter((r) => r.status === "fulfilled");
    expect(ok).toHaveLength(3);
    for (const r of results) if (r.status === "rejected") expect(r.reason).toBeInstanceOf(AppError);
    expect(await seats()).toBe(3);
    expect(await registrations("APPROVED")).toHaveLength(3);
  });

  it("releases a seat when an approval is cancelled and lets the next person in", async () => {
    const regs = [];
    for (let i = 0; i < 4; i++) regs.push(await submitApplication(SLUG, input()));
    for (const r of regs.slice(0, 3)) await changeStatus(r.id, "APPROVED", ADMIN);
    await expect(changeStatus(regs[3]!.id, "APPROVED", ADMIN)).rejects.toMatchObject({ code: "FULL" });
    await changeStatus(regs[0]!.id, "CANCELLED", ADMIN);
    expect(await seats()).toBe(2);
    await changeStatus(regs[3]!.id, "APPROVED", ADMIN);
    expect(await seats()).toBe(3);
  });

  it("keeps the seat through CONFIRMED and CHECKED_IN, and frees it on NO_SHOW", async () => {
    const r = await submitApplication(SLUG, input());
    await changeStatus(r.id, "APPROVED", ADMIN);
    await markMeetupVerified(r.id, ADMIN);
    expect(await seats()).toBe(1);
    await changeStatus(r.id, "NO_SHOW", ADMIN);
    expect(await seats()).toBe(0);
  });

  it("bulk-approves the oldest N and stops when seats run out", async () => {
    const regs = [];
    for (let i = 0; i < 6; i++) regs.push(await submitApplication(SLUG, input()));
    const res = await bulkApproveFirstN((await testEvent()).id, 10, ADMIN);
    expect(res).toEqual({ approved: 3, stoppedFull: true });
    const approved = await registrations("APPROVED");
    expect(approved.map((a) => a.id)).toEqual(regs.slice(0, 3).map((r) => r.id));
  });

  it("honours per-category quotas", async () => {
    await patchEvent({ capacity: 10, externalQuota: 1 });
    const ext1 = await submitApplication(SLUG, input({ isSjbit: false, usn: "1RV23CS001", collegeName: "RVCE" }));
    const ext2 = await submitApplication(SLUG, input({ isSjbit: false, usn: "1BM23CS001", collegeName: "BMSCE" }));
    const sj = await submitApplication(SLUG, input());
    await changeStatus(ext1.id, "APPROVED", ADMIN);
    await expect(changeStatus(ext2.id, "APPROVED", ADMIN)).rejects.toMatchObject({ code: "FULL" });
    await changeStatus(sj.id, "APPROVED", ADMIN);
    expect(await seats()).toBe(2);
  });

  it("blocks lowering capacity below approved seats unless overridden", async () => {
    const event = await testEvent();
    for (let i = 0; i < 2; i++) await changeStatus((await submitApplication(SLUG, input())).id, "APPROVED", ADMIN);
    await expect(updateEventSettings(event.id, settings({ capacity: 1 }), ADMIN)).rejects.toMatchObject({ code: "CAPACITY_BELOW_ALLOCATED" });
    await updateEventSettings(event.id, settings({ capacity: 1, overrideCapacity: true }), ADMIN);
    const after = await testEvent();
    expect(after.capacity).toBe(1);
    expect(after.seatsTaken).toBe(2);
    await expect(changeStatus((await submitApplication(SLUG, input())).id, "APPROVED", ADMIN)).rejects.toMatchObject({ code: "FULL" });
  });

  it("opens and closes registration from the one-click switch, keeping seats and existing registrations", async () => {
    const event = await testEvent();
    const first = await submitApplication(SLUG, input());
    await setRegistrationOpen(event.id, false, ADMIN);
    await expect(submitApplication(SLUG, input())).rejects.toMatchObject({ code: "CLOSED" });
    const closed = await testEvent();
    expect(closed.registrationOpen).toBe(false);
    expect(closed.capacity).toBe(event.capacity);
    expect((await reg(first.id)).status).toBe(first.status);
    await setRegistrationOpen(event.id, true, ADMIN);
    await expect(submitApplication(SLUG, input())).resolves.toBeTruthy();
    const log = (await store().listAuditFor("Event", event.id, 10)).map((a) => a.action);
    expect(log).toEqual(expect.arrayContaining(["event.registration_close", "event.registration_open"]));
  });

  it("refuses the switch for events without registration", async () => {
    const other = await store().createEvent({
      slug: "talk",
      title: "Talk",
      tagline: "t",
      description: "d",
      startsAt: new Date(Date.now() + 86_400_000),
      endsAt: new Date(Date.now() + 90_000_000),
      venue: "SJBIT",
    });
    await expect(setRegistrationOpen(other.id, true, ADMIN)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("status transitions", () => {
  beforeEach(() => resetEvent({ capacity: 5 }));

  it("rejects invalid transitions", async () => {
    const r = await submitApplication(SLUG, input());
    await expect(changeStatus(r.id, "CONFIRMED", ADMIN)).rejects.toMatchObject({ code: "INVALID_TRANSITION" });
    await expect(changeStatus(r.id, "CHECKED_IN", ADMIN)).rejects.toMatchObject({ code: "INVALID_TRANSITION" });
  });

  it("a double-clicked approval takes exactly one seat", async () => {
    const r = await submitApplication(SLUG, input());
    const results = await Promise.allSettled([applyTransition(r.id, "APPROVED", ADMIN), applyTransition(r.id, "APPROVED", ADMIN), applyTransition(r.id, "APPROVED", ADMIN)]);
    expect(results.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(await seats()).toBe(1);
  });

  it("Meetup verification confirms an approved applicant and issues a ticket", async () => {
    const r = await submitApplication(SLUG, input());
    await changeStatus(r.id, "APPROVED", ADMIN);
    const c = await markMeetupVerified(r.id, ADMIN);
    expect(c.status).toBe("CONFIRMED");
    expect(c.ticketToken).toBeTruthy();
    expect(c.meetupVerifiedBy).toBe(ADMIN);
  });

  it("an applicant verified on Meetup before approval is confirmed on approval", async () => {
    const r = await submitApplication(SLUG, input());
    const pre = await markMeetupVerified(r.id, ADMIN);
    expect(pre.status).toBe("PENDING_REVIEW");
    const after = await changeStatus(r.id, "APPROVED", ADMIN);
    expect(after.status).toBe("CONFIRMED");
  });

  it("removing Meetup verification revokes the ticket but keeps the seat", async () => {
    const r = await submitApplication(SLUG, input());
    await changeStatus(r.id, "APPROVED", ADMIN);
    await markMeetupVerified(r.id, ADMIN);
    const back = await changeStatus(r.id, "APPROVED", ADMIN);
    expect(back.status).toBe("APPROVED");
    expect(back.ticketToken).toBeNull();
    expect(await seats()).toBe(1);
  });
});

describe("check-in", () => {
  beforeEach(() => resetEvent({ capacity: 5 }));

  it("only admits CONFIRMED attendees, once", async () => {
    const event = await testEvent();
    const r = await submitApplication(SLUG, input());
    await changeStatus(r.id, "APPROVED", ADMIN);
    expect(await checkIn({ id: r.id }, event.id, ADMIN)).toMatchObject({ ok: false });
    const c = await markMeetupVerified(r.id, ADMIN);
    const results = await Promise.all([checkIn({ token: c.ticketToken! }, event.id, "v1@test"), checkIn({ token: c.ticketToken! }, event.id, "v2@test")]);
    expect(results.filter((x) => x.ok)).toHaveLength(1);
    expect(results.find((x) => !x.ok)).toMatchObject({ ok: false });
    const done = await reg(r.id);
    expect(done.status).toBe("CHECKED_IN");
    expect(done.checkedInAt).toBeTruthy();
    expect(["v1@test", "v2@test"]).toContain(done.checkedInBy);
    expect(await checkIn({ token: c.ticketToken! }, event.id, ADMIN)).toMatchObject({ ok: false, reason: expect.stringMatching(/Already checked in/) });
  });

  it("rejects unknown tickets and tickets for other events", async () => {
    const event = await testEvent();
    expect(await checkIn({ token: "nope" }, event.id, ADMIN)).toMatchObject({ ok: false });
    const r = await submitApplication(SLUG, input());
    await changeStatus(r.id, "APPROVED", ADMIN);
    const c = await markMeetupVerified(r.id, ADMIN);
    expect(await checkIn({ token: c.ticketToken! }, "other-event", ADMIN)).toMatchObject({ ok: false, reason: expect.stringMatching(/different event/) });
  });
});

describe("Meetup CSV import end-to-end", () => {
  beforeEach(() => resetEvent({ capacity: 5 }));

  it("confirms approved matches, stores pending matches and reports unmatched rows", async () => {
    const event = await testEvent();
    const a = await submitApplication(SLUG, input({ meetupIdentifier: "Asha Meetup" }));
    const b = await submitApplication(SLUG, input());
    await changeStatus(a.id, "APPROVED", ADMIN);
    const csv = `Name,Email,RSVP\nAsha Meetup,,Yes\nWhoever,${b.email},Yes\nNobody,nobody@x.com,Yes\n`;
    const preview = await new CsvMeetupVerifier(csv, { dryRun: true }).verify(event.id, ADMIN);
    expect(preview.matched).toHaveLength(2);
    expect((await reg(a.id)).status).toBe("APPROVED");
    const report = await new CsvMeetupVerifier(csv).verify(event.id, ADMIN);
    expect(report).toMatchObject({ confirmed: 1, storedForLater: 1 });
    expect(report.unmatched.map((r) => r.name)).toEqual(["Nobody"]);
    expect((await reg(a.id)).status).toBe("CONFIRMED");
    expect((await reg(b.id)).meetupVerifiedAt).toBeTruthy();
  });
});

describe("scheduled jobs", () => {
  it("reminds after reminderHours and expires after meetupConfirmHours, releasing the seat", async () => {
    await resetEvent({ capacity: 5, reminderHours: 1, meetupConfirmHours: 3 });
    const r = await submitApplication(SLUG, input());
    await changeStatus(r.id, "APPROVED", ADMIN);
    const approvedAt = (await reg(r.id)).approvedAt!;
    expect(await runScheduledJobs(new Date(approvedAt.getTime() + 2 * 3_600_000))).toEqual({ reminded: 1, expired: 0 });
    expect(await runScheduledJobs(new Date(approvedAt.getTime() + 2.5 * 3_600_000))).toEqual({ reminded: 0, expired: 0 });
    expect(await runScheduledJobs(new Date(approvedAt.getTime() + 4 * 3_600_000))).toEqual({ reminded: 0, expired: 1 });
    const after = await reg(r.id);
    expect(after.status).toBe("CANCELLED");
    expect(await seats()).toBe(0);
  });
});

describe("Meetup visibility", () => {
  it("is visible only while an event's registration window is open", async () => {
    const { snapshotFromDb } = await import("@/lib/public-data");
    const isMeetupVisible = async () => (await snapshotFromDb()).showMeetup;
    await resetEvent();
    expect(await isMeetupVisible()).toBe(true);
    await patchEvent({ registrationClosesAt: new Date(Date.now() - 1000) });
    expect(await isMeetupVisible()).toBe(false);
    await patchEvent({ registrationClosesAt: null, registrationOpen: false });
    expect(await isMeetupVisible()).toBe(false);
    await patchEvent({ registrationOpen: true, registrationOpensAt: new Date(Date.now() + 3_600_000) });
    expect(await isMeetupVisible()).toBe(false);
  });
});

describe("deleting a registration", () => {
  it("frees the seat and returns the Meetup name to remove on Meetup", async () => {
    await resetEvent({ capacity: 2 });
    const r = await submitApplication(SLUG, input({ meetupIdentifier: "Delete Me On Meetup" }));
    await changeStatus(r.id, "APPROVED", ADMIN);
    expect(await seats()).toBe(1);
    const gone = await eraseRegistration(r.id, ADMIN);
    expect(gone).toMatchObject({ meetup: "Delete Me On Meetup", meetupVerified: false });
    expect(await store().findRegistration(r.id)).toBeNull();
    expect(await seats()).toBe(0);
    const log = (await store().listAuditFor("Registration", r.id, 10)).find((a) => a.action === "registration.deleted");
    expect(log?.details).not.toContain("Delete Me On Meetup");
  });
});

describe("waitlist", () => {
  const mailed = (subject: string) => vi.mocked(console.info).mock.calls.some(([m]) => String(m).includes(subject));

  it("numbers the queue in application order and offers the next seat to the longest waiting", async () => {
    await resetEvent({ capacity: 1 });
    const seated = await submitApplication(SLUG, input());
    await changeStatus(seated.id, "APPROVED", ADMIN);
    const first = await submitApplication(SLUG, input());
    const second = await submitApplication(SLUG, input());
    expect(await waitlistPosition(first)).toEqual({ position: 1, size: 2 });
    expect(await waitlistPosition(second)).toEqual({ position: 2, size: 2 });
    expect(await waitlistPosition(seated)).toBeNull();

    // No seat yet: nobody is promoted.
    expect(await promoteNextFromWaitlist(seated.eventId, ADMIN)).toEqual({ promoted: null, full: true });

    await changeStatus(seated.id, "CANCELLED", ADMIN);
    vi.mocked(console.info).mockClear();
    expect(await promoteNextFromWaitlist(seated.eventId, ADMIN)).toMatchObject({ promoted: first.fullName });
    expect((await reg(first.id))?.status).toBe("APPROVED");
    expect(mailed("A seat opened up for you")).toBe(false); // shown on the status page; no email until confirmed
    expect(await waitlistPosition(await reg(second.id) as typeof second)).toEqual({ position: 1, size: 1 });
  });

  it("says so when the waitlist is empty", async () => {
    await resetEvent({ capacity: 2 });
    const a = await submitApplication(SLUG, input());
    expect(await promoteNextFromWaitlist(a.eventId, ADMIN)).toEqual({ promoted: null, full: false });
  });
});
