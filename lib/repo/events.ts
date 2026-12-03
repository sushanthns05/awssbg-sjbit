import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export function getEventBySlug(slug: string) {
  return prisma.event.findUnique({ where: { slug } });
}

export function getEventById(id: string) {
  return prisma.event.findUnique({ where: { id } });
}

/** The event promoted on the home page: featured + upcoming first, otherwise the next upcoming one. */
export async function getFeaturedEvent(now = new Date()) {
  return (
    (await prisma.event.findFirst({ where: { published: true, featured: true, endsAt: { gt: now } }, orderBy: { startsAt: "asc" } })) ??
    prisma.event.findFirst({ where: { published: true, endsAt: { gt: now } }, orderBy: { startsAt: "asc" } })
  );
}

export async function listPublicEvents(now = new Date()) {
  const [upcoming, past] = await Promise.all([
    prisma.event.findMany({ where: { published: true, endsAt: { gt: now } }, orderBy: { startsAt: "asc" } }),
    prisma.event.findMany({ where: { published: true, endsAt: { lte: now } }, orderBy: { startsAt: "desc" } }),
  ]);
  return { upcoming, past };
}

export function listAllEvents() {
  return prisma.event.findMany({ orderBy: { startsAt: "desc" } });
}

export function countPublishedEvents() {
  return prisma.event.count({ where: { published: true } });
}

export function createEvent(data: Prisma.EventCreateInput) {
  return prisma.event.create({ data });
}

export function updateEvent(id: string, data: Prisma.EventUpdateInput) {
  return prisma.event.update({ where: { id }, data });
}

export function deleteEvent(id: string) {
  return prisma.event.delete({ where: { id } });
}
