import QRCode from "qrcode";
import { findByTicketToken } from "@/lib/repo/registrations";

/** PNG QR code for a confirmed ticket (used in emails, where data: images are often blocked). */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const reg = await findByTicketToken(token);
  if (!reg || !["CONFIRMED", "CHECKED_IN"].includes(reg.status)) return new Response("Not found", { status: 404 });
  const png = await QRCode.toBuffer(token, { width: 440, margin: 2, errorCorrectionLevel: "M" });
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=3600" } });
}
