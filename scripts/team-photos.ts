/**
 * Turns the original member photos in /Pictures into small square web images in /public/team
 * and records which roster member each one belongs to in content/team-photos.json.
 *
 *   npm run team:photos
 *
 * File names look like "Rohan K[Member, Technical Team].jpeg": the part before "[" (or "(") is the name.
 * Names are matched to content/team.ts loosely (case, spaces, a middle initial or a one-letter
 * spelling difference), so "Chandan K" finds "Chandhan K" and "Siri S Mirje" finds "Siri Mirje".
 * Re-run it whenever photos are added or replaced; `npm run deploy:frontend` runs it for you.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { members } from "../content/team";

const ROOT = process.cwd();
const SRC = path.join(ROOT, "Pictures");
const OUT = path.join(ROOT, "public", "team");
const MANIFEST = path.join(ROOT, "content", "team-photos.json");
const SIZE = 640;
const IMAGE = /\.(jpe?g|png|webp|avif|heic|heif|tiff?)$/i;

/**
 * Hand-picked crops for photos where the automatic one misses the face (full-length shots,
 * screenshots with borders). Fractions of the upright original: left, top, width, height.
 * Keyed by roster name. Remove an entry if that member's photo is replaced.
 */
const CROPS: Record<string, [number, number, number, number]> = {
  "Chandhan K": [0.08, 0.03, 0.84, 0.715],
  Chaya: [0.15, 0.24, 0.7, 0.525],
  "Chinmayi L D": [0.27, 0.32, 0.5, 0.375],
  "Dhanyashree M": [0.1, 0.09, 0.8, 0.6],
  Jashwanth: [0.235, 0.22, 0.55, 0.55],
  "Kaustubh G": [0.06, 0.02, 0.74, 0.424],
  "Rohan K": [0.155, 0.15, 0.62, 0.35],
  "Samith V": [0.213, 0.144, 0.55, 0.389],
  Sriram: [0.34, 0, 0.486, 0.85],
  "Siddanna S R": [0.15, 0, 0.7, 0.775],
  "Sinchana R": [0.105, 0.12, 0.8, 0.45],
  "Siri Mirje": [0.267, 0.25, 0.5, 0.375],
  Sumedh: [0.25, 0.1, 0.6, 0.45],
  "Yogesh R": [0.135, 0.06, 0.78, 0.527],
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
const tokens = (s: string) => s.toLowerCase().split(/[^a-z]+/).filter(Boolean);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function distance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/** Drops single-letter initials, so "Siri S Mirje" and "Siri Mirje" compare equal. */
const core = (s: string) => tokens(s).filter((t) => t.length > 1).join("");

function matchMember(fileName: string) {
  const people = members.filter((m) => !m.vacant);
  const exact = people.find((m) => norm(m.name) === norm(fileName));
  if (exact) return exact;
  const sameCore = people.filter((m) => core(m.name) === core(fileName));
  if (sameCore.length === 1) return sameCore[0];
  const close = people.filter((m) => distance(norm(m.name), norm(fileName)) <= 1);
  if (close.length === 1) return close[0];
  // A file named with the first part of the name only ("Lekhana" for "Lekhana R Gowda"), when that fits one person.
  const f = norm(fileName);
  const extends_ = f.length >= 4 ? people.filter((m) => norm(m.name).startsWith(f)) : [];
  if (extends_.length === 1) return extends_[0];
  return undefined;
}

async function main() {
  if (!existsSync(SRC)) {
    console.log("No Pictures folder — nothing to do.");
    return;
  }
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });

  const manifest: Record<string, string> = {};
  const unmatched: string[] = [];
  const failed: string[] = [];
  const files = readdirSync(SRC).filter((f) => IMAGE.test(f)).sort();

  for (const file of files) {
    // The role part may be in [ ] or ( ): "Rohan K[Member, …].jpeg" or "Sri Nandhini(Member, …).jpeg".
    const fileName = file.replace(/[[(].*$/, "").replace(IMAGE, "").trim();
    const member = matchMember(fileName);
    const name = member?.name ?? fileName;
    const out = `${slug(name)}.webp`;
    try {
      // Respect the phone's EXIF orientation first, so crops are measured on the upright image.
      const upright = await sharp(readFileSync(path.join(SRC, file))).rotate().toBuffer({ resolveWithObject: true });
      let img = sharp(upright.data);
      const crop = CROPS[name];
      if (crop) {
        const { width: w, height: h } = upright.info;
        const left = Math.round(crop[0] * w);
        const top = Math.round(crop[1] * h);
        img = img.extract({ left, top, width: Math.min(Math.round(crop[2] * w), w - left), height: Math.min(Math.round(crop[3] * h), h - top) });
      }
      await img
        .resize(SIZE, SIZE, { fit: "cover", position: sharp.strategy.attention })
        .webp({ quality: 82 })
        .toFile(path.join(OUT, out));
    } catch (err) {
      failed.push(`${file} (${(err as Error).message.split("\n")[0]})`);
      continue;
    }
    if (manifest[name]) console.warn(`  ! two photos for ${name}; using ${file}`);
    // The ?v= hash changes when the photo changes, so browsers don't keep showing a cached old photo.
    const version = createHash("sha1").update(readFileSync(path.join(OUT, out))).digest("hex").slice(0, 8);
    manifest[name] = `/team/${out}?v=${version}`;
    if (!member) unmatched.push(file);
    console.log(`  ${member ? "✓" : "?"} ${file}  →  ${name}`);
  }

  writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
  const missing = members.filter((m) => !m.vacant && !manifest[m.name]).map((m) => m.name);
  console.log(`\n${Object.keys(manifest).length} photo(s) written to public/team.`);
  if (unmatched.length) console.log(`Not on the roster (kept under the file's name): ${unmatched.join(", ")}`);
  if (failed.length) console.log(`Could not read (save as JPEG or PNG and re-run): ${failed.join("; ")}`);
  if (missing.length) console.log(`Still without a photo: ${missing.join(", ")}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
