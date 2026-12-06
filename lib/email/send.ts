import { brevoConfig, sendEmail, type OutgoingEmail, type SendResult } from "./brevo";

export type Attachment = { filename: string; content: Buffer };
export type Mail = { to: string; subject: string; html: string; text: string; attachments?: Attachment[] };
export type { OutgoingEmail, SendResult };

export type Transport = "brevo" | "resend" | "console";

/** Buffers → base64, the form stored in the outbox and sent to the provider. */
export function toOutgoing(mail: Mail): OutgoingEmail {
  return {
    to: mail.to,
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
    attachments: mail.attachments?.map((a) => ({ name: a.filename, content: a.content.toString("base64") })),
  };
}

/** Which provider is configured, and what is wrong with its settings, if anything. */
export function emailTransport(): { transport: Transport; problem?: string } {
  const { config, problem } = brevoConfig();
  if (config) return { transport: "brevo" };
  if (problem) return { transport: "brevo", problem };
  if (process.env.RESEND_API_KEY?.trim()) return { transport: "resend" };
  return { transport: "console" };
}

/**
 * Hands one email to the provider. Never throws.
 *   - BREVO_API_KEY  → Brevo (free: 300 emails a day).
 *   - RESEND_API_KEY → Resend (older setup, kept so existing deployments keep working).
 *   - neither        → printed to the server console, so the whole flow works locally with no setup.
 */
export async function deliver(mail: OutgoingEmail, fetchImpl: typeof fetch = fetch): Promise<SendResult & { transport: Transport }> {
  const { config, problem } = brevoConfig();
  if (problem) return { ok: false, kind: "temporary", error: `Email settings: ${problem}`, transport: "brevo" };
  if (config) return { ...(await sendEmail(mail, config, fetchImpl)), transport: "brevo" };

  const resend = process.env.RESEND_API_KEY?.trim();
  if (resend) return { ...(await viaResend(resend, mail, fetchImpl)), transport: "resend" };

  const files = mail.attachments?.length ? `\n[attachments: ${mail.attachments.map((a) => a.name).join(", ")}]` : "";
  console.info(`\n[email:console] To: ${mail.to}\nSubject: ${mail.subject}\n${mail.text}${files}\n`);
  return { ok: true, messageId: null, transport: "console" };
}

/** Old direct path, used when the outbox is switched off (EMAIL_OUTBOX=off). */
export async function sendMail(mail: Mail): Promise<{ delivered: boolean }> {
  const r = await deliver(toOutgoing(mail));
  if (!r.ok) console.error(`[email] ${r.error}`);
  return { delivered: r.ok && r.transport !== "console" };
}

async function viaResend(key: string, mail: OutgoingEmail, fetchImpl: typeof fetch): Promise<SendResult> {
  try {
    const res = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM?.trim() || "AWS SBG SJBIT <onboarding@resend.dev>",
        to: mail.to,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        ...(process.env.EMAIL_REPLY_TO?.trim() ? { reply_to: process.env.EMAIL_REPLY_TO.trim() } : {}),
        ...(mail.attachments?.length ? { attachments: mail.attachments.map((a) => ({ filename: a.name, content: a.content })) } : {}),
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (res.ok) return { ok: true, messageId: ((await res.json().catch(() => ({}))) as { id?: string }).id ?? null };
    const error = `Resend ${res.status}: ${(await res.text().catch(() => "")).slice(0, 300)}`;
    if (res.status === 429) return { ok: false, kind: "rate_limited", error };
    return { ok: false, kind: res.status >= 500 ? "temporary" : "permanent", error };
  } catch (e) {
    return { ok: false, kind: "temporary", error: `Network error: ${e instanceof Error ? e.message : String(e)}` };
  }
}
