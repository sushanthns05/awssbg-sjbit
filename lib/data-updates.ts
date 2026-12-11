import { store, type TeamMember } from "@/lib/data";
import { linkedinProfiles, memberTitle, type Tier } from "@/content/team";
import { setVolunteeringOpen } from "@/lib/services/volunteers";
import { agendaSkeletonKey } from "@/lib/services/agenda";
import { launchAgendaSkeleton } from "@/content/agenda";
import { launchEvent } from "@/content/launch-event";
import { faqSeeds } from "@/content/faq";
import { deleteSpeaker } from "@/lib/services/speakers";
import { getFormConfig, saveFormConfig } from "@/lib/services/forms";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * One-time changes to live data, run by the seed on every deploy (Render runs the seed before each build).
 * Each update runs once: its id is stored as a site setting, so later edits made in the admin are never
 * overwritten. Add new ones at the end with a new id; never change or reuse an old id.
 */
type DataUpdate = { id: string; run: () => Promise<void> };

const ACTOR = "deploy";
const doneKey = (id: string) => `dataUpdate.${id}`;

function teamInput(m: TeamMember) {
  const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = m;
  void _id;
  void _c;
  void _u;
  return rest;
}

export const dataUpdates: DataUpdate[] = [
  {
    // Sumedh fills the vacant Social Media Co-Lead slot. (Live, this also added a "Roopashree" member, which
    // was renamed to Lekhana R Gowda in admin per the final roster; new databases get Lekhana from content/team.ts.)
    id: "2026-12-04-social-media-roster",
    async run() {
      const db = store();
      const social = (await db.listTeam()).filter((m) => m.team === "SOCIAL");
      const vacant = social.find((m) => m.tier === "CO_LEAD" && m.vacant);
      const sumedh = social.find((m) => m.name.trim().toLowerCase() === "sumedh");
      if (sumedh) {
        await db.updateTeamMember(sumedh.id, {
          ...teamInput(sumedh),
          tier: "CO_LEAD",
          title: memberTitle("SOCIAL", "CO_LEAD"),
          vacant: false,
          order: vacant?.order ?? sumedh.order,
        });
        if (vacant) await db.deleteTeamMember(vacant.id);
      }
    },
  },
  {
    // Volunteer applications closed for now; reopen any time from Admin → Settings.
    id: "2026-12-04-close-volunteer-form",
    run: () => setVolunteeringOpen(false, ACTOR),
  },
  {
    // Final community roster (4 Dec 2026): Sri Nandhini joins Operations & Logistics as a member.
    id: "2026-12-04-add-sri-nandhini",
    run: () => addMemberIfMissing("OPERATIONS", "Sri Nandhini"),
  },
  {
    // Name spellings confirmed by the team (5 Dec 2026).
    id: "2026-12-05-roster-name-fixes",
    async run() {
      await renameMember("Shriram", "Sriram");
      await renameMember("Sri Nandhini", "Shrinadhini A S");
    },
  },
  {
    // Already renamed in admin on the live site; this brings any other database in step.
    id: "2026-12-05-siri-s-mirje",
    run: () => renameMember("Siri Mirje", "Siri S Mirje"),
  },
  {
    // LinkedIn profiles the members shared. Fills only members without a link, so links set in admin stay.
    id: "2026-12-06-linkedin-profiles",
    async run() {
      const db = store();
      const key = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
      const links = new Map(Object.entries(linkedinProfiles).map(([name, url]) => [key(name), url]));
      for (const member of await db.listTeam()) {
        const url = links.get(key(member.name));
        if (url && !member.linkedin) await db.updateTeamMember(member.id, { ...teamInput(member), linkedin: url });
      }
    },
  },
  {
    // Final roster (7 Dec 2026): Student Co-Lead and Secretary, shown under the Student Leader.
    // They stay in the Technical Team too, so these are extra cards, not moves.
    id: "2026-12-07-club-leadership",
    async run() {
      await addClubRole("STUDENT_CO_LEAD", "Sushanth N S", 1);
      await addClubRole("SECRETARY", "Rohan K", 2);
    },
  },
  {
    // Sushanth N S's email, on his Student Co-Lead card only (not his Technical Team card).
    // Skipped if an email was already set in admin.
    id: "2026-12-07-student-co-lead-email",
    async run() {
      const db = store();
      const card = (await db.listTeam()).find((m) => m.team === "LEADERSHIP" && m.tier === "STUDENT_CO_LEAD");
      if (card && !card.email) await db.updateTeamMember(card.id, { ...teamInput(card), email: "sushanthns05@gmail.com" });
    },
  },
  {
    // Rohan K's email, on his Secretary card only (not his Technical Team card). Skipped if set in admin.
    id: "2026-12-07-secretary-email",
    async run() {
      const db = store();
      const card = (await db.listTeam()).find((m) => m.team === "LEADERSHIP" && m.tier === "SECRETARY");
      if (card && !card.email) await db.updateTeamMember(card.id, { ...teamInput(card), email: "rohansamrudha118@gmail.com" });
    },
  },
  {
    // Removes the unpublished TODO agenda drafts from the Launch Event (asked for, 7 Dec 2026). Only drafts
    // whose title is still the skeleton's are deleted; anything edited or published stays.
    id: "2026-12-07-remove-draft-agenda",
    async run() {
      const db = store();
      const event = await db.getEventBySlug(launchEvent.slug);
      if (!event) return;
      await db.setSetting(agendaSkeletonKey(event.id), new Date().toISOString());
      const drafts = new Set(launchAgendaSkeleton.map((s) => s.title));
      for (const a of await db.listRecords("agenda")) {
        if (a.eventId === event.id && !a.published && drafts.has(a.title)) await db.deleteRecord("agenda", a.id);
      }
    },
  },
  {
    // Smart waitlist: explain live positions and claim links in the live FAQ. Only rewrites the answer if it
    // still has the original seeded text (an answer edited in Admin → FAQ is left alone). The new
    // "can't make it" entry is added unpublished: publish it in Admin → FAQ once "Release my seat" is on.
    id: "2026-12-08-smart-waitlist-faq",
    async run() {
      const db = store();
      const faqs = await db.listRecords("faqs");
      const full = faqs.find((f) => f.question === WAITLIST_FAQ_QUESTION);
      if (full && full.answer === WAITLIST_FAQ_OLD_ANSWER) await db.updateRecord("faqs", full.id, { answer: seededAnswer(WAITLIST_FAQ_QUESTION) });
      if (!faqs.some((f) => f.question === RELEASE_FAQ_QUESTION)) {
        const order = Math.max(0, ...faqs.filter((f) => f.category === "REGISTRATION").map((f) => f.order)) + 1;
        await db.createRecord("faqs", { question: RELEASE_FAQ_QUESTION, answer: seededAnswer(RELEASE_FAQ_QUESTION), category: "REGISTRATION", order, published: false });
      }
    },
  },
  {
    // Speaker on hold (8 Dec 2026): not confirmed yet, so added UNPUBLISHED. Publish in Admin → Speakers once
    // confirmed. Skipped if a speaker with this name already exists.
    id: "2026-12-08-speaker-thejashree-on-hold",
    async run() {
      const db = store();
      const speakers = await db.listRecords("speakers");
      const key = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
      if (speakers.some((s) => key(s.name) === key(HELD_SPEAKER.name))) return;
      await db.createRecord("speakers", {
        ...HELD_SPEAKER,
        photo: null,
        bio: null,
        talkTitle: null,
        tags: "[]",
        linkedin: null,
        github: null,
        featured: false,
        order: Math.max(-1, ...speakers.map((s) => s.order)) + 1,
        published: false,
      });
    },
  },
  {
    // Removes the "TODO" placeholder speaker drafts (asked for, 8 Dec 2026). Only unpublished speakers still
    // named "TODO: …" are deleted, and they're unlinked from any agenda slot first.
    id: "2026-12-08-remove-todo-speakers",
    async run() {
      for (const s of await store().listRecords("speakers")) {
        if (!s.published && /^todo:/i.test(s.name.trim())) await deleteSpeaker(s.id, ACTOR);
      }
    },
  },
  {
    // Deletes the "Dietary or accessibility needs" question from the registration form (asked for,
    // 8 Dec 2026). Any other edits to the form are kept; answers already given stay on registrations.
    id: "2026-12-08-delete-dietary-question",
    async run() {
      const cfg = await getFormConfig("registration");
      const field = cfg.fields.accessibilityNeeds ?? {};
      await saveFormConfig("registration", { ...cfg, fields: { ...cfg.fields, accessibilityNeeds: { ...field, hidden: true } } }, ACTOR);
    },
  },
  {
    // Points the Launch Event's Meetup link at the event page itself, where attendees press "Attend"
    // (asked for, 10 Dec 2026). Sharing/tracking parameters are left off the link.
    id: "2026-12-10-launch-meetup-event-link",
    async run() {
      const db = store();
      const event = await db.getEventBySlug(launchEvent.slug);
      if (event && event.meetupUrl !== launchEvent.meetupUrl) await db.updateEvent(event.id, { meetupUrl: launchEvent.meetupUrl });
    },
  },
  {
    // Two speakers sent on 10 Dec 2026, added UNPUBLISHED ("don't publish it yet"). Publish them in
    // Admin → Speakers when ready. Each is skipped if a speaker with that name already exists.
    id: "2026-12-10-speakers-shreel-shubham-on-hold",
    async run() {
      for (const sp of HELD_SPEAKERS_DEC_10) await addHeldSpeaker(sp);
    },
  },
  {
    // Applicants now only get two emails (on submit, and the QR ticket once confirmed), so the waitlist answer
    // no longer says "we email you when it's your turn". Only rewrites the answer still holding the 8 Dec text.
    id: "2026-12-11-waitlist-faq-two-emails",
    async run() {
      const db = store();
      const full = (await db.listRecords("faqs")).find((f) => f.question === WAITLIST_FAQ_QUESTION);
      if (full && full.answer === WAITLIST_FAQ_DEC_08_ANSWER) await db.updateRecord("faqs", full.id, { answer: seededAnswer(WAITLIST_FAQ_QUESTION) });
    },
  },
];

const WAITLIST_FAQ_DEC_08_ANSWER =
  "When the waitlist is open, you can still apply and you'll be placed on the waitlist. Your status page shows your live place in the queue. Seats that open up are offered in the order people applied, and we email you when it's your turn. If the email asks you to claim the seat, claim it before the time shown, or it passes to the next person. You still need the Meetup RSVP to be confirmed. Being on the waitlist doesn't guarantee a seat, and only Confirmed attendees can enter.";

const HELD_SPEAKER = { name: "Thejashree Chandrakumara", role: "Solutions Architect", organization: "AWS" };

type HeldSpeaker = { name: string; role: string; organization: string | null; bio: string | null; tags: string[]; linkedin: string | null; photo: string };

const HELD_SPEAKERS_DEC_10: HeldSpeaker[] = [
  {
    name: "Shreel Trivedi",
    role: "Associate Delivery Consultant, Professional Services",
    organization: "AWS",
    bio: [
      "Hi, I’m Shreel Trivedi, an Associate Delivery Consultant with AWS Professional Services in Bengaluru, focused on cloud migration and AI solutions. I bring hands-on experience moving large enterprises to AWS: 400+ servers and 150+ applications out of two data centers for one customer, and 39 TB of file shares for another. I’m passionate about building scalable, secure, and developer-friendly systems.",
      "My current focus areas include cloud migration, DevOps, and agentic AI, and I enjoy speaking about how core AWS services fit together, from compute and storage to AI agents. Highlights from my work include helping some of the top 100 listed companies around the world move to the cloud, published AWS Prescriptive Guidance patterns with open-source code on GitHub, and AWS Solutions Architect Associate, AI Practitioner and HashiCorp Terraform certifications. Not long ago I was an engineering student just like you, finishing my B.Tech in IT at IGDTUW in 2024. Outside of work, I mentor students and run technical workshops for builders.",
    ].join("\n\n"),
    tags: ["Cloud migration", "DevOps", "Agentic AI"],
    linkedin: "https://www.linkedin.com/in/shreel-trivedi",
    photo: "shreel-trivedi.webp",
  },
  // Only the name and photo were sent: fill in the role (required to save) and bio in Admin → Speakers.
  { name: "Shubham Kumar", role: "", organization: null, bio: null, tags: [], linkedin: null, photo: "shubham-kumar.webp" },
];

/** A 480×480 WebP from content/speaker-photos, stored in the record like a photo uploaded in admin. */
const speakerPhoto = (file: string) => `data:image/webp;base64,${readFileSync(join(process.cwd(), "content", "speaker-photos", file)).toString("base64")}`;

async function addHeldSpeaker(sp: HeldSpeaker) {
  const db = store();
  const speakers = await db.listRecords("speakers");
  const key = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
  if (speakers.some((s) => key(s.name) === key(sp.name))) return;
  await db.createRecord("speakers", {
    name: sp.name,
    role: sp.role,
    organization: sp.organization,
    photo: speakerPhoto(sp.photo),
    bio: sp.bio,
    talkTitle: null,
    tags: JSON.stringify(sp.tags),
    linkedin: sp.linkedin,
    github: null,
    featured: false,
    order: Math.max(-1, ...speakers.map((s) => s.order)) + 1,
    published: false,
  });
}

const WAITLIST_FAQ_QUESTION = "What if seats are full?";
const WAITLIST_FAQ_OLD_ANSWER =
  "When the waitlist is open, you can still apply and you'll be placed on the waitlist. If a seat opens up, we'll email you. Being on the waitlist doesn't guarantee a seat, and only Confirmed attendees can enter.";
const RELEASE_FAQ_QUESTION = "I can't make it any more. What should I do?";
const seededAnswer = (question: string) => faqSeeds.find((f) => f.question === question)!.answer;

async function addClubRole(tier: Tier, name: string, order: number) {
  const db = store();
  const all = await db.listTeam();
  if (all.some((m) => m.team === "LEADERSHIP" && m.tier === tier)) return;
  const key = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
  const same = all.find((m) => key(m.name) === key(name));
  await db.createTeamMember({
    name: same?.name ?? name,
    team: "LEADERSHIP",
    tier,
    title: memberTitle("LEADERSHIP", tier),
    photo: same?.photo ?? null,
    linkedin: same?.linkedin ?? linkedinProfiles[name] ?? null,
    github: same?.github ?? null,
    email: null,
    vacant: false,
    order,
  });
}

async function renameMember(from: string, to: string) {
  const db = store();
  const member = (await db.listTeam()).find((m) => m.name.trim().toLowerCase() === from.toLowerCase());
  if (member) await db.updateTeamMember(member.id, { ...teamInput(member), name: to });
}

async function addMemberIfMissing(team: "OPERATIONS" | "SOCIAL", name: string) {
  const db = store();
  const inTeam = (await db.listTeam()).filter((m) => m.team === team);
  if (inTeam.some((m) => m.name.trim().toLowerCase() === name.toLowerCase())) return;
  await db.createTeamMember({
    name,
    team,
    tier: "MEMBER",
    title: memberTitle(team, "MEMBER"),
    photo: null,
    linkedin: null,
    github: null,
    email: null,
    vacant: false,
    order: Math.max(0, ...inTeam.map((m) => m.order)) + 1,
  });
}

/** Runs every update that hasn't run yet against the active store. Returns the ids it applied. */
export async function applyDataUpdates(updates: DataUpdate[] = dataUpdates) {
  const db = store();
  const applied: string[] = [];
  for (const u of updates) {
    if (await db.getSetting(doneKey(u.id))) continue;
    await u.run();
    await db.setSetting(doneKey(u.id), new Date().toISOString());
    applied.push(u.id);
  }
  return applied;
}
