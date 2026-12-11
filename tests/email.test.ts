import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { store } from "@/lib/data";
import { SLUG, wipe } from "./helpers";
import { brevoConfig, BREVO_ENDPOINT, sendEmail } from "@/lib/email/brevo";
import { attemptEmail, drainOutbox, queueEmail, requeueEmail, setEmailFetch } from "@/lib/email/outbox";
import { contactReceivedEmail } from "@/lib/email/simple";
import { registrationSchema } from "@/lib/validation";
import { changeStatus, markMeetupVerified, resendStatusEmail, submitApplication } from "@/lib/services/registrations";
import { POST as brevoWebhook } from "@/app/api/webhooks/brevo/route";

/**
 * The Brevo API is faked in every test here: `api` records each call and answers with whatever the
 * test queued, so nothing ever reaches the real service.
 */
type Reply = { status: number; body?: unknown; headers?: Record<string, string> } | "network";
let replies: Reply[] = [];
const calls: { url: string; body: Record<string, unknown> }[] = [];
const api = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
  calls.push({ url: String(url), body: JSON.parse(String(init?.body ?? "{}")) });
  const r = replies.shift() ?? { status: 201, body: { messageId: `<msg-${calls.length}@brevo>` } };
  if (r === "network") throw new TypeError("fetch failed");
  return new Response(JSON.stringify(r.body ?? {}), { status: r.status, headers: r.headers });
}) as unknown as typeof fetch;

const ENV = { BREVO_API_KEY: "xkeysib-test-0123456789abcdef", EMAIL_FROM: "AWS SBG SJBIT <team@example.com>", EMAIL_REPLY_TO: "reply@example.com" };
// 10:00 UTC today: stored emails get a real creation time, so the test clock has to follow the real date.
const t0 = new Date(`${new Date().toISOString().slice(0, 10)}T10:00:00Z`);
const at = (ms: number) => new Date(t0.getTime() + ms);
const MIN = 60_000;

const mail = (to = "student@example.com") => ({ to, subject: "Hello", html: "<p>Hi</p>", text: "Hi" });
const q = (key: string, to?: string, now = t0) => queueEmail({ kind: "test", dedupeKey: key, mail: mail(to) }, now);

beforeEach(async () => {
  await wipe();
  Object.assign(process.env, ENV);
  delete process.env.EMAIL_DAILY_CAP;
  delete process.env.EMAIL_OUTBOX;
  replies = [];
  calls.length = 0;
  setEmailFetch(api);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "info").mockImplementation(() => undefined);
});

afterEach(() => {
  // Back to "no provider", so other test files can never reach Brevo even if .env has a real key.
  for (const k of [...Object.keys(ENV), "EMAIL_DAILY_CAP", "EMAIL_OUTBOX", "BREVO_WEBHOOK_SECRET"]) process.env[k] = "";
  vi.restoreAllMocks();
});

describe("settings", () => {
  it("accepts a key with a verified sender, and reports a missing or malformed sender", () => {
    expect(brevoConfig(ENV).config).toMatchObject({ from: { name: "AWS SBG SJBIT", email: "team@example.com" }, replyTo: "reply@example.com" });
    expect(brevoConfig({ ...ENV, EMAIL_FROM: "" }).problem).toMatch(/EMAIL_FROM/);
    expect(brevoConfig({ ...ENV, EMAIL_FROM: "not an address" }).problem).toMatch(/EMAIL_FROM/);
    expect(brevoConfig({ ...ENV, EMAIL_REPLY_TO: "nope" }).problem).toMatch(/EMAIL_REPLY_TO/);
    expect(brevoConfig({ BREVO_API_KEY: "" })).toEqual({ config: null });
    // Without a key the sender isn't used, so a malformed one is no problem.
    expect(brevoConfig({ BREVO_API_KEY: "", EMAIL_FROM: "not an address" })).toEqual({ config: null });
  });
});

describe("Brevo client", () => {
  const config = brevoConfig(ENV).config!;

  it("posts the sender, reply-to, content and attachments, and returns the message id", async () => {
    const r = await sendEmail({ ...mail(), attachments: [{ name: "a.ics", content: "QQ==" }] }, config, api);
    expect(r).toEqual({ ok: true, messageId: "<msg-1@brevo>" });
    expect(calls[0]!.url).toBe(BREVO_ENDPOINT);
    expect(calls[0]!.body).toMatchObject({
      sender: { email: "team@example.com", name: "AWS SBG SJBIT" },
      to: [{ email: "student@example.com" }],
      replyTo: { email: "reply@example.com" },
      attachment: [{ name: "a.ics", content: "QQ==" }],
    });
  });

  it("classifies failures", async () => {
    replies = [{ status: 429, headers: { "retry-after": "30" } }, { status: 503 }, { status: 400, body: { code: "invalid_parameter" } }, "network"];
    expect(await sendEmail(mail(), config, api)).toMatchObject({ ok: false, kind: "rate_limited", retryAfterMs: 30_000 });
    expect(await sendEmail(mail(), config, api)).toMatchObject({ ok: false, kind: "temporary" });
    expect(await sendEmail(mail(), config, api)).toMatchObject({ ok: false, kind: "permanent", error: expect.stringContaining("invalid_parameter") });
    expect(await sendEmail(mail(), config, api)).toMatchObject({ ok: false, kind: "temporary", error: expect.stringContaining("Network") });
  });
});

describe("outbox", () => {
  it("stores the email and sends it straight away", async () => {
    const e = await q("k1");
    expect(e).toMatchObject({ status: "SENT", attempts: 1, messageId: "<msg-1@brevo>" });
    expect(calls).toHaveLength(1);
  });

  it("sends an email with the same key only once", async () => {
    await q("same");
    await q("same");
    await drainOutbox(at(60 * MIN));
    expect(calls).toHaveLength(1);
    expect(await store().listEmails(10)).toHaveLength(1);
  });

  it("retries after 1, 2, 4 and 8 minutes, then gives up after 5 attempts", async () => {
    replies = Array(5).fill({ status: 500 });
    let e = (await q("retry"))!;
    expect(e).toMatchObject({ status: "QUEUED", attempts: 1 });
    expect(e.nextAttemptAt).toEqual(at(1 * MIN));

    expect((await drainOutbox(at(30_000))).attempted).toBe(0); // not due yet
    let clock = 1 * MIN;
    for (const [attempt, wait] of [[2, 2], [3, 4], [4, 8]] as const) {
      await drainOutbox(at(clock));
      e = (await store().findEmail(e.id))!;
      expect(e).toMatchObject({ status: "QUEUED", attempts: attempt });
      expect(e.nextAttemptAt).toEqual(at(clock + wait * MIN));
      clock += wait * MIN;
    }
    await drainOutbox(at(clock));
    e = (await store().findEmail(e.id))!;
    expect(e).toMatchObject({ status: "FAILED", attempts: 5, lastError: expect.stringContaining("500") });
    expect(calls).toHaveLength(5);

    // Admin "Resend" starts a fresh set of attempts.
    const again = await requeueEmail(e.id, at(clock + MIN));
    expect(again).toMatchObject({ status: "SENT", attempts: 1 });
  });

  it("waits as long as Brevo asks after a 429", async () => {
    replies = [{ status: 429, headers: { "retry-after": "300" } }];
    const e = (await q("limited"))!;
    expect(e).toMatchObject({ status: "QUEUED", attempts: 1 });
    expect(e.nextAttemptAt).toEqual(at(5 * MIN));
    expect((await drainOutbox(at(4 * MIN))).attempted).toBe(0);
    expect((await drainOutbox(at(5 * MIN))).sent).toBe(1);
  });

  it("does not retry a request Brevo rejects as invalid", async () => {
    replies = [{ status: 400 }];
    expect(await q("bad")).toMatchObject({ status: "FAILED", attempts: 1 });
  });

  it("stops at the daily cap and sends the rest after midnight UTC", async () => {
    process.env.EMAIL_DAILY_CAP = "2";
    await q("c1");
    await q("c2");
    const third = (await q("c3"))!;
    expect(third).toMatchObject({ status: "QUEUED", lastError: expect.stringContaining("Daily cap") });
    expect(calls).toHaveLength(2);
    expect(await store().emailsOnDay(t0.toISOString().slice(0, 10))).toBe(2);

    expect((await drainOutbox(at(60 * MIN))).capped).toBe(false); // not due again until tomorrow
    const next = await drainOutbox(at(14 * 60 * MIN + 6 * MIN)); // 00:06 UTC the next day
    expect(next.sent).toBe(1);
    expect(calls).toHaveLength(3);
  });

  it("never sends to a suppressed address", async () => {
    await store().suppressEmail("Bounced@Example.com", "hard_bounce");
    expect(await q("s1", "bounced@example.com")).toMatchObject({ status: "SUPPRESSED" });
    expect(calls).toHaveLength(0);
  });

  it("does not re-send an email that already went out", async () => {
    const e = (await q("once"))!;
    expect(await attemptEmail(e.id, at(10 * MIN))).toBeNull();
    expect(calls).toHaveLength(1);
  });

  it("deletes stored emails after 30 days", async () => {
    await q("old");
    expect((await drainOutbox(at(31 * 24 * 60 * MIN))).deleted).toBe(1);
    expect(await store().listEmails(10)).toHaveLength(0);
  });

  it("can be switched off: sends directly and stores nothing", async () => {
    process.env.EMAIL_OUTBOX = "off";
    await q("direct");
    expect(calls).toHaveLength(1);
    expect(await store().listEmails(10)).toHaveLength(0);
  });

  it("prints to the log when no provider is configured", async () => {
    delete process.env.BREVO_API_KEY;
    expect(await q("local")).toMatchObject({ status: "LOGGED" });
    expect(calls).toHaveLength(0);
  });
});

describe("templates", () => {
  it("the contact acknowledgement never repeats the message and escapes the name", () => {
    const m = contactReceivedEmail({ name: "<b>Eve</b> X", email: "e@example.com" });
    expect(m.html).not.toContain("<b>Eve</b>");
    expect(m.html).toContain("&lt;b&gt;Eve&lt;/b&gt;");
  });

  it("a confirmed attendee gets the QR ticket and a calendar file", async () => {
    await store().createEvent({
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
      published: true,
    });
    const r = await submitApplication(
      SLUG,
      registrationSchema.parse({
        fullName: "Asha Rao",
        email: "asha@example.com",
        phone: "+91 98765 43210",
        isSjbit: true,
        usn: "1JB23CS777",
        department: "CSE",
        yearOfStudy: "2",
        heardFrom: "Instagram",
        awsExperience: "NONE",
        interests: ["Cloud Computing"],
        meetupIdentifier: "asha@example.com",
        consent: true,
      }),
    );
    await changeStatus(r.id, "APPROVED", "admin@test.dev");
    await markMeetupVerified(r.id, "admin@test.dev");

    // Only two emails: on submit, and the QR ticket once confirmed. Approval itself sends nothing.
    const kinds = calls.map((c) => String(c.body.subject));
    expect(kinds).toHaveLength(2);
    expect(kinds[0]).toMatch(/^Application received/);
    expect(kinds[1]).toMatch(/^You're confirmed/);
    const confirmed = calls.find((c) => String(c.body.subject).startsWith("You're confirmed"))!;
    const files = (confirmed.body.attachment as { name: string; content: string }[]).map((a) => a.name);
    expect(files).toEqual([expect.stringMatching(/\.png$/), `${SLUG}.ics`]);
    const ics = Buffer.from((confirmed.body.attachment as { content: string }[])[1]!.content, "base64").toString("utf8");
    expect(ics).toContain("BEGIN:VEVENT");

    const rows = await store().listEmails(10);
    expect(rows.every((e) => e.registrationId === r.id && e.status === "SENT")).toBe(true);
  });

  it("an admin's Resend still sends the email for a step that isn't emailed automatically", async () => {
    await store().createEvent({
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
      published: true,
    });
    const r = await submitApplication(
      SLUG,
      registrationSchema.parse({
        fullName: "Ravi K",
        email: "ravi@example.com",
        phone: "+91 98765 43211",
        isSjbit: true,
        usn: "1JB23CS778",
        department: "CSE",
        yearOfStudy: "2",
        heardFrom: "Instagram",
        awsExperience: "NONE",
        interests: ["Cloud Computing"],
        meetupIdentifier: "ravi@example.com",
        consent: true,
      }),
    );
    await changeStatus(r.id, "APPROVED", "admin@test.dev");
    await drainOutbox();
    expect(calls.map((c) => String(c.body.subject))).toEqual([expect.stringMatching(/^Application received/)]);

    await resendStatusEmail(r.id, "admin@test.dev");
    await drainOutbox();
    expect(calls.map((c) => String(c.body.subject)).at(-1)).toMatch(/^Action needed/);
  });
});

describe("Brevo webhook", () => {
  const hook = (body: unknown, token?: string) =>
    brevoWebhook(new NextRequest(`http://localhost/api/webhooks/brevo${token ? `?token=${token}` : ""}`, { method: "POST", body: JSON.stringify(body) }));

  it("rejects calls without the shared secret", async () => {
    process.env.BREVO_WEBHOOK_SECRET = "s3cret-value";
    expect((await hook({ event: "hard_bounce", email: "x@example.com" })).status).toBe(401);
    expect((await hook({ event: "hard_bounce", email: "x@example.com" }, "wrong-value!")).status).toBe(401);
    delete process.env.BREVO_WEBHOOK_SECRET;
    expect((await hook({ event: "hard_bounce", email: "x@example.com" }, "anything")).status).toBe(401);
  });

  it("suppresses hard bounces and spam complaints, and ignores other events", async () => {
    process.env.BREVO_WEBHOOK_SECRET = "s3cret-value";
    const res = await hook(
      [
        { event: "hard_bounce", email: "Gone@Example.com" },
        { event: "spam", email: "angry@example.com" },
        { event: "delivered", email: "fine@example.com" },
        { event: "soft_bounce", email: "full@example.com" },
      ],
      "s3cret-value",
    );
    expect(await res.json()).toEqual({ ok: true, suppressed: 2 });
    expect((await store().listSuppressions()).map((s) => s.email).sort()).toEqual(["angry@example.com", "gone@example.com"]);
  });
});
