import { firestoreStore } from "./firestore-store";
import { prismaStore } from "./prisma-store";
import type { DataStore } from "./types";

/**
 * The active data store: Firestore when DATA_BACKEND=firestore, or when DATA_BACKEND is unset and a
 * Firebase service account is configured (production on Render). Otherwise Prisma + SQLite, which
 * needs no setup for local development and tests.
 */
export function firestoreSelected() {
  const backend = process.env.DATA_BACKEND?.trim().toLowerCase();
  if (backend) return backend === "firestore";
  return !!process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
}

export function store(): DataStore {
  return firestoreSelected() ? firestoreStore : prismaStore;
}

export type * from "./types";
