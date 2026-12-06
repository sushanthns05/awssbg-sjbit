import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/auth";
import { store } from "@/lib/data";
import { dailyCap, MAX_ATTEMPTS, RETENTION_DAYS, utcDay } from "@/lib/domain/outbox";
import { emailTransport } from "@/lib/email/send";
import { formatDateTime } from "@/lib/format";
import { AdminHeader, Panel, Stat } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/action-button";
import { Badge } from "@/components/ui/badge";
import { drainNowAction, resendOutboxAction, retryFailedAction, testSendAction, unsuppressAction } from "../../email-actions";

export const metadata: Metadata = { title: "Emails" };

const TONE = { SENT: "success", QUEUED: "info", SENDING: "info", FAILED: "danger", SUPPRESSED: "warn", LOGGED: "neutral" } as const;
const LABEL: Record<string, string> = { SENT: "Sent", QUEUED: "Queued", SENDING: "Sending", FAILED: "Failed", SUPPRESSED: "Suppressed", LOGGED: "Not sent (no provider)" };

export default async function EmailsPage() {
  const admin = await requireAdminPage("SUPERADMIN");
  const s = store();
  const now = new Date();
  const [emails, today, suppressions] = await Promise.all([s.listEmails(200), s.emailsOnDay(utcDay(now)), s.listSuppressions()]);
  const { transport, problem } = emailTransport();
  const cap = dailyCap();
  const count = (st: string) => emails.filter((e) => e.status === st).length;
  const failed = count("FAILED");
  const queued = count("QUEUED") + count("SENDING");
  const capped = emails.some((e) => e.status === "QUEUED" && e.lastError?.startsWith("Daily cap"));

  return (
    <>
      <AdminHeader title="Emails" description={`Every email the site sends, newest first. Failed sends retry up to ${MAX_ATTEMPTS} times; stored emails are deleted after ${RETENTION_DAYS} days.`}>
        <div className="flex flex-wrap gap-2">
          <ActionButton size="sm" variant="secondary" action={drainNowAction}>Send queued now</ActionButton>
          {failed > 0 && <ActionButton size="sm" variant="secondary" confirm={`Retry all ${failed} failed emails?`} action={retryFailedAction}>Retry failed ({failed})</ActionButton>}
          <ActionButton size="sm" confirm={`Send one real test email to ${admin.email}?`} action={testSendAction}>Send test email to me</ActionButton>
        </div>
      </AdminHeader>

      {problem && (
        <p role="alert" className="mb-6 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm">
          <strong>Email settings problem:</strong> {problem}. Emails stay queued until this is fixed on Render.
        </p>
      )}
      {!problem && transport === "console" && (
        <p className="mb-6 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          No email provider is configured (BREVO_API_KEY is empty), so emails are only printed to the server log.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Sent today (UTC)" value={`${today} / ${cap}`} sub={capped ? "Cap reached: the rest go out after midnight UTC" : `Provider: ${transport}`} tone={today >= cap ? "warn" : undefined} />
        <Stat label="Sent" value={count("SENT")} sub="in the last 200" tone="success" />
        <Stat label="Waiting" value={queued} sub="queued or retrying" />
        <Stat label="Failed" value={failed} sub={`${count("SUPPRESSED")} suppressed`} tone={failed ? "warn" : undefined} />
      </div>

      <Panel title="Recent emails" className="mt-6">
        {emails.length === 0 ? (
          <p className="text-sm text-muted">No emails yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="py-2 pr-3 font-medium">Created</th>
                  <th className="py-2 pr-3 font-medium">Type</th>
                  <th className="py-2 pr-3 font-medium">To</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Details</th>
                  <th className="py-2 font-medium"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {emails.map((e) => (
                  <tr key={e.id} className="border-t border-line align-top">
                    <td className="py-2 pr-3 whitespace-nowrap text-muted">{formatDateTime(e.createdAt)}</td>
                    <td className="py-2 pr-3">{e.kind}</td>
                    <td className="py-2 pr-3 break-all">{e.to}</td>
                    <td className="py-2 pr-3"><Badge tone={TONE[e.status as keyof typeof TONE] ?? "neutral"}>{LABEL[e.status] ?? e.status}</Badge></td>
                    <td className="py-2 pr-3 text-xs text-muted">
                      {e.sentAt ? `Sent ${formatDateTime(e.sentAt)}` : e.status === "QUEUED" && e.attempts > 0 ? `Next try ${formatDateTime(e.nextAttemptAt)}` : null}
                      {e.attempts > 0 && <span className="block">Attempts: {e.attempts}</span>}
                      {e.lastError && <span className="block max-w-sm break-words text-red-700 dark:text-red-300">{e.lastError}</span>}
                    </td>
                    <td className="py-2 text-right">
                      {e.status !== "SENDING" && (
                        <ActionButton size="sm" variant="ghost" confirm={`Send "${e.subject}" to ${e.to} again?`} action={resendOutboxAction.bind(null, e.id)}>
                          {e.status === "QUEUED" ? "Send now" : "Resend"}
                        </ActionButton>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel title="Suppressed addresses" className="mt-6">
        <p className="mb-4 text-sm text-muted">Addresses Brevo reported as bouncing or marking us as spam. Nothing is sent to them. Remove one only if the person asks.</p>
        {suppressions.length === 0 ? (
          <p className="text-sm text-muted">None.</p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {suppressions.map((x) => (
              <li key={x.email} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="break-all">{x.email} <span className="text-xs text-muted">· {x.reason} · {formatDateTime(x.createdAt)}</span></span>
                <ActionButton size="sm" variant="ghost" confirm={`Allow emails to ${x.email} again?`} action={unsuppressAction.bind(null, x.email)}>Remove</ActionButton>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
