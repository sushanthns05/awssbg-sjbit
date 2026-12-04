import { store, type TeamMember } from "@/lib/data";
import { memberTitle } from "@/content/team";
import { setVolunteeringOpen } from "@/lib/services/volunteers";

/**
 * One-time changes to live data, run by the seed on every deploy (Render runs the seed before each build).
 * Each update runs once: its id is stored as a site setting, so later edits made in the admin are never
 * overwritten. Add new ones at the end with a new id; never change or reuse an old id.
 */
type DataUpdate = { id: string; run: () => Promise<void> };

const ACTOR = "deploy";
const doneKey = (id: string) => `dataUpdate.${id}`;

function teamInput(m: TeamMember) {
  const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = m;
  void _id;
  void _c;
  void _u;
  return rest;
}

export const dataUpdates: DataUpdate[] = [
  {
    // Sumedh fills the vacant Social Media Co-Lead slot; Roopashree joins Social Media as a member.
    id: "2026-12-04-social-media-roster",
    async run() {
      const db = store();
      const social = (await db.listTeam()).filter((m) => m.team === "SOCIAL");
      const vacant = social.find((m) => m.tier === "CO_LEAD" && m.vacant);
      const sumedh = social.find((m) => m.name.trim().toLowerCase() === "sumedh");
      if (sumedh) {
        await db.updateTeamMember(sumedh.id, {
          ...teamInput(sumedh),
          tier: "CO_LEAD",
          title: memberTitle("SOCIAL", "CO_LEAD"),
          vacant: false,
          order: vacant?.order ?? sumedh.order,
        });
        if (vacant) await db.deleteTeamMember(vacant.id);
      }
      if (!social.some((m) => m.name.trim().toLowerCase() === "roopashree")) {
        await db.createTeamMember({
          name: "Roopashree",
          team: "SOCIAL",
          tier: "MEMBER",
          title: memberTitle("SOCIAL", "MEMBER"),
          photo: null,
          linkedin: null,
          github: null,
          email: null,
          vacant: false,
          order: Math.max(0, ...social.map((m) => m.order)) + 1,
        });
      }
    },
  },
  {
    // Volunteer applications closed for now; reopen any time from Admin → Settings.
    id: "2026-12-04-close-volunteer-form",
    run: () => setVolunteeringOpen(false, ACTOR),
  },
];

/** Runs every update that hasn't run yet against the active store. Returns the ids it applied. */
export async function applyDataUpdates(updates: DataUpdate[] = dataUpdates) {
  const db = store();
  const applied: string[] = [];
  for (const u of updates) {
    if (await db.getSetting(doneKey(u.id))) continue;
    await u.run();
    await db.setSetting(doneKey(u.id), new Date().toISOString());
    applied.push(u.id);
  }
  return applied;
}
