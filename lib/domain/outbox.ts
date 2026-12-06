import type { EmailOutbox } from "@prisma/client";

/** Rules for the email outbox, shared by both data stores and the sender. */

export const MAX_ATTEMPTS = 5;
/** How long one sender holds an email before another may pick it up (if the first one crashed). */
export const LEASE_MS = 2 * 60_000;
/** Stored emails (names, addresses, tickets) are deleted after this many days. */
export const RETENTION_DAYS = 30;

export type OutboxStatus = "QUEUED" | "SENDING" | "SENT" | "FAILED" | "SUPPRESSED" | "LOGGED";

/** Waiting to be sent: queued, or reserved by a sender whose lease has run out. */
export function emailIsDue(e: Pick<EmailOutbox, "status" | "nextAttemptAt">, now: Date) {
  return (e.status === "QUEUED" || e.status === "SENDING") && e.nextAttemptAt.getTime() <= now.getTime();
}

/** Wait before the next attempt after `attempts` failed ones: 1, 2, 4, 8 minutes. */
export function backoffMs(attempts: number) {
  return 60_000 * 2 ** Math.max(0, attempts - 1);
}

/** "2026-12-06": the provider's daily quota resets at midnight UTC. */
export function utcDay(d: Date) {
  return d.toISOString().slice(0, 10);
}

export function dailyCap() {
  const n = Number(process.env.EMAIL_DAILY_CAP);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 280;
}

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
