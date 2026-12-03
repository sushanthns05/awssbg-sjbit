/**
 * Official details of the AWS Launch Event. The seed script writes this into the database;
 * after that, admins edit the live values (capacity, venue hall, dates…) from /admin/events.
 * The countdown, event page, emails and .ics calendar file all read the stored event.
 */
export const launchEvent = {
  slug: "aws-launch-event",
  title: "AWS Launch Event",
  tagline: "AWS SBG at SJBIT goes live.",
  description:
    "The kickoff of the AWS Student Builder Group at SJB Institute of Technology. Meet the team, see what we plan to build this year, and find your track — whether you write code, design, run events or tell stories.",
  // Monday, 14 December 2026, 1:30 PM – 4:30 PM IST (UTC+05:30)
  startsAt: "2026-12-14T13:30:00+05:30",
  endsAt: "2026-12-14T16:30:00+05:30",
  timezone: "Asia/Kolkata",
  venue: "SJB Institute of Technology, Bengaluru",
  venueDetail: "CSE Seminar Hall, CSE and ISE Block",
  meetupUrl: "https://www.meetup.com/aws-sbg-at-sjb-institute-of-technology/",
  /** Default seat capacity; admins can change it any time from /admin/events. */
  capacity: 180,
  meetupConfirmHours: 72,
  reminderHours: 48,
  tags: ["Launch", "Community", "Cloud"],
  /** TODO: replace with the final run-of-show. */
  agenda: [
    { time: "1:30 PM", title: "Check-in", detail: "Show your QR ticket at the entrance." },
    { time: "2:00 PM", title: "Welcome & what AWS Student Builder Groups are", detail: "TODO: speaker" },
    { time: "2:30 PM", title: "Meet the teams", detail: "Leads from all five teams on what they will run this year." },
    { time: "3:15 PM", title: "Hands-on: your first deployment on AWS", detail: "TODO: session details" },
    { time: "4:00 PM", title: "Q&A, networking and group photo" },
  ],
} as const;
