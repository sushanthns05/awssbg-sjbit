import { firestoreStore } from "./firestore-store";
import { prismaStore } from "./prisma-store";
import type { DataStore } from "./types";

/**
 * The active data store. DATA_BACKEND=firestore in production (Render + Firestore); anything else
 * uses Prisma + SQLite, which needs no setup for local development and tests.
 */
export function store(): DataStore {
  return process.env.DATA_BACKEND === "firestore" ? firestoreStore : prismaStore;
}

export type * from "./types";
