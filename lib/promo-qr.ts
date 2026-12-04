import QRCode from "qrcode";
import { siteUrl } from "@/lib/utils";

/** Where the promo "Registration QR" points: the register form, tagged so visits can be counted. */
export function registrationQrTarget(slug: string, medium = "poster") {
  return siteUrl(`/events/${slug}/register/?utm_source=qr&utm_medium=${medium}`);
}

/** The QR as SVG markup and as a large PNG data URL (for download and print). */
export async function registrationQr(slug: string, medium = "poster") {
  const target = registrationQrTarget(slug, medium);
  const opts = { errorCorrectionLevel: "M" as const, margin: 2, color: { dark: "#0b0f19", light: "#ffffff" } };
  const [svg, png] = await Promise.all([QRCode.toString(target, { ...opts, type: "svg" }), QRCode.toDataURL(target, { ...opts, width: 1200 })]);
  return { target, svg, png, svgDataUrl: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}` };
}
