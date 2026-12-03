import { NextResponse, type NextRequest } from "next/server";
import { snapshotFromDb } from "@/lib/public-data";
import { withCors } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Public content (events, team, projects) used to build the static frontend. */
export async function GET(req: NextRequest) {
  return withCors(req, NextResponse.json(await snapshotFromDb(), { headers: { "Cache-Control": "public, max-age=60" } }), "any");
}
