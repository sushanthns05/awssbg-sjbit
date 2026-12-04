import type { VOLUNTEER_TEAMS } from "@/lib/validation";

/**
 * What each volunteer team does. Text that starts with TODO is hidden on the site; fill it in before
 * launch (see the Pre-launch checklist in the README). Applicants can name a sub-role in free text.
 */
export const volunteerTeamInfo: Record<(typeof VOLUNTEER_TEAMS)[number], { blurb: string; subRoleHint: string }> = {
  TECHNICAL: { blurb: "TODO: what Technical volunteers do (e.g. on the event day).", subRoleHint: "TODO: example sub-roles for Technical" },
  CORPORATE: { blurb: "TODO: what Corporate volunteers do.", subRoleHint: "TODO: example sub-roles for Corporate" },
  CREATIVES: { blurb: "TODO: what Creatives volunteers do.", subRoleHint: "TODO: example sub-roles for Creatives" },
};

export const isTodo = (s: string | null | undefined) => !s || s.trim().startsWith("TODO");
