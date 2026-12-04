import type { Speaker } from "@prisma/client";
import { store } from "@/lib/data";
import { AppError } from "@/lib/errors";
import { audit } from "@/lib/repo/audit";
import type { SpeakerData } from "@/lib/validation";

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PHOTO_MAX_BYTES = 4 * 1024 * 1024;
/** Stored size: square WebP, small enough to live inside the record (Firestore docs are ≤ 1 MB). */
const PHOTO_SIZE = 480;

/** Speakers by `order`, drafts included. */
export async function listSpeakers(): Promise<Speaker[]> {
  return (await store().listRecords("speakers")).sort((a, b) => a.order - b.order || +a.createdAt - +b.createdAt);
}

/**
 * Checks an uploaded photo (type, size, and that it really is a JPEG/PNG/WebP), then crops it to a
 * square around the most interesting region and returns it as a small WebP data URL.
 */
export async function processSpeakerPhoto(file: File): Promise<string> {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) throw new AppError("VALIDATION", "Upload a JPG, PNG or WebP photo.");
  if (file.size > PHOTO_MAX_BYTES) throw new AppError("VALIDATION", "That photo is larger than 4 MB. Please upload a smaller one.");
  const input = Buffer.from(await file.arrayBuffer());
  const sharp = (await import("sharp")).default;
  try {
    const { format } = await sharp(input).metadata();
    if (!format || !["jpeg", "png", "webp"].includes(format)) throw new Error(`unsupported ${format}`);
    const out = await sharp(input)
      .rotate()
      .resize(PHOTO_SIZE, PHOTO_SIZE, { fit: "cover", position: "attention" })
      .webp({ quality: 80 })
      .toBuffer();
    return `data:image/webp;base64,${out.toString("base64")}`;
  } catch {
    throw new AppError("VALIDATION", "That file couldn't be read as an image. Upload a JPG, PNG or WebP photo.");
  }
}

export async function saveSpeaker(id: string | null, d: SpeakerData, photo: { file?: File | null; remove?: boolean }, actor: string) {
  const data = {
    name: d.name,
    role: d.role,
    organization: d.organization ?? null,
    bio: d.bio ?? null,
    talkTitle: d.talkTitle ?? null,
    tags: JSON.stringify(d.tags),
    linkedin: d.linkedin,
    github: d.github,
    featured: d.featured,
    published: d.published,
    order: d.order,
  };
  const newPhoto = photo.file && photo.file.size > 0 ? await processSpeakerPhoto(photo.file) : undefined;
  const photoField = newPhoto !== undefined ? { photo: newPhoto } : photo.remove ? { photo: null } : {};
  const saved = id
    ? await store().updateRecord("speakers", id, { ...data, ...photoField })
    : await store().createRecord("speakers", { ...data, photo: newPhoto ?? null });
  await audit(actor, id ? "speaker.update" : "speaker.create", "Speaker", saved.id, { name: saved.name, published: saved.published, photo: newPhoto ? "uploaded" : undefined });
  return saved;
}

export async function setSpeakerPublished(id: string, published: boolean, actor: string) {
  const s = await store().updateRecord("speakers", id, { published });
  await audit(actor, published ? "speaker.publish" : "speaker.unpublish", "Speaker", id, { name: s.name });
}

/** Removes a speaker and unlinks them from any agenda slot. */
export async function deleteSpeaker(id: string, actor: string) {
  const s = await store().findRecord("speakers", id);
  if (!s) throw new AppError("NOT_FOUND", "Speaker not found");
  const linked = (await store().listRecords("agenda")).filter((a) => a.speakerId === id);
  await Promise.all(linked.map((a) => store().updateRecord("agenda", a.id, { speakerId: null })));
  await store().deleteRecord("speakers", id);
  await audit(actor, "speaker.delete", "Speaker", id, { name: s.name, unlinkedSlots: linked.length });
}

/** Creates the unpublished TODO speaker entries if there are no speakers yet. */
export async function seedSpeakers(seeds: { name: string; role: string; organization?: string; bio?: string; talkTitle?: string; tags: string[]; featured?: boolean }[]) {
  if ((await store().countRecords("speakers")) > 0) return 0;
  for (const [i, s] of seeds.entries()) {
    await store().createRecord("speakers", {
      name: s.name,
      role: s.role,
      organization: s.organization ?? null,
      photo: null,
      bio: s.bio ?? null,
      talkTitle: s.talkTitle ?? null,
      tags: JSON.stringify(s.tags),
      linkedin: null,
      github: null,
      featured: s.featured ?? false,
      order: i,
      published: false,
    });
  }
  return seeds.length;
}
