import { randomUUID } from "node:crypto";
import { z } from "zod";
import { store } from "@/lib/data";
import { AppError } from "@/lib/errors";
import { audit } from "@/lib/repo/audit";
import { PLANNED_FORMATS, PLANNED_TYPES, plannedEventDefaults, type PlannedEvent } from "@/content/planned-events";

/** Stored as one JSON site setting, so no new table or collection is needed. */
const KEY = "plannedEvents";
const MAX = 30;

const text = (max: number) => z.string().trim().max(max);

export const plannedEventSchema = z.object({
  title: text(120).min(2, "Add a title"),
  type: z.enum(PLANNED_TYPES),
  format: z.enum(PLANNED_FORMATS),
  when: text(80),
  description: text(400),
  link: text(300).refine((v) => v === "" || v.startsWith("/") || /^https:\/\//.test(v), "Use a site path like /events/... or an https:// link"),
  confirmed: z.boolean(),
});
export type PlannedEventData = z.infer<typeof plannedEventSchema>;

const storedSchema = z.array(plannedEventSchema.extend({ id: z.string().min(1).max(64) })).max(MAX);

/** The roadmap, in display order. Falls back to the starting list until it's first edited. */
export async function listPlannedEvents(): Promise<PlannedEvent[]> {
  const raw = await store().getSetting(KEY);
  if (raw === null) return plannedEventDefaults;
  try {
    return storedSchema.parse(JSON.parse(raw));
  } catch (e) {
    console.error("[planned-events] stored list is invalid; showing the defaults", e);
    return plannedEventDefaults;
  }
}

async function save(list: PlannedEvent[]) {
  await store().setSetting(KEY, JSON.stringify(storedSchema.parse(list)));
}

/** Adds (id null, at the end) or updates one planned event. */
export async function savePlannedEvent(id: string | null, data: PlannedEventData, actor: string) {
  const list = [...(await listPlannedEvents())];
  if (id === null) {
    if (list.length >= MAX) throw new AppError("VALIDATION", `At most ${MAX} planned events.`);
    const created = { ...data, id: randomUUID().slice(0, 8) };
    await save([...list, created]);
    await audit(actor, "planned_event.create", "PlannedEvent", created.id, { title: data.title });
    return created;
  }
  const i = list.findIndex((p) => p.id === id);
  if (i < 0) throw new AppError("NOT_FOUND", "Planned event not found");
  list[i] = { ...data, id };
  await save(list);
  await audit(actor, "planned_event.update", "PlannedEvent", id, { title: data.title });
  return list[i]!;
}

export async function deletePlannedEvent(id: string, actor: string) {
  const list = await listPlannedEvents();
  const item = list.find((p) => p.id === id);
  if (!item) throw new AppError("NOT_FOUND", "Planned event not found");
  await save(list.filter((p) => p.id !== id));
  await audit(actor, "planned_event.delete", "PlannedEvent", id, { title: item.title });
}

export async function movePlannedEvent(id: string, direction: "up" | "down", actor: string) {
  const list = [...(await listPlannedEvents())];
  const i = list.findIndex((p) => p.id === id);
  if (i < 0) throw new AppError("NOT_FOUND", "Planned event not found");
  const j = direction === "up" ? i - 1 : i + 1;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j]!, list[i]!];
  await save(list);
  await audit(actor, "planned_event.move", "PlannedEvent", id, { direction });
}
