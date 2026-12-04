export type Attachment = { filename: string; content: Buffer };
export type Mail = { to: string; subject: string; html: string; text: string; attachments?: Attachment[] };

const DEFAULT_FROM = "AWS SBG SJBIT <onboarding@resend.dev>";

/** "Name <a@b.c>" → { name, email }. A bare address is fine too. */
function parseFrom(from: string) {
  const m = from.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return m ? { name: m[1].replace(/^"|"$/g, "") || undefined, email: m[2].trim() } : { name: undefined, email: from.trim() };
}

/**
 * Sends a transactional email over an HTTPS API (Render's free plan blocks SMTP ports, so Gmail SMTP
 * can't be used there):
 *   - BREVO_API_KEY  → Brevo. Free for 300 emails/day; EMAIL_FROM can be a Gmail address verified in Brevo.
 *   - RESEND_API_KEY → Resend. Needs a domain verified in Resend to email anyone but yourself.
 *   - neither        → printed to the server console, so the whole flow works locally with zero setup.
 * Never throws: a failed email must not undo a registration or status change.
 */
export async function sendMail(mail: Mail): Promise<{ delivered: boolean }> {
  const brevo = process.env.BREVO_API_KEY?.trim();
  const resend = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim() || DEFAULT_FROM;
  if (!brevo && !resend) {
    const files = mail.attachments?.length ? `\n[attachments: ${mail.attachments.map((a) => a.filename).join(", ")}]` : "";
    console.info(`\n[email:console] To: ${mail.to}\nSubject: ${mail.subject}\n${mail.text}${files}\n`);
    return { delivered: false };
  }
  try {
    const res = brevo ? await viaBrevo(brevo, from, mail) : await viaResend(resend!, from, mail);
    if (!res.ok) {
      console.error(`[email] ${brevo ? "Brevo" : "Resend"} responded ${res.status}: ${await res.text()}`);
      return { delivered: false };
    }
    return { delivered: true };
  } catch (e) {
    console.error("[email] send failed", e);
    return { delivered: false };
  }
}

function viaBrevo(key: string, from: string, mail: Mail) {
  const sender = parseFrom(from);
  return fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      sender: { email: sender.email, ...(sender.name ? { name: sender.name } : {}) },
      to: [{ email: mail.to }],
      subject: mail.subject,
      htmlContent: mail.html,
      textContent: mail.text,
      ...(mail.attachments?.length
        ? { attachment: mail.attachments.map((a) => ({ name: a.filename, content: a.content.toString("base64") })) }
        : {}),
    }),
  });
}

function viaResend(key: string, from: string, mail: Mail) {
  const { attachments, ...rest } = mail;
  return fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      ...rest,
      ...(attachments?.length ? { attachments: attachments.map((a) => ({ filename: a.filename, content: a.content.toString("base64") })) } : {}),
    }),
  });
}
