import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AppError, isUniqueViolation } from "@/lib/errors";
import { categoryKeys, planTransition, seatFullMessage } from "@/lib/domain/transition";
import { SEAT_HOLDING, seatDelta, type Status } from "@/lib/domain/status";
import { emailIsDue, normalizeEmail } from "@/lib/domain/outbox";
import type { DataStore, RecordKind, RegistrationWithEvent } from "./types";

/** Minimal shape shared by the Prisma delegates used for simple records. */
type Delegate = {
  findMany(args?: object): Promise<unknown[]>;
  findUnique(args: object): Promise<unknown>;
  create(args: object): Promise<unknown>;
  update(args: object): Promise<unknown>;
  delete(args: object): Promise<unknown>;
  count(args?: object): Promise<number>;
};
const delegate = (kind: RecordKind): Delegate =>
  ({ agenda: prisma.agendaItem, speakers: prisma.speaker, faqs: prisma.faq, volunteers: prisma.volunteerApplication })[kind] as unknown as Delegate;

const TX_OPTS = { maxWait: 15_000, timeout: 20_000 } as const;
/** Lock/serialization errors that are safe to retry (SQLite busy, tx timeouts). */
const TRANSIENT = new Set(["P1008", "P2028", "P2034"]);

async function tx<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction(fn, TX_OPTS);
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (!code || !TRANSIENT.has(code)) throw e;
      if (attempt >= 4) throw new AppError("CONFLICT", "The system is busy right now. Please try again.");
      await new Promise((r) => setTimeout(r, 50 * 2 ** attempt + Math.random() * 100));
    }
  }
}

async function releaseSeat(t: Prisma.TransactionClient, eventId: string, category: string) {
  const k = categoryKeys(category);
  await t.event.updateMany({ where: { id: eventId, seatsTaken: { gt: 0 } }, data: { seatsTaken: { decrement: 1 } } });
  await t.event.updateMany({ where: { id: eventId, [k.taken]: { gt: 0 } }, data: { [k.taken]: { decrement: 1 } } });
}

const withEvent = { include: { event: true } } as const;

/** Local development and tests: Prisma + SQLite. */
export const prismaStore: DataStore = {
  name: "sqlite",

  getEventBySlug: (slug) => prisma.event.findUnique({ where: { slug } }),
  getEventById: (id) => prisma.event.findUnique({ where: { id } }),
  listEvents: (opts) => prisma.event.findMany({ where: opts?.publishedOnly ? { published: true } : {}, orderBy: { startsAt: "asc" } }),
  async createEvent(data) {
    try {
      return await prisma.event.create({ data });
    } catch (e) {
      if (isUniqueViolation(e)) throw new AppError("DUPLICATE", "Another event already uses this URL slug");
      throw e;
    }
  },
  async updateEvent(id, data) {
    try {
      return await prisma.event.update({ where: { id }, data });
    } catch (e) {
      if (isUniqueViolation(e)) throw new AppError("DUPLICATE", "Another event already uses this URL slug");
      throw e;
    }
  },
  async deleteEvent(id) {
    await prisma.event.delete({ where: { id } });
  },
  async saveEventSettings(id, data, guardCapacity) {
    // The guard is part of the UPDATE, so an approval landing in between can't slip past it.
    const res = await prisma.event.updateMany({ where: guardCapacity ? { id, seatsTaken: { lte: data.capacity } } : { id }, data });
    return res.count === 1;
  },

  async createRegistration(data) {
    try {
      return await prisma.registration.create({ data, ...withEvent });
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
      const target = String(e.meta?.target ?? "");
      if (target.includes("usn")) throw new AppError("DUPLICATE", "An application with this USN already exists for this event.");
      if (target.includes("email")) throw new AppError("DUPLICATE", "An application with this email already exists for this event. Use 'Check status' to see it.");
      throw new AppError("CONFLICT", "Could not create the application. Please try again.");
    }
  },
  findRegistration: (id) => prisma.registration.findUnique({ where: { id }, ...withEvent }),
  findByStatusToken: (token) => prisma.registration.findUnique({ where: { statusToken: token }, ...withEvent }),
  findByTicketToken: (token) => prisma.registration.findUnique({ where: { ticketToken: token }, ...withEvent }),
  findByEmailAndCode: (email, code) => prisma.registration.findFirst({ where: { email, applicationCode: code }, ...withEvent }),
  listRegistrations: (eventId) => prisma.registration.findMany({ where: { eventId }, orderBy: { createdAt: "asc" } }),
  countRegistrations: (eventId) => prisma.registration.count({ where: { eventId } }),
  updateRegistration: (id, data) => prisma.registration.update({ where: { id }, data, ...withEvent }),
  async updateRegistrationDetails(id, data) {
    try {
      return await prisma.registration.update({ where: { id }, data, ...withEvent });
    } catch (e) {
      if ((e as { code?: string }).code === "P2025") throw new AppError("NOT_FOUND", "Registration not found");
      if (!isUniqueViolation(e)) throw e;
      if (String(e.meta?.target ?? "").includes("usn")) throw new AppError("DUPLICATE", "Another application for this event already uses this USN.");
      throw new AppError("DUPLICATE", "Another application for this event already uses this email.");
    }
  },

  transition(id, to, actor, opts) {
    return tx(async (t) => {
      const reg = await t.registration.findUnique({ where: { id }, ...withEvent });
      if (!reg) throw new AppError("NOT_FOUND", "Registration not found");
      const plan = planTransition(reg, to, actor, opts);
      if (plan.delta === 1) {
        // Conditional UPDATE evaluated by the database: two concurrent approvals can never both take the last seat.
        const k = categoryKeys(reg.seatCategory);
        const where: Prisma.EventWhereInput = { id: reg.eventId, seatsTaken: { lt: prisma.event.fields.capacity } };
        if (reg.event[k.quota] != null) where[k.taken] = { lt: prisma.event.fields[k.quota] };
        const res = await t.event.updateMany({ where, data: { seatsTaken: { increment: 1 }, [k.taken]: { increment: 1 } } });
        if (res.count !== 1) throw new AppError("FULL", seatFullMessage(reg.event, reg.seatCategory));
      }
      if (plan.delta === -1) await releaseSeat(t, reg.eventId, reg.seatCategory);
      const res = await t.registration.updateMany({ where: { id, status: plan.from }, data: plan.patch });
      if (res.count !== 1) throw new AppError("CONFLICT", "This registration was changed by someone else. Refresh and try again.");
      const updated = (await t.registration.findUniqueOrThrow({ where: { id }, ...withEvent })) as RegistrationWithEvent;
      return { before: plan.from, reg: updated };
    });
  },

  async extendOffer(id, nonce, until) {
    // Conditional UPDATE: a claim or expiry landing first makes this a no-op.
    const res = await prisma.registration.updateMany({ where: { id, status: "OFFERED", offerNonce: nonce }, data: { offerExpiresAt: until, offerReminderSentAt: null } });
    return res.count === 1;
  },

  async markNoShowReleased(eventId, at) {
    const res = await prisma.event.updateMany({ where: { id: eventId, noShowReleasedAt: null }, data: { noShowReleasedAt: at } });
    return res.count === 1;
  },

  deleteRegistration(id) {
    return tx(async (t) => {
      const reg = await t.registration.findUnique({ where: { id } });
      if (!reg) throw new AppError("NOT_FOUND", "Registration not found");
      if (seatDelta(reg.status as Status, "CANCELLED") === -1) await releaseSeat(t, reg.eventId, reg.seatCategory);
      await t.registration.delete({ where: { id } });
      return reg;
    });
  },

  async reconcileSeats(eventId) {
    await tx(async (t) => {
      const groups = await t.registration.groupBy({
        by: ["seatCategory"],
        where: { eventId, status: { in: [...SEAT_HOLDING] } },
        _count: { _all: true },
      });
      const sjbit = groups.find((g) => g.seatCategory === "SJBIT")?._count._all ?? 0;
      const external = groups.filter((g) => g.seatCategory !== "SJBIT").reduce((a, g) => a + g._count._all, 0);
      await t.event.update({ where: { id: eventId }, data: { seatsTaken: sjbit + external, sjbitSeatsTaken: sjbit, externalSeatsTaken: external } });
    });
  },

  listTeam: () => prisma.teamMember.findMany({ orderBy: [{ team: "asc" }, { order: "asc" }, { name: "asc" }] }),
  createTeamMember: (data) => prisma.teamMember.create({ data }),
  updateTeamMember: (id, data) => prisma.teamMember.update({ where: { id }, data }),
  deleteTeamMember: (id) => prisma.teamMember.delete({ where: { id } }),
  countTeam: () => prisma.teamMember.count(),
  listProjects: () => prisma.project.findMany({ orderBy: [{ order: "asc" }, { createdAt: "asc" }] }),
  getProjectBySlug: (slug) => prisma.project.findUnique({ where: { slug } }),
  async createProject(data) {
    try {
      return await prisma.project.create({ data });
    } catch (e) {
      if (isUniqueViolation(e)) throw new AppError("DUPLICATE", "Another project already uses this slug");
      throw e;
    }
  },
  async updateProject(id, data) {
    try {
      return await prisma.project.update({ where: { id }, data });
    } catch (e) {
      if (isUniqueViolation(e)) throw new AppError("DUPLICATE", "Another project already uses this slug");
      throw e;
    }
  },
  deleteProject: (id) => prisma.project.delete({ where: { id } }),

  async createMessage(data) {
    return (await prisma.contactMessage.create({ data })).id;
  },
  listMessages: () => prisma.contactMessage.findMany({ orderBy: { createdAt: "desc" }, take: 500 }),
  countUnreadMessages: () => prisma.contactMessage.count({ where: { read: false } }),
  async setMessageRead(id, read) {
    await prisma.contactMessage.update({ where: { id }, data: { read } });
  },
  async deleteMessage(id) {
    await prisma.contactMessage.delete({ where: { id } });
  },

  async addAudit(entry) {
    await prisma.auditLog.create({ data: entry });
  },
  listAudit: (take) => prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take }),
  listAuditFor: (entity, entityId, take) => prisma.auditLog.findMany({ where: { entity, entityId }, orderBy: { createdAt: "desc" }, take }),

  findAdmin: (email) => prisma.adminUser.findUnique({ where: { email } }),
  listAdmins: () => prisma.adminUser.findMany({ orderBy: { createdAt: "asc" } }),
  async upsertAdmin(data, opts) {
    await prisma.adminUser.upsert({
      where: { email: data.email },
      update: opts?.createOnly ? {} : { name: data.name, passwordHash: data.passwordHash, active: true },
      create: data,
    });
  },
  async setAdminActive(email, active) {
    await prisma.adminUser.update({ where: { email }, data: { active } });
  },
  async touchAdminLogin(email) {
    await prisma.adminUser.update({ where: { email }, data: { lastLoginAt: new Date() } });
  },

  /* ---------------- Simple records ---------------- */

  listRecords: (kind) => delegate(kind).findMany({ orderBy: { createdAt: "asc" } }) as never,
  findRecord: (kind, id) => delegate(kind).findUnique({ where: { id } }) as never,
  createRecord: (kind, data) => delegate(kind).create({ data }) as never,
  async updateRecord(kind, id, data) {
    try {
      return (await delegate(kind).update({ where: { id }, data })) as never;
    } catch (e) {
      if ((e as { code?: string }).code === "P2025") throw new AppError("NOT_FOUND", "Not found");
      throw e;
    }
  },
  async deleteRecord(kind, id) {
    try {
      await delegate(kind).delete({ where: { id } });
    } catch (e) {
      if ((e as { code?: string }).code === "P2025") throw new AppError("NOT_FOUND", "Not found");
      throw e;
    }
  },
  countRecords: (kind) => delegate(kind).count(),
  async createVolunteer(data) {
    try {
      return await prisma.volunteerApplication.create({ data });
    } catch (e) {
      if (isUniqueViolation(e)) throw new AppError("DUPLICATE", "You've already applied with this email. We'll be in touch.");
      throw e;
    }
  },
  async updateVolunteerDetails(id, data) {
    try {
      return await prisma.volunteerApplication.update({ where: { id }, data });
    } catch (e) {
      if ((e as { code?: string }).code === "P2025") throw new AppError("NOT_FOUND", "Application not found");
      if (isUniqueViolation(e)) throw new AppError("DUPLICATE", "Another volunteer application already uses this email.");
      throw e;
    }
  },

  async incrementCounter(key) {
    await prisma.counter.upsert({ where: { key }, create: { key, count: 1 }, update: { count: { increment: 1 } } });
  },
  listCounters: () => prisma.counter.findMany({ select: { key: true, count: true }, orderBy: { key: "asc" } }),
  async getSetting(key) {
    return (await prisma.siteSetting.findUnique({ where: { key } }))?.value ?? null;
  },
  async setSetting(key, value) {
    await prisma.siteSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
  },

  async enqueueEmail(data) {
    try {
      return { email: await prisma.emailOutbox.create({ data }), created: true };
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
      return { email: (await prisma.emailOutbox.findUnique({ where: { dedupeKey: data.dedupeKey } }))!, created: false };
    }
  },
  findEmail: (id) => prisma.emailOutbox.findUnique({ where: { id } }),
  listEmails: (take) => prisma.emailOutbox.findMany({ orderBy: { createdAt: "desc" }, take }),
  listDueEmails: (now, take) =>
    prisma.emailOutbox.findMany({ where: { status: { in: ["QUEUED", "SENDING"] }, nextAttemptAt: { lte: now } }, orderBy: { createdAt: "asc" }, take }),
  claimEmail(id, now, leaseUntil, day, cap) {
    return tx(async (t) => {
      const email = await t.emailOutbox.findUnique({ where: { id } });
      if (!email) return { ok: false, reason: "missing" } as const;
      if (!emailIsDue(email, now)) return { ok: false, reason: "not_due" } as const;
      const used = (await t.emailDay.findUnique({ where: { day } }))?.count ?? 0;
      if (used >= cap) return { ok: false, reason: "capped" } as const;
      await t.emailDay.upsert({ where: { day }, create: { day, count: 1 }, update: { count: { increment: 1 } } });
      const claimed = await t.emailOutbox.update({ where: { id }, data: { status: "SENDING", nextAttemptAt: leaseUntil } });
      return { ok: true, email: claimed } as const;
    });
  },
  async updateEmail(id, data) {
    await prisma.emailOutbox.update({ where: { id }, data });
  },
  async deleteEmailsBefore(before) {
    return (await prisma.emailOutbox.deleteMany({ where: { createdAt: { lt: before } } })).count;
  },
  async emailsOnDay(day) {
    return (await prisma.emailDay.findUnique({ where: { day } }))?.count ?? 0;
  },
  async suppressEmail(email, reason) {
    const key = normalizeEmail(email);
    await prisma.emailSuppression.upsert({ where: { email: key }, create: { email: key, reason }, update: { reason } });
  },
  async unsuppressEmail(email) {
    await prisma.emailSuppression.deleteMany({ where: { email: normalizeEmail(email) } });
  },
  findSuppression: (email) => prisma.emailSuppression.findUnique({ where: { email: normalizeEmail(email) } }),
  listSuppressions: () => prisma.emailSuppression.findMany({ orderBy: { createdAt: "desc" } }),

  async hitRateLimit(key, windowEnd) {
    const hit = await prisma.rateLimitHit.upsert({
      where: { key_windowEnd: { key, windowEnd } },
      create: { key, windowEnd, count: 1 },
      update: { count: { increment: 1 } },
    });
    if (Math.random() < 0.02) await prisma.rateLimitHit.deleteMany({ where: { windowEnd: { lt: new Date() } } }).catch(() => undefined);
    return hit.count;
  },
};
