/**
 * Seeds the Launch Event (with a draft agenda), team roster and projects from /content, plus an optional first admin, into
 * the active store (SQLite locally, Firestore when DATA_BACKEND=firestore).
 * Safe to re-run: existing events/projects (matched by slug) and an existing team are left untouched, apart from the
 * one-time updates in lib/data-updates.ts, which each run once.
 */
import bcrypt from "bcryptjs";
import { launchEvent } from "../content/launch-event";
import { otherEvents } from "../content/events";
import { members } from "../content/team";
import { projects } from "../content/projects";
import { launchAgendaSkeleton } from "../content/agenda";
import { speakerSeeds } from "../content/speakers";
import { faqSeeds } from "../content/faq";

try {
  process.loadEnvFile(".env");
} catch {
  /* no .env file (e.g. on Render): use the real environment */
}

async function main() {
  const { store } = await import("../lib/data");
  const db = store();
  if (db.name === "sqlite" && !process.env.DATABASE_URL) {
    throw new Error(
      "No database configured. On Render, add FIREBASE_SERVICE_ACCOUNT (the Firebase service-account JSON) " +
        "and DATA_BACKEND=firestore under Environment. Locally, copy .env.example to .env.",
    );
  }
  console.log(`Seeding the ${db.name} store…`);

  if (!(await db.getEventBySlug(launchEvent.slug))) {
    await db.createEvent({
      slug: launchEvent.slug,
      title: launchEvent.title,
      tagline: launchEvent.tagline,
      description: launchEvent.description,
      startsAt: new Date(launchEvent.startsAt),
      endsAt: new Date(launchEvent.endsAt),
      timezone: launchEvent.timezone,
      venue: launchEvent.venue,
      venueDetail: launchEvent.venueDetail,
      meetupUrl: launchEvent.meetupUrl,
      agenda: JSON.stringify(launchEvent.agenda),
      tags: JSON.stringify(launchEvent.tags),
      featured: true,
      published: true,
      hasRegistration: true,
      registrationOpen: true,
      waitlistEnabled: true,
      capacity: launchEvent.capacity,
      meetupConfirmHours: launchEvent.meetupConfirmHours,
      reminderHours: launchEvent.reminderHours,
    });
    console.log(`  + event ${launchEvent.slug}`);
  }

  // Draft agenda skeleton (TODO titles, unpublished) for the launch event, only while it has no agenda.
  const launch = await db.getEventBySlug(launchEvent.slug);
  if (launch) {
    const { seedAgendaSkeleton } = await import("../lib/services/agenda");
    const n = await seedAgendaSkeleton(launch.id, launchAgendaSkeleton);
    if (n) console.log(`  + ${n} draft agenda items`);
  }

  // Speakers: two TODO placeholders, unpublished, so the section stays hidden until real ones are added.
  {
    const { seedSpeakers } = await import("../lib/services/speakers");
    const n = await seedSpeakers(speakerSeeds);
    if (n) console.log(`  + ${n} draft speakers`);
  }

  // FAQ: answers that still say TODO are seeded unpublished.
  {
    const { seedFaqs } = await import("../lib/services/faq");
    const n = await seedFaqs(faqSeeds);
    if (n) console.log(`  + ${n} FAQs`);
  }

  for (const e of otherEvents) {
    if (await db.getEventBySlug(e.slug)) continue;
    await db.createEvent({ ...e, startsAt: new Date(e.startsAt), endsAt: new Date(e.endsAt), tags: JSON.stringify(e.tags), published: true });
    console.log(`  + event ${e.slug}`);
  }

  if ((await db.countTeam()) === 0) {
    const order = new Map<string, number>();
    for (const m of members) {
      const n = order.get(m.team) ?? 0;
      order.set(m.team, n + 1);
      await db.createTeamMember({
        name: m.name,
        team: m.team,
        tier: m.tier,
        title: m.title,
        photo: m.photo ?? null,
        linkedin: m.linkedin ?? null,
        github: m.github ?? null,
        email: m.email ?? null,
        vacant: m.vacant ?? false,
        order: n,
      });
    }
    console.log(`  + ${members.length} team members`);
  }

  // One-time changes to live data (roster changes, switches) that each run once, on the first deploy after they're added.
  {
    const { applyDataUpdates } = await import("../lib/data-updates");
    for (const id of await applyDataUpdates()) console.log(`  ~ data update ${id}`);
  }

  for (const [i, p] of projects.entries()) {
    if (await db.getProjectBySlug(p.slug)) continue;
    await db.createProject({
      slug: p.slug,
      title: p.title,
      description: p.description,
      tags: JSON.stringify(p.tags),
      tech: JSON.stringify(p.tech),
      contributors: JSON.stringify(p.contributors),
      githubUrl: p.githubUrl ?? null,
      demoUrl: p.demoUrl ?? null,
      featured: p.featured ?? false,
      placeholder: p.placeholder ?? false,
      order: i,
    });
    console.log(`  + project ${p.slug}`);
  }

  // The first admin always matches SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD: change them on Render and
  // redeploy to reset this account's password (and re-activate it).
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD?.trim();
  if (email && password) {
    const existing = await db.findAdmin(email);
    await db.upsertAdmin({ email, name: existing?.name ?? "Admin", passwordHash: await bcrypt.hash(password, 12) });
    const isSuper = (process.env.ADMIN_EMAILS ?? "").toLowerCase().split(",").map((s) => s.trim()).includes(email);
    console.log(`  admin account ${existing ? "password synced" : "created"}: ${email}${isSuper ? " (SUPERADMIN)" : " — NOT in ADMIN_EMAILS, so it will only be a volunteer"}`);
  } else {
    console.log("  SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD not set: no admin account created");
  }
  console.log("Seed complete.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
