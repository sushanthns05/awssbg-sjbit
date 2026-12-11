import { createHmac, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { store } from "@/lib/data";
import { AppError } from "@/lib/errors";
import { audit } from "@/lib/repo/audit";

/**
 * The door check-in login: one shared login ID and password for the people scanning tickets at the
 * venue, separate from admin accounts. It opens only /checkin (scan, search, check in), nothing else.
 * A superadmin sets it in Admin → Settings. Only a bcrypt hash of the password is stored.
 */
export const CHECKIN_LOGIN_KEY = "checkin.login";
/** How long a door device stays signed in (covers a full event day). */
export const CHECKIN_SESSION_HOURS = 16;

const storedSchema = z.object({
  username: z.string().min(1),
  passwordHash: z.string().min(1),
  version: z.number().int().min(1),
  updatedAt: z.string(),
  updatedBy: z.string(),
});
export type CheckinLogin = z.infer<typeof storedSchema>;

export const checkinLoginSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Use at least 3 characters for the login ID.")
    .max(40)
    .regex(/^[A-Za-z0-9._@-]+$/, "Use letters, numbers, dots, dashes, @ or underscores in the login ID."),
  password: z.string().min(10, "Use a password of at least 10 characters.").max(200),
});

const DUMMY_HASH = bcrypt.hashSync("door-timing-equaliser", 10);

export async function getCheckinLogin(): Promise<CheckinLogin | null> {
  const raw = await store().getSetting(CHECKIN_LOGIN_KEY);
  if (!raw) return null;
  try {
    const parsed = storedSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Sets (or replaces) the door login. Devices signed in with the old one are signed out. */
export async function setCheckinLogin(input: unknown, actor: string) {
  const d = checkinLoginSchema.parse(input);
  const before = await getCheckinLogin();
  const next: CheckinLogin = {
    username: d.username,
    passwordHash: await bcrypt.hash(d.password, 12),
    version: (before?.version ?? 0) + 1,
    updatedAt: new Date().toISOString(),
    updatedBy: actor,
  };
  await store().setSetting(CHECKIN_LOGIN_KEY, JSON.stringify(next));
  await audit(actor, before ? "checkin.login.change" : "checkin.login.create", "Setting", CHECKIN_LOGIN_KEY, { username: d.username });
  return next;
}

/** Signs out every door device; the login ID and password stay the same. */
export async function signOutCheckinDevices(actor: string) {
  const login = await getCheckinLogin();
  if (!login) throw new AppError("VALIDATION", "The door check-in login isn't set up.");
  await store().setSetting(CHECKIN_LOGIN_KEY, JSON.stringify({ ...login, version: login.version + 1, updatedAt: new Date().toISOString(), updatedBy: actor }));
  await audit(actor, "checkin.login.signout", "Setting", CHECKIN_LOGIN_KEY);
}

/** Turns the door login off: nobody can sign in to /checkin until it is set up again. */
export async function disableCheckinLogin(actor: string) {
  await store().setSetting(CHECKIN_LOGIN_KEY, "");
  await audit(actor, "checkin.login.disable", "Setting", CHECKIN_LOGIN_KEY);
}

/** Checks a login attempt. Always runs bcrypt, so timing doesn't reveal whether the login ID is right. */
export async function verifyCheckinPassword(username: string, password: string): Promise<CheckinLogin | null> {
  const login = await getCheckinLogin();
  const ok = await bcrypt.compare(password, login?.passwordHash ?? DUMMY_HASH);
  if (!login || !ok || login.username.toLowerCase() !== username.trim().toLowerCase()) return null;
  return login;
}

function secret() {
  const s = process.env.NEXTAUTH_SECRET;
  if (!s) throw new Error("NEXTAUTH_SECRET is not set");
  return s;
}
const sign = (payload: string) => createHmac("sha256", secret()).update(`checkin:${payload}`).digest("base64url");

/** Signed session token: login ID, login version and expiry. Changing the login bumps the version. */
export function makeCheckinToken(login: Pick<CheckinLogin, "username" | "version">, now = Date.now()) {
  const exp = now + CHECKIN_SESSION_HOURS * 3_600_000;
  const payload = `${Buffer.from(login.username).toString("base64url")}.${login.version}.${exp}`;
  return `${payload}.${sign(payload)}`;
}

/** The door session a token stands for, or null if it is forged, expired, or from an old/removed login. */
export async function readCheckinToken(token: string | undefined | null, now = Date.now()): Promise<{ username: string } | null> {
  const parts = (token ?? "").split(".");
  if (parts.length !== 4) return null;
  const [user, version, exp, sig] = parts as [string, string, string, string];
  const expected = Buffer.from(sign(`${user}.${version}.${exp}`));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  if (!(Number(exp) > now)) return null;
  const login = await getCheckinLogin();
  const username = Buffer.from(user, "base64url").toString();
  if (!login || login.version !== Number(version) || login.username !== username) return null;
  return { username };
}

export const checkinCookieName = () => (process.env.NODE_ENV === "production" ? "__Host-sbg-checkin" : "sbg-checkin");

/** Who to record as having checked someone in from a door device. */
export const doorActor = (username: string) => `${username} (door check-in)`;
