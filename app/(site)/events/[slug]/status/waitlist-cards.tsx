"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Hourglass, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { apiUrl } from "@/lib/utils";
import type { StatusView } from "@/lib/domain/status-view";

/** POSTs JSON to the API; resolves with the body, or throws an Error with a message fit to show. */
async function post(path: string, payload: unknown): Promise<{ status?: string }> {
  let res: Response;
  try {
    res = await fetch(apiUrl(path), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  } catch {
    throw new Error("Couldn't reach the server. Check your connection and try again.");
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? "Something went wrong. Please try again.");
  return body;
}

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { h: Math.floor(s / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

/** Live countdown. The visible clock ticks every second; screen readers get a calm once-a-minute update. */
function Countdown({ until, onEnd }: { until: string; onEnd: () => void }) {
  const end = new Date(until).getTime();
  const [now, setNow] = useState(() => Date.now());
  const ended = useRef(false);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const left = end - now;
  useEffect(() => {
    if (left <= 0 && !ended.current) {
      ended.current = true;
      onEnd();
    }
  }, [left, onEnd]);
  const { h, m, s } = parts(left);
  const pad = (n: number) => String(n).padStart(2, "0");
  const spoken = left <= 0 ? "The offer has ended." : `${h ? `${h} hour${h === 1 ? "" : "s"} ` : ""}${m} minute${m === 1 ? "" : "s"} left to claim your seat.`;
  return (
    <>
      <p className="font-mono text-4xl font-semibold tabular-nums sm:text-5xl" role="timer" aria-hidden="true">
        {h > 0 && `${h}:`}
        {pad(m)}:{pad(s)}
      </p>
      <p className="sr-only" aria-live="polite" aria-atomic="true">{spoken}</p>
    </>
  );
}

/** Offered seat: countdown + "Claim my seat". Shows how the Meetup RSVP rule applies. */
export function OfferCard({ v, claimFromLink, onChanged }: { v: StatusView; claimFromLink: string | null; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const offer = v.offer;
  if (!offer) {
    return (
      <div className="glass p-6" role="status">
        <p className="font-semibold">This offer has ended</p>
        <p className="mt-1 text-sm text-muted">Refreshing your status…</p>
      </div>
    );
  }
  const claim = async () => {
    setBusy(true);
    setError(null);
    try {
      await post("/api/waitlist/claim", { claim: claimFromLink || offer.claimToken });
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not claim the seat.");
      onChanged();
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-labelledby="offer-title" className="rounded-2xl border-2 border-brand bg-brand/10 p-6 sm:p-8">
      <p id="offer-title" className="flex items-center gap-3 text-xl font-semibold">
        <Hourglass className="h-6 w-6 shrink-0 text-accent" aria-hidden /> A seat opened up for you
      </p>
      <p className="mt-2 text-muted">
        It&apos;s held for you until <strong className="text-fg">{formatDateTime(new Date(offer.expiresAt))} IST</strong>. If it isn&apos;t claimed by then, it goes to the next person on the waitlist.
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-x-8 gap-y-4">
        <div>
          <p className="label-mono">Time left</p>
          <Countdown until={offer.expiresAt} onEnd={onChanged} />
        </div>
        <Button size="lg" onClick={claim} disabled={busy} aria-describedby="offer-rsvp">
          {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : null}
          {busy ? "Claiming…" : "Claim my seat"}
        </Button>
      </div>
      {error && <p role="alert" className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm">{error}</p>}
      <div id="offer-rsvp" className="mt-5 rounded-xl border border-line bg-fg/[0.03] p-4 text-sm">
        {v.meetupVerified ? (
          <p>Your Meetup RSVP is already verified, so claiming <strong>confirms you straight away</strong> and your QR ticket appears here and in your email.</p>
        ) : (
          <>
            <p>
              <strong>One more step after claiming:</strong> RSVP to the event on Meetup using <strong>{v.meetupIdentifier}</strong>. Your seat is held after you claim it, but you&apos;re only
              confirmed (and get your QR ticket) once we verify the RSVP.
            </p>
            <Button asChild variant="secondary" size="sm" className="mt-3">
              <a href={v.event.meetupUrl} target="_blank" rel="noopener noreferrer">Open Meetup <ArrowUpRight className="h-4 w-4" aria-hidden /></a>
            </Button>
          </>
        )}
      </div>
    </section>
  );
}

/** "Can't make it? Release my seat", with a confirmation dialog. */
export function ReleaseSeat({ token, onChanged }: { token: string; onChanged: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const release = async () => {
    setBusy(true);
    setError(null);
    try {
      await post("/api/waitlist/release", { t: token, confirm: true });
      dialog.current?.close();
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not release the seat.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="glass flex flex-wrap items-center justify-between gap-4 p-6">
      <div>
        <p className="font-semibold">Can&apos;t make it?</p>
        <p className="mt-1 text-sm text-muted">Release your seat so someone on the waitlist can have it.</p>
      </div>
      <Button variant="secondary" onClick={() => (setError(null), dialog.current?.showModal())} aria-haspopup="dialog">Release my seat</Button>
      <dialog
        ref={dialog}
        aria-labelledby="release-title"
        aria-describedby="release-desc"
        className="w-[min(92vw,28rem)] rounded-2xl border border-line bg-bg p-6 text-fg shadow-2xl backdrop:bg-black/60"
      >
        <h2 id="release-title" className="text-xl font-semibold">Release your seat?</h2>
        <p id="release-desc" className="mt-2 text-sm text-muted">
          Your QR ticket stops working immediately and the seat is offered to the next person on the waitlist. <strong className="text-fg">This can&apos;t be undone</strong> online.
        </p>
        {error && <p role="alert" className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm">{error}</p>}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button variant="ghost" onClick={() => dialog.current?.close()} autoFocus disabled={busy}>Keep my seat</Button>
          <Button variant="danger" onClick={release} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Yes, release it
          </Button>
        </div>
      </dialog>
    </div>
  );
}
