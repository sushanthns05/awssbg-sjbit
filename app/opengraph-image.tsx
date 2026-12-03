import { ImageResponse } from "next/og";

export const alt = "AWS Student Builder Group at SJBIT, Bengaluru";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-static";

export default function OgImage() {
  const cells = [
    [2, 0], [4, 0], [6, 0], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1],
    [2, 7], [3, 7], [4, 7], [5, 7], [6, 7], [2, 8], [4, 8], [6, 8],
    [0, 2], [1, 2], [1, 3], [0, 4], [1, 4], [1, 5], [0, 6], [1, 6],
    [7, 2], [8, 2], [7, 3], [7, 4], [8, 4], [7, 5], [7, 6], [8, 6],
  ];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#0B1220", color: "white", padding: 72, fontFamily: "sans-serif", position: "relative" }}>
        <div style={{ position: "absolute", top: -200, right: -100, width: 700, height: 700, borderRadius: 9999, background: "radial-gradient(circle, rgba(255,153,0,.35), transparent 65%)", display: "flex" }} />
        <div style={{ position: "absolute", bottom: -250, left: 100, width: 700, height: 700, borderRadius: 9999, background: "radial-gradient(circle, rgba(172,73,252,.35), transparent 65%)", display: "flex" }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%" }}>
          <div style={{ display: "flex", position: "relative", width: 126, height: 126 }}>
            {cells.map(([x, y]) => (
              <div key={`${x}-${y}`} style={{ position: "absolute", left: x * 14, top: y * 14, width: 14, height: 14, background: "#AC49FC" }} />
            ))}
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 28, color: "#FF9900", letterSpacing: 4, textTransform: "uppercase" }}>SJB Institute of Technology · Bengaluru</div>
            <div style={{ fontSize: 84, fontWeight: 700, lineHeight: 1.05, marginTop: 16 }}>AWS Student Builder Group</div>
            <div style={{ fontSize: 32, color: "#9CA6BA", marginTop: 20 }}>Learn the cloud by building real things, together.</div>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
