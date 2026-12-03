/**
 * Other events shown on /events (seeded into the DB, then editable from /admin/events).
 * TODO: add real past events here or from the admin dashboard. None are listed yet so nothing is invented.
 */
export const otherEvents: {
  slug: string;
  title: string;
  tagline: string;
  description: string;
  startsAt: string;
  endsAt: string;
  venue: string;
  tags: string[];
}[] = [];
