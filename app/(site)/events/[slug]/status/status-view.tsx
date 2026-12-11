"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowUpRight, CalendarPlus, Check, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { JOURNEY, journeyIndex, statusMeta, type Status } from "@/lib/domain/status";
import { formatDate, formatDateTime, formatTime } from "@/lib/format";
import { apiUrl, cn } from "@/lib/utils";
import type { StatusView } from "@/lib/domain/status-view";
import { LookupForm } from "./lookup-form";
import { OfferCard, ReleaseSeat } from "./waitlist-cards";

/** Statuses whose page refreshes itself (waitlist position, offer countdown) without a reload. */
const LIVE_STATUSES = new Set(["WAITLISTED", "OFFERED"]);
const POLL_MS = 30_000;

type Load = { state: "idle" } | { state: "loading"; slow: boolean } | { state: "error"; message: string } | { state: "ok"; view: StatusView };

/** Applicant status page. Reads the private token from ?t= and loads the status from the backend. */
export function StatusPanel() {
  const params = useSearchParams();
  const token = params.get("t");
  const claim = params.get("claim");
  const [load, setLoad] = useState<Load>({ state: "idle" });
  const [notice, setNotice] = useState<string | null>(null);
  const shown = useRef<string | null>(null);
  if (load.state === "ok") shown.current = load.view.status;

  /** Quiet refresh: keeps the current view on screen and only swaps in the new data. */
  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      const r = await fetch(apiUrl(`/api/status/view?t=${encodeURIComponent(token)}`), { cache: "no-store" });
      if (!r.ok) return;
      const view = (await r.json()) as StatusView;
      const before = shown.current;
      if (before && before !== view.status) {
        setNotice(
          view.status === "CONFIRMED"
            ? "Seat claimed — you're confirmed. Your QR ticket is below and in your email."
            : view.status === "APPROVED"
              ? "Seat claimed. One more step: RSVP on Meetup to be confirmed."
              : view.status === "CANCELLED" && view.releasedAt
                ? "Your seat has been released. Thanks for letting us know."
                : `Your status changed to "${statusMeta[view.status as Status]?.label ?? view.status}".`,
        );
      }
      setLoad({ state: "ok", view });
    } catch {
      /* offline for a moment: the next poll tries again */
    }
  }, [token]);

  const liveStatus = load.state === "ok" && LIVE_STATUSES.has(load.view.status);
  useEffect(() => {
    if (!liveStatus) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [liveStatus, refresh]);

  useEffect(() => {
    if (!token) return setLoad({ state: "idle" });
    let alive = true;
    setLoad({ state: "loading", slow: false });
    const slow = setTimeout(() => alive && setLoad({ state: "loading", slow: true }), 4000);
    fetch(apiUrl(`/api/status/view?t=${encodeURIComponent(token)}`), { cache: "no-store" })
      .then(async (r) => {
        const body = await r.json().catch(() => ({}));
        if (!alive) return;
        setLoad(r.ok ? { state: "ok", view: body as StatusView } : { state: "error", message: body.error ?? "Could not load your status." });
      })
      .catch(() => alive && setLoad({ state: "error", message: "Could not reach the server. Please try again in a minute." }))
      .finally(() => clearTimeout(slow));
    return () => {
      alive = false;
      clearTimeout(slow);
    };
  }, [token]);

  if (load.state === "ok") {
    return (
      <>
        <p aria-live="polite" className={notice ? "mt-8 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm font-medium" : "sr-only"}>{notice}</p>
        <StatusDetails v={load.view} token={token!} claim={claim} onChanged={refresh} />
      </>
    );
  }
  if (load.state === "loading") {
    return (
      <div className="glass mt-8 flex items-center gap-3 p-6 text-muted" role="status">
        <Loader2 className="h-5 w-5 animate-spin" />
        {load.slow ? "Waking up the server — this can take up to a minute after a quiet period…" : "Loading your application…"}
      </div>
    );
  }
  return (
    <div className="mt-8 max-w-lg space-y-4">
      {load.state === "error" && <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm">{load.message} You can look up your application below.</p>}
      <p className="text-muted">Enter the email you applied with and your application code.</p>
      <LookupForm />
    </div>
  );
}

function StatusDetails({ v, token, claim, onChanged }: { v: StatusView; token: string; claim: string | null; onChanged: () => void }) {
  const status = v.status as Status;
  const meta = statusMeta[status];
  const step = journeyIndex(status);
  const e = v.event;
  const d = (s: string | null) => (s ? formatDateTime(new Date(s)) : "");

  return (
    <div className="mt-8 space-y-6">
      <div className="glass flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <p className="label-mono">Hi {v.firstName}</p>
          <p className="mt-1 font-mono text-lg font-semibold">{v.applicationCode}</p>
        </div>
        <Badge tone={meta.tone} className="px-4 py-1.5 text-sm">{meta.label}</Badge>
      </div>

      <ol className="glass grid gap-0 p-6 sm:grid-cols-4 sm:p-8" aria-label="Application progress">
        {JOURNEY.map((j, i) => {
          const done = step >= i && step !== -1;
          const current = step === i;
          const approvedNow = current && status === "APPROVED";
          return (
            <li key={j.status} aria-current={current ? "step" : undefined} className="relative flex gap-4 pb-6 last:pb-0 sm:flex-col sm:gap-3 sm:pb-0 sm:pr-4">
              {i < JOURNEY.length - 1 && (
                <span className={cn("absolute left-[15px] top-8 h-[calc(100%-2rem)] w-0.5 sm:left-8 sm:top-[15px] sm:h-0.5 sm:w-[calc(100%-2rem)]", step > i ? "bg-emerald-500" : "bg-line")} aria-hidden />
              )}
              <span className={cn("relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 text-sm font-bold", done ? "border-emerald-500 bg-emerald-500 text-white" : "border-line bg-bg text-muted", approvedNow && "border-brand bg-brand text-ink")}>
                {done && !approvedNow ? <Check className="h-4 w-4" /> : i + 1}
              </span>
              <div>
                <p className={cn("font-semibold", !done && "text-muted")}>{j.title}</p>
                <p className="text-xs text-muted">{[d(v.createdAt), step >= 1 ? d(v.approvedAt) : "", step >= 2 ? d(v.confirmedAt) : "", d(v.checkedInAt)][i]}</p>
              </div>
            </li>
          );
        })}
      </ol>

      <p className="text-muted">{meta.help}{v.statusReason ? ` Reason: ${v.statusReason}.` : ""}</p>

      {status === "WAITLISTED" && v.waitlist && (
        <div className="glass flex items-center gap-5 p-6">
          <p className="font-display text-5xl font-semibold tabular-nums text-amber-600 dark:text-amber-300">#{v.waitlist.position}</p>
          <div>
            <p className="font-semibold">Your place on the waitlist</p>
            <p className="mt-1 text-sm text-muted">
              You&apos;re #{v.waitlist.position} on the waitlist ({v.waitlist.size} waiting
              {v.waitlist.position > 1 ? `, ${v.waitlist.position - 1} ahead of you` : ", you're next"}). Seats are offered in the order people applied; when one opens up for you, a Claim button appears on this page. This updates
              automatically.
            </p>
          </div>
        </div>
      )}

      {status === "OFFERED" && <OfferCard v={v} claimFromLink={claim} onChanged={onChanged} />}

      {status === "APPROVED" && (
        <div className="rounded-2xl border-2 border-brand bg-brand/10 p-6 sm:p-8">
          <p className="flex items-start gap-3 text-xl font-semibold">
            <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-accent" />
            Step 2: Complete your Meetup RSVP
          </p>
          <p className="mt-2 pl-9 text-muted">
            Your seat is held, but <strong className="text-fg">you are not confirmed until you RSVP on Meetup</strong>
            {v.meetupDeadline ? ` by ${d(v.meetupDeadline)} IST` : ""}. Use <strong className="text-fg">{v.meetupIdentifier}</strong> so we can match you.
          </p>
          <div className="mt-5 pl-9">
            <Button asChild size="lg">
              <a href={e.meetupUrl} target="_blank" rel="noopener noreferrer">RSVP on Meetup now <ArrowUpRight className="h-4 w-4" /></a>
            </Button>
            <p className="mt-3 text-xs text-muted">Already RSVP&apos;d? The team verifies RSVPs in batches — this page updates once you&apos;re matched.</p>
          </div>
        </div>
      )}

      {(status === "PENDING_REVIEW" || status === "WAITLISTED") && e.registrationOpen && (
        <div className="glass p-6">
          <p className="font-semibold">Get ahead: RSVP on Meetup now</p>
          <p className="mt-1 text-sm text-muted">
            {v.meetupVerified
              ? "Your Meetup RSVP is already verified. You'll be confirmed automatically if your seat is approved."
              : "If you RSVP now, you'll be confirmed automatically the moment your seat is approved."}
          </p>
          {!v.meetupVerified && (
            <Button asChild variant="secondary" className="mt-4"><a href={e.meetupUrl} target="_blank" rel="noopener noreferrer">Open Meetup <ArrowUpRight className="h-4 w-4" /></a></Button>
          )}
        </div>
      )}

      {v.qr && (
        <div className="grid gap-6 rounded-2xl border-2 border-emerald-500/60 bg-emerald-500/5 p-6 sm:grid-cols-[auto_1fr] sm:p-8">
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL from the API */}
          <img src={v.qr} alt={`QR ticket for ${v.firstName}`} width={240} height={240} className="mx-auto rounded-2xl bg-white p-2" />
          <div>
            <p className="flex items-center gap-2 text-xl font-semibold"><ShieldCheck className="h-6 w-6 text-emerald-500" /> {status === "CHECKED_IN" ? "Checked in" : "Your entry ticket"}</p>
            <p className="mt-2 text-muted">Show this QR code at the entrance with your college ID. Screenshots work too.</p>
            <ul className="mt-4 space-y-1 text-sm">
              <li><strong>{e.title}</strong></li>
              <li>{formatDate(new Date(e.startsAt))}, {formatTime(new Date(e.startsAt))} – {formatTime(new Date(e.endsAt))} IST</li>
              <li>{e.venue}</li>
            </ul>
            <Button asChild variant="secondary" className="mt-5"><a href={apiUrl(`/api/events/${e.slug}/ics`)}><CalendarPlus className="h-4 w-4" /> Add to calendar</a></Button>
          </div>
        </div>
      )}

      {v.canRelease && <ReleaseSeat token={token} onChanged={onChanged} />}

      <p className="rounded-xl border border-line bg-fg/[0.03] p-4 text-sm text-muted">
        <strong className="text-fg">Entry rule:</strong> only attendees whose status is <strong className="text-fg">Confirmed</strong> may enter the venue. Confirmed = application approved on this site <em>and</em> Meetup RSVP verified.
      </p>
    </div>
  );
}
