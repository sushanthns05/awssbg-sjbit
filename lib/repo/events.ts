import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export function getEventBySlug(slug: string) {
  return prisma.event.findUnique({ where: { slug } });
}

export function getEventById(id: string) {
  return prisma.event.findUnique({ where: { id } });
}

export function listAllEvents() {
  return prisma.event.findMany({ orderBy: { startsAt: "desc" } });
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
