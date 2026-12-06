import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Providers } from "@/components/site/providers";
import { site } from "@/content/site";
import "./globals.css";

// Self-hosted variable fonts (no network needed at build time).
const display = localFont({
  src: "../node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2",
  variable: "--font-display",
  weight: "300 700",
  display: "swap",
});
const sans = localFont({
  src: "../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  variable: "--font-sans",
  weight: "100 900",
  display: "swap",
});
const mono = localFont({
  src: "../node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2",
  variable: "--font-mono",
  weight: "100 800",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: `${site.shortName} — AWS Student Builder Group at SJBIT, Bengaluru`, template: `%s · ${site.shortName}` },
  description: site.description,
  keywords: ["AWS Student Builder Group", "SJBIT", "SJB Institute of Technology", "Bengaluru", "cloud", "student community", "AWS"],
  openGraph: { type: "website", siteName: site.shortName, locale: "en_IN", title: site.shortName, description: site.description },
  twitter: { card: "summary_large_image", title: site.shortName, description: site.description },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#04070D" },
    { media: "(prefers-color-scheme: light)", color: "#F6F7FB" },
  ],
  width: "device-width",
  initialScale: 1,
};

const API_ORIGIN = (() => {
  try {
    return process.env.NEXT_PUBLIC_API_BASE ? new URL(process.env.NEXT_PUBLIC_API_BASE).origin : null;
  } catch {
    return null;
  }
})();

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <head>
        {/* The static site fetches live seats from the Render backend: open that connection early. */}
        {API_ORIGIN && <link rel="preconnect" href={API_ORIGIN} crossOrigin="anonymous" />}
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
