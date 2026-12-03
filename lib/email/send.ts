export type Mail = { to: string; subject: string; html: string; text: string };

/**
 * Sends a transactional email through Resend's HTTP API. Without RESEND_API_KEY the email is printed
 * to the server console instead, so the whole flow works locally with zero setup.
 * Never throws: a failed email must not undo a registration or status change.
 */
export async function sendMail(mail: Mail): Promise<{ delivered: boolean }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.info(`\n[email:console] To: ${mail.to}\nSubject: ${mail.subject}\n${mail.text}\n`);
    return { delivered: false };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM ?? "AWS SBG SJBIT <onboarding@resend.dev>", ...mail }),
    });
    if (!res.ok) {
      console.error(`[email] Resend responded ${res.status}: ${await res.text()}`);
      return { delivered: false };
    }
    return { delivered: true };
  } catch (e) {
    console.error("[email] send failed", e);
    return { delivered: false };
  }
}
