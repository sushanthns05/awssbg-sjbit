import { store, type EventCreate, type EventPatch } from "@/lib/data";

export const getEventBySlug = (slug: string) => store().getEventBySlug(slug);
export const getEventById = (id: string) => store().getEventById(id);
/** All events, newest first (admin list). */
export const listAllEvents = async () => (await store().listEvents()).reverse();
export const listEventsWithRegistration = async () => (await store().listEvents()).filter((e) => e.hasRegistration);
export const createEvent = (data: EventCreate) => store().createEvent(data);
export const updateEvent = (id: string, data: EventPatch) => store().updateEvent(id, data);
export const deleteEvent = (id: string) => store().deleteEvent(id);
