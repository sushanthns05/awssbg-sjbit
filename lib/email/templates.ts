import type { Event, Registration } from "@prisma/client";
import { formatDateTime, formatEventWindow } from "@/lib/format";
import { claimToken } from "@/lib/domain/claim-token";
import { absoluteApiUrl, siteUrl } from "@/lib/utils";
import { site } from "@/content/site";
import type { Mail } from "./send";

export type EmailKind =
  | "received"
  | "waitlisted"
  | "promoted"
  | "approved"
  | "confirmed"
  | "rejected"
  | "reminder"
  | "expired"
  | "offered"
  | "offer_expiring"
  | "offer_expired"
  | "released";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

type R = Registration & { event: Event };

function statusLink(r: R) {
  return siteUrl(`/events/${r.event.slug}/status?t=${encodeURIComponent(r.statusToken)}`);
}

/** Status page with the signed claim link for a live offer (the page shows the countdown and the Claim button). */
export function claimLink(r: R) {
  if (!r.offerNonce) return statusLink(r);
  return `${statusLink(r)}&claim=${encodeURIComponent(claimToken(r.id, r.offerNonce))}`;
}

function meetupLink(r: R) {
  return r.event.meetupUrl ?? site.meetupUrl;
}

function venue(e: Event) {
  return [e.venueDetail && !e.venueDetail.startsWith("TODO") ? e.venueDetail : null, e.venue].filter(Boolean).join(", ");
}

const RULE =
  "Entry rule: only attendees whose status is CONFIRMED may enter the venue. You are confirmed only after BOTH steps: (1) the application on our website is approved, and (2) your RSVP on Meetup is verified.";

function layout(title: string, bodyHtml: string, r: R) {
  return `<!doctype html><html><body style="margin:0;background:#0B1220;font-family:Inter,Segoe UI,Arial,sans-serif;color:#E6EAF2">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#111A2E;border:1px solid #243150;border-radius:16px;overflow:hidden">
<tr><td style="padding:20px 28px;border-bottom:1px solid #243150;font-weight:700;letter-spacing:.02em">
<span style="color:#AC49FC">&#9632;</span> ${esc(site.shortName)}</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#fff">${esc(title)}</h1>
${bodyHtml}
<p style="margin:24px 0 0;font-size:14px;color:#9AA4B8">Your live status page: <a style="color:#FF9900" href="${statusLink(r)}">${statusLink(r)}</a><br>Application code: <strong style="color:#fff">${esc(r.applicationCode)}</strong></p>
</td></tr>
<tr><td style="padding:16px 28px;background:#0B1220;font-size:12px;color:#7C869B;line-height:1.5">${esc(RULE)}<br><br>${esc(site.trademarkNote)}</td></tr>
</table></td></tr></table></body></html>`;
}

const p = (s: string) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#C9D1E0">${s}</p>`;
const btn = (href: string, label: string, color = "#FF9900") =>
  `<p style="margin:20px 0"><a href="${href}" style="display:inline-block;background:${color};color:#0B1220;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:999px">${esc(label)}</a></p>`;
const banner = (s: string, color = "#FF9900") =>
  `<div style="margin:0 0 16px;padding:14px 16px;border-radius:12px;border:1px solid ${color};background:rgba(255,153,0,.08);color:#fff;font-size:15px;line-height:1.5"><strong>${s}</strong></div>`;

export function renderEmail(kind: EmailKind, r: R): Mail {
  const e = r.event;
  const when = formatEventWindow(e.startsAt, e.endsAt, e.timezone);
  const name = esc(r.fullName.split(" ")[0] ?? r.fullName);
  const details = `${p(`<strong style="color:#fff">${esc(e.title)}</strong><br>${esc(when)}<br>${esc(venue(e))}`)}`;
  let subject: string;
  let title: string;
  let body: string;
  let text: string;

  switch (kind) {
    case "received":
      subject = `Application received: ${e.title}`;
      title = "We have your application";
      body =
        p(`Hi ${name}, thanks for applying to <strong>${esc(e.title)}</strong>. Your tracking code is <strong style="color:#fff">${esc(r.applicationCode)}</strong>.`) +
        banner("You are not confirmed yet. The team will review your seat, and we match your Meetup RSVP. Once both are done, your QR ticket comes to this email.") +
        details +
        p(`If you haven't yet, open the event on Meetup and press <strong>Attend</strong> using <strong>${esc(r.meetupIdentifier)}</strong> (the name/email you gave us).`) +
        btn(meetupLink(r), "Open the event on Meetup");
      text = `Hi ${r.fullName}, we received your application for ${e.title} (${when}). Tracking code: ${r.applicationCode}. You are NOT confirmed yet. Make sure you've RSVP'd on Meetup: ${meetupLink(r)}. Status: ${statusLink(r)}`;
      break;
    case "waitlisted":
      subject = `You're on the waitlist: ${e.title}`;
      title = "You're on the waitlist";
      body =
        p(`Hi ${name}, all seats are currently taken, so your application is on the waitlist. Your tracking code is <strong style="color:#fff">${esc(r.applicationCode)}</strong>.`) +
        banner("You are not confirmed yet. If a seat opens up for you, your status page shows it. Once you're confirmed, your QR ticket comes to this email.") +
        details +
        p(`Make sure you've pressed <strong>Attend</strong> on Meetup using <strong>${esc(r.meetupIdentifier)}</strong> (the name/email you gave us), so we can confirm you if a seat opens.`) +
        btn(meetupLink(r), "Open the event on Meetup");
      text = `Hi ${r.fullName}, you are on the waitlist for ${e.title}. Tracking code: ${r.applicationCode}. If a seat opens up, your status page shows it; once you're confirmed, your QR ticket comes to this email. Make sure you've RSVP'd on Meetup: ${meetupLink(r)}. Status: ${statusLink(r)}`;
      break;
    case "promoted":
    case "approved": {
      const promoted = kind === "promoted";
      const deadline = e.meetupConfirmHours ? ` within ${e.meetupConfirmHours} hours, or the seat is released to the waitlist` : "";
      subject = promoted
        ? `A seat opened up for you — RSVP on Meetup to confirm: ${e.title}`
        : `Action needed: RSVP on Meetup to confirm your seat — ${e.title}`;
      title = promoted ? "You're off the waitlist — one more step" : "A seat is held for you — one more step";
      body =
        p(
          promoted
            ? `Hi ${name}, good news: a seat opened up and you've been moved off the waitlist. The seat is held for you.`
            : `Hi ${name}, good news: your application was approved and a seat is held for you.`,
        ) +
        banner(`You are NOT confirmed until you RSVP on Meetup${esc(deadline)}.`) +
        p(`Step 2: RSVP to <strong>${esc(e.title)}</strong> on our Meetup page using <strong>${esc(r.meetupIdentifier)}</strong> (the name/email you gave us).`) +
        btn(meetupLink(r), "RSVP on Meetup now") +
        details;
      text = `Hi ${r.fullName}, ${promoted ? "a seat opened up and you're off the waitlist" : "your application was approved"} for ${e.title}. YOU ARE NOT CONFIRMED UNTIL YOU RSVP ON MEETUP${deadline}: ${meetupLink(r)}. Status: ${statusLink(r)}`;
      break;
    }
    case "confirmed": {
      const qr = r.ticketToken ? absoluteApiUrl(`/api/tickets/${encodeURIComponent(r.ticketToken)}/qr`) : "";
      const ics = absoluteApiUrl(`/api/events/${e.slug}/ics`);
      subject = `You're confirmed: ${e.title}`;
      title = "You're confirmed. See you there!";
      body =
        p(`Hi ${name}, both steps are complete and your seat is confirmed.`) +
        details +
        (qr
          ? `<p style="margin:16px 0;text-align:center"><img src="${qr}" width="220" height="220" alt="Your QR ticket" style="background:#fff;border-radius:12px;padding:8px"></p>`
          : "") +
        p("Your QR ticket is also attached to this email as an image.") +
        p("<strong style=\"color:#fff\">Entry instructions:</strong> show this QR code (or the one on your status page) at the entrance. Bring your college ID. Arrive 15 minutes early for check-in.") +
        btn(ics, "Add to calendar (.ics)", "#22D3EE");
      text = `Hi ${r.fullName}, you're confirmed for ${e.title} (${when}, ${venue(e)}). Your QR ticket is attached; show it at entry (also on ${statusLink(r)}). Calendar: ${ics}`;
      break;
    }
    case "rejected":
      subject = `Update on your application: ${e.title}`;
      title = "We couldn't offer you a seat this time";
      body = p(`Hi ${name}, thank you for applying. We were not able to offer you a seat for ${esc(e.title)}. We'd love to see you at our next event.`);
      text = `Hi ${r.fullName}, we could not offer you a seat for ${e.title} this time.`;
      break;
    case "reminder":
      subject = `Reminder: RSVP on Meetup to keep your seat — ${e.title}`;
      title = "Your seat is waiting for your Meetup RSVP";
      body =
        p(`Hi ${name}, your seat for <strong>${esc(e.title)}</strong> is approved, but we haven't been able to verify your Meetup RSVP yet.`) +
        banner("You are NOT confirmed until you RSVP on Meetup.") +
        btn(meetupLink(r), "RSVP on Meetup now") +
        p(`Use <strong>${esc(r.meetupIdentifier)}</strong> so we can match you. If you have already RSVP'd, no action is needed — we verify RSVPs in batches.`);
      text = `Hi ${r.fullName}, reminder: you are NOT confirmed for ${e.title} until you RSVP on Meetup: ${meetupLink(r)}`;
      break;
    case "expired":
      subject = `Your held seat was released — ${e.title}`;
      title = "Your held seat was released";
      body = p(
        `Hi ${name}, we couldn't verify a Meetup RSVP in time, so the seat held for you was released to the waitlist. If you think this is a mistake, reply to this email or contact the team.`,
      );
      text = `Hi ${r.fullName}, your held seat for ${e.title} was released because no Meetup RSVP was verified in time.`;
      break;
    case "offered":
    case "offer_expiring": {
      const until = r.offerExpiresAt ? `${formatDateTime(r.offerExpiresAt, e.timezone)} IST` : "soon";
      const link = claimLink(r);
      const rsvp = r.meetupVerifiedAt
        ? "Your Meetup RSVP is already verified, so claiming confirms you straight away and your QR ticket arrives by email."
        : "After claiming, RSVP on Meetup (it's still required) — you're confirmed once we verify it.";
      if (kind === "offered") {
        subject = `A seat opened up — claim it by ${until}: ${e.title}`;
        title = "A seat opened up for you";
        body =
          p(`Hi ${name}, a seat for <strong>${esc(e.title)}</strong> just opened up and it's being held for you.`) +
          banner(`Claim it by ${esc(until)}. If it isn't claimed by then, it goes to the next person on the waitlist.`) +
          btn(link, "Claim my seat") +
          p(esc(rsvp)) +
          details;
        text = `Hi ${r.fullName}, a seat opened up for ${e.title}. Claim it by ${until} or it goes to the next person: ${link}. ${rsvp}`;
      } else {
        subject = `30 minutes left to claim your seat: ${e.title}`;
        title = "Your offered seat is about to expire";
        body =
          p(`Hi ${name}, the seat held for you at <strong>${esc(e.title)}</strong> is still unclaimed.`) +
          banner(`It expires at ${esc(until)}.`) +
          btn(link, "Claim my seat") +
          p(esc(rsvp));
        text = `Hi ${r.fullName}, your offered seat for ${e.title} expires at ${until}. Claim it now: ${link}`;
      }
      break;
    }
    case "offer_expired":
      subject = `Your seat offer expired: ${e.title}`;
      title = "Your seat offer expired";
      body = p(
        `Hi ${name}, the seat we held for you at <strong>${esc(e.title)}</strong> wasn't claimed in time, so it has gone to the next person on the waitlist. If this was a mistake, reply to this email and we'll see what we can do.`,
      );
      text = `Hi ${r.fullName}, your seat offer for ${e.title} expired and was passed to the next person on the waitlist.`;
      break;
    case "released":
      subject = `You released your seat: ${e.title}`;
      title = "Your seat has been released";
      body =
        p(`Hi ${name}, as requested, we've released your seat for <strong>${esc(e.title)}</strong>. Thanks for letting us know, it goes to someone on the waitlist.`) +
        p("Your QR ticket no longer works. If you released it by mistake, reply to this email and the team will help if seats allow.");
      text = `Hi ${r.fullName}, your seat for ${e.title} has been released and your QR ticket no longer works. Thanks for letting us know.`;
      break;
  }

  return { to: r.email, subject, html: layout(title, body, r), text: `${text}\n\n${RULE}` };
}
