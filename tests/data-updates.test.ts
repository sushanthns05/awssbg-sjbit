import { beforeEach, describe, expect, it } from "vitest";
import { store } from "@/lib/data";
import { applyDataUpdates, dataUpdates } from "@/lib/data-updates";
import { isVolunteeringOpen, setVolunteeringOpen } from "@/lib/services/volunteers";
import { wipe } from "./helpers";
import { launchEvent } from "@/content/launch-event";
import { launchAgendaSkeleton } from "@/content/agenda";
import { listAgenda, seedAgendaSkeleton } from "@/lib/services/agenda";

/** The Social Media team as it was live before the update. */
async function oldSocialRoster() {
  const base = { photo: null, linkedin: null, github: null, email: null, team: "SOCIAL" };
  await store().createTeamMember({ ...base, name: "Siri Mirje", tier: "LEAD", title: "Lead, Social", vacant: false, order: 0 });
  await store().createTeamMember({ ...base, name: "Open position", tier: "CO_LEAD", title: "Co-Lead, Social", vacant: true, order: 1 });
  await store().createTeamMember({ ...base, name: "Sumedh", tier: "MEMBER", title: "Member, Social", photo: "/team/sumedh.webp", vacant: false, order: 2 });
  await store().createTeamMember({ ...base, name: "Vishnu Priya", tier: "MEMBER", title: "Member, Social", vacant: false, order: 3 });
}

const social = async () =>
  (await store().listTeam())
    .filter((m) => m.team === "SOCIAL")
    .sort((a, b) => a.order - b.order)
    .map((m) => [m.name, m.tier, m.vacant]);

describe("one-time data updates", () => {
  beforeEach(async () => {
    await wipe();
    if (store().name === "sqlite") {
      const { prisma } = await import("@/lib/db");
      await prisma.teamMember.deleteMany();
    }
  });

  it("fills the Social Media Co-Lead with Sumedh, adds Shrinadhini A S and closes volunteering", async () => {
    await oldSocialRoster();
    expect(await isVolunteeringOpen()).toBe(true);
    expect(await applyDataUpdates()).toEqual(dataUpdates.map((u) => u.id));
    expect(await social()).toEqual([
      ["Siri S Mirje", "LEAD", false],
      ["Sumedh", "CO_LEAD", false],
      ["Vishnu Priya", "MEMBER", false],
    ]);
    const sri = (await store().listTeam()).find((m) => m.name === "Shrinadhini A S");
    expect(sri).toMatchObject({ team: "OPERATIONS", tier: "MEMBER", title: "Member, Operations & Logistics Team" });
    const sumedh = (await store().listTeam()).find((m) => m.name === "Sumedh");
    expect(sumedh?.title).toBe("Co-Lead, Social Media, Marketing & Outreach");
    expect(sumedh?.photo).toBe("/team/sumedh.webp");
    expect(await isVolunteeringOpen()).toBe(false);
  });

  it("adds shared LinkedIn profiles without replacing a link set in admin", async () => {
    await oldSocialRoster();
    const vishnu = (await store().listTeam()).find((m) => m.name === "Vishnu Priya")!;
    await store().updateTeamMember(vishnu.id, { ...vishnu, linkedin: "https://www.linkedin.com/in/set-in-admin" });
    await applyDataUpdates();
    const team = await store().listTeam();
    expect(team.find((m) => m.name === "Siri S Mirje")?.linkedin).toBe("https://www.linkedin.com/in/siri-s-mirje-4177832a9");
    expect(team.find((m) => m.name === "Vishnu Priya")?.linkedin).toBe("https://www.linkedin.com/in/set-in-admin");
    expect(team.find((m) => m.name === "Sumedh")?.linkedin).toBeNull();
  });

  it("adds the Student Co-Lead and Secretary, keeping them on the Technical Team", async () => {
    const base = { photo: null, github: null, email: null, vacant: false };
    await store().createTeamMember({ ...base, name: "Kaustubh G", team: "LEADERSHIP", tier: "LEADER", title: "Leader", linkedin: null, order: 0 });
    await store().createTeamMember({ ...base, name: "Sushanth N S", team: "TECHNICAL", tier: "CO_LEAD", title: "Co-Lead", linkedin: "https://www.linkedin.com/in/from-admin", order: 1 });
    await store().createTeamMember({ ...base, name: "Rohan K", team: "TECHNICAL", tier: "MEMBER", title: "Member", linkedin: null, order: 6 });
    await applyDataUpdates();
    await applyDataUpdates(); // a second deploy changes nothing
    const team = await store().listTeam();
    const lead = team.filter((m) => m.team === "LEADERSHIP").sort((a, b) => a.order - b.order);
    expect(lead.map((m) => [m.name, m.tier, m.title])).toEqual([
      ["Kaustubh G", "LEADER", "Leader"],
      ["Sushanth N S", "STUDENT_CO_LEAD", "Student Co-Lead, AWS SBG SJBIT"],
      ["Rohan K", "SECRETARY", "Secretary, AWS SBG SJBIT"],
    ]);
    expect(lead[1]?.linkedin).toBe("https://www.linkedin.com/in/from-admin");
    expect(lead[2]?.linkedin).toBe("https://www.linkedin.com/in/rohan-k-4088053b8");
    expect(team.filter((m) => m.team === "TECHNICAL").map((m) => m.name).sort()).toEqual(["Rohan K", "Sushanth N S"]);
    // His email is on the Student Co-Lead card only.
    expect(lead[1]?.email).toBe("sushanthns05@gmail.com");
    expect(team.find((m) => m.team === "TECHNICAL" && m.name === "Sushanth N S")?.email).toBeNull();
    expect(lead[2]?.email).toBe("rohansamrudha118@gmail.com");
    expect(team.find((m) => m.team === "TECHNICAL" && m.name === "Rohan K")?.email).toBeNull();
  });

  it("removes the TODO agenda drafts but keeps edited or published slots", async () => {
    const ev = await store().createEvent({
      slug: launchEvent.slug,
      title: "Launch",
      tagline: "t",
      description: "d",
      startsAt: new Date("2026-12-14T13:30:00+05:30"),
      endsAt: new Date("2026-12-14T16:30:00+05:30"),
      venue: "SJBIT",
    });
    await seedAgendaSkeleton(ev.id, launchAgendaSkeleton);
    const items = await listAgenda(ev.id);
    const kept = items.find((a) => a.title === "Break")!;
    await store().updateRecord("agenda", kept.id, { published: true });
    const edited = items.find((a) => a.title === "Q&A")!;
    await store().updateRecord("agenda", edited.id, { title: "Q&A with the speakers" });
    await applyDataUpdates();
    expect((await listAgenda(ev.id)).map((a) => a.title).sort()).toEqual(["Break", "Q&A with the speakers"]);
    expect(await seedAgendaSkeleton(ev.id, launchAgendaSkeleton)).toBe(0);
  });

  it("explains the smart waitlist in the live FAQ without overwriting an edited answer", async () => {
    const old =
      "When the waitlist is open, you can still apply and you'll be placed on the waitlist. If a seat opens up, we'll email you. Being on the waitlist doesn't guarantee a seat, and only Confirmed attendees can enter.";
    const full = await store().createRecord("faqs", { question: "What if seats are full?", answer: old, category: "REGISTRATION", order: 3, published: true });
    await applyDataUpdates();
    const faqs = await store().listRecords("faqs");
    expect(faqs.find((f) => f.id === full.id)!.answer).toMatch(/live place in the queue/);
    expect(faqs.find((f) => f.question.startsWith("I can't make it"))).toMatchObject({ published: false, category: "REGISTRATION", order: 4 });

    await wipe();
    const edited = await store().createRecord("faqs", { question: "What if seats are full?", answer: "Our own wording.", category: "REGISTRATION", order: 0, published: true });
    await applyDataUpdates();
    expect((await store().findRecord("faqs", edited.id))!.answer).toBe("Our own wording.");
  });

  it("adds the speaker on hold unpublished, after existing speakers, and never twice", async () => {
    const base = { organization: null, photo: null, bio: null, talkTitle: null, tags: "[]", linkedin: null, github: null, featured: false, published: false };
    await store().createRecord("speakers", { ...base, name: "TODO: Speaker name", role: "TODO: role", order: 1 });
    await applyDataUpdates();
    const added = (await store().listRecords("speakers")).filter((s) => s.name === "Thejashree Chandrakumara");
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ role: "Solutions Architect", organization: "AWS", published: false, featured: false, order: 2 });

    await wipe();
    await store().createRecord("speakers", { ...base, name: "Thejashree  Chandrakumara", role: "Solutions Architect", order: 0, published: true });
    await applyDataUpdates();
    expect((await store().listRecords("speakers")).filter((s) => /thejashree/i.test(s.name))).toHaveLength(1);
  });

  it("adds Shreel Trivedi and Shubham Kumar unpublished, with their photos, and never twice", async () => {
    await applyDataUpdates();
    const byName = async () => new Map((await store().listRecords("speakers")).map((s) => [s.name, s]));
    const added = await byName();
    expect(added.get("Shreel Trivedi")).toMatchObject({ organization: "AWS", published: false, linkedin: "https://www.linkedin.com/in/shreel-trivedi" });
    expect(added.get("Shreel Trivedi")!.bio).toContain("IGDTUW");
    expect(added.get("Shubham Kumar")).toMatchObject({ published: false, bio: null });
    for (const name of ["Shreel Trivedi", "Shubham Kumar"]) expect(added.get(name)!.photo).toMatch(/^data:image\/webp;base64,/);

    const update = dataUpdates.find((u) => u.id === "2026-12-10-speakers-shreel-shubham-on-hold")!;
    await update.run();
    expect((await store().listRecords("speakers")).filter((s) => /shreel|shubham/i.test(s.name))).toHaveLength(2);
  });

  it("removes the TODO placeholder speakers but keeps real or published ones", async () => {
    const base = { organization: null, photo: null, bio: null, talkTitle: null, tags: "[]", linkedin: null, github: null, featured: false, published: false };
    await store().createRecord("speakers", { ...base, name: "TODO: Keynote speaker name", role: "TODO: role", featured: true, order: 0 });
    const linked = await store().createRecord("speakers", { ...base, name: "TODO: Speaker name", role: "TODO: role", order: 1 });
    await store().createRecord("speakers", { ...base, name: "TODO: shown on purpose", role: "Host", order: 2, published: true });
    const ev = await store().createEvent({
      slug: launchEvent.slug,
      title: "Launch",
      tagline: "t",
      description: "d",
      startsAt: new Date("2026-12-14T09:30:00+05:30"),
      endsAt: new Date("2026-12-14T16:30:00+05:30"),
      venue: "SJBIT",
    });
    await seedAgendaSkeleton(ev.id, launchAgendaSkeleton);
    const slot = (await listAgenda(ev.id))[0]!;
    await store().updateRecord("agenda", slot.id, { speakerId: linked.id, published: true });
    await applyDataUpdates();
    expect((await store().listRecords("speakers")).map((s) => s.name).sort()).toEqual(["Shreel Trivedi", "Shubham Kumar", "TODO: shown on purpose", "Thejashree Chandrakumara"]);
    expect((await store().findRecord("agenda", slot.id))!.speakerId).toBeNull();
  });

  it("points the Launch Event at its own Meetup event page", async () => {
    await store().createEvent({
      slug: launchEvent.slug,
      title: "Launch",
      tagline: "t",
      description: "d",
      startsAt: new Date("2026-12-14T13:30:00+05:30"),
      endsAt: new Date("2026-12-14T16:30:00+05:30"),
      venue: "SJBIT",
      meetupUrl: "https://www.meetup.com/aws-sbg-at-sjb-institute-of-technology/",
    });
    await applyDataUpdates();
    const url = (await store().getEventBySlug(launchEvent.slug))!.meetupUrl;
    expect(url).toBe("https://www.meetup.com/aws-sbg-at-sjb-institute-of-technology/events/317768002/");
  });

  it("runs each update only once, so later admin changes stick", async () => {
    await oldSocialRoster();
    await applyDataUpdates();
    await setVolunteeringOpen(true, "admin@test.dev");
    const sri = (await store().listTeam()).find((m) => m.name === "Shrinadhini A S")!;
    await store().deleteTeamMember(sri.id);
    expect(await applyDataUpdates()).toEqual([]);
    expect(await isVolunteeringOpen()).toBe(true);
    expect((await store().listTeam()).some((m) => m.name === "Shrinadhini A S")).toBe(false);
  });
});
