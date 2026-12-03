import { listEventsWithRegistration } from "@/lib/repo/events";

/** The event an admin page works on: ?event=<id>, else the next event with registration, else the latest one. */
export async function resolveAdminEvent(eventId?: string) {
  const all = await listEventsWithRegistration(); // oldest first
  const chosen = (eventId && all.find((e) => e.id === eventId)) || all.find((e) => e.endsAt > new Date()) || all[all.length - 1] || null;
  return { event: chosen, events: [...all].reverse().map((e) => ({ id: e.id, title: e.title })) };
}
