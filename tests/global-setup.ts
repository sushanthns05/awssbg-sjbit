import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import path from "node:path";

/** Recreates the throwaway SQLite test database (prisma/test.db) from the schema before each run. */
export default function setup() {
  if (process.env.DATA_BACKEND === "firestore") return; // Firestore tests run against the emulator (npm run test:firestore)
  for (const f of ["test.db", "test.db-journal"]) rmSync(path.resolve("prisma", f), { force: true });
  execFileSync(process.execPath, [path.resolve("node_modules/prisma/build/index.js"), "db", "push", "--skip-generate"], {
    stdio: "pipe",
    env: { ...process.env, DATABASE_URL: "file:./test.db" },
  });
}
