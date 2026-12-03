import { prisma } from "@/lib/db";

/** The event an admin page works on: ?event=<id>, else the next event with registration, else the latest one. */
export async function resolveAdminEvent(eventId?: string) {
  const all = await prisma.event.findMany({ where: { hasRegistration: true }, orderBy: { startsAt: "desc" } });
  const chosen =
    (eventId && all.find((e) => e.id === eventId)) ||
    [...all].reverse().find((e) => e.endsAt > new Date()) ||
    all[0] ||
    null;
  return { event: chosen, events: all.map((e) => ({ id: e.id, title: e.title })) };
}
