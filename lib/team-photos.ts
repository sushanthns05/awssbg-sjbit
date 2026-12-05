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

/** True when a and b differ by at most one added, removed or changed letter. */
function oneEditApart(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
}

/**
 * Exact name first; otherwise a name that extends a photo's name or is cut short of it
 * (an initial added in admin: "Deekshitha J A" still finds "Deekshitha"), or a one-letter spelling fix
 * made in admin ("Shriram" → "Sriram"), when exactly one photo fits. So renaming a member in admin
 * keeps their photo; for a bigger rename, rename the file in /Pictures and run `npm run team:photos`.
 */
export function teamPhotoFor(name: string): string | null {
  const k = key(name);
  if (!k) return null;
  const exact = byName.get(k);
  if (exact) return exact;
  const near = [...byName].filter(([p]) => p.length >= 4 && (k.startsWith(p) || p.startsWith(k)));
  if (near.length === 1) return near[0][1];
  const typo = k.length >= 4 ? [...byName].filter(([p]) => oneEditApart(p, k)) : [];
  return typo.length === 1 ? typo[0][1] : null;
}

export function withTeamPhotos<T extends Pick<TeamMember, "name" | "photo" | "vacant">>(team: T[]): T[] {
  return team.map((m) => (m.photo || m.vacant ? m : { ...m, photo: teamPhotoFor(m.name) }));
}
