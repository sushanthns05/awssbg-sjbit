import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { store } from "@/lib/data";
import { reg, SLUG, wipe } from "./helpers";
import { registrationSchema } from "@/lib/validation";
import { changeStatus, markMeetupVerified, submitApplication } from "@/lib/services/registrations";
import {
  checkinCookieName,
  disableCheckinLogin,
  getCheckinLogin,
  makeCheckinToken,
  readCheckinToken,
  setCheckinLogin,
  signOutCheckinDevices,
  verifyCheckinPassword,
} from "@/lib/checkin-auth";

vi.spyOn(console, "info").mockImplementation(() => undefined);
vi.spyOn(console, "log").mockImplementation(() => undefined);
vi.stubEnv("NEXTAUTH_SECRET", process.env.NEXTAUTH_SECRET || "test-secret-for-door-checkin");

// Route handlers read the door cookie through next/headers; tests hand it in here.
let cookieValue: string | undefined;
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (cookieValue ? { value: cookieValue } : undefined) }) }));

const ADMIN = "admin@test.dev";
const LOGIN = { username: "Door-Team", password: "a-long-door-password" };

const post = (path: string, body: unknown, origin = "http://localhost:3000") =>
  new NextRequest(`http://localhost:3000${path}`, {
    method: "POST",
    headers: { origin, host: "localhost:3000", "content-type": "application/json", "x-forwarded-for": `10.0.0.${Math.floor(Math.random() * 200)}` },
    body: JSON.stringify(body),
  });

describe("door check-in login", () => {
  beforeEach(async () => {
    await wipe();
    cookieValue = undefined;
  });

  it("stores only a hash, checks the login ID without caring about case, and audits changes", async () => {
    expect(await getCheckinLogin()).toBeNull();
    expect(await verifyCheckinPassword(LOGIN.username, LOGIN.password)).toBeNull(); // not set up yet

    await setCheckinLogin(LOGIN, ADMIN);
    const raw = (await store().getSetting("checkin.login"))!;
    expect(raw).not.toContain(LOGIN.password);
    expect(await verifyCheckinPassword("door-team", LOGIN.password)).toMatchObject({ username: "Door-Team" });
    expect(await verifyCheckinPassword("Door-Team", "wrong-password-here")).toBeNull();
    expect(await verifyCheckinPassword("someone-else", LOGIN.password)).toBeNull();
    expect((await store().listAudit(5)).map((a) => a.action)).toContain("checkin.login.create");

    await expect(setCheckinLogin({ username: "ab", password: "short" }, ADMIN)).rejects.toThrow();
  });

  it("issues sessions that expire, can't be forged, and end when the login changes, is signed out or turned off", async () => {
    const login = await setCheckinLogin(LOGIN, ADMIN);
    const token = makeCheckinToken(login);
    expect(await readCheckinToken(token)).toEqual({ username: "Door-Team" });
    expect(await readCheckinToken(token, Date.now() + 17 * 3_600_000)).toBeNull(); // expired
    expect(await readCheckinToken(token.replace(/.$/, (c) => (c === "A" ? "B" : "A")))).toBeNull(); // tampered
    expect(await readCheckinToken(`${Buffer.from("Admin").toString("base64url")}.${login.version}.${Date.now() + 1e6}.forged`)).toBeNull();

    await signOutCheckinDevices(ADMIN);
    expect(await readCheckinToken(token)).toBeNull();
    const second = makeCheckinToken((await getCheckinLogin())!);
    expect(await readCheckinToken(second)).not.toBeNull();

    await setCheckinLogin({ ...LOGIN, password: "a-new-door-password" }, ADMIN);
    expect(await readCheckinToken(second)).toBeNull();
    expect(await verifyCheckinPassword(LOGIN.username, LOGIN.password)).toBeNull();

    const third = makeCheckinToken((await getCheckinLogin())!);
    await disableCheckinLogin(ADMIN);
    expect(await readCheckinToken(third)).toBeNull();
    expect(await getCheckinLogin()).toBeNull();
  });

  it("signs in over the API with an httpOnly cookie, and the scan API needs that cookie", async () => {
    await setCheckinLogin(LOGIN, ADMIN);
    const { POST: login } = await import("@/app/api/checkin/login/route");
    const { POST: scan } = await import("@/app/api/checkin/route");

    expect((await login(post("/api/checkin/login", { username: LOGIN.username, password: "nope-nope-nope" }))).status).toBe(401);
    expect((await login(post("/api/checkin/login", LOGIN, "https://evil.example"))).status).toBe(403);

    const ok = await login(post("/api/checkin/login", LOGIN));
    expect(ok.status).toBe(200);
    const cookie = ok.cookies.get(checkinCookieName())!;
    expect(cookie.httpOnly).toBe(true);
    expect(await readCheckinToken(cookie.value)).toEqual({ username: "Door-Team" });

    // Without the cookie the scan API refuses; with it, an unknown ticket gets a normal "not found" answer.
    expect((await scan(post("/api/checkin", { eventId: "e1", token: "nope" }))).status).toBe(403);
    cookieValue = cookie.value;
    const res = await scan(post("/api/checkin", { eventId: "e1", token: "nope" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: false, reason: expect.stringMatching(/not found/) });
  });

  it("checks a confirmed attendee in as the door login, and search shows no contact details", async () => {
    const login = await setCheckinLogin(LOGIN, ADMIN);
    const event = await store().createEvent({
      slug: SLUG,
      title: "Test Event",
      tagline: "t",
      description: "d",
      startsAt: new Date(Date.now() + 7 * 86_400_000),
      endsAt: new Date(Date.now() + 7 * 86_400_000 + 3 * 3_600_000),
      venue: "SJBIT",
      hasRegistration: true,
      registrationOpen: true,
      capacity: 5,
    });
    const r = await submitApplication(
      SLUG,
      registrationSchema.parse({
        fullName: "Asha Door",
        email: "asha.door@example.com",
        phone: "+91 98765 43210",
        isSjbit: true,
        usn: "1JB23CS777",
        department: "CSE",
        yearOfStudy: "2",
        heardFrom: "Instagram",
        awsExperience: "NONE",
        interests: ["Cloud Computing"],
        meetupIdentifier: "asha.door@example.com",
        consent: true,
      }),
    );
    await changeStatus(r.id, "APPROVED", ADMIN);
    const ticket = (await markMeetupVerified(r.id, ADMIN)).ticketToken!;

    cookieValue = makeCheckinToken(login);
    const { POST: scan } = await import("@/app/api/checkin/route");
    const { GET: search } = await import("@/app/api/checkin/search/route");
    expect(await (await scan(post("/api/checkin", { eventId: event.id, token: ticket }))).json()).toMatchObject({ ok: true, name: "Asha Door" });
    expect((await reg(r.id)).checkedInBy).toBe("Door-Team (door check-in)");

    const found = (await (await search(new NextRequest(`http://localhost:3000/api/checkin/search?event=${event.id}&q=asha`))).json()) as { results: Record<string, unknown>[] };
    expect(found.results).toHaveLength(1);
    expect(Object.keys(found.results[0]!).sort()).toEqual(["applicationCode", "collegeName", "fullName", "id", "status"]);
  });
});
