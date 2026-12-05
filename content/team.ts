/**
 * Team roster (source: AWS Student Builder Community roster).
 * The seed script loads this into the DB; after that, edit members from /admin/team.
 * Phone numbers from the roster are intentionally NOT stored or published.
 *
 * Photos come from the /Pictures folder via `npm run team:photos` (see lib/team-photos.ts).
 * TODO: LinkedIn and GitHub links for each member.
 */
export type TeamKey = "LEADERSHIP" | "TECHNICAL" | "EVENTS_PR" | "CREATIVE" | "SOCIAL" | "OPERATIONS";
export type Tier = "LEADER" | "LEAD" | "CO_LEAD" | "MEMBER";

export const teams: { key: TeamKey; name: string; short: string; responsibilities: string[]; blurb: string }[] = [
  {
    key: "TECHNICAL",
    name: "Technical Team",
    short: "Technical",
    responsibilities: ["Workshops & hands-ons", "Hackathons", "Certifications"],
    blurb: "Runs the hands-on side: build sessions, hackathons and certification study groups.",
  },
  {
    key: "EVENTS_PR",
    name: "Event & PR Management",
    short: "Events & PR",
    responsibilities: ["Event planning", "Speaker coordination", "Event execution"],
    blurb: "Plans every event end to end and brings speakers and partners on board.",
  },
  {
    key: "CREATIVE",
    name: "Creative & Decoration Team",
    short: "Creative",
    responsibilities: ["Posters & banners", "Event branding & decoration", "Social media content"],
    blurb: "Gives the group its look — from posters and stage design to content.",
  },
  {
    key: "SOCIAL",
    name: "Social Media, Marketing & Outreach",
    short: "Social & Outreach",
    responsibilities: ["Social media", "Promotions", "Engagement"],
    blurb: "Tells our story and grows the community on and off campus.",
  },
  {
    key: "OPERATIONS",
    name: "Operations & Logistics Team",
    short: "Operations",
    responsibilities: ["Venue setup", "Registrations", "Event coordination"],
    blurb: "Keeps events running on the day: venues, registrations and coordination.",
  },
];

export const tierLabels: Record<Tier, string> = {
  LEADER: "Student Leader",
  LEAD: "Lead",
  CO_LEAD: "Co-Lead",
  MEMBER: "Member",
};

/** Faculty advisor, shown first on the team page. Not part of the student roster in the DB. */
const advisorTitleLines = ["Associate Professor", "Department of ISE", "SJBIT"];
export const facultyAdvisor = {
  name: "Siddanna S R",
  /** Shown one per line on the team card. */
  titleLines: advisorTitleLines,
  title: advisorTitleLines.join(", "),
};

export type SeedMember = {
  name: string;
  email?: string;
  team: TeamKey;
  tier: Tier;
  title: string;
  vacant?: boolean;
  photo?: string;
  linkedin?: string;
  github?: string;
};

/** The role line shown on a member card, e.g. "Co-Lead, Social Media, Marketing & Outreach". */
export function memberTitle(team: TeamKey, tier: Tier) {
  const teamName = teams.find((t) => t.key === team)?.name ?? "";
  return tier === "LEADER" ? "Student Leader, AWS SBG SJBIT" : `${tierLabels[tier]}, ${teamName}`;
}

const m = (team: TeamKey, tier: Tier, name: string, vacant = false): SeedMember => ({ name, team, tier, title: memberTitle(team, tier), vacant });

export const members: SeedMember[] = [
  {
    ...m("LEADERSHIP", "LEADER", "Kaustubh G"),
    title: "AWS Student Builder Group Leader",
    linkedin: "https://www.linkedin.com/in/kaustubh-g-40b441330",
    email: "Kaustubh9306@gmail.com",
  },

  m("TECHNICAL", "LEAD", "Sagar S"),
  m("TECHNICAL", "CO_LEAD", "Sushanth N S"),
  m("TECHNICAL", "MEMBER", "Yogesh R"),
  m("TECHNICAL", "MEMBER", "Sriram"),
  m("TECHNICAL", "MEMBER", "Sinchana R"),
  m("TECHNICAL", "MEMBER", "Pavan Raj"),
  m("TECHNICAL", "MEMBER", "Rohan K"),

  m("EVENTS_PR", "LEAD", "Pushkarni"),
  m("EVENTS_PR", "CO_LEAD", "Tharun R"),
  m("EVENTS_PR", "MEMBER", "Chinmayi L D"),
  m("EVENTS_PR", "MEMBER", "Ganesh J"),
  m("EVENTS_PR", "MEMBER", "C K Renu Sharvari"),
  m("EVENTS_PR", "MEMBER", "Dhanyashree M"),

  m("CREATIVE", "LEAD", "Deekshitha"),
  m("CREATIVE", "MEMBER", "Jashwanth"),
  m("CREATIVE", "MEMBER", "Keerthi Tukaram"),
  m("CREATIVE", "MEMBER", "Anirudh C J"),
  m("CREATIVE", "CO_LEAD", "Chaya"),

  m("SOCIAL", "LEAD", "Siri S Mirje"),
  m("SOCIAL", "CO_LEAD", "Sumedh"),
  m("SOCIAL", "MEMBER", "Vishnu Priya"),
  m("SOCIAL", "MEMBER", "Lekhana R Gowda"),

  m("OPERATIONS", "LEAD", "Ashish Marpalli"),
  m("OPERATIONS", "CO_LEAD", "Samith V"),
  m("OPERATIONS", "MEMBER", "Lakshmi B"),
  m("OPERATIONS", "MEMBER", "Chandhan K"),
  m("OPERATIONS", "MEMBER", "Ankita V"),
  m("OPERATIONS", "MEMBER", "Shrinadhini A S"),
];
