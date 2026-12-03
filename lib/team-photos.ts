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

export function teamPhotoFor(name: string): string | null {
  return byName.get(key(name)) ?? null;
}

export function withTeamPhotos<T extends Pick<TeamMember, "name" | "photo" | "vacant">>(team: T[]): T[] {
  return team.map((m) => (m.photo || m.vacant ? m : { ...m, photo: teamPhotoFor(m.name) }));
}
