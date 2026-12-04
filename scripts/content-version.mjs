/**
 * A fingerprint of the public content (events, team, projects, agenda, speakers, FAQ) that the static
 * site is built from. The build writes it to /content-version.txt on the site; the publish workflow
 * compares it with the backend's current content and rebuilds only when they differ.
 *
 *   node scripts/content-version.mjs check   → prints changed=true|false (and writes it to $GITHUB_OUTPUT)
 *
 * Values the browser already fetches live (seats, Meetup visibility, volunteer switch) and timestamps
 * are left out, so new registrations don't trigger rebuilds.
 */
import { createHash } from "node:crypto";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const VOLATILE = new Set(["seatsTaken", "sjbitSeatsTaken", "externalSeatsTaken", "updatedAt", "showMeetup", "volunteerOpen"]);

function stable(v) {
  if (Array.isArray(v)) return v.map(stable);
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.keys(v)
        .filter((k) => !VOLATILE.has(k))
        .sort()
        .map((k) => [k, stable(v[k])]),
    );
  }
  return v;
}

export function contentVersion(snapshotText) {
  return createHash("sha1").update(JSON.stringify(stable(JSON.parse(snapshotText)))).digest("hex").slice(0, 16);
}

/** The free Render plan sleeps; a cold start can take a minute or two, so retry. */
export async function fetchSnapshot(apiBase, attempts = 4) {
  let last;
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetch(`${apiBase}/api/public/snapshot`, { signal: AbortSignal.timeout(75_000), headers: { "cache-control": "no-cache" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      JSON.parse(text);
      return text;
    } catch (e) {
      last = e;
      console.warn(`  snapshot attempt ${i}/${attempts} failed: ${e.message}`);
      if (i < attempts) await new Promise((r) => setTimeout(r, 10_000));
    }
  }
  throw last;
}

async function check() {
  const apiBase = (process.env.FRONTEND_API_BASE ?? "https://awssbg-sjbit.onrender.com").replace(/\/$/, "");
  const siteUrl = (process.env.FRONTEND_SITE_URL ?? "https://awssbg-sjbit.web.app").replace(/\/$/, "");
  const current = contentVersion(await fetchSnapshot(apiBase));
  const res = await fetch(`${siteUrl}/content-version.txt`, { headers: { "cache-control": "no-cache" } }).catch(() => null);
  const live = res?.ok ? (await res.text()).trim() : "";
  const changed = current !== live;
  console.log(`content ${current}, live site ${live || "(none)"} → changed=${changed}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href && process.argv[2] === "check") {
  check().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
