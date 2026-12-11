import { cookies } from "next/headers";
import { AppError } from "@/lib/errors";
import { checkinCookieName, readCheckinToken } from "@/lib/checkin-auth";

/** The door check-in session of this request (from its cookie), or null. */
export async function getDoorSession() {
  return readCheckinToken((await cookies()).get(checkinCookieName())?.value);
}

/** For door check-in route handlers: throws instead of redirecting. */
export async function requireDoor() {
  const s = await getDoorSession();
  if (!s) throw new AppError("FORBIDDEN", "Please sign in again.");
  return s;
}
