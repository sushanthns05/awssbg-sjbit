/**
 * Seeds the Launch Event, team roster and sample projects from /content, plus an optional first admin.
 * Safe to re-run: existing rows are kept (events/projects matched by slug; team only seeded when empty).
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { launchEvent } from "../content/launch-event";
import { otherEvents } from "../content/events";
import { members } from "../content/team";
import { projects } from "../content/projects";

const prisma = new PrismaClient();

async function main() {
  await prisma.event.upsert({
    where: { slug: launchEvent.slug },
    update: {},
    create: {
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
    },
  });

  for (const e of otherEvents) {
    await prisma.event.upsert({
      where: { slug: e.slug },
      update: {},
      create: { ...e, startsAt: new Date(e.startsAt), endsAt: new Date(e.endsAt), tags: JSON.stringify(e.tags), published: true },
    });
  }

  if ((await prisma.teamMember.count()) === 0) {
    const counters = new Map<string, number>();
    for (const m of members) {
      const order = counters.get(m.team) ?? 0;
      counters.set(m.team, order + 1);
      await prisma.teamMember.create({ data: { ...m, vacant: m.vacant ?? false, order } });
    }
  }

  for (const [i, p] of projects.entries()) {
    await prisma.project.upsert({
      where: { slug: p.slug },
      update: {},
      create: {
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
      },
    });
  }

  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (email && password) {
    await prisma.adminUser.upsert({
      where: { email },
      update: {},
      create: { email, name: "Admin", passwordHash: await bcrypt.hash(password, 12) },
    });
    console.log(`Admin account ready: ${email}${process.env.ADMIN_EMAILS?.toLowerCase().includes(email) ? " (SUPERADMIN)" : " (add it to ADMIN_EMAILS for superadmin)"}`);
  }
  console.log("Seed complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
