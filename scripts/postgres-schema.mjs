/**
 * Generates prisma/postgres/schema.prisma (Supabase/Postgres) from the main SQLite schema,
 * so there is one source of truth for the data model.
 *   node scripts/postgres-schema.mjs
 * After changing prisma/schema.prisma, run this and create a Postgres migration with:
 *   npx prisma migrate diff --from-schema-datasource prisma/postgres/schema.prisma \
 *     --to-schema-datamodel prisma/postgres/schema.prisma --script > prisma/postgres/migrations/<timestamp>_<name>/migration.sql
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const src = readFileSync("prisma/schema.prisma", "utf8");
const out = src
  .replace(/\r\n/g, "\n")
  .replace(/datasource db \{[\s\S]*?\n\}/, 'datasource db {\n  provider  = "postgresql"\n  url       = env("DATABASE_URL")\n  directUrl = env("DIRECT_URL")\n}')
  .replace(/^(\/\/.*\n)+\n/, "// GENERATED from prisma/schema.prisma by scripts/postgres-schema.mjs — do not edit by hand.\n\n");
mkdirSync("prisma/postgres", { recursive: true });
writeFileSync("prisma/postgres/schema.prisma", out);
console.log("Wrote prisma/postgres/schema.prisma");
