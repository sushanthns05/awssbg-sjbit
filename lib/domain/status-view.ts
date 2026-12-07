/** What the applicant status API returns (shared by the API route and the status page). */
export type StatusView = {
  applicationCode: string;
  firstName: string;
  status: string;
  createdAt: string;
  approvedAt: string | null;
  confirmedAt: string | null;
  checkedInAt: string | null;
  meetupVerified: boolean;
  meetupIdentifier: string;
  statusReason: string | null;
  meetupDeadline: string | null;
  /** Place in the waitlist queue (1 = next to be offered a seat), while waitlisted. */
  waitlist: { position: number; size: number } | null;
  /** A live seat offer: when it ends and the signed token the Claim button sends. */
  offer: { expiresAt: string; claimToken: string } | null;
  /** The attendee may release their seat from the status page. */
  canRelease: boolean;
  releasedAt: string | null;
  qr: string | null;
  event: { slug: string; title: string; startsAt: string; endsAt: string; venue: string; meetupUrl: string; registrationOpen: boolean };
};
