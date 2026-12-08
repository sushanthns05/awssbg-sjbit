import { createHash } from "node:crypto";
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
 * Origins allowed to call the API from a browser: this server itself, the public site
 * (NEXT_PUBLIC_SITE_URL, e.g. the Firebase frontend) and anything in ALLOWED_ORIGINS.
 */
function allowedOrigins(req: NextRequest) {
  const hosts = new Set<string>();
  for (const h of [req.headers.get("host"), req.headers.get("x-forwarded-host")]) if (h) hosts.add(h);
  for (const u of [process.env.NEXT_PUBLIC_SITE_URL, ...(process.env.ALLOWED_ORIGINS ?? "").split(",")]) {
    try {
      if (u?.trim()) hosts.add(new URL(u.trim()).host);
    } catch {
      /* ignore malformed entries */
    }
  }
  return hosts;
}

function originHost(origin: string | null) {
  if (!origin) return null;
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}

/**
 * CSRF defence for JSON endpoints: browsers always send Origin on cross-site POSTs, so we require it to
 * be one of our own origins. Together with `Content-Type: application/json` (which forces a CORS
 * preflight that we only approve for those origins), other sites cannot submit to these endpoints.
 */
export function assertSameOrigin(req: NextRequest) {
  const host = originHost(req.headers.get("origin"));
  if (!host) throw new AppError("FORBIDDEN", "Missing origin");
  if (!allowedOrigins(req).has(host)) throw new AppError("FORBIDDEN", "Cross-site request blocked");
  if (!req.headers.get("content-type")?.includes("application/json")) throw new AppError("VALIDATION", "Expected JSON");
}

/**
 * Rate-limit keys use a salted hash of the IP, never the address itself, so the short-lived counters
 * in the database hold nothing that identifies a visitor.
 */
function ipKey(req: NextRequest) {
  const salt = process.env.NEXTAUTH_SECRET ?? "awssbg-rate-limit";
  return createHash("sha256").update(`${salt}:${clientIp(req)}`).digest("base64url").slice(0, 22);
}

export async function assertRateLimit(req: NextRequest, bucket: string, limit: number, windowSeconds: number) {
  if (!(await rateLimit(`${bucket}:${ipKey(req)}`, limit, windowSeconds))) {
    throw new AppError("RATE_LIMITED", "Too many requests. Please wait a minute and try again.");
  }
}

export function errorResponse(e: unknown) {
  if (e instanceof AppError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
  if (e instanceof ZodError) {
    // Answers to extra form questions are keyed "answers.<question id>" so the form can show each next to its question.
    const fields = e.flatten((i) => i.message).fieldErrors as Record<string, string[]>;
    for (const i of e.issues) {
      if (i.path[0] !== "answers" || i.path[1] === undefined) continue;
      (fields[`answers.${String(i.path[1])}`] ??= []).push(i.message);
      delete fields.answers;
    }
    return NextResponse.json({ error: "Please fix the highlighted fields.", code: "VALIDATION", fields }, { status: 400 });
  }
  console.error(e);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

/** Adds CORS headers for our own frontends ("allowed") or for anyone ("any", read-only public data). */
export function withCors(req: NextRequest, res: Response, mode: "allowed" | "any" = "allowed") {
  const origin = req.headers.get("origin");
  const host = originHost(origin);
  if (mode === "any") res.headers.set("Access-Control-Allow-Origin", "*");
  else if (origin && host && allowedOrigins(req).has(host)) {
    res.headers.set("Access-Control-Allow-Origin", origin);
    res.headers.append("Vary", "Origin");
  }
  return res;
}

/** Answers CORS preflight requests for JSON POSTs from our frontends. */
export function preflight(req: NextRequest) {
  const res = new NextResponse(null, { status: 204 });
  res.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.headers.set("Access-Control-Allow-Headers", "Content-Type");
  res.headers.set("Access-Control-Max-Age", "86400");
  return withCors(req, res);
}
