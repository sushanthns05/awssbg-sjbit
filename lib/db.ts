import { PrismaClient } from "@prisma/client";

/** Prisma client for the local SQLite store (lib/data/prisma-store.ts). Production uses Firestore. */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
