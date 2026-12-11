import { beforeEach, describe, expect, it, vi } from "vitest";
import { store, type EventPatch } from "@/lib/data";
import { patchEvent, reg, registrations, SLUG, testEvent, wipe } from "./helpers";
import { registrationSchema, type RegistrationInput } from "@/lib/validation";
import { changeStatus, checkIn, eraseRegistration, markMeetupVerified, submitApplication, updateEventSettings } from "@/lib/services/registrations";
import { cancelOffer, claimOffer, extendOffer, fillOpenSeats, offerSeatTo, processWaitlist, releaseMySeat, waitlistPosition } from "@/lib/services/waitlist";
import { claimToken, readClaimToken } from "@/lib/domain/claim-token";
import { AppError } from "@/lib/errors";

vi.spyOn(console, "info").mockImplementation(() => undefined);

const ADMIN = "admin@test.dev";
const HOUR = 3_600_000;
const ago = (ms: number) => new Date(Date.now() - ms);

async function resetEvent(overrides: EventPatch = {}) {
  await wipe();
  return store().createEvent({
    slug: SLUG,
    title: "Test Event",
    tagline: "t",
    description: "d",
    startsAt: new Date(Date.now() + 7 * 24 * HOUR),
    endsAt: new Date(Date.now() + 7 * 24 * HOUR + 3 * HOUR),
    venue: "SJBIT",
    hasRegistration: true,
    registrationOpen: true,
    waitlistEnabled: true,
    capacity: 2,
    autoPromote: true,
    selfRelease: true,
    claimWindowMinutes: 120,
    ...overrides,
  });
}

let n = 0;
function input(over: Partial<RegistrationInput> = {}) {
  n++;
  return registrationSchema.parse({
    fullName: `Student ${n}`,
    email: `wl${n}@example.com`,
    phone: "+91 98765 43210",
    isSjbit: true,
    usn: `1JB23WL${String(n).padStart(3, "0")}`,
    department: "CSE",
    yearOfStudy: "2",
    heardFrom: "Instagram",
    awsExperience: "NONE",
    interests: ["Cloud Computing"],
    meetupIdentifier: `wl${n}@example.com`,
    consent: true,
    ...over,
  });
}

/** Two confirmed attendees filling capacity 2, then `waiting` people on the waitlist (oldest first). */
async function fullEventWithWaitlist(waiting: number) {
  const confirmed = [];
  for (let i = 0; i < 2; i++) {
    const r = await submitApplication(SLUG, input());
    await changeStatus(r.id, "APPROVED", ADMIN);
    confirmed.push(await markMeetupVerified(r.id, ADMIN));
  }
  const queue = [];
  for (let i = 0; i < waiting; i++) queue.push(await submitApplication(SLUG, input()));
  expect(queue.every((q) => q.status === "WAITLISTED")).toBe(true);
  return { confirmed, queue };
}

const seats = async () => (await testEvent()).seatsTaken;
const emailKinds = async () => (await store().listEmails(200)).map((e) => `${e.kind}:${e.to}`);
const tokenFor = async (id: string) => {
  const r = await reg(id);
  return claimToken(r.id, r.offerNonce!);
};

beforeEach(() => resetEvent());

describe("release then promote", () => {
  it("releasing a confirmed seat revokes the ticket and offers the seat to the first person waiting", async () => {
    const { confirmed, queue } = await fullEventWithWaitlist(2);
    const ticket = confirmed[0]!.ticketToken!;

    await releaseMySeat(confirmed[0]!.statusToken);

    const released = await reg(confirmed[0]!.id);
    expect(released).toMatchObject({ status: "CANCELLED", ticketToken: null });
    expect(released.releasedAt).toBeTruthy();
    expect(await checkIn({ token: ticket }, released.eventId, ADMIN)).toMatchObject({ ok: false }); // old QR no longer works

    const offered = await reg(queue[0]!.id);
    expect(offered.status).toBe("OFFERED");
    expect(+offered.offerExpiresAt! - Date.now()).toBeGreaterThan(115 * 60_000);
    expect(+offered.offerExpiresAt! - Date.now()).toBeLessThanOrEqual(120 * 60_000);
    expect((await reg(queue[1]!.id)).status).toBe("WAITLISTED");
    expect(await waitlistPosition(await reg(queue[1]!.id))).toEqual({ position: 1, size: 1 });
    expect(await seats()).toBe(2); // the offer holds the freed seat
    // Only the submit and confirmed emails go out: releasing and offering show on the status page.
    expect((await emailKinds()).filter((k) => /^(released|offered):/.test(k))).toEqual([]);
  });

  it("claiming confirms a Meetup-verified applicant and issues a QR ticket", async () => {
    const { confirmed, queue } = await fullEventWithWaitlist(1);
    await markMeetupVerified(queue[0]!.id, ADMIN); // RSVP'd while waiting
    await releaseMySeat(confirmed[0]!.statusToken);
    const done = await claimOffer(await tokenFor(queue[0]!.id));
    expect(done.status).toBe("CONFIRMED");
    expect(done.ticketToken).toBeTruthy();
    expect(done.offerNonce).toBeNull();
    expect(await checkIn({ token: done.ticketToken! }, done.eventId, ADMIN)).toMatchObject({ ok: true });
  });

  it("claiming without a verified Meetup RSVP holds the seat as Approved (the RSVP rule still applies)", async () => {
    const { confirmed, queue } = await fullEventWithWaitlist(1);
    await releaseMySeat(confirmed[0]!.statusToken);
    const done = await claimOffer(await tokenFor(queue[0]!.id));
    expect(done.status).toBe("APPROVED");
    expect(done.ticketToken).toBeNull();
    expect(await seats()).toBe(2);
    // Verifying the RSVP afterwards confirms them as usual.
    expect((await markMeetupVerified(done.id, ADMIN)).status).toBe("CONFIRMED");
  });

  it("does nothing automatic when auto-promote is off (the existing manual flow)", async () => {
    await patchEvent({ autoPromote: false });
    const { confirmed, queue } = await fullEventWithWaitlist(1);
    await releaseMySeat(confirmed[0]!.statusToken);
    expect((await reg(queue[0]!.id)).status).toBe("WAITLISTED");
    expect(await seats()).toBe(1);
  });

  it("refuses self-release when the event doesn't allow it, or after the start", async () => {
    const { confirmed } = await fullEventWithWaitlist(0);
    await patchEvent({ selfRelease: false });
    await expect(releaseMySeat(confirmed[0]!.statusToken)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await patchEvent({ selfRelease: true, startsAt: ago(HOUR) });
    await expect(releaseMySeat(confirmed[0]!.statusToken)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect((await reg(confirmed[0]!.id)).status).toBe("CONFIRMED");
  });

  it("offers seats freed by admin removal and by a capacity increase", async () => {
    const { confirmed, queue } = await fullEventWithWaitlist(3);
    await changeStatus(confirmed[0]!.id, "CANCELLED", ADMIN);
    expect((await reg(queue[0]!.id)).status).toBe("OFFERED");
    await eraseRegistration(confirmed[1]!.id, ADMIN);
    expect((await reg(queue[1]!.id)).status).toBe("OFFERED");
    const ev = await testEvent();
    await updateEventSettings(ev.id, { capacity: 3, sjbitQuota: null, externalQuota: null, registrationOpen: true, registrationOpensAt: null, registrationClosesAt: null, waitlistEnabled: true, meetupConfirmHours: null, reminderHours: 48, overrideCapacity: false }, ADMIN);
    expect((await reg(queue[2]!.id)).status).toBe("OFFERED");
    expect(await seats()).toBe(3);
  });
});

describe("expiry then cascade", () => {
  it("expires an unclaimed offer and offers the seat to the next one", async () => {
    const { confirmed, queue } = await fullEventWithWaitlist(2);
    await patchEvent({ autoPromote: false });
    await changeStatus(confirmed[0]!.id, "CANCELLED", ADMIN);
    await offerSeatTo(queue[0]!.id, ADMIN, ago(3 * HOUR)); // offered 3 h ago with a 2 h window
    await patchEvent({ autoPromote: true });

    const res = await processWaitlist();
    expect(res).toMatchObject({ expired: 1, offered: 1 });
    expect(await reg(queue[0]!.id)).toMatchObject({ status: "EXPIRED", offerNonce: null });
    expect((await reg(queue[1]!.id)).status).toBe("OFFERED");
    expect(await seats()).toBe(2);
    expect((await emailKinds()).filter((k) => k.startsWith("offer_expired:"))).toEqual([]);

    // Idempotent: a second run (or a duplicate scheduler call) changes nothing.
    expect(await processWaitlist()).toEqual({ expired: 0, reminded: 0, noShows: 0, offered: 0 });
  });

  it("flags one '30 minutes left' reminder per offer, without emailing", async () => {
    const { confirmed, queue } = await fullEventWithWaitlist(1);
    await patchEvent({ autoPromote: false });
    await changeStatus(confirmed[0]!.id, "CANCELLED", ADMIN);
    await offerSeatTo(queue[0]!.id, ADMIN, ago(100 * 60_000)); // 20 minutes left
    expect((await processWaitlist()).reminded).toBe(1);
    expect((await processWaitlist()).reminded).toBe(0);
    expect((await emailKinds()).filter((k) => k.startsWith("offer_expiring:"))).toHaveLength(0);
  });

  it("an offer extended by an admin is not expired by a job that read it earlier", async () => {
    const { confirmed, queue } = await fullEventWithWaitlist(1);
    await changeStatus(confirmed[0]!.id, "CANCELLED", ADMIN);
    const at = new Date((await reg(queue[0]!.id)).offerExpiresAt!.getTime() + 60_000); // the job's clock: just past the deadline
    await extendOffer(queue[0]!.id, 60, ADMIN);
    expect((await processWaitlist(at)).expired).toBe(0);
    expect((await reg(queue[0]!.id)).status).toBe("OFFERED");
  });

  it("withdrawing an offer passes the seat on", async () => {
    const { confirmed, queue } = await fullEventWithWaitlist(2);
    await changeStatus(confirmed[0]!.id, "CANCELLED", ADMIN);
    await cancelOffer(queue[0]!.id, ADMIN);
    expect((await reg(queue[0]!.id)).status).toBe("EXPIRED");
    expect((await reg(queue[1]!.id)).status).toBe("OFFERED");
  });
});

describe("concurrency", () => {
  it("two simultaneous releases offer exactly two seats to two different people", async () => {
    const { confirmed, queue } = await fullEventWithWaitlist(4);
    await Promise.all(confirmed.map((c) => releaseMySeat(c.statusToken)));
    const offered = await registrations("OFFERED");
    expect(offered.map((r) => r.id).sort()).toEqual([queue[0]!.id, queue[1]!.id].sort());
    expect(await seats()).toBe(2);
    expect((await registrations("WAITLISTED")).length).toBe(2);
    expect((await store().listEmails(200)).filter((e) => e.kind === "offered")).toHaveLength(0);
  });

  it("simultaneous fills never exceed capacity or double-offer", async () => {
    await patchEvent({ autoPromote: false });
    const { confirmed } = await fullEventWithWaitlist(5);
    await changeStatus(confirmed[0]!.id, "CANCELLED", ADMIN);
    const ev = await testEvent();
    const runs = await Promise.all([fillOpenSeats(ev.id, ADMIN, { manual: true }), fillOpenSeats(ev.id, ADMIN, { manual: true }), processWaitlist()]);
    void runs;
    expect(await registrations("OFFERED")).toHaveLength(1);
    expect(await seats()).toBe(2);
  });

  it("a double-clicked claim succeeds once", async () => {
    const { confirmed, queue } = await fullEventWithWaitlist(1);
    await markMeetupVerified(queue[0]!.id, ADMIN);
    await releaseMySeat(confirmed[0]!.statusToken);
    const token = await tokenFor(queue[0]!.id);
    const results = await Promise.allSettled([claimOffer(token), claimOffer(token)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await reg(queue[0]!.id)).status).toBe("CONFIRMED");
    expect(await seats()).toBe(2);
  });
});

describe("claim links", () => {
  it("a claim after expiry fails, before and after the job has run", async () => {
    const { confirmed, queue } = await fullEventWithWaitlist(1);
    await patchEvent({ autoPromote: false });
    await changeStatus(confirmed[0]!.id, "CANCELLED", ADMIN);
    await offerSeatTo(queue[0]!.id, ADMIN, ago(3 * HOUR));
    const token = await tokenFor(queue[0]!.id);

    await expect(claimOffer(token)).rejects.toMatchObject({ code: "OFFER_ENDED" });
    expect((await reg(queue[0]!.id)).status).toBe("OFFERED"); // untouched until the job expires it
    await processWaitlist();
    expect((await reg(queue[0]!.id)).status).toBe("EXPIRED");
    await expect(claimOffer(token)).rejects.toMatchObject({ code: "OFFER_ENDED" });
  });

  it("is single-use, and an old link dies when a new offer is made", async () => {
    const { confirmed, queue } = await fullEventWithWaitlist(1);
    await changeStatus(confirmed[0]!.id, "CANCELLED", ADMIN);
    const first = await tokenFor(queue[0]!.id);
    await cancelOffer(queue[0]!.id, ADMIN); // → EXPIRED; nobody else waiting
    await changeStatus(queue[0]!.id, "WAITLISTED", ADMIN);
    await offerSeatTo(queue[0]!.id, ADMIN);
    await expect(claimOffer(first)).rejects.toMatchObject({ code: "OFFER_ENDED" });
    const second = await tokenFor(queue[0]!.id);
    await claimOffer(second);
    await expect(claimOffer(second)).rejects.toMatchObject({ code: "OFFER_ENDED" });
  });

  it("rejects forged or tampered tokens", async () => {
    const { confirmed, queue } = await fullEventWithWaitlist(1);
    await changeStatus(confirmed[0]!.id, "CANCELLED", ADMIN);
    const good = await tokenFor(queue[0]!.id);
    const [id, nonce, sig] = good.split(".");
    expect(readClaimToken(good)).toEqual({ registrationId: id, nonce });
    // Change the first character: always a real change (replacing the end could leave it unchanged).
    expect(readClaimToken(`${id}.${nonce}.${sig![0] === "A" ? "B" : "A"}${sig!.slice(1)}`)).toBeNull();
    expect(readClaimToken(`${confirmed[1]!.id}.${nonce}.${sig}`)).toBeNull();
    await expect(claimOffer("not-a-token")).rejects.toBeInstanceOf(AppError);
    expect((await reg(queue[0]!.id)).status).toBe("OFFERED");
  });
});

describe("empty waitlist", () => {
  it("a released seat simply stays free, and filling offers nothing", async () => {
    const { confirmed } = await fullEventWithWaitlist(0);
    await releaseMySeat(confirmed[0]!.statusToken);
    expect(await seats()).toBe(1);
    expect(await fillOpenSeats((await testEvent()).id, ADMIN, { manual: true })).toEqual({ offered: [], full: false });
    expect(await processWaitlist()).toEqual({ expired: 0, reminded: 0, noShows: 0, offered: 0 });
  });
});

describe("event-day no-show release", () => {
  it("marks unchecked confirmed attendees as no-shows once, and frees their seats for people at the venue", async () => {
    const { confirmed, queue } = await fullEventWithWaitlist(2);
    const ev = await testEvent();
    await checkIn({ token: confirmed[0]!.ticketToken! }, ev.id, ADMIN);
    await patchEvent({ noShowRelease: true, startsAt: ago(30 * 60_000), endsAt: new Date(Date.now() + 2 * HOUR) });

    expect((await processWaitlist()).noShows).toBe(1);
    expect((await reg(confirmed[0]!.id)).status).toBe("CHECKED_IN");
    expect((await reg(confirmed[1]!.id)).status).toBe("NO_SHOW");
    expect(await seats()).toBe(1);
    // After the start, seats aren't offered by email (no time to claim): they go to people at the venue.
    expect((await reg(queue[0]!.id)).status).toBe("WAITLISTED");

    // Idempotent: a late arrival restored by an admin is not released again by the next run.
    await changeStatus(confirmed[1]!.id, "CONFIRMED", ADMIN);
    expect((await processWaitlist()).noShows).toBe(0);
    expect((await reg(confirmed[1]!.id)).status).toBe("CONFIRMED");

    // Admitting at the venue respects capacity.
    await changeStatus(confirmed[1]!.id, "NO_SHOW", ADMIN);
    expect(await checkIn({ id: queue[0]!.id, admit: true }, ev.id, ADMIN)).toMatchObject({ ok: true, admitted: true });
    expect(await checkIn({ id: queue[1]!.id, admit: true }, ev.id, ADMIN)).toMatchObject({ ok: false, reason: expect.stringMatching(/No free seats/) });
    expect(await seats()).toBe(2);
  });

  it("waits for the configured release time", async () => {
    await fullEventWithWaitlist(0);
    await patchEvent({ noShowRelease: true, startsAt: ago(30 * 60_000), endsAt: new Date(Date.now() + 2 * HOUR), noShowReleaseAt: new Date(Date.now() + HOUR) });
    expect((await processWaitlist()).noShows).toBe(0);
    expect((await processWaitlist(new Date(Date.now() + HOUR + 60_000))).noShows).toBe(2);
  });
});
