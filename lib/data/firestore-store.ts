import { cert, getApps, initializeApp } from "firebase-admin/app";
import {
  FieldValue,
  getFirestore,
  Timestamp,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
  type Transaction,
} from "firebase-admin/firestore";
import { AppError } from "@/lib/errors";
import { canTakeSeat, categoryKeys, planTransition, seatFullMessage } from "@/lib/domain/transition";
import { SEAT_HOLDING, seatDelta, type Status } from "@/lib/domain/status";
import { emailIsDue, normalizeEmail } from "@/lib/domain/outbox";
import { EVENT_DEFAULTS } from "./defaults";
import type { AdminUser, AuditLog, ContactMessage, DataStore, EmailOutbox, EmailSuppression, Event, Project, RecordKind, Registration, RegistrationWithEvent, TeamMember, VolunteerApplication } from "./types";

/* ------------------------------------------------------------------ */
/* Connection                                                          */
/* ------------------------------------------------------------------ */

/**
 * Service account from FIREBASE_SERVICE_ACCOUNT: the JSON key file's contents, either raw or base64.
 * Not needed when FIRESTORE_EMULATOR_HOST is set (local emulator / tests).
 */
function serviceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT is not set (paste the Firebase service-account JSON key).");
  const json = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
  const sa = JSON.parse(json) as { project_id: string; client_email: string; private_key: string };
  return { projectId: sa.project_id, clientEmail: sa.client_email, privateKey: sa.private_key.replace(/\\n/g, "\n") };
}

let firestore: Firestore | undefined;
function db(): Firestore {
  if (firestore) return firestore;
  const emulator = !!process.env.FIRESTORE_EMULATOR_HOST;
  const app =
    getApps()[0] ??
    (emulator
      ? initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID ?? "demo-awssbg" })
      : (() => {
          const sa = serviceAccount();
          return initializeApp({ credential: cert(sa), projectId: sa.projectId });
        })());
  firestore = getFirestore(app);
  firestore.settings({ ignoreUndefinedProperties: true });
  return firestore;
}

/**
 * All collections are prefixed (default "sbg_") so this site's data never mixes with other apps in
 * the same Firebase project. The server uses the Admin SDK; client SDK access is not used at all.
 */
const PREFIX = () => process.env.FIRESTORE_PREFIX ?? "sbg_";
const col = (name: string) => db().collection(`${PREFIX()}${name}`);
const events = () => col("events");
const regs = () => col("registrations");
const keys = () => col("keys");

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/**
 * Fields added after documents were first written. Firestore has no schema migrations, so older
 * documents get these values when read (the same defaults the SQLite migration applies).
 */
const ADDED_FIELDS: Record<string, Record<string, unknown>> = {
  events: { autoPromote: false, claimWindowMinutes: 120, selfRelease: false, noShowRelease: false, noShowReleaseAt: null, noShowReleasedAt: null },
  registrations: { offeredAt: null, offerExpiresAt: null, offerNonce: null, offerReminderSentAt: null, releasedAt: null, customAnswers: "[]" },
  volunteers: { customAnswers: "[]" },
};

/** Snapshot → plain record with Firestore Timestamps turned back into Dates. */
function fromDoc<T>(snap: DocumentSnapshot): T {
  const out: Record<string, unknown> = { ...ADDED_FIELDS[snap.ref.parent.id.slice(PREFIX().length)], id: snap.id };
  for (const [k, v] of Object.entries(snap.data() ?? {})) out[k] = v instanceof Timestamp ? v.toDate() : v;
  return out as T;
}

/** Drops undefined values (Firestore rejects them in updates). */
function defined<T extends Record<string, unknown>>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

/** Strips `id` (it's the document id, not a field). */
function body<T extends { id?: unknown }>(o: T): Omit<T, "id"> {
  const rest = { ...o };
  delete rest.id;
  return rest;
}

const keyId = (...parts: string[]) => parts.map((p) => encodeURIComponent(p)).join(":");

/** Firestore retries contended transactions itself; when it gives up we report a friendly "busy". */
async function runTx<T>(fn: (t: Transaction) => Promise<T>): Promise<T> {
  try {
    return await db().runTransaction(fn, { maxAttempts: 15 });
  } catch (e) {
    if (e instanceof AppError) throw e;
    const code = (e as { code?: number | string }).code;
    if (code === 10 || code === "ABORTED") throw new AppError("CONFLICT", "The system is busy right now. Please try again.");
    throw e;
  }
}

async function getOne<T>(ref: DocumentReference): Promise<T | null> {
  const s = await ref.get();
  return s.exists ? fromDoc<T>(s) : null;
}

async function withEvent(reg: Registration | null): Promise<RegistrationWithEvent | null> {
  if (!reg) return null;
  const event = await getOne<Event>(events().doc(reg.eventId));
  if (!event) return null;
  return { ...reg, event };
}

async function firstWhere<T>(name: string, field: string, value: unknown): Promise<T | null> {
  const q = await col(name).where(field, "==", value).limit(1).get();
  return q.empty ? null : fromDoc<T>(q.docs[0]!);
}

/** Claims a unique key inside a transaction (reads must come before writes). */
async function keyTaken(t: Transaction, key: string, ownerId?: string) {
  const s = await t.get(keys().doc(key));
  return s.exists && s.get("ownerId") !== ownerId;
}

function seatRelease(event: Event, category: string) {
  const k = categoryKeys(category);
  return {
    seatsTaken: event.seatsTaken > 0 ? FieldValue.increment(-1) : 0,
    [k.taken]: event[k.taken] > 0 ? FieldValue.increment(-1) : 0,
  };
}

/* ------------------------------------------------------------------ */
/* Store                                                               */
/* ------------------------------------------------------------------ */

/** Production: Cloud Firestore (works on the free Spark plan). */
export const firestoreStore: DataStore = {
  name: "firestore",

  /* ---------------- Events ---------------- */

  getEventBySlug: (slug) => firstWhere<Event>("events", "slug", slug),
  getEventById: (id) => getOne<Event>(events().doc(id)),
  async listEvents(opts) {
    const all = (await events().get()).docs.map((d) => fromDoc<Event>(d));
    return all.filter((e) => !opts?.publishedOnly || e.published).sort((a, b) => +a.startsAt - +b.startsAt);
  },
  async createEvent(data) {
    const ref = events().doc();
    const now = new Date();
    const event = { ...EVENT_DEFAULTS, ...data, seatsTaken: 0, sjbitSeatsTaken: 0, externalSeatsTaken: 0, createdAt: now, updatedAt: now };
    await runTx(async (t) => {
      if (await keyTaken(t, keyId("event-slug", data.slug))) throw new AppError("DUPLICATE", "Another event already uses this URL slug");
      t.create(keys().doc(keyId("event-slug", data.slug)), { ownerId: ref.id });
      t.create(ref, event);
    });
    return { id: ref.id, ...event } as Event;
  },
  async updateEvent(id, data) {
    const ref = events().doc(id);
    await runTx(async (t) => {
      const cur = await t.get(ref);
      if (!cur.exists) throw new AppError("NOT_FOUND", "Event not found");
      const oldSlug = cur.get("slug") as string;
      const slugChanged = data.slug !== undefined && data.slug !== oldSlug;
      if (slugChanged && (await keyTaken(t, keyId("event-slug", data.slug!), id))) throw new AppError("DUPLICATE", "Another event already uses this URL slug");
      if (slugChanged) {
        t.delete(keys().doc(keyId("event-slug", oldSlug)));
        t.set(keys().doc(keyId("event-slug", data.slug!)), { ownerId: id });
      }
      t.update(ref, { ...data, updatedAt: new Date() });
    });
    return (await getOne<Event>(ref))!;
  },
  async deleteEvent(id) {
    const e = await getOne<Event>(events().doc(id));
    if (!e) return;
    const batch = db().batch();
    batch.delete(events().doc(id));
    batch.delete(keys().doc(keyId("event-slug", e.slug)));
    await batch.commit();
  },
  saveEventSettings(id, data, guardCapacity) {
    return runTx(async (t) => {
      const s = await t.get(events().doc(id));
      if (!s.exists) throw new AppError("NOT_FOUND", "Event not found");
      if (guardCapacity && (s.get("seatsTaken") as number) > data.capacity) return false;
      t.update(s.ref, { ...data, updatedAt: new Date() });
      return true;
    });
  },

  /* ---------------- Registrations ---------------- */

  async createRegistration(data) {
    const ref = regs().doc();
    const now = new Date();
    const reg: Registration = {
      id: ref.id,
      ...data,
      ticketToken: null,
      approvedAt: null,
      meetupVerifiedAt: null,
      meetupVerifiedBy: null,
      confirmedAt: null,
      checkedInAt: null,
      checkedInBy: null,
      reminderSentAt: null,
      statusReason: null,
      notes: null,
      offeredAt: null,
      offerExpiresAt: null,
      offerNonce: null,
      offerReminderSentAt: null,
      releasedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    const emailKey = keyId("reg-email", data.eventId, data.email);
    const usnKey = data.usn ? keyId("reg-usn", data.eventId, data.usn) : null;
    await runTx(async (t) => {
      // Reading the key documents makes concurrent duplicate submissions conflict and retry.
      if (await keyTaken(t, emailKey)) throw new AppError("DUPLICATE", "An application with this email already exists for this event. Use 'Check status' to see it.");
      if (usnKey && (await keyTaken(t, usnKey))) throw new AppError("DUPLICATE", "An application with this USN already exists for this event.");
      t.create(keys().doc(emailKey), { ownerId: ref.id });
      if (usnKey) t.create(keys().doc(usnKey), { ownerId: ref.id });
      t.create(ref, body(reg));
    });
    return (await withEvent(reg))!;
  },
  findRegistration: async (id) => withEvent(await getOne<Registration>(regs().doc(id))),
  findByStatusToken: async (token) => withEvent(await firstWhere<Registration>("registrations", "statusToken", token)),
  findByTicketToken: async (token) => withEvent(await firstWhere<Registration>("registrations", "ticketToken", token)),
  async findByEmailAndCode(email, code) {
    const r = await firstWhere<Registration>("registrations", "applicationCode", code);
    return r && r.email === email ? withEvent(r) : null;
  },
  async listRegistrations(eventId) {
    const q = await regs().where("eventId", "==", eventId).get();
    return q.docs.map((d) => fromDoc<Registration>(d)).sort((a, b) => +a.createdAt - +b.createdAt);
  },
  async countRegistrations(eventId) {
    return (await regs().where("eventId", "==", eventId).count().get()).data().count;
  },
  async updateRegistration(id, data) {
    const ref = regs().doc(id);
    try {
      await ref.update({ ...data, updatedAt: new Date() });
    } catch {
      throw new AppError("NOT_FOUND", "Registration not found");
    }
    return (await withEvent(await getOne<Registration>(ref)))!;
  },

  async updateRegistrationDetails(id, data) {
    const ref = regs().doc(id);
    const patch = defined(data);
    await runTx(async (t) => {
      const s = await t.get(ref);
      if (!s.exists) throw new AppError("NOT_FOUND", "Registration not found");
      const cur = fromDoc<Registration>(s);
      const emailChanged = patch.email !== undefined && patch.email !== cur.email;
      const usnChanged = "usn" in patch && (patch.usn ?? null) !== (cur.usn ?? null);
      const emailKey = emailChanged ? keyId("reg-email", cur.eventId, patch.email!) : null;
      const usnKey = usnChanged && patch.usn ? keyId("reg-usn", cur.eventId, patch.usn) : null;
      // Reads first (Firestore transactions), then the key swaps and the update.
      if (emailKey && (await keyTaken(t, emailKey, id))) throw new AppError("DUPLICATE", "Another application for this event already uses this email.");
      if (usnKey && (await keyTaken(t, usnKey, id))) throw new AppError("DUPLICATE", "Another application for this event already uses this USN.");
      if (emailKey) {
        t.delete(keys().doc(keyId("reg-email", cur.eventId, cur.email)));
        t.set(keys().doc(emailKey), { ownerId: id });
      }
      if (usnChanged) {
        if (cur.usn) t.delete(keys().doc(keyId("reg-usn", cur.eventId, cur.usn)));
        if (usnKey) t.set(keys().doc(usnKey), { ownerId: id });
      }
      t.update(ref, { ...patch, updatedAt: new Date() });
    });
    return (await withEvent(await getOne<Registration>(ref)))!;
  },

  transition(id, to, actor, opts) {
    return runTx(async (t) => {
      // Firestore re-runs this whole function if the registration or event changed concurrently,
      // so the seat check below always sees the latest counts.
      const rs = await t.get(regs().doc(id));
      if (!rs.exists) throw new AppError("NOT_FOUND", "Registration not found");
      const reg = fromDoc<Registration>(rs);
      const es = await t.get(events().doc(reg.eventId));
      if (!es.exists) throw new AppError("NOT_FOUND", "Event not found");
      const event = fromDoc<Event>(es);
      const plan = planTransition(reg, to, actor, opts);
      const k = categoryKeys(reg.seatCategory);
      const eventAfter = { ...event };
      if (plan.delta === 1) {
        if (!canTakeSeat(event, reg.seatCategory)) throw new AppError("FULL", seatFullMessage(event, reg.seatCategory));
        t.update(es.ref, { seatsTaken: FieldValue.increment(1), [k.taken]: FieldValue.increment(1) });
        eventAfter.seatsTaken += 1;
        eventAfter[k.taken] += 1;
      }
      if (plan.delta === -1) {
        t.update(es.ref, seatRelease(event, reg.seatCategory));
        eventAfter.seatsTaken = Math.max(0, event.seatsTaken - 1);
        eventAfter[k.taken] = Math.max(0, event[k.taken] - 1);
      }
      const now = new Date();
      t.update(rs.ref, { ...plan.patch, updatedAt: now });
      return { before: plan.from, reg: { ...reg, ...plan.patch, updatedAt: now, event: eventAfter } as RegistrationWithEvent };
    });
  },

  extendOffer(id, nonce, until) {
    return runTx(async (t) => {
      const s = await t.get(regs().doc(id));
      if (!s.exists || s.get("status") !== "OFFERED" || s.get("offerNonce") !== nonce) return false;
      t.update(s.ref, { offerExpiresAt: until, offerReminderSentAt: null, updatedAt: new Date() });
      return true;
    });
  },

  markNoShowReleased(eventId, at) {
    return runTx(async (t) => {
      const s = await t.get(events().doc(eventId));
      if (!s.exists || s.get("noShowReleasedAt")) return false;
      t.update(s.ref, { noShowReleasedAt: at, updatedAt: at });
      return true;
    });
  },

  deleteRegistration(id) {
    return runTx(async (t) => {
      const rs = await t.get(regs().doc(id));
      if (!rs.exists) throw new AppError("NOT_FOUND", "Registration not found");
      const reg = fromDoc<Registration>(rs);
      const es = await t.get(events().doc(reg.eventId));
      if (es.exists && seatDelta(reg.status as Status, "CANCELLED") === -1) t.update(es.ref, seatRelease(fromDoc<Event>(es), reg.seatCategory));
      t.delete(rs.ref);
      t.delete(keys().doc(keyId("reg-email", reg.eventId, reg.email)));
      if (reg.usn) t.delete(keys().doc(keyId("reg-usn", reg.eventId, reg.usn)));
      return reg;
    });
  },

  async reconcileSeats(eventId) {
    const list = await firestoreStore.listRegistrations(eventId);
    const holding = list.filter((r) => SEAT_HOLDING.has(r.status as Status));
    const sjbit = holding.filter((r) => r.seatCategory === "SJBIT").length;
    await events().doc(eventId).update({ seatsTaken: holding.length, sjbitSeatsTaken: sjbit, externalSeatsTaken: holding.length - sjbit, updatedAt: new Date() });
  },

  /* ---------------- Team & projects ---------------- */

  async listTeam() {
    const all = (await col("team").get()).docs.map((d) => fromDoc<TeamMember>(d));
    return all.sort((a, b) => a.team.localeCompare(b.team) || a.order - b.order || a.name.localeCompare(b.name));
  },
  async createTeamMember(data) {
    const ref = col("team").doc();
    const now = new Date();
    const m = { ...data, createdAt: now, updatedAt: now };
    await ref.set(m);
    return { id: ref.id, ...m };
  },
  async updateTeamMember(id, data) {
    const ref = col("team").doc(id);
    await ref.update({ ...data, updatedAt: new Date() });
    return (await getOne<TeamMember>(ref))!;
  },
  async deleteTeamMember(id) {
    const m = await getOne<TeamMember>(col("team").doc(id));
    if (!m) throw new AppError("NOT_FOUND", "Team member not found");
    await col("team").doc(id).delete();
    return m;
  },
  async countTeam() {
    return (await col("team").count().get()).data().count;
  },

  async listProjects() {
    const all = (await col("projects").get()).docs.map((d) => fromDoc<Project>(d));
    return all.sort((a, b) => a.order - b.order || +a.createdAt - +b.createdAt);
  },
  getProjectBySlug: (slug) => firstWhere<Project>("projects", "slug", slug),
  async createProject(data) {
    const ref = col("projects").doc();
    const now = new Date();
    const p = { ...data, createdAt: now, updatedAt: now };
    await runTx(async (t) => {
      if (await keyTaken(t, keyId("project-slug", data.slug))) throw new AppError("DUPLICATE", "Another project already uses this slug");
      t.create(keys().doc(keyId("project-slug", data.slug)), { ownerId: ref.id });
      t.create(ref, p);
    });
    return { id: ref.id, ...p };
  },
  async updateProject(id, data) {
    const ref = col("projects").doc(id);
    await runTx(async (t) => {
      const cur = await t.get(ref);
      if (!cur.exists) throw new AppError("NOT_FOUND", "Project not found");
      const oldSlug = cur.get("slug") as string;
      if (data.slug !== oldSlug) {
        if (await keyTaken(t, keyId("project-slug", data.slug), id)) throw new AppError("DUPLICATE", "Another project already uses this slug");
        t.delete(keys().doc(keyId("project-slug", oldSlug)));
        t.set(keys().doc(keyId("project-slug", data.slug)), { ownerId: id });
      }
      t.update(ref, { ...data, updatedAt: new Date() });
    });
    return (await getOne<Project>(ref))!;
  },
  async deleteProject(id) {
    const p = await getOne<Project>(col("projects").doc(id));
    if (!p) throw new AppError("NOT_FOUND", "Project not found");
    const batch = db().batch();
    batch.delete(col("projects").doc(id));
    batch.delete(keys().doc(keyId("project-slug", p.slug)));
    await batch.commit();
    return p;
  },

  /* ---------------- Messages ---------------- */

  async createMessage(data) {
    return (await col("messages").add({ ...data, read: false, createdAt: new Date() })).id;
  },
  async listMessages() {
    return (await col("messages").orderBy("createdAt", "desc").limit(500).get()).docs.map((d) => fromDoc<ContactMessage>(d));
  },
  async countUnreadMessages() {
    return (await col("messages").where("read", "==", false).count().get()).data().count;
  },
  async setMessageRead(id, read) {
    await col("messages").doc(id).update({ read });
  },
  async deleteMessage(id) {
    await col("messages").doc(id).delete();
  },

  /* ---------------- Audit ---------------- */

  async addAudit(entry) {
    await col("audit").add({ ...entry, createdAt: new Date() });
  },
  async listAudit(take) {
    return (await col("audit").orderBy("createdAt", "desc").limit(take).get()).docs.map((d) => fromDoc<AuditLog>(d));
  },
  async listAuditFor(entity, entityId, take) {
    const q = await col("audit").where("entityId", "==", entityId).get();
    return q.docs
      .map((d) => fromDoc<AuditLog>(d))
      .filter((a) => a.entity === entity)
      .sort((a, b) => +b.createdAt - +a.createdAt)
      .slice(0, take);
  },

  /* ---------------- Admin accounts (document id = email) ---------------- */

  findAdmin: (email) => getOne<AdminUser>(col("admins").doc(email)),
  async listAdmins() {
    return (await col("admins").get()).docs.map((d) => fromDoc<AdminUser>(d)).sort((a, b) => +a.createdAt - +b.createdAt);
  },
  async upsertAdmin(data, opts) {
    const ref = col("admins").doc(data.email);
    await runTx(async (t) => {
      const cur = await t.get(ref);
      if (cur.exists) {
        if (!opts?.createOnly) t.update(ref, { name: data.name, passwordHash: data.passwordHash, active: true });
        return;
      }
      t.create(ref, { ...data, active: true, lastLoginAt: null, createdAt: new Date() });
    });
  },
  async setAdminActive(email, active) {
    await col("admins").doc(email).update({ active });
  },
  async touchAdminLogin(email) {
    await col("admins").doc(email).update({ lastLoginAt: new Date() });
  },

  /* ---------------- Simple records ---------------- */

  async listRecords(kind) {
    return (await col(kind).get()).docs.map((d) => fromDoc(d)) as never;
  },
  findRecord: (kind, id) => getOne(col(kind).doc(id)) as never,
  async createRecord(kind, data) {
    const ref = col(kind).doc();
    const now = new Date();
    const rec = { ...data, createdAt: now, updatedAt: now };
    await ref.set(rec);
    return { id: ref.id, ...rec } as never;
  },
  async updateRecord(kind, id, data) {
    const ref = col(kind).doc(id);
    if (!(await ref.get()).exists) throw new AppError("NOT_FOUND", "Not found");
    await ref.update({ ...data, updatedAt: new Date() });
    return (await getOne(ref)) as never;
  },
  async deleteRecord(kind: RecordKind, id) {
    const ref = col(kind).doc(id);
    if (kind === "volunteers") {
      // Also free the email so the person can apply again.
      await runTx(async (t) => {
        const s = await t.get(ref);
        if (!s.exists) throw new AppError("NOT_FOUND", "Not found");
        t.delete(keys().doc(keyId("volunteer-email", String(s.get("email")))));
        t.delete(ref);
      });
      return;
    }
    if (!(await ref.get()).exists) throw new AppError("NOT_FOUND", "Not found");
    await ref.delete();
  },
  async countRecords(kind) {
    return (await col(kind).count().get()).data().count;
  },
  async createVolunteer(data) {
    const ref = col("volunteers").doc();
    const key = keys().doc(keyId("volunteer-email", data.email));
    const now = new Date();
    const rec = { ...data, createdAt: now, updatedAt: now };
    await runTx(async (t) => {
      if ((await t.get(key)).exists) throw new AppError("DUPLICATE", "You've already applied with this email. We'll be in touch.");
      t.create(key, { kind: "volunteer-email", ref: ref.id });
      t.create(ref, rec);
    });
    return { id: ref.id, ...rec } as VolunteerApplication;
  },
  async updateVolunteerDetails(id, data) {
    const ref = col("volunteers").doc(id);
    const patch = defined(data);
    await runTx(async (t) => {
      const s = await t.get(ref);
      if (!s.exists) throw new AppError("NOT_FOUND", "Application not found");
      const oldEmail = String(s.get("email"));
      const newKey = patch.email !== undefined && patch.email !== oldEmail ? keys().doc(keyId("volunteer-email", patch.email)) : null;
      if (newKey) {
        const taken = await t.get(newKey);
        if (taken.exists && taken.get("ref") !== id) throw new AppError("DUPLICATE", "Another volunteer application already uses this email.");
        t.delete(keys().doc(keyId("volunteer-email", oldEmail)));
        t.set(newKey, { kind: "volunteer-email", ref: id });
      }
      t.update(ref, { ...patch, updatedAt: new Date() });
    });
    return (await getOne<VolunteerApplication>(ref))!;
  },

  /* ---------------- Counters & settings ---------------- */

  async incrementCounter(key) {
    await col("counters").doc(keyId(key)).set({ key, count: FieldValue.increment(1), updatedAt: new Date() }, { merge: true });
  },
  async listCounters() {
    return (await col("counters").get()).docs
      .map((d) => ({ key: String(d.get("key")), count: Number(d.get("count") ?? 0) }))
      .sort((a, b) => a.key.localeCompare(b.key));
  },
  async getSetting(key) {
    const s = await col("settings").doc(keyId(key)).get();
    return s.exists ? String(s.get("value")) : null;
  },
  async setSetting(key, value) {
    await col("settings").doc(keyId(key)).set({ key, value, updatedAt: new Date() });
  },

  /* ---------------- Email outbox ---------------- */
  // The document id is the dedupeKey, so creating the same email twice fails instead of duplicating it.

  async enqueueEmail(data) {
    const ref = col("emails").doc(encodeURIComponent(data.dedupeKey));
    const now = new Date();
    try {
      await ref.create({ ...data, status: "QUEUED", attempts: 0, lastError: null, messageId: null, sentAt: null, createdAt: now, updatedAt: now });
      return { email: (await getOne<EmailOutbox>(ref))!, created: true };
    } catch (e) {
      const code = (e as { code?: number | string }).code;
      if (code !== 6 && code !== "ALREADY_EXISTS") throw e;
      return { email: (await getOne<EmailOutbox>(ref))!, created: false };
    }
  },
  findEmail: (id) => getOne<EmailOutbox>(col("emails").doc(id)),
  async listEmails(take) {
    return (await col("emails").orderBy("createdAt", "desc").limit(take).get()).docs.map((d) => fromDoc<EmailOutbox>(d));
  },
  async listDueEmails(now, take) {
    // Single-field filter only, so no composite index is needed; the queue is small.
    const q = await col("emails").where("status", "in", ["QUEUED", "SENDING"]).get();
    return q.docs
      .map((d) => fromDoc<EmailOutbox>(d))
      .filter((e) => emailIsDue(e, now))
      .sort((a, b) => +a.createdAt - +b.createdAt)
      .slice(0, take);
  },
  claimEmail(id, now, leaseUntil, day, cap) {
    const ref = col("emails").doc(id);
    const dayRef = col("emaildays").doc(day);
    return runTx(async (t) => {
      const [s, d] = await Promise.all([t.get(ref), t.get(dayRef)]);
      if (!s.exists) return { ok: false, reason: "missing" } as const;
      const email = fromDoc<EmailOutbox>(s);
      if (!emailIsDue(email, now)) return { ok: false, reason: "not_due" } as const;
      const used = (d.exists ? (d.get("count") as number) : 0) || 0;
      if (used >= cap) return { ok: false, reason: "capped" } as const;
      t.set(dayRef, { day, count: used + 1 });
      t.update(ref, { status: "SENDING", nextAttemptAt: leaseUntil, updatedAt: now });
      return { ok: true, email: { ...email, status: "SENDING", nextAttemptAt: leaseUntil } } as const;
    });
  },
  async updateEmail(id, data) {
    await col("emails").doc(id).update({ ...data, updatedAt: new Date() });
  },
  async deleteEmailsBefore(before) {
    const old = await col("emails").where("createdAt", "<", before).limit(400).get();
    if (old.empty) return 0;
    const batch = db().batch();
    old.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    return old.size;
  },
  async emailsOnDay(day) {
    const d = await col("emaildays").doc(day).get();
    return d.exists ? ((d.get("count") as number) ?? 0) : 0;
  },
  async suppressEmail(email, reason) {
    const key = normalizeEmail(email);
    await col("suppressions").doc(encodeURIComponent(key)).set({ email: key, reason, createdAt: new Date() });
  },
  async unsuppressEmail(email) {
    await col("suppressions").doc(encodeURIComponent(normalizeEmail(email))).delete();
  },
  async findSuppression(email) {
    const s = await col("suppressions").doc(encodeURIComponent(normalizeEmail(email))).get();
    return s.exists ? (fromDoc<EmailSuppression & { id: string }>(s) as EmailSuppression) : null;
  },
  async listSuppressions() {
    return (await col("suppressions").get()).docs.map((d) => fromDoc<EmailSuppression>(d)).sort((a, b) => +b.createdAt - +a.createdAt);
  },

  /* ---------------- Rate limiting ---------------- */

  async hitRateLimit(key, windowEnd) {
    const ref = col("ratelimits").doc(`${keyId(key)}@${windowEnd.getTime()}`);
    const count = await runTx(async (t) => {
      const s = await t.get(ref);
      const next = ((s.exists ? (s.get("count") as number) : 0) || 0) + 1;
      t.set(ref, { count: next, windowEnd });
      return next;
    });
    if (Math.random() < 0.02) {
      const old = await col("ratelimits").where("windowEnd", "<", new Date()).limit(200).get();
      if (!old.empty) {
        const batch = db().batch();
        old.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit().catch(() => undefined);
      }
    }
    return count;
  },
};
