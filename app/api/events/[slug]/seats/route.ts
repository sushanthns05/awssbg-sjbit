import { NextResponse, type NextRequest } from "next/server";
import { getEventBySlug } from "@/lib/repo/events";
import { publicSeatInfo } from "@/lib/domain/event";
import { withCors } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await getEventBySlug(slug);
  if (!event || !event.published) return withCors(req, NextResponse.json({ error: "Not found" }, { status: 404 }), "any");
  return withCors(req, NextResponse.json(publicSeatInfo(event), { headers: { "Cache-Control": "no-store" } }), "any");
}
