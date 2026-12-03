import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { AlertTriangle, ArrowLeft, ArrowUpRight, CalendarPlus, Check, ShieldCheck } from "lucide-react";
import { Section } from "@/components/ui/section";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getEventBySlug } from "@/lib/repo/events";
import { findByStatusToken } from "@/lib/repo/registrations";
import { JOURNEY, journeyIndex, statusMeta, type Status } from "@/lib/domain/status";
import { registrationState } from "@/lib/domain/event";
import { formatDate, formatDateTime, formatTime } from "@/lib/format";
import { site } from "@/content/site";
import { cn } from "@/lib/utils";
import { LookupForm } from "./lookup-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Application status", robots: { index: false, follow: false } };

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ t?: string }> };

export default async function StatusPage({ params, searchParams }: Props) {
  const [{ slug }, { t }] = await Promise.all([params, searchParams]);
  const event = await getEventBySlug(slug);
  if (!event || !event.published) notFound();
  const reg = t && t.length < 100 ? await findByStatusToken(t) : null;
  const valid = reg && reg.eventId === event.id ? reg : null;

  return (
    <Section className="max-w-4xl pt-28 sm:pt-36">
      <Link href={`/events/${event.slug}`} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
        <ArrowLeft className="h-4 w-4" /> {event.title}
      </Link>
      <h1 className="mt-6 text-4xl font-semibold sm:text-5xl">Your application</h1>

      {!valid ? (
        <div className="mt-8 max-w-lg space-y-4">
          {t && <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm">That status link is invalid or expired. Look up your application below.</p>}
          <p className="text-muted">Enter the email you applied with and your application code.</p>
          <LookupForm />
        </div>
      ) : (
        <StatusView reg={valid} />
      )}
    </Section>
  );
}

async function StatusView({ reg }: { reg: NonNullable<Awaited<ReturnType<typeof findByStatusToken>>> }) {
  const status = reg.status as Status;
  const meta = statusMeta[status];
  const step = journeyIndex(status);
  const e = reg.event;
  const meetupUrl = e.meetupUrl ?? site.meetupUrl;
  const hasTicket = (status === "CONFIRMED" || status === "CHECKED_IN") && reg.ticketToken;
  const qr = hasTicket ? await QRCode.toDataURL(reg.ticketToken!, { width: 520, margin: 2, errorCorrectionLevel: "M" }) : null;

  return (
    <div className="mt-8 space-y-6">
      <div className="glass flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <p className="label-mono">Hi {reg.fullName.split(" ")[0]}</p>
          <p className="mt-1 font-mono text-lg font-semibold">{reg.applicationCode}</p>
        </div>
        <Badge tone={meta.tone} className="px-4 py-1.5 text-sm">{meta.label}</Badge>
      </div>

      {/* Timeline */}
      <ol className="glass grid gap-0 p-6 sm:grid-cols-4 sm:p-8" aria-label="Application progress">
        {JOURNEY.map((j, i) => {
          const done = step >= i && step !== -1;
          const current = step === i;
          return (
            <li key={j.status} aria-current={current ? "step" : undefined} className="relative flex gap-4 pb-6 last:pb-0 sm:flex-col sm:gap-3 sm:pb-0 sm:pr-4">
              {i < JOURNEY.length - 1 && (
                <span className={cn("absolute left-[15px] top-8 h-[calc(100%-2rem)] w-0.5 sm:left-8 sm:top-[15px] sm:h-0.5 sm:w-[calc(100%-2rem)]", step > i ? "bg-emerald-500" : "bg-line")} aria-hidden />
              )}
              <span className={cn("relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 text-sm font-bold", done ? "border-emerald-500 bg-emerald-500 text-white" : "border-line bg-bg text-muted", current && status === "APPROVED" && "border-brand bg-brand text-ink")}>
                {done && !(current && status === "APPROVED") ? <Check className="h-4 w-4" /> : i + 1}
              </span>
              <div>
                <p className={cn("font-semibold", !done && "text-muted")}>{j.title}</p>
                <p className="text-xs text-muted">
                  {i === 0 && formatDateTime(reg.createdAt)}
                  {i === 1 && reg.approvedAt && step >= 1 && formatDateTime(reg.approvedAt)}
                  {i === 2 && reg.confirmedAt && step >= 2 && formatDateTime(reg.confirmedAt)}
                  {i === 3 && reg.checkedInAt && formatDateTime(reg.checkedInAt)}
                </p>
              </div>
            </li>
          );
        })}
      </ol>

      <p className="text-muted">{meta.help}{reg.statusReason && status === "CANCELLED" ? ` Reason: ${reg.statusReason}.` : ""}</p>

      {status === "APPROVED" && (
        <div className="rounded-2xl border-2 border-brand bg-brand/10 p-6 sm:p-8">
          <p className="flex items-start gap-3 text-xl font-semibold">
            <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-accent" />
            Step 2: Complete your Meetup RSVP
          </p>
          <p className="mt-2 pl-9 text-muted">
            Your seat is held, but <strong className="text-fg">you are not confirmed until you RSVP on Meetup</strong>
            {e.meetupConfirmHours && reg.approvedAt ? ` by ${formatDateTime(new Date(reg.approvedAt.getTime() + e.meetupConfirmHours * 3_600_000))} IST` : ""}. Use{" "}
            <strong className="text-fg">{reg.meetupIdentifier}</strong> so we can match you.
          </p>
          <div className="mt-5 pl-9">
            <Button asChild size="lg">
              <a href={meetupUrl} target="_blank" rel="noopener noreferrer">RSVP on Meetup now <ArrowUpRight className="h-4 w-4" /></a>
            </Button>
            <p className="mt-3 text-xs text-muted">Already RSVP&apos;d? The team verifies RSVPs in batches — this page updates once you&apos;re matched.</p>
          </div>
        </div>
      )}

      {(status === "PENDING_REVIEW" || status === "WAITLISTED") && registrationState(e).open && (
        <div className="glass p-6">
          <p className="font-semibold">Get ahead: RSVP on Meetup now</p>
          <p className="mt-1 text-sm text-muted">
            {reg.meetupVerifiedAt
              ? "Your Meetup RSVP is already verified. You'll be confirmed automatically if your seat is approved."
              : "If you RSVP now, you'll be confirmed automatically the moment your seat is approved."}
          </p>
          {!reg.meetupVerifiedAt && (
            <Button asChild variant="secondary" className="mt-4"><a href={meetupUrl} target="_blank" rel="noopener noreferrer">Open Meetup <ArrowUpRight className="h-4 w-4" /></a></Button>
          )}
        </div>
      )}

      {qr && (
        <div className="grid gap-6 rounded-2xl border-2 border-emerald-500/60 bg-emerald-500/5 p-6 sm:grid-cols-[auto_1fr] sm:p-8">
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL generated on the server */}
          <img src={qr} alt={`QR ticket for ${reg.fullName}`} width={240} height={240} className="mx-auto rounded-2xl bg-white p-2" />
          <div>
            <p className="flex items-center gap-2 text-xl font-semibold"><ShieldCheck className="h-6 w-6 text-emerald-500" /> {status === "CHECKED_IN" ? "Checked in" : "Your entry ticket"}</p>
            <p className="mt-2 text-muted">Show this QR code at the entrance with your college ID. Screenshots work too.</p>
            <ul className="mt-4 space-y-1 text-sm">
              <li><strong>{e.title}</strong></li>
              <li>{formatDate(e.startsAt)}, {formatTime(e.startsAt)} – {formatTime(e.endsAt)} IST</li>
              <li>{e.venueDetail && !e.venueDetail.startsWith("TODO") ? `${e.venueDetail}, ` : ""}{e.venue}</li>
            </ul>
            <Button asChild variant="secondary" className="mt-5"><a href={`/api/events/${e.slug}/ics`}><CalendarPlus className="h-4 w-4" /> Add to calendar</a></Button>
          </div>
        </div>
      )}

      <p className="rounded-xl border border-line bg-fg/[0.03] p-4 text-sm text-muted">
        <strong className="text-fg">Entry rule:</strong> only attendees whose status is <strong className="text-fg">Confirmed</strong> may enter the venue. Confirmed = application approved on this site <em>and</em> Meetup RSVP verified.
      </p>
    </div>
  );
}
