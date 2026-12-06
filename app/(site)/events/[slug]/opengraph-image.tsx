import { ImageResponse } from "next/og";
import { getPublicSnapshot } from "@/lib/public-data";
import { venueLine } from "@/lib/domain/event";
import { formatDate, formatTime } from "@/lib/format";

/** Share image for each event (WhatsApp, LinkedIn, X previews): title, date, time and venue. */
export const alt = "AWS SBG SJBIT event";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-static";

export async function generateStaticParams() {
  return (await getPublicSnapshot()).events.map((e) => ({ slug: e.slug }));
}

export default async function EventOgImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = (await getPublicSnapshot()).events.find((e) => e.slug === slug);
  const title = event?.title ?? "AWS SBG SJBIT";
  const when = event ? `${formatDate(event.startsAt)} · ${formatTime(event.startsAt)}–${formatTime(event.endsAt)} IST` : "";
  const where = event ? venueLine(event) : "SJB Institute of Technology, Bengaluru";

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#04070D", color: "white", padding: 72, fontFamily: "sans-serif", position: "relative" }}>
        <div style={{ position: "absolute", top: -220, right: -120, width: 720, height: 720, borderRadius: 9999, background: "radial-gradient(circle, rgba(255,153,0,.32), transparent 65%)", display: "flex" }} />
        <div style={{ position: "absolute", bottom: -260, left: 60, width: 720, height: 720, borderRadius: 9999, background: "radial-gradient(circle, rgba(172,73,252,.3), transparent 65%)", display: "flex" }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 26, letterSpacing: 4, textTransform: "uppercase", color: "#FF9900" }}>
            <div style={{ width: 14, height: 14, borderRadius: 9999, background: "#FF9900", display: "flex" }} />
            AWS Student Builder Group · SJBIT
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: title.length > 28 ? 72 : 92, fontWeight: 700, lineHeight: 1.04 }}>{title}</div>
            {event?.tagline && <div style={{ fontSize: 34, color: "#C4CBDA", marginTop: 18 }}>{event.tagline}</div>}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 28, color: "#E8ECF4" }}>
            {when && <div style={{ display: "flex" }}>{when}</div>}
            <div style={{ display: "flex", color: "#9CA6BA", fontSize: 24 }}>{where}</div>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
