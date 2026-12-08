import { store, type NewRegistration, type Registration, type RegistrationPatch } from "@/lib/data";
import { isStatus, type Status } from "@/lib/domain/status";
import type { TransitionOpts } from "@/lib/domain/transition";

export type { RegistrationWithEvent } from "@/lib/data";

export const applyTransition = (id: string, to: Status, actor: string, opts: TransitionOpts = {}) => store().transition(id, to, actor, opts);
export const deleteRegistration = (id: string) => store().deleteRegistration(id);
export const reconcileSeatCounters = (eventId: string) => store().reconcileSeats(eventId);
export const createRegistration = (data: NewRegistration) => store().createRegistration(data);
export const findRegistration = (id: string) => store().findRegistration(id);
export const findByStatusToken = (token: string) => store().findByStatusToken(token);
export const findByTicketToken = (token: string) => store().findByTicketToken(token);
export const findByEmailAndCode = (email: string, code: string) => store().findByEmailAndCode(email, code);
export const updateRegistrationFields = (id: string, data: RegistrationPatch) => store().updateRegistration(id, data);
export const countRegistrations = (eventId: string) => store().countRegistrations(eventId);

/** Registrations for an event, oldest first, optionally limited to some statuses. */
export async function listAllForEvent(eventId: string, statuses?: Status[]) {
  const all = await store().listRegistrations(eventId);
  return statuses ? all.filter((r) => statuses.includes(r.status as Status)) : all;
}

/** Same as listAllForEvent, with each registration's event attached. */
export async function listByStatus(eventId: string, statuses: Status[]) {
  const [rows, event] = await Promise.all([listAllForEvent(eventId, statuses), store().getEventById(eventId)]);
  return event ? rows.map((r) => ({ ...r, event })) : [];
}

/* ------------------------------------------------------------------ */
/* Admin table, search and stats. Events have hundreds of applicants,  */
/* so filtering in memory keeps both stores simple and fast enough.    */
/* ------------------------------------------------------------------ */

function matches(r: Registration, q: string) {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  return [r.fullName, r.email, r.applicationCode, r.usn ?? "", r.meetupIdentifier, r.phone].some((v) => v.toLowerCase().includes(s));
}

export type RegistrationQuery = {
  eventId: string;
  q?: string;
  status?: string;
  college?: string;
  year?: string;
  sort?: "newest" | "oldest" | "name";
  page?: number;
  pageSize?: number;
};

export async function queryRegistrations(params: RegistrationQuery) {
  const pageSize = Math.min(Math.max(params.pageSize ?? 25, 5), 200);
  let rows = await store().listRegistrations(params.eventId);
  if (params.status && isStatus(params.status)) rows = rows.filter((r) => r.status === params.status);
  if (params.college) rows = rows.filter((r) => r.collegeName === params.college);
  if (params.year) rows = rows.filter((r) => r.yearOfStudy === params.year);
  if (params.q) rows = rows.filter((r) => matches(r, params.q!));
  if (params.sort === "name") rows.sort((a, b) => a.fullName.localeCompare(b.fullName));
  else if (params.sort !== "oldest") rows.reverse(); // list is oldest-first; default is newest-first
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.min(Math.max(params.page ?? 1, 1), pages);
  return { total: rows.length, rows: rows.slice((page - 1) * pageSize, page * pageSize), page, pageSize, pages };
}

/** Name/email/code/USN/phone search for the check-in screen. */
export async function searchRegistrations(eventId: string, q: string, take = 15) {
  if (q.trim().length < 2) return [];
  const rows = await store().listRegistrations(eventId);
  return rows
    .filter((r) => matches(r, q))
    .sort((a, b) => a.fullName.localeCompare(b.fullName))
    .slice(0, take);
}

const tally = (values: string[]) =>
  Object.entries(values.reduce<Record<string, number>>((acc, v) => ((acc[v] = (acc[v] ?? 0) + 1), acc), {}))
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value);

export async function registrationStats(eventId: string) {
  const rows = await store().listRegistrations(eventId);
  return {
    byStatus: Object.fromEntries(tally(rows.map((r) => r.status)).map((t) => [t.label, t.value])) as Partial<Record<Status, number>>,
    byCollege: tally(rows.map((r) => r.collegeName)),
    byYear: tally(rows.map((r) => r.yearOfStudy)),
    byDept: tally(rows.map((r) => r.department)),
    createdAt: rows.map((r) => r.createdAt),
  };
}

export async function distinctFilters(eventId: string) {
  const rows = await store().listRegistrations(eventId);
  const uniq = (v: string[]) => [...new Set(v.filter(Boolean))].sort();
  return { colleges: uniq(rows.map((r) => r.collegeName)), years: uniq(rows.map((r) => r.yearOfStudy)) };
}
