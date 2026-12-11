import { launchEvent } from "./launch-event";
import { formatEventWindow } from "@/lib/format";

/**
 * FAQ seeded once into the database; after that, edit in Admin → FAQ.
 * Entries whose answer still needs confirming contain "TODO" and are seeded UNPUBLISHED,
 * so they don't appear on the site until you fill them in and publish them.
 */
export const FAQ_CATEGORIES = ["EVENT", "REGISTRATION", "VOLUNTEERING"] as const;
export type FaqCategory = (typeof FAQ_CATEGORIES)[number];
export const FAQ_CATEGORY_LABELS: Record<FaqCategory, string> = { EVENT: "Event", REGISTRATION: "Registration", VOLUNTEERING: "Volunteering" };

export type FaqSeed = { question: string; answer: string; category: FaqCategory };

const when = formatEventWindow(new Date(launchEvent.startsAt), new Date(launchEvent.endsAt), launchEvent.timezone);
const where = `${launchEvent.venueDetail}, ${launchEvent.venue}`;

export const faqSeeds: FaqSeed[] = [
  {
    category: "EVENT",
    question: "Who can attend?",
    answer:
      "Students can apply through the registration form on this website. TODO: confirm whether students from other colleges are allowed, and any year or branch limits.",
  },
  {
    category: "EVENT",
    question: "Is it free?",
    answer: "TODO: confirm whether the event is free to attend.",
  },
  {
    category: "REGISTRATION",
    question: "Why is registration two steps, and what happens if I skip Meetup?",
    answer:
      "Step one is the application form on this website; step two is RSVPing to the event on our Meetup group with the same name or email. You are only confirmed, and only allowed entry, after completing both. If you skip the Meetup RSVP, your application can't be confirmed and you won't get a QR ticket.",
  },
  {
    category: "REGISTRATION",
    question: "What if seats are full?",
    answer:
      "When the waitlist is open, you can still apply and you'll be placed on the waitlist. Your status page shows your live place in the queue. Seats that open up are offered in the order people applied, and your status page shows it when it's your turn. If it asks you to claim the seat, claim it before the time shown, or it passes to the next person. Once you're confirmed, your QR ticket comes by email. You still need the Meetup RSVP to be confirmed. Being on the waitlist doesn't guarantee a seat, and only Confirmed attendees can enter.",
  },
  {
    category: "REGISTRATION",
    question: "I can't make it any more. What should I do?",
    answer:
      "Please give your seat back so someone on the waitlist can have it: open your status page and choose “Release my seat”, or reply to any of our emails. Your QR ticket stops working once the seat is released. On event day, seats of confirmed attendees who haven't checked in shortly after the start may be given to people waiting at the venue, so please arrive on time.",
  },
  {
    category: "EVENT",
    question: "Do I need AWS experience?",
    answer: "TODO: confirm. (The registration form asks about your AWS experience only so we can plan sessions.)",
  },
  {
    category: "EVENT",
    question: "What should I bring?",
    answer:
      "Your QR ticket (from your confirmation email, or on your status page) and your college ID. Only Confirmed attendees with a QR ticket are let in.",
  },
  {
    category: "EVENT",
    question: "Where is the venue and what time should I arrive?",
    answer: `${where}. The event runs ${when}. Please arrive about 15 minutes early for check-in.`,
  },
  {
    category: "VOLUNTEERING",
    question: "How can I volunteer?",
    answer: "Apply on the Volunteer page of this website while applications are open. We'll get back to you by email.",
  },
];
