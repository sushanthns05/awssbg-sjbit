import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { AppError } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";

export function clientIp(req: NextRequest) {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    req.headers.get("fastly-client-ip") ||
    "unknown"
  );
}

/**
 * CSRF defence for JSON endpoints: browsers always send Origin on cross-site POSTs, so we require it to
 * match our own host. Combined with `Content-Type: application/json` (which forces a CORS preflight that
 * we never approve), forms on other sites cannot submit to these endpoints.
 */
export function assertSameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin) throw new AppError("FORBIDDEN", "Missing origin");
  const allowed = new Set(
    [req.headers.get("host"), req.headers.get("x-forwarded-host"), process.env.NEXT_PUBLIC_SITE_URL && new URL(process.env.NEXT_PUBLIC_SITE_URL).host].filter(
      Boolean,
    ) as string[],
  );
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new AppError("FORBIDDEN", "Bad origin");
  }
  if (!allowed.has(originHost)) throw new AppError("FORBIDDEN", "Cross-site request blocked");
  if (!req.headers.get("content-type")?.includes("application/json")) throw new AppError("VALIDATION", "Expected JSON");
}

export async function assertRateLimit(req: NextRequest, bucket: string, limit: number, windowSeconds: number) {
  if (!(await rateLimit(`${bucket}:${clientIp(req)}`, limit, windowSeconds))) {
    throw new AppError("RATE_LIMITED", "Too many requests. Please wait a minute and try again.");
  }
}

export function errorResponse(e: unknown) {
  if (e instanceof AppError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
  if (e instanceof ZodError) {
    return NextResponse.json({ error: "Please fix the highlighted fields.", code: "VALIDATION", fields: e.flatten().fieldErrors }, { status: 400 });
  }
  console.error(e);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}
