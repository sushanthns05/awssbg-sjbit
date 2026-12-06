"use client";

/**
 * Last-resort error page, used only if the root layout itself fails. It replaces the whole
 * document, so it can't rely on the site's CSS or fonts: plain inline styles only.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en-IN">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#04070d", color: "#f6f7fb", fontFamily: "system-ui, sans-serif", textAlign: "center", padding: 24 }}>
        <main>
          <p style={{ color: "#ff9900", fontFamily: "monospace", letterSpacing: "0.18em", fontSize: 12 }}>500</p>
          <h1 style={{ fontSize: 36, margin: "12px 0" }}>Something broke on our side.</h1>
          <p style={{ color: "#a3acbf", maxWidth: 420, margin: "0 auto" }}>Please try again in a moment.</p>
          <p style={{ marginTop: 24, display: "flex", gap: 12, justifyContent: "center" }}>
            <button onClick={reset} style={{ background: "#ff9900", color: "#04070d", border: 0, borderRadius: 999, padding: "10px 20px", fontWeight: 600, cursor: "pointer" }}>
              Try again
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full reload is the point: the app shell failed */}
            <a href="/" style={{ color: "#f6f7fb", border: "1px solid #3a4152", borderRadius: 999, padding: "10px 20px", textDecoration: "none" }}>
              Home
            </a>
          </p>
        </main>
      </body>
    </html>
  );
}
