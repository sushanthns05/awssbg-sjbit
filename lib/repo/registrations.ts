import { Prisma, type Event, type Registration } from "@prisma/client";
import { insensitive, prisma } from "@/lib/db";
import { canTransition, isStatus, seatDelta, STATUSES, type Status } from "@/lib/domain/status";
import { newToken } from "@/lib/domain/ids";
import { AppError } from "@/lib/errors";

export type RegistrationWithEvent = Registration & { event: Event };

const TX_OPTS = { maxWait: 15_000, timeout: 20_000 } as const;

/** Lock/serialization errors that are safe to retry (SQLite busy, Postgres serialization, tx timeouts). */
const TRANSIENT = new Set(["P1008", "P2028", "P2034"]);

/**
 * Runs an interactive transaction, retrying transient lock errors with jittered backoff.
 * Correctness never depends on the retry: the conditional updates inside are what prevent overselling.
 */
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

type CategoryFields = { taken: "sjbitSeatsTaken" | "externalSeatsTaken"; quota: "sjbitQuota" | "externalQuota" };
const categoryFields = (category: string): CategoryFields =>
  category === "SJBIT" ? { taken: "sjbitSeatsTaken", quota: "sjbitQuota" } : { taken: "externalSeatsTaken", quota: "externalQuota" };

/**
 * Atomically takes one seat. The conditional UPDATE (`seatsTaken < capacity`, plus the category quota
 * when one is set) is evaluated by the database, so two concurrent approvals can never both take
 * the last seat — the loser's update matches zero rows.
 */
async function takeSeat(tx: Prisma.TransactionClient, event: Event, category: string) {
  const f = categoryFields(category);
  const where: Prisma.EventWhereInput = { id: event.id, seatsTaken: { lt: prisma.event.fields.capacity } };
  if (event[f.quota] != null) where[f.taken] = { lt: prisma.event.fields[f.quota] };
  const res = await tx.event.updateMany({ where, data: { seatsTaken: { increment: 1 }, [f.taken]: { increment: 1 } } });
  if (res.count !== 1) {
    throw new AppError("FULL", event[f.quota] != null ? `No seats left in the ${category} quota` : "No seats left for this event");
  }
}

async function releaseSeat(tx: Prisma.TransactionClient, eventId: string, category: string) {
  const f = categoryFields(category);
  await tx.event.updateMany({ where: { id: eventId, seatsTaken: { gt: 0 } }, data: { seatsTaken: { decrement: 1 } } });
  await tx.event.updateMany({ where: { id: eventId, [f.taken]: { gt: 0 } }, data: { [f.taken]: { decrement: 1 } } });
}

/**
 * The single place a registration's status changes. Validates the transition, keeps seat counters in
 * sync and guards against concurrent edits (the status UPDATE only matches if the status is unchanged).
 */
export async function applyTransition(
  id: string,
  to: Status,
  actor: string,
  opts: { reason?: string | null } = {},
): Promise<{ before: Status; reg: RegistrationWithEvent }> {
  return tx(async (tx) => {
    const reg = await tx.registration.findUnique({ where: { id }, include: { event: true } });
    if (!reg) throw new AppError("NOT_FOUND", "Registration not found");
    const from = reg.status as Status;
    if (!isStatus(from) || !canTransition(from, to)) {
      throw new AppError("INVALID_TRANSITION", `Cannot move from ${from} to ${to}`);
    }

    const delta = seatDelta(from, to);
    if (delta === 1) await takeSeat(tx, reg.event, reg.seatCategory);
    if (delta === -1) await releaseSeat(tx, reg.eventId, reg.seatCategory);

    const now = new Date();
    const data: Prisma.RegistrationUpdateManyMutationInput = { status: to, statusReason: opts.reason ?? null };
    if (to === "APPROVED") {
      if (from === "CONFIRMED") {
        // Undo a Meetup verification: the seat stays held, the ticket is revoked.
        Object.assign(data, { confirmedAt: null, meetupVerifiedAt: null, meetupVerifiedBy: null, ticketToken: null });
      } else {
        Object.assign(data, { approvedAt: now, reminderSentAt: null });
      }
    }
    if (to === "CONFIRMED") {
      Object.assign(data, {
        confirmedAt: now,
        ticketToken: reg.ticketToken ?? newToken(),
        meetupVerifiedAt: reg.meetupVerifiedAt ?? now,
        meetupVerifiedBy: reg.meetupVerifiedBy ?? actor,
      });
    }
    if (to === "CHECKED_IN") Object.assign(data, { checkedInAt: now, checkedInBy: actor });

    const res = await tx.registration.updateMany({ where: { id, status: from }, data });
    if (res.count !== 1) throw new AppError("CONFLICT", "This registration was changed by someone else. Refresh and try again.");

    const updated = await tx.registration.findUniqueOrThrow({ where: { id }, include: { event: true } });
    return { before: from, reg: updated };
  });
}

/** Hard-deletes a person's registration (privacy request), releasing their seat if they held one. */
export async function deleteRegistration(id: string) {
  return tx(async (tx) => {
    const reg = await tx.registration.findUnique({ where: { id } });
    if (!reg) throw new AppError("NOT_FOUND", "Registration not found");
    if (seatDelta(reg.status as Status, "CANCELLED") === -1) await releaseSeat(tx, reg.eventId, reg.seatCategory);
    await tx.registration.delete({ where: { id } });
    return reg;
  });
}

/** Recomputes seat counters from registrations (repair tool; counters are normally kept in sync). */
export async function reconcileSeatCounters(eventId: string) {
  return tx(async (tx) => {
    const groups = await tx.registration.groupBy({
      by: ["seatCategory"],
      where: { eventId, status: { in: ["APPROVED", "CONFIRMED", "CHECKED_IN"] } },
      _count: { _all: true },
    });
    const sjbit = groups.find((g) => g.seatCategory === "SJBIT")?._count._all ?? 0;
    const external = groups.find((g) => g.seatCategory !== "SJBIT")?._count._all ?? 0;
    return tx.event.update({
      where: { id: eventId },
      data: { seatsTaken: sjbit + external, sjbitSeatsTaken: sjbit, externalSeatsTaken: external },
    });
  });
}

export function createRegistration(data: Prisma.RegistrationUncheckedCreateInput) {
  return prisma.registration.create({ data, include: { event: true } });
}

export function findRegistration(id: string) {
  return prisma.registration.findUnique({ where: { id }, include: { event: true } });
}

export function findByStatusToken(token: string) {
  return prisma.registration.findUnique({ where: { statusToken: token }, include: { event: true } });
}

export function findByTicketToken(token: string) {
  return prisma.registration.findUnique({ where: { ticketToken: token }, include: { event: true } });
}

export function findByEmailAndCode(email: string, code: string) {
  return prisma.registration.findFirst({ where: { email, applicationCode: code }, include: { event: true } });
}

export function findDuplicate(eventId: string, email: string, usn?: string) {
  return prisma.registration.findFirst({
    where: { eventId, OR: [{ email }, ...(usn ? [{ usn }] : [])] },
    select: { email: true, usn: true },
  });
}

export function updateRegistrationFields(id: string, data: Prisma.RegistrationUpdateInput) {
  return prisma.registration.update({ where: { id }, data, include: { event: true } });
}

export function listByStatus(eventId: string, statuses: Status[], orderBy: Prisma.RegistrationOrderByWithRelationInput = { createdAt: "asc" }) {
  return prisma.registration.findMany({ where: { eventId, status: { in: statuses } }, orderBy, include: { event: true } });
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
  const page = Math.max(params.page ?? 1, 1);
  const where: Prisma.RegistrationWhereInput = { eventId: params.eventId };
  if (params.status && (STATUSES as readonly string[]).includes(params.status)) where.status = params.status;
  if (params.college) where.collegeName = params.college;
  if (params.year) where.yearOfStudy = params.year;
  if (params.q) {
    const q = params.q.trim();
    where.OR = [
      { fullName: { contains: q, ...insensitive } },
      { email: { contains: q.toLowerCase() } },
      { applicationCode: { contains: q.toUpperCase() } },
      { usn: { contains: q.toUpperCase() } },
      { meetupIdentifier: { contains: q, ...insensitive } },
      { phone: { contains: q } },
    ];
  }
  const orderBy: Prisma.RegistrationOrderByWithRelationInput =
    params.sort === "name" ? { fullName: "asc" } : params.sort === "oldest" ? { createdAt: "asc" } : { createdAt: "desc" };
  const [total, rows] = await Promise.all([
    prisma.registration.count({ where }),
    prisma.registration.findMany({ where, orderBy, skip: (page - 1) * pageSize, take: pageSize }),
  ]);
  return { total, rows, page, pageSize, pages: Math.max(1, Math.ceil(total / pageSize)) };
}

export function listAllForEvent(eventId: string, statuses?: Status[]) {
  return prisma.registration.findMany({
    where: { eventId, ...(statuses ? { status: { in: statuses } } : {}) },
    orderBy: { createdAt: "asc" },
  });
}

export async function registrationStats(eventId: string) {
  const [byStatus, byCollege, byYear, byDept, created] = await Promise.all([
    prisma.registration.groupBy({ by: ["status"], where: { eventId }, _count: { _all: true } }),
    prisma.registration.groupBy({ by: ["collegeName"], where: { eventId }, _count: { _all: true } }),
    prisma.registration.groupBy({ by: ["yearOfStudy"], where: { eventId }, _count: { _all: true } }),
    prisma.registration.groupBy({ by: ["department"], where: { eventId }, _count: { _all: true } }),
    prisma.registration.findMany({ where: { eventId }, select: { createdAt: true } }),
  ]);
  const toPairs = <K extends string>(rows: ({ _count: { _all: number } } & Record<K, string>)[], key: K) =>
    rows.map((r) => ({ label: r[key], value: r._count._all })).sort((a, b) => b.value - a.value);
  return {
    byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r._count._all])) as Partial<Record<Status, number>>,
    byCollege: toPairs(byCollege, "collegeName"),
    byYear: toPairs(byYear, "yearOfStudy"),
    byDept: toPairs(byDept, "department"),
    createdAt: created.map((c) => c.createdAt),
  };
}

export async function distinctFilters(eventId: string) {
  const [colleges, years] = await Promise.all([
    prisma.registration.findMany({ where: { eventId }, distinct: ["collegeName"], select: { collegeName: true }, orderBy: { collegeName: "asc" } }),
    prisma.registration.findMany({ where: { eventId }, distinct: ["yearOfStudy"], select: { yearOfStudy: true }, orderBy: { yearOfStudy: "asc" } }),
  ]);
  return { colleges: colleges.map((c) => c.collegeName), years: years.map((y) => y.yearOfStudy) };
}
