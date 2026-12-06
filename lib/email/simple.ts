import { site } from "@/content/site";
import type { Mail } from "./send";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** A short plain email in the site's style. Every line is escaped. */
function simpleEmail(to: string, subject: string, title: string, lines: string[]): Mail {
  const html = `<!doctype html><html><body style="margin:0;background:#0B1220;font-family:Inter,Segoe UI,Arial,sans-serif;color:#E6EAF2">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#111A2E;border:1px solid #243150;border-radius:16px;overflow:hidden">
<tr><td style="padding:20px 28px;border-bottom:1px solid #243150;font-weight:700;letter-spacing:.02em"><span style="color:#AC49FC">&#9632;</span> ${esc(site.shortName)}</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#fff">${esc(title)}</h1>
${lines.map((l) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#C9D1E0">${esc(l)}</p>`).join("\n")}
</td></tr>
<tr><td style="padding:16px 28px;background:#0B1220;font-size:12px;color:#7C869B;line-height:1.5">${esc(site.trademarkNote)}</td></tr>
</table></td></tr></table></body></html>`;
  return { to, subject, html, text: lines.join("\n\n") };
}

/**
 * "We got your message". It deliberately does not repeat the message: anyone can type any address
 * into the contact form, so this email must not carry content a stranger wrote.
 */
export function contactReceivedEmail(m: { name: string; email: string }): Mail {
  const first = m.name.trim().split(/\s+/)[0] || "there";
  return simpleEmail(m.email, `We got your message · ${site.shortName}`, "Thanks for writing to us", [
    `Hi ${first},`,
    `Your message reached the ${site.name} team. Someone from the team will reply to this address, usually within a few days.`,
    "If you didn't use our contact form, you can ignore this email.",
  ]);
}

/** Admin "Send test email": goes only to the signed-in admin's own address. */
export function testEmail(to: string, sentBy: string, when: Date): Mail {
  return simpleEmail(to, `Test email · ${site.shortName}`, "Email sending works", [
    `This is a test from the admin panel, sent by ${sentBy} at ${when.toISOString()}.`,
    "If you can read this, the email provider and sender address are set up correctly.",
  ]);
}
