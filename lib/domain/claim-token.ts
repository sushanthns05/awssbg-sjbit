import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed links for claiming an offered waitlist seat: `<registrationId>.<nonce>.<signature>`.
 *
 * - Signed: HMAC-SHA256 with CLAIM_TOKEN_SECRET (or, if unset, a key derived from NEXTAUTH_SECRET),
 *   so nobody can make a link for someone else's registration.
 * - Single-use and expiring: the nonce is stored on the registration only while the offer is live.
 *   Claiming, expiry or a new offer clears/replaces it, and the store checks nonce, status and the
 *   offer deadline inside the claiming transaction. The deadline lives in the database (not in the
 *   link), so an admin can extend an offer without the emailed link going stale.
 */

function key() {
  const own = process.env.CLAIM_TOKEN_SECRET?.trim();
  if (own) return own;
  const base = process.env.NEXTAUTH_SECRET?.trim();
  if (base) return createHmac("sha256", base).update("awssbg:claim-token:v1").digest("base64url");
  if (process.env.NODE_ENV === "production") throw new Error("Set CLAIM_TOKEN_SECRET (or NEXTAUTH_SECRET) to sign seat-claim links.");
  return "dev-only-claim-secret";
}

const sign = (registrationId: string, nonce: string) => createHmac("sha256", key()).update(`claim:v1:${registrationId}:${nonce}`).digest("base64url");

export function claimToken(registrationId: string, nonce: string) {
  return `${registrationId}.${nonce}.${sign(registrationId, nonce)}`;
}

/** The registration id and nonce of a correctly signed token, or null. Whether the offer is still live is checked by the caller. */
export function readClaimToken(token: string): { registrationId: string; nonce: string } | null {
  const parts = token.trim().split(".");
  if (parts.length !== 3) return null;
  const [registrationId, nonce, sig] = parts as [string, string, string];
  if (!/^[\w-]{1,64}$/.test(registrationId) || !/^[\w-]{8,64}$/.test(nonce) || !/^[\w-]{20,100}$/.test(sig)) return null;
  const want = Buffer.from(sign(registrationId, nonce));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got) ? { registrationId, nonce } : null;
}
