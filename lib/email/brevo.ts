import { z } from "zod";

/**
 * Brevo transactional email over HTTPS (Render's free plan blocks SMTP ports).
 * Server-only: it reads BREVO_API_KEY, so it must never be imported by a client component. None of
 * these variables has the NEXT_PUBLIC_ prefix, so Next.js never puts them in browser code.
 */
if (typeof window !== "undefined") throw new Error("lib/email/brevo.ts is server-only");

export const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";

/** "Name <a@b.c>" or a bare address. */
const sender = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const m = v.match(/^\s*"?(.*?)"?\s*<([^>]+)>\s*$/);
    const out = m ? { name: m[1] || undefined, email: m[2]!.trim() } : { name: undefined, email: v };
    if (!z.string().email().safeParse(out.email).success) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'must be an email address, or "Name <email>"' });
      return z.NEVER;
    }
    return out;
  });

const blankToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

const envSchema = z.object({
  BREVO_API_KEY: z.preprocess(blankToUndefined, z.string().trim().min(20, "looks too short").optional()),
  EMAIL_FROM: z.preprocess(blankToUndefined, sender.optional()),
  EMAIL_REPLY_TO: z.preprocess(blankToUndefined, z.string().trim().email("must be an email address").optional()),
});

export type BrevoConfig = { apiKey: string; from: { name?: string; email: string }; replyTo?: string };

/**
 * Reads and checks the email settings. `null` means Brevo is not configured (no key), which is
 * normal locally. A key with a missing or malformed sender is an error, reported by `problem`.
 */
export function brevoConfig(env: Record<string, string | undefined> = process.env): { config: BrevoConfig | null; problem?: string } {
  // No key: emails are only printed to the console, so the sender settings don't matter.
  if (!env.BREVO_API_KEY?.trim()) return { config: null };
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    return { config: null, problem: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  }
  const { BREVO_API_KEY, EMAIL_FROM, EMAIL_REPLY_TO } = parsed.data;
  if (!BREVO_API_KEY) return { config: null };
  if (!EMAIL_FROM) return { config: null, problem: "EMAIL_FROM: required when BREVO_API_KEY is set (a sender verified in Brevo)" };
  return { config: { apiKey: BREVO_API_KEY, from: EMAIL_FROM, replyTo: EMAIL_REPLY_TO } };
}

export type OutgoingEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachments?: { name: string; content: string /* base64 */ }[];
};

export type SendResult =
  | { ok: true; messageId: string | null }
  /** rate_limited: 429, retry later. temporary: network or 5xx, retry. permanent: the request itself is wrong. */
  | { ok: false; kind: "rate_limited" | "temporary" | "permanent"; error: string; retryAfterMs?: number };

/** Seconds from Retry-After, or Brevo's x-sib-ratelimit-reset. */
function retryAfterMs(res: Response) {
  for (const h of ["retry-after", "x-sib-ratelimit-reset"]) {
    const n = Number(res.headers.get(h));
    if (Number.isFinite(n) && n > 0) return Math.min(n, 3600) * 1000;
  }
  return undefined;
}

/** One HTTPS call to Brevo. Never throws. */
export async function sendEmail(mail: OutgoingEmail, config: BrevoConfig, fetchImpl: typeof fetch = fetch): Promise<SendResult> {
  let res: Response;
  try {
    res = await fetchImpl(BREVO_ENDPOINT, {
      method: "POST",
      headers: { "api-key": config.apiKey, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        sender: { email: config.from.email, ...(config.from.name ? { name: config.from.name } : {}) },
        to: [{ email: mail.to }],
        ...(config.replyTo ? { replyTo: { email: config.replyTo } } : {}),
        subject: mail.subject,
        htmlContent: mail.html,
        textContent: mail.text,
        ...(mail.attachments?.length ? { attachment: mail.attachments } : {}),
      }),
      signal: AbortSignal.timeout(20_000),
    });
  } catch (e) {
    return { ok: false, kind: "temporary", error: `Network error: ${e instanceof Error ? e.message : String(e)}` };
  }
  if (res.ok) {
    const body = (await res.json().catch(() => ({}))) as { messageId?: string };
    return { ok: true, messageId: body.messageId ?? null };
  }
  const detail = (await res.text().catch(() => "")).slice(0, 300);
  const error = `Brevo ${res.status}${detail ? `: ${detail}` : ""}`;
  if (res.status === 429) return { ok: false, kind: "rate_limited", error, retryAfterMs: retryAfterMs(res) };
  if (res.status >= 500 || res.status === 408) return { ok: false, kind: "temporary", error };
  return { ok: false, kind: "permanent", error };
}
