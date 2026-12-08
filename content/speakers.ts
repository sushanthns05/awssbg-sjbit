/**
 * Speakers seeded into a new, empty database (unpublished). Kept empty: speakers are added in Admin → Speakers
 * with their real details, and the Speakers section only appears once at least one speaker is published.
 */
export type SpeakerSeed = { name: string; role: string; organization?: string; bio?: string; talkTitle?: string; tags: string[]; featured?: boolean };

export const speakerSeeds: SpeakerSeed[] = [];
