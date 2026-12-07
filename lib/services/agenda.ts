import type { AgendaItem } from "@prisma/client";
import { store } from "@/lib/data";
import { AppError } from "@/lib/errors";
import { assertAgendaSlot, sortAgenda, swapSlots, timeOnEventDay } from "@/lib/domain/agenda";
import { audit } from "@/lib/repo/audit";
import { getEventById } from "@/lib/repo/events";
import type { AgendaItemData } from "@/lib/validation";

/** An event's agenda in timeline order (drafts included). */
export async function listAgenda(eventId: string): Promise<AgendaItem[]> {
  return sortAgenda((await store().listRecords("agenda")).filter((a) => a.eventId === eventId));
}

/** Keeps `order` in step with the timeline so ties and exports stay stable. */
async function renumber(eventId: string) {
  const items = await listAgenda(eventId);
  await Promise.all(items.map((a, i) => (a.order === i ? null : store().updateRecord("agenda", a.id, { order: i }))));
}

export async function saveAgendaItem(id: string | null, d: AgendaItemData, actor: string) {
  const event = await getEventById(d.eventId);
  if (!event) throw new AppError("NOT_FOUND", "Event not found");
  const startTime = timeOnEventDay(event, d.start);
  const endTime = timeOnEventDay(event, d.end);
  if (!startTime || !endTime) throw new AppError("VALIDATION", "Enter the start and end as HH:MM (IST).");
  if (d.speakerId && !(await store().findRecord("speakers", d.speakerId))) throw new AppError("VALIDATION", "That speaker no longer exists.");

  const others = await listAgenda(event.id);
  assertAgendaSlot({ id: id ?? "", startTime, endTime, title: d.title }, event, others);

  const data = {
    eventId: event.id,
    startTime,
    endTime,
    title: d.title,
    description: d.description ?? null,
    type: d.type,
    speakerId: d.speakerId,
    location: d.location ?? null,
    published: d.published,
  };
  const saved = id ? await store().updateRecord("agenda", id, data) : await store().createRecord("agenda", { ...data, order: others.length });
  await renumber(event.id);
  await audit(actor, id ? "agenda.update" : "agenda.create", "AgendaItem", saved.id, { title: saved.title, published: saved.published });
  return saved;
}

export async function deleteAgendaItem(id: string, actor: string) {
  const item = await store().findRecord("agenda", id);
  if (!item) throw new AppError("NOT_FOUND", "Agenda item not found");
  await store().deleteRecord("agenda", id);
  await renumber(item.eventId);
  await audit(actor, "agenda.delete", "AgendaItem", id, { title: item.title });
}

export async function setAgendaPublished(id: string, published: boolean, actor: string) {
  const item = await store().updateRecord("agenda", id, { published });
  await audit(actor, published ? "agenda.publish" : "agenda.unpublish", "AgendaItem", id, { title: item.title });
}

/** Moves an item one slot earlier/later by swapping it with its neighbour (each keeps its duration). */
export async function moveAgendaItem(id: string, direction: "up" | "down", actor: string) {
  const item = await store().findRecord("agenda", id);
  if (!item) throw new AppError("NOT_FOUND", "Agenda item not found");
  const list = await listAgenda(item.eventId);
  const i = list.findIndex((a) => a.id === id);
  const neighbour = list[direction === "up" ? i - 1 : i + 1];
  if (!neighbour) return;
  const times = swapSlots(item, neighbour);
  await Promise.all(Object.entries(times).map(([key, t]) => store().updateRecord("agenda", key, t)));
  await renumber(item.eventId);
  await audit(actor, "agenda.move", "AgendaItem", id, { title: item.title, direction });
}

/** Creates the unpublished draft skeleton for an event if it has no agenda yet. */
/** Set once an event has had its draft skeleton (or already had an agenda), so emptying it later doesn't bring the drafts back. */
export const agendaSkeletonKey = (eventId: string) => `agendaSkeleton.${eventId}`;

export async function seedAgendaSkeleton(eventId: string, seeds: { start: string; end: string; type: string; title: string; description?: string }[]) {
  const event = await getEventById(eventId);
  if (!event || (await store().getSetting(agendaSkeletonKey(eventId)))) return 0;
  await store().setSetting(agendaSkeletonKey(eventId), new Date().toISOString());
  if ((await listAgenda(eventId)).length > 0) return 0;
  let n = 0;
  for (const [i, s] of seeds.entries()) {
    const startTime = timeOnEventDay(event, s.start);
    const endTime = timeOnEventDay(event, s.end);
    if (!startTime || !endTime) continue;
    await store().createRecord("agenda", {
      eventId,
      startTime,
      endTime,
      title: s.title,
      description: s.description ?? null,
      type: s.type,
      speakerId: null,
      location: null,
      order: i,
      published: false,
    });
    n++;
  }
  return n;
}
