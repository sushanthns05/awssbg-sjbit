import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

const isPostgres = /^postgres(ql)?:/.test(process.env.DATABASE_URL ?? "");

/**
 * Spread into a string filter for case-insensitive matching on Postgres. SQLite's LIKE is already
 * case-insensitive for ASCII and doesn't accept `mode`, so this is empty there.
 */
export const insensitive = (isPostgres ? { mode: "insensitive" } : {}) as object;
