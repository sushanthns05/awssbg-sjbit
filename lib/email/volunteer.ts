import type { VolunteerApplication } from "@prisma/client";
import { site } from "@/content/site";
import { VOLUNTEER_TEAM_LABELS } from "@/lib/validation";
import type { Mail } from "./send";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** "We got your volunteer application" email. */
export function volunteerReceivedEmail(v: Pick<VolunteerApplication, "name" | "email" | "team">): Mail {
  const first = v.name.split(" ")[0] || v.name;
  const team = VOLUNTEER_TEAM_LABELS[v.team as keyof typeof VOLUNTEER_TEAM_LABELS] ?? v.team;
  const subject = `We got your volunteer application · ${site.shortName}`;
  const lines = [
    `Hi ${first},`,
    `Thanks for applying to volunteer with ${site.name} (${team} team). We read every application and will get back to you by email.`,
    "You don't need to do anything else for now. If something changes, just reply to this email.",
  ];
  const html = `<!doctype html><html><body style="margin:0;background:#0B1220;font-family:Inter,Segoe UI,Arial,sans-serif;color:#E6EAF2">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#111A2E;border:1px solid #243150;border-radius:16px;overflow:hidden">
<tr><td style="padding:20px 28px;border-bottom:1px solid #243150;font-weight:700;letter-spacing:.02em"><span style="color:#AC49FC">&#9632;</span> ${esc(site.shortName)}</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#fff">Application received</h1>
${lines.map((l) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#C9D1E0">${esc(l)}</p>`).join("\n")}
</td></tr>
<tr><td style="padding:16px 28px;background:#0B1220;font-size:12px;color:#7C869B;line-height:1.5">${esc(site.trademarkNote)}</td></tr>
</table></td></tr></table></body></html>`;
  return { to: v.email, subject, html, text: lines.join("\n\n") };
}
