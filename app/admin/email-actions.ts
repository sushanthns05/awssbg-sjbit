"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { store } from "@/lib/data";
import { audit } from "@/lib/repo/audit";
import { drainOutbox, queueEmail, requeueEmail } from "@/lib/email/outbox";
import { testEmail } from "@/lib/email/simple";
import type { ActionResult } from "./actions";

/** Like run() in actions.ts, but never asks for a site rebuild: emails aren't public content. */
async function run(fn: () => Promise<string>): Promise<ActionResult> {
  try {
    const message = await fn();
    revalidatePath("/admin/emails");
    return { ok: true, message };
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Something went wrong." };
  }
}

const OUTCOME: Record<string, string> = {
  sent: "Sent",
  logged: "No email provider configured: printed to the server log",
  retry: "Provider failed; it will retry automatically",
  failed: "Failed; see the error in the list",
  suppressed: "Not sent: the address is on the suppression list",
  capped: "Daily cap reached; it will go out tomorrow",
};

export async function resendOutboxAction(id: string) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    const r = await requeueEmail(id);
    if (!r) throw new AppError("NOT_FOUND", "Email not found");
    await audit(admin.email, "email.resend", "EmailOutbox", id, { kind: r.kind });
    return OUTCOME[r.outcome] ?? "Queued";
  });
}

export async function retryFailedAction() {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    const failed = (await store().listEmails(200)).filter((e) => e.status === "FAILED");
    const now = new Date();
    for (const e of failed) await store().updateEmail(e.id, { status: "QUEUED", attempts: 0, nextAttemptAt: now, lastError: null });
    const report = await drainOutbox(now);
    await audit(admin.email, "email.retry_failed", "EmailOutbox", null, { count: failed.length });
    return `${failed.length} re-queued, ${report.sent} sent${report.capped ? "; daily cap reached" : ""}`;
  });
}

export async function drainNowAction() {
  return run(async () => {
    await requireAdmin("SUPERADMIN");
    const r = await drainOutbox();
    return r.attempted === 0 ? "Nothing waiting to be sent" : `${r.sent} sent, ${r.retrying} will retry, ${r.failed} failed${r.capped ? "; daily cap reached" : ""}`;
  });
}

/** Sends one real email, only ever to the signed-in admin's own address. */
export async function testSendAction() {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    const now = new Date();
    const r = await queueEmail({ kind: "test", dedupeKey: `test:${admin.email}:${now.getTime()}`, mail: testEmail(admin.email, admin.email, now) }, now);
    await audit(admin.email, "email.test", "EmailOutbox", r?.id ?? null);
    const outcome = r && "outcome" in r ? String(r.outcome) : "";
    return `${OUTCOME[outcome] ?? "Queued"} (to ${admin.email})`;
  });
}

export async function unsuppressAction(email: string) {
  return run(async () => {
    const admin = await requireAdmin("SUPERADMIN");
    await store().unsuppressEmail(email);
    await audit(admin.email, "email.unsuppress", "EmailSuppression", email);
    return "Removed from the suppression list";
  });
}
