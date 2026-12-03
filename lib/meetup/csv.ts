import Papa from "papaparse";

export type MeetupRow = { name: string; email?: string; rsvp?: string; raw: Record<string, string> };
export type Applicant = { id: string; fullName: string; email: string; meetupIdentifier: string; status: string };

export type MatchResult = {
  matched: { row: MeetupRow; applicant: Applicant; by: "email" | "meetup-id" | "name" }[];
  unmatched: MeetupRow[];
  ambiguous: { row: MeetupRow; candidates: Applicant[] }[];
  skippedNotGoing: MeetupRow[];
};

/** Lower-case, strip accents/punctuation, collapse whitespace. */
export function normalizeName(s: string) {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9@.\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const pick = (row: Record<string, string>, ...keys: string[]) => {
  const entries = Object.entries(row);
  for (const k of keys) {
    const hit = entries.find(([h]) => h.trim().toLowerCase() === k);
    if (hit && hit[1]?.trim()) return hit[1].trim();
  }
  return undefined;
};

/**
 * Parses a Meetup attendee export. Column names vary between exports, so common variants are accepted:
 * Name / Member name, Email / Email address, RSVP / Response / RSVPed.
 */
export function parseMeetupCsv(csv: string): { rows: MeetupRow[]; errors: string[] } {
  const parsed = Papa.parse<Record<string, string>>(csv.replace(/^﻿/, ""), { header: true, skipEmptyLines: true });
  const rows: MeetupRow[] = [];
  for (const raw of parsed.data) {
    const name = pick(raw, "name", "member name", "full name", "attendee name");
    if (!name) continue;
    rows.push({
      name,
      email: pick(raw, "email", "email address", "e-mail")?.toLowerCase(),
      rsvp: pick(raw, "rsvp", "response", "rsvped", "rsvp status"),
      raw,
    });
  }
  return { rows, errors: parsed.errors.slice(0, 5).map((e) => `Row ${e.row ?? "?"}: ${e.message}`) };
}

const NOT_GOING = /^(no|not going|declined|waitlist|waitlisted)$/i;

/**
 * Matches Meetup rows to applicants: first by email, then by the Meetup identifier the applicant gave
 * us (email or profile name), then by exact normalised full name. Ambiguous name matches are never
 * auto-confirmed; they are reported for an admin to resolve.
 */
export function matchMeetupRows(rows: MeetupRow[], applicants: Applicant[]): MatchResult {
  const result: MatchResult = { matched: [], unmatched: [], ambiguous: [], skippedNotGoing: [] };
  const byEmail = new Map<string, Applicant>();
  const byMeetupId = new Map<string, Applicant[]>();
  const byName = new Map<string, Applicant[]>();
  const push = (m: Map<string, Applicant[]>, k: string, a: Applicant) => m.set(k, [...(m.get(k) ?? []), a]);

  for (const a of applicants) {
    byEmail.set(a.email.toLowerCase(), a);
    const mid = normalizeName(a.meetupIdentifier);
    if (mid) push(byMeetupId, mid, a);
    push(byName, normalizeName(a.fullName), a);
  }

  const used = new Set<string>();
  for (const row of rows) {
    if (row.rsvp && NOT_GOING.test(row.rsvp.trim())) {
      result.skippedNotGoing.push(row);
      continue;
    }
    const take = (a: Applicant, by: "email" | "meetup-id" | "name") => {
      used.add(a.id);
      result.matched.push({ row, applicant: a, by });
    };

    const email = row.email ? byEmail.get(row.email) ?? byMeetupId.get(normalizeName(row.email))?.[0] : undefined;
    if (email && !used.has(email.id)) {
      take(email, "email");
      continue;
    }
    const idHits = (byMeetupId.get(normalizeName(row.name)) ?? []).filter((a) => !used.has(a.id));
    if (idHits.length === 1) {
      take(idHits[0]!, "meetup-id");
      continue;
    }
    const nameHits = (byName.get(normalizeName(row.name)) ?? []).filter((a) => !used.has(a.id));
    const candidates = idHits.length > 1 ? idHits : nameHits;
    if (candidates.length === 1) take(candidates[0]!, "name");
    else if (candidates.length > 1) result.ambiguous.push({ row, candidates });
    else result.unmatched.push(row);
  }
  return result;
}
