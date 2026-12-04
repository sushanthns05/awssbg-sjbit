import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Clock, Download, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PrintButton } from "@/components/events/print-button";
import { getPublicSnapshot } from "@/lib/public-data";
import { registrationQr } from "@/lib/promo-qr";
import { venueLine } from "@/lib/domain/event";
import { formatDate, formatTime } from "@/lib/format";
import { site } from "@/content/site";

export const revalidate = 3600;

type Props = { params: Promise<{ slug: string }> };

const registrable = async () => (await getPublicSnapshot()).events.filter((e) => e.hasRegistration);

export async function generateStaticParams() {
  return (await registrable()).map((e) => ({ slug: e.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const e = (await registrable()).find((x) => x.slug === slug);
  return { title: e ? `Registration QR · ${e.title}` : "Registration QR", robots: { index: false, follow: false } };
}

/**
 * Promo "Registration QR" for posters: links to the register form with ?utm_source=qr&utm_medium=poster.
 * Not the attendee ticket QR (that one is personal and comes with the confirmation email).
 */
export default async function RegistrationQrPage({ params }: Props) {
  const { slug } = await params;
  const event = (await registrable()).find((e) => e.slug === slug);
  if (!event) notFound();
  const qr = await registrationQr(event.slug);
  const shortUrl = qr.target.replace(/^https?:\/\//, "").replace(/\?.*$/, "");

  return (
    <div className="container max-w-4xl pb-20 pt-32 sm:pt-40 print:max-w-none print:p-0">
      <div className="mb-8 print:hidden">
        <p className="label-mono !text-accent">Registration QR · for posters</p>
        <h1 className="mt-3 text-3xl font-semibold sm:text-4xl">Promo QR for {event.title}</h1>
        <p className="mt-3 max-w-2xl text-muted">
          Opens the registration form. Scans are counted as <code className="rounded bg-fg/10 px-1.5 py-0.5 text-sm">utm_source=qr</code> on the admin
          overview. This is not an entry ticket: attendees get their own ticket QR after they are confirmed.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild>
            <a href={qr.png} download={`${event.slug}-registration-qr.png`}>
              <Download className="h-4 w-4" /> PNG
            </a>
          </Button>
          <Button asChild variant="secondary">
            <a href={qr.svgDataUrl} download={`${event.slug}-registration-qr.svg`}>
              <Download className="h-4 w-4" /> SVG
            </a>
          </Button>
          <PrintButton />
          <Button asChild variant="ghost">
            <Link href={`/events/${event.slug}`}>Back to the event</Link>
          </Button>
        </div>
      </div>

      {/* The poster: on screen a white card, in print a full A4 page. */}
      <section
        aria-label="Registration QR poster"
        className="mx-auto flex max-w-xl flex-col items-center rounded-3xl bg-white p-8 text-center text-[#0b0f19] shadow-2xl sm:p-12 print:h-[270mm] print:max-w-none print:justify-center print:rounded-none print:p-0 print:shadow-none"
      >
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#b45309] print:text-sm">Registration QR</p>
        <h2 className="mt-3 text-3xl font-bold leading-tight sm:text-4xl print:text-5xl">{event.title}</h2>
        <p className="mt-2 text-sm text-[#374151] print:text-lg">{site.name}</p>
        <div className="mt-6 w-full max-w-sm print:mt-10 print:max-w-[120mm]" role="img" aria-label={`QR code linking to ${shortUrl}`} dangerouslySetInnerHTML={{ __html: qr.svg }} />
        <p className="mt-4 text-lg font-semibold print:mt-8 print:text-2xl">Scan to register</p>
        <p className="mt-1 break-all font-mono text-xs text-[#4b5563] print:text-sm">{shortUrl}</p>
        <ul className="mt-6 space-y-1.5 text-sm text-[#1f2937] print:mt-10 print:space-y-3 print:text-xl">
          <li className="flex items-center justify-center gap-2"><CalendarDays className="h-4 w-4 print:h-6 print:w-6" aria-hidden />{formatDate(event.startsAt)}</li>
          <li className="flex items-center justify-center gap-2"><Clock className="h-4 w-4 print:h-6 print:w-6" aria-hidden />{formatTime(event.startsAt)} – {formatTime(event.endsAt)} IST</li>
          <li className="flex items-center justify-center gap-2"><MapPin className="h-4 w-4 shrink-0 print:h-6 print:w-6" aria-hidden />{venueLine(event)}</li>
        </ul>
        <p className="mt-6 max-w-sm text-xs text-[#4b5563] print:mt-10 print:max-w-[150mm] print:text-base">
          Entry is only for Confirmed attendees: apply with this form, then RSVP on Meetup.
        </p>
      </section>
    </div>
  );
}
