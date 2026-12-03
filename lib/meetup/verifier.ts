import { listAllForEvent } from "@/lib/repo/registrations";
import { markMeetupVerified } from "@/lib/services/registrations";
import { audit } from "@/lib/repo/audit";
import { matchMeetupRows, parseMeetupCsv, type MatchResult } from "./csv";

/**
 * Verifies that applicants RSVP'd on Meetup. Meetup has no free public API for RSVP checks, so the
 * built-in implementation works from a CSV export. A future API/webhook integration only needs to
 * implement this interface.
 */
export interface MeetupVerifier {
  readonly name: string;
  verify(eventId: string, actor: string): Promise<VerificationReport>;
}

export type VerificationReport = MatchResult & { confirmed: number; storedForLater: number; parseErrors: string[] };

export class CsvMeetupVerifier implements MeetupVerifier {
  readonly name = "csv";
  constructor(private csv: string, private opts: { dryRun?: boolean } = {}) {}

  async verify(eventId: string, actor: string): Promise<VerificationReport> {
    const { rows, errors } = parseMeetupCsv(this.csv);
    const regs = await listAllForEvent(eventId, ["PENDING_REVIEW", "WAITLISTED", "APPROVED", "CONFIRMED", "CHECKED_IN"]);
    const result = matchMeetupRows(rows, regs);
    let confirmed = 0;
    let storedForLater = 0;
    if (!this.opts.dryRun) {
      for (const m of result.matched) {
        if (m.applicant.status === "APPROVED") {
          await markMeetupVerified(m.applicant.id, actor, `csv:${m.by}`);
          confirmed++;
        } else if (m.applicant.status === "PENDING_REVIEW" || m.applicant.status === "WAITLISTED") {
          await markMeetupVerified(m.applicant.id, actor, `csv:${m.by}`);
          storedForLater++;
        }
      }
      await audit(actor, "meetup.csv_import", "Event", eventId, {
        rows: rows.length,
        matched: result.matched.length,
        confirmed,
        storedForLater,
        unmatched: result.unmatched.length,
        ambiguous: result.ambiguous.length,
      });
    }
    return { ...result, confirmed, storedForLater, parseErrors: errors };
  }
}
