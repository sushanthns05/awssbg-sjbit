import type { EmailOutbox } from "@prisma/client";
import { store } from "@/lib/data";
import { backoffMs, dailyCap, emailIsDue, LEASE_MS, MAX_ATTEMPTS, RETENTION_DAYS, utcDay } from "@/lib/domain/outbox";
import { deliver, toOutgoing, type Mail, type OutgoingEmail } from "./send";

/**
 * Every email is stored first, then tried straight away. If the provider fails it is retried after
 * 1, 2, 4 and 8 minutes (5 attempts in all) by drainOutbox(), which runs from the hourly job, the
 * internal send route and admin page loads. A 429 waits as long as the provider asks. At most
 * EMAIL_DAILY_CAP (default 280) emails go out per UTC day; the rest wait for the next day.
 *
 * Rollback switch: EMAIL_OUTBOX=off sends directly, without storing anything, as before.
 */

export type QueueInput = {
  kind: string;
  /** Same key → the email is stored and sent only once. */
  dedupeKey: string;
  registrationId?: string | null;
  mail: Mail;
};

let fetchImpl: typeof fetch = (...a) => fetch(...a);
/** Tests replace the HTTP client so nothing reaches the real API. */
export function setEmailFetch(f: typeof fetch) {
  fetchImpl = f;
}

/** Old behaviour: one attempt, nothing stored. Used when the outbox is off or the database is down. */
async function sendDirect(mail: Mail) {
  const r = await deliver(toOutgoing(mail), fetchImpl);
  if (!r.ok) console.error(`[email] ${r.error}`);
}

const outboxOff = () => process.env.EMAIL_OUTBOX?.trim().toLowerCase() === "off";

/** Stores the email and tries to send it now. Never throws: an email must not undo a registration. */
export async function queueEmail(input: QueueInput, now = new Date()): Promise<EmailOutbox | null> {
  if (outboxOff()) {
    await sendDirect(input.mail);
    return null;
  }
  const out = toOutgoing(input.mail);
  let stored: { email: EmailOutbox; created: boolean };
  try {
    stored = await store().enqueueEmail({
      dedupeKey: input.dedupeKey,
      kind: input.kind,
      registrationId: input.registrationId ?? null,
      to: out.to,
      subject: out.subject,
      html: out.html,
      text: out.text,
      attachments: out.attachments?.length ? JSON.stringify(out.attachments) : null,
      nextAttemptAt: now,
    });
  } catch (e) {
    // The database is unavailable: still try to send once rather than lose the email.
    console.error("[email] could not store the email, sending directly", e);
    await sendDirect(input.mail);
    return null;
  }
  if (!stored.created) return stored.email; // already queued or sent: never twice
  try {
    return (await attemptEmail(stored.email.id, now)) ?? stored.email;
  } catch (e) {
    console.error("[email] send attempt failed; it stays queued for a retry", e);
    return stored.email;
  }
}

export type AttemptOutcome = "sent" | "logged" | "retry" | "failed" | "suppressed" | "capped" | "skipped";

/** One attempt at one stored email. Returns the updated record, or null if it was not due. */
export async function attemptEmail(id: string, now = new Date()): Promise<(EmailOutbox & { outcome: AttemptOutcome }) | null> {
  const s = store();
  const current = await s.findEmail(id);
  if (!current || !emailIsDue(current, now)) return null;

  if (await s.findSuppression(current.to)) {
    const patch = { status: "SUPPRESSED", lastError: "Address is on the suppression list (bounce or complaint)" };
    await s.updateEmail(id, patch);
    return { ...current, ...patch, outcome: "suppressed" };
  }

  const claim = await s.claimEmail(id, now, new Date(now.getTime() + LEASE_MS), utcDay(now), dailyCap());
  if (!claim.ok) {
    if (claim.reason === "capped") {
      // Try again just after midnight UTC, when the provider's daily quota resets.
      const tomorrow = new Date(`${utcDay(new Date(now.getTime() + 86_400_000))}T00:05:00Z`);
      const patch = { status: "QUEUED", nextAttemptAt: tomorrow, lastError: `Daily cap of ${dailyCap()} reached; waiting for tomorrow (UTC)` };
      await s.updateEmail(id, patch);
      return { ...current, ...patch, outcome: "capped" };
    }
    return null;
  }

  const email = claim.email;
  const result = await deliver(fromStored(email), fetchImpl);
  const attempts = email.attempts + 1;
  if (result.ok) {
    const logged = result.transport === "console";
    const patch = {
      status: logged ? "LOGGED" : "SENT",
      attempts,
      messageId: result.messageId,
      sentAt: logged ? null : now,
      lastError: logged ? "No email provider configured: printed to the server log only" : null,
    };
    await s.updateEmail(id, patch);
    return { ...email, ...patch, outcome: logged ? "logged" : "sent" };
  }
  const giveUp = result.kind === "permanent" || attempts >= MAX_ATTEMPTS;
  const wait = Math.max(backoffMs(attempts), result.ok === false && result.retryAfterMs ? result.retryAfterMs : 0);
  const patch = {
    status: giveUp ? "FAILED" : "QUEUED",
    attempts,
    nextAttemptAt: giveUp ? now : new Date(now.getTime() + wait),
    lastError: result.error,
  };
  await s.updateEmail(id, patch);
  if (giveUp) console.error(`[email] gave up on ${email.kind} to ${email.to}: ${result.error}`);
  return { ...email, ...patch, outcome: giveUp ? "failed" : "retry" };
}

export type DrainReport = { attempted: number; sent: number; retrying: number; failed: number; suppressed: number; capped: boolean; deleted: number };

/** Sends what is due, oldest first, and deletes stored emails older than the retention period. */
export async function drainOutbox(now = new Date(), limit = 25): Promise<DrainReport> {
  const report: DrainReport = { attempted: 0, sent: 0, retrying: 0, failed: 0, suppressed: 0, capped: false, deleted: 0 };
  if (outboxOff()) return report;
  const s = store();
  report.deleted = await s.deleteEmailsBefore(new Date(now.getTime() - RETENTION_DAYS * 86_400_000)).catch(() => 0);
  for (const due of await s.listDueEmails(now, limit)) {
    const r = await attemptEmail(due.id, now).catch((e) => {
      console.error("[email] drain attempt failed", e);
      return null;
    });
    if (!r) continue;
    report.attempted++;
    if (r.outcome === "sent" || r.outcome === "logged") report.sent++;
    else if (r.outcome === "retry") report.retrying++;
    else if (r.outcome === "failed") report.failed++;
    else if (r.outcome === "suppressed") report.suppressed++;
    else if (r.outcome === "capped") {
      report.capped = true;
      break;
    }
  }
  return report;
}

let lastBackgroundDrain = 0;
/** Fire-and-forget drain, at most once a minute per server (used on admin page loads). */
export function drainInBackground() {
  const t = Date.now();
  if (outboxOff() || t - lastBackgroundDrain < 60_000) return;
  lastBackgroundDrain = t;
  drainOutbox().catch((e) => console.error("[email] background drain failed", e));
}

/** Admin "Resend": puts a stored email back in the queue with a fresh set of attempts, then tries it. */
export async function requeueEmail(id: string, now = new Date()) {
  const s = store();
  const email = await s.findEmail(id);
  if (!email) return null;
  await s.updateEmail(id, { status: "QUEUED", attempts: 0, nextAttemptAt: now, lastError: null });
  return attemptEmail(id, now);
}

function fromStored(e: EmailOutbox): OutgoingEmail {
  let attachments: OutgoingEmail["attachments"];
  try {
    attachments = e.attachments ? (JSON.parse(e.attachments) as OutgoingEmail["attachments"]) : undefined;
  } catch {
    attachments = undefined;
  }
  return { to: e.to, subject: e.subject, html: e.html, text: e.text, attachments };
}
