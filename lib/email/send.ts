import { brevoConfig, sendEmail, type OutgoingEmail, type SendResult } from "./brevo";

export type Attachment = { filename: string; content: Buffer };
export type Mail = { to: string; subject: string; html: string; text: string; attachments?: Attachment[] };
export type { OutgoingEmail, SendResult };

export type Transport = "brevo" | "console";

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
  return { transport: "console" };
}

/**
 * Hands one email to the provider. Never throws.
 *   - BREVO_API_KEY set → Brevo (free: 300 emails a day).
 *   - not set           → printed to the server console, so the whole flow works locally with no setup.
 */
export async function deliver(mail: OutgoingEmail, fetchImpl: typeof fetch = fetch): Promise<SendResult & { transport: Transport }> {
  const { config, problem } = brevoConfig();
  if (problem) return { ok: false, kind: "temporary", error: `Email settings: ${problem}`, transport: "brevo" };
  if (config) return { ...(await sendEmail(mail, config, fetchImpl)), transport: "brevo" };

  const files = mail.attachments?.length ? `\n[attachments: ${mail.attachments.map((a) => a.name).join(", ")}]` : "";
  console.info(`\n[email:console] To: ${mail.to}\nSubject: ${mail.subject}\n${mail.text}${files}\n`);
  return { ok: true, messageId: null, transport: "console" };
}

