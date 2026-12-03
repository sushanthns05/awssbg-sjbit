import { NextResponse } from "next/server";
import { getEventBySlug } from "@/lib/repo/events";
import { publicSeatInfo } from "@/lib/domain/event";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await getEventBySlug(slug);
  if (!event || !event.published) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(publicSeatInfo(event), { headers: { "Cache-Control": "no-store" } });
}
