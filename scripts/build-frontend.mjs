/**
 * Builds the public site as static files for Firebase Hosting (awssbg-sjbit.web.app).
 *
 *   FRONTEND_API_BASE=https://<your-render-service>.onrender.com node scripts/build-frontend.mjs
 *
 * The admin dashboard and all /api routes are left out: they run on the Render backend. Content
 * (events, team, projects) is fetched from the backend at build time (falls back to /content);
 * seats, registration state and Meetup visibility stay live in the browser.
 * Output: ./firebase-public (deploy with `firebase deploy --only hosting`).
 */
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { contentVersion, fetchSnapshot } from "./content-version.mjs";

const ROOT = process.cwd();
const API_BASE = (process.env.FRONTEND_API_BASE ?? "https://awssbg-sjbit.onrender.com").replace(/\/$/, "");
const SITE_URL = (process.env.FRONTEND_SITE_URL ?? "https://awssbg-sjbit.web.app").replace(/\/$/, "");
// Same drive as the project (Windows junctions across drives confuse the bundler); git-ignored.
const WORK = path.join(ROOT, ".frontend-build");
const OUT = path.join(ROOT, "firebase-public");

// Server-only parts that must not be in the static build.
const EXCLUDE = new Set([
  "node_modules", ".next", ".git", ".frontend-build", ".firebase", "firebase-public", "out", "tests", "coverage", "Pictures",
  "app/admin", "app/checkin", "app/api", "middleware.ts", "components/admin", "components/checkin",
].map((p) => path.normalize(p)));
const isExcluded = (rel) => {
  if (!rel) return false;
  const n = path.normalize(rel);
  if (EXCLUDE.has(n) || [...EXCLUDE].some((e) => n.startsWith(e + path.sep))) return true;
  const base = path.basename(n);
  return base.startsWith(".env") || base.endsWith(".db") || base.endsWith(".db-journal");
};

console.log(`Building static frontend\n  API:  ${API_BASE}\n  Site: ${SITE_URL}\n  Work: ${WORK}`);
rmSync(WORK, { recursive: true, force: true });
mkdirSync(WORK, { recursive: true });
for (const entry of readdirSync(ROOT)) {
  if (isExcluded(entry)) continue;
  cpSync(path.join(ROOT, entry), path.join(WORK, entry), { recursive: true, filter: (src) => !isExcluded(path.relative(ROOT, src)) });
}
symlinkSync(path.join(ROOT, "node_modules"), path.join(WORK, "node_modules"), "junction");

// Fetch the public content once (the free Render plan can take up to a minute to wake up).
const SNAPSHOT = path.join(WORK, ".snapshot.json");
let snapshotEnv = {};
let version = null;
try {
  console.log("Fetching content from the backend (can take up to a minute if it is asleep)…");
  const text = await fetchSnapshot(API_BASE);
  writeFileSync(SNAPSHOT, text);
  version = contentVersion(text);
  snapshotEnv = { SNAPSHOT_FILE: SNAPSHOT };
  console.log(`  using live content from the backend (version ${version})`);
} catch (e) {
  // Automatic publishing must never replace the live site with the fallback /content files.
  if (process.env.REQUIRE_SNAPSHOT === "1") {
    console.error(`  backend unreachable (${e.message}); stopping (REQUIRE_SNAPSHOT=1)`);
    process.exit(1);
  }
  console.warn(`  backend unreachable (${e.message}); using /content files`);
}

const res = spawnSync(process.execPath, [path.join(ROOT, "node_modules/next/dist/bin/next"), "build"], {
  cwd: WORK,
  stdio: "inherit",
  env: {
    ...process.env,
    NODE_ENV: "production",
    NEXT_PUBLIC_STATIC_EXPORT: "1",
    NEXT_PUBLIC_API_BASE: API_BASE,
    NEXT_PUBLIC_SITE_URL: SITE_URL,
    NEXT_TELEMETRY_DISABLED: "1",
    ...snapshotEnv,
  },
});
if (res.status !== 0) process.exit(res.status ?? 1);

rmSync(OUT, { recursive: true, force: true });
cpSync(path.join(WORK, "out"), OUT, { recursive: true });
if (!existsSync(path.join(OUT, "index.html"))) throw new Error("Static export has no index.html");
// Lets the publish workflow tell whether the live site already has the backend's current content.
if (version) writeFileSync(path.join(OUT, "content-version.txt"), version);
console.log(`\nStatic site ready in ${path.relative(ROOT, OUT)}/`);
