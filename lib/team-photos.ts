import type { TeamMember } from "@prisma/client";
import photos from "@/content/team-photos.json";

/**
 * Photos made from /Pictures by `npm run team:photos`, keyed by member name.
 * A photo set by hand in /admin/team always wins; this only fills members that have none.
 */
const byName = new Map(Object.entries(photos as Record<string, string>).map(([name, src]) => [key(name), src]));

function key(name: string) {
  return name.toLowerCase().replace(/[^a-z]/g, "");
}

/**
 * Exact name first; otherwise a name that extends a photo's name or is cut short of it
 * (an initial added in admin: "Deekshitha J A" still finds "Deekshitha"), when exactly one photo fits.
 */
export function teamPhotoFor(name: string): string | null {
  const k = key(name);
  if (!k) return null;
  const exact = byName.get(k);
  if (exact) return exact;
  const near = [...byName].filter(([p]) => p.length >= 4 && (k.startsWith(p) || p.startsWith(k)));
  return near.length === 1 ? near[0][1] : null;
}

export function withTeamPhotos<T extends Pick<TeamMember, "name" | "photo" | "vacant">>(team: T[]): T[] {
  return team.map((m) => (m.photo || m.vacant ? m : { ...m, photo: teamPhotoFor(m.name) }));
}
