import { timingSafeEqual } from "node:crypto";

/** Constant-time check of a shared secret. False when the secret isn't configured. */
export function secretMatches(given: string | null | undefined, secret: string | undefined) {
  if (!secret || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const bearer = (header: string | null) => header?.replace(/^Bearer\s+/i, "") ?? "";
