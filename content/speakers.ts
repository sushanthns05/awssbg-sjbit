/**
 * Example speaker entries, seeded UNPUBLISHED so the Speakers section stays hidden.
 * Replace the TODO text (and upload a photo) in Admin → Speakers, then publish.
 * The Speakers section only appears on the site once at least one speaker is published.
 */
export type SpeakerSeed = { name: string; role: string; organization?: string; bio?: string; talkTitle?: string; tags: string[]; featured?: boolean };

export const speakerSeeds: SpeakerSeed[] = [
  { name: "TODO: Keynote speaker name", role: "TODO: role", organization: "TODO: organisation", bio: "TODO: short bio (2–4 sentences).", talkTitle: "TODO: talk title", tags: [], featured: true },
  { name: "TODO: Speaker name", role: "TODO: role", organization: "TODO: organisation", bio: "TODO: short bio (2–4 sentences).", talkTitle: "TODO: talk title", tags: [] },
];
