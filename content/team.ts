/**
 * Team roster (source: AWS Student Builder Community roster).
 * The seed script loads this into the DB; after that, edit members from /admin/team.
 * Phone numbers from the roster are intentionally NOT stored or published.
 *
 * Photos come from the /Pictures folder via `npm run team:photos` (see lib/team-photos.ts).
 * LinkedIn links: `linkedinProfiles` below (tracking parameters removed). Add more in /admin/team.
 */
export type TeamKey = "LEADERSHIP" | "TECHNICAL" | "EVENTS_PR" | "CREATIVE" | "SOCIAL" | "OPERATIONS";
export type Tier = "LEADER" | "STUDENT_CO_LEAD" | "SECRETARY" | "LEAD" | "CO_LEAD" | "MEMBER";
/** Club-wide roles shown with the Student Leader (team "LEADERSHIP"). */
export const CLUB_ROLES: Tier[] = ["STUDENT_CO_LEAD", "SECRETARY"];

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
  STUDENT_CO_LEAD: "Student Co-Lead",
  SECRETARY: "Secretary",
  LEAD: "Lead",
  CO_LEAD: "Co-Lead",
  MEMBER: "Member",
};

/** Faculty advisors, shown first on the team page. Not part of the student roster in the DB. */
const advisor = (name: string, titleLines: string[]) => ({ name, /** Shown one per line on the team card. */ titleLines, title: titleLines.join(", ") });
export const facultyAdvisors = [
  advisor("Siddanna S R", ["Associate Professor", "Department of ISE", "SJBIT"]),
  advisor("Gayathri S", ["Assistant Professor", "Department of ISE", "SJBIT"]),
];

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
  if (team === "LEADERSHIP") return `${tierLabels[tier]}, AWS SBG SJBIT`;
  return `${tierLabels[tier]}, ${teamName}`;
}

/** LinkedIn profiles members shared (6 Dec 2026), keyed by roster name. */
export const linkedinProfiles: Record<string, string> = {
  "Sagar S": "https://www.linkedin.com/in/sagar-s-0a450433a",
  "Sushanth N S": "https://www.linkedin.com/in/sushanth-ns-7a68a9337",
  "Pavan Raj": "https://www.linkedin.com/in/pavanrajn",
  "Rohan K": "https://www.linkedin.com/in/rohan-k-4088053b8",
  "Tharun R": "https://www.linkedin.com/in/tharun-r-856999332",
  "Chinmayi L D": "https://www.linkedin.com/in/chinmayi-l-d-10303a344",
  "Ganesh J": "https://www.linkedin.com/in/ganesh-j-148a58438",
  "C K Renu Sharvari": "https://www.linkedin.com/in/c-k-renu-sharvari-30144243a",
  // Shared as a link to one of her posts; this is the profile that post belongs to.
  "Dhanyashree M": "https://www.linkedin.com/in/dhanyashree-m-10324b337",
  "Deekshitha J A": "https://www.linkedin.com/in/deekshitha-j-a-2a86673b9",
  "Siri S Mirje": "https://www.linkedin.com/in/siri-s-mirje-4177832a9",
  "Vishnu Priya": "https://www.linkedin.com/in/vishnu-priya-v-4058b7330",
  "Ashish Marpalli": "https://www.linkedin.com/in/ashish-marpalli-801ba2320",
  "Samith V": "https://www.linkedin.com/in/samith-v-966a68410",
};

const m = (team: TeamKey, tier: Tier, name: string, vacant = false): SeedMember => ({
  name,
  team,
  tier,
  title: memberTitle(team, tier),
  vacant,
  ...(linkedinProfiles[name] ? { linkedin: linkedinProfiles[name] } : {}),
});

export const members: SeedMember[] = [
  {
    ...m("LEADERSHIP", "LEADER", "Kaustubh G"),
    title: "AWS Student Builder Group Leader",
    linkedin: "https://www.linkedin.com/in/kaustubh-g-40b441330",
    email: "Kaustubh9306@gmail.com",
  },
  // Club leadership (final roster, 7 Dec 2026). Both are also in the Technical Team below.
  // Email shown on this card only, not on his Technical Team card.
  { ...m("LEADERSHIP", "STUDENT_CO_LEAD", "Sushanth N S"), email: "sushanthns05@gmail.com" },
  // Email shown on this card only, not on his Technical Team card.
  { ...m("LEADERSHIP", "SECRETARY", "Rohan K"), email: "rohansamrudha118@gmail.com" },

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

  m("CREATIVE", "LEAD", "Deekshitha J A"),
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
