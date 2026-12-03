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
  qr: string | null;
  event: { slug: string; title: string; startsAt: string; endsAt: string; venue: string; meetupUrl: string; registrationOpen: boolean };
};
