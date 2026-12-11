import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { assertRateLimit, assertSameOrigin, errorResponse } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { AppError } from "@/lib/errors";
import { audit } from "@/lib/repo/audit";
import { CHECKIN_LOGIN_KEY, CHECKIN_SESSION_HOURS, checkinCookieName, doorActor, makeCheckinToken, verifyCheckinPassword } from "@/lib/checkin-auth";

const body = z.object({ username: z.string().trim().min(1).max(60), password: z.string().min(1).max(200) });

/** Door check-in sign-in: sets an httpOnly session cookie that only opens /checkin. */
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    await assertRateLimit(req, "checkin-login", 10, 15 * 60);
    const { username, password } = body.parse(await req.json());
    if (!(await rateLimit(`checkin-login-id:${username.toLowerCase()}`, 30, 15 * 60))) {
      throw new AppError("RATE_LIMITED", "Too many sign-in attempts. Wait 15 minutes and try again.");
    }
    const login = await verifyCheckinPassword(username, password);
    if (!login) return NextResponse.json({ error: "Wrong login ID or password." }, { status: 401 });
    await audit(doorActor(login.username), "checkin.signin", "Setting", CHECKIN_LOGIN_KEY);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(checkinCookieName(), makeCheckinToken(login), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: CHECKIN_SESSION_HOURS * 3600,
    });
    return res;
  } catch (e) {
    return errorResponse(e);
  }
}
