"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";
import Link from "next/link";
import { AlertTriangle, Camera, CameraOff, CheckCircle2, Loader2, Search, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { statusMeta, type Status } from "@/lib/domain/status";
import type { CheckInResult } from "@/lib/services/registrations";

type Hit = { id: string; fullName: string; applicationCode: string; collegeName: string; status: string };
type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };
/** A check-in answer from the server, or "we couldn't ask" (network, expired login): never a verdict on the attendee. */
type Shown = CheckInResult | { ok: false; problem: true; reason: string; signIn?: boolean };
type Outcome = "answered" | "failed";

/** How long a ticket must be out of view before the scanner reads it again. */
const SAME_TICKET_MS = 4000;
/** After a network failure, retry a ticket still in view this soon. */
const RETRY_MS = 2500;

/** People waiting at the venue who can be let into a free seat (see ADMITTABLE in lib/services/registrations). */
const ADMITTABLE = new Set(["WAITLISTED", "OFFERED", "EXPIRED", "NO_SHOW"]);

/** Where the console sends scans and searches, and where to sign in again: Admin → Check-in or the door page (/checkin). */
const ENDPOINTS = {
  admin: { checkIn: "/api/admin/checkin", search: "/api/admin/checkin/search", signIn: "/admin/login" },
  door: { checkIn: "/api/checkin", search: "/api/checkin/search", signIn: "/checkin/login" },
} as const;

export function CheckInConsole({ eventId, freeSeats, mode = "admin" }: { eventId: string; freeSeats: number; mode?: keyof typeof ENDPOINTS }) {
  const endpoints = ENDPOINTS[mode];
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const busyRef = useRef(false);
  // The last ticket read. While `hold` is set, every sighting pushes `until` forward, so a ticket held
  // in front of the camera is checked in once and never re-sent (which would flip ALLOW ENTRY to "Already checked in").
  const lastRef = useRef<{ v: string; until: number; hold: boolean }>({ v: "", until: 0, hold: false });
  const [camera, setCamera] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [result, setResult] = useState<Shown | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);

  const submit = useCallback(
    async (payload: { token?: string; id?: string; admit?: boolean }): Promise<Outcome> => {
      if (busyRef.current) return "failed";
      busyRef.current = true;
      setBusy(true);
      try {
        let res: Response;
        let body: { ok?: boolean; error?: string; code?: string } & Record<string, unknown>;
        try {
          res = await fetch(endpoints.checkIn, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ eventId, ...payload }) });
          body = await res.json();
        } catch {
          setResult({ ok: false, problem: true, reason: "No connection to the server, so this ticket was not checked. Check the internet and scan again." });
          navigator.vibrate?.([200]);
          return "failed";
        }
        if (res.ok) {
          setResult(body as CheckInResult);
        } else if (res.status === 400) {
          setResult({ ok: false, reason: "This QR code is not an event ticket." });
        } else if (res.status === 401 || res.status === 403) {
          setResult({ ok: false, problem: true, signIn: true, reason: "Your login has expired, so this ticket was not checked. Sign in again, then scan it again." });
          return "failed";
        } else {
          setResult({ ok: false, problem: true, reason: `${body.error ?? "The server could not check this ticket."} Scan it again in a moment.` });
          return "failed";
        }
        navigator.vibrate?.(res.ok && body.ok ? 80 : [60, 60, 60]);
        router.refresh();
        return "answered";
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [eventId, router, endpoints.checkIn],
  );

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamera(false);
  }, []);

  useEffect(() => {
    if (!camera) return;
    let raf = 0;
    let cancelled = false;
    const Ctor = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
    const detector = Ctor ? new Ctor({ formats: ["qr_code"] }) : null;

    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        const v = videoRef.current!;
        v.srcObject = stream;
        await v.play();
        const scan = async () => {
          if (cancelled) return;
          try {
            if (v.readyState >= 2 && !busyRef.current) {
              let value: string | null = null;
              if (detector) {
                value = (await detector.detect(v).catch(() => []))[0]?.rawValue ?? null;
              } else {
                const c = canvasRef.current!;
                c.width = v.videoWidth;
                c.height = v.videoHeight;
                const ctx = c.getContext("2d", { willReadFrequently: true })!;
                ctx.drawImage(v, 0, 0);
                value = jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data ?? null;
              }
              const last = lastRef.current;
              if (value && value === last.v && Date.now() < last.until) {
                if (last.hold) last.until = Date.now() + SAME_TICKET_MS;
              } else if (value) {
                lastRef.current = { v: value, until: Infinity, hold: true };
                const outcome = await submit({ token: value });
                lastRef.current =
                  outcome === "answered" ? { v: value, until: Date.now() + SAME_TICKET_MS, hold: true } : { v: value, until: Date.now() + RETRY_MS, hold: false };
              }
            }
          } catch {
            /* a bad frame must never stop the scanner */
          }
          if (!cancelled) raf = requestAnimationFrame(scan);
        };
        scan();
      } catch {
        setCamError("Camera unavailable. Allow camera access (HTTPS required on phones) or use manual search.");
        setCamera(false);
      }
    })();
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [camera, submit]);

  useEffect(() => {
    if (q.trim().length < 2) return setHits([]);
    const id = setTimeout(async () => {
      const res = await fetch(`${endpoints.search}?event=${encodeURIComponent(eventId)}&q=${encodeURIComponent(q)}`);
      if (res.ok) setHits((await res.json()).results);
    }, 250);
    return () => clearTimeout(id);
  }, [q, eventId, result, endpoints.search]);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <div className="glass relative aspect-square overflow-hidden sm:aspect-video">
          <video ref={videoRef} className={camera ? "h-full w-full object-cover" : "hidden"} playsInline muted />
          <canvas ref={canvasRef} className="hidden" />
          {camera ? (
            <div className="pointer-events-none absolute inset-0 grid place-items-center"><div className="h-2/3 w-2/3 max-w-xs rounded-3xl border-4 border-brand/80 sm:aspect-square sm:h-3/4 sm:w-auto" /></div>
          ) : (
            <div className="grid h-full place-items-center p-6 text-center">
              <div>
                <Camera className="mx-auto h-10 w-10 text-muted" />
                <p className="mt-3 text-muted">Scan attendees&apos; QR tickets with this device&apos;s camera.</p>
                {camError && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{camError}</p>}
              </div>
            </div>
          )}
        </div>
        <Button size="lg" className="w-full" variant={camera ? "secondary" : "primary"} onClick={() => (camera ? stop() : (setCamError(null), setCamera(true)))}>
          {camera ? <><CameraOff className="h-5 w-5" /> Stop camera</> : <><Camera className="h-5 w-5" /> Start scanner</>}
        </Button>
      </div>

      <div className="space-y-4">
        <div aria-live="assertive" className="fixed inset-x-3 bottom-3 z-50 lg:static">
          {busy && !result && <div className="glass grid h-48 place-items-center"><Loader2 className="h-8 w-8 animate-spin" /></div>}
          {result && "problem" in result && (
            <div className="w-full rounded-3xl bg-amber-500 p-8 text-left text-black shadow-xl">
              <div className="flex items-center gap-3">
                <AlertTriangle className="h-12 w-12" />
                <span className="text-3xl font-bold">NOT CHECKED</span>
              </div>
              <p className="mt-2 text-lg">{result.reason}</p>
              <p className="mt-1 text-sm">This is not a problem with the attendee&apos;s ticket.</p>
              <div className="mt-4 flex flex-wrap gap-3">
                {result.signIn && (
                  <Link href={endpoints.signIn} target="_blank" className="rounded-full bg-black px-4 py-2 text-sm font-semibold text-white">Sign in again (new tab)</Link>
                )}
                <button type="button" onClick={() => setResult(null)} className="rounded-full border border-black/40 px-4 py-2 text-sm font-semibold">Clear</button>
              </div>
            </div>
          )}
          {result && !("problem" in result) && (
            <button type="button" onClick={() => setResult(null)} className={`w-full rounded-3xl p-8 text-left text-white shadow-xl transition ${result.ok ? "bg-emerald-600" : "bg-red-600"}`}>
              <div className="flex items-center gap-3">
                {result.ok ? <CheckCircle2 className="h-12 w-12" /> : <XCircle className="h-12 w-12" />}
                <span className="text-3xl font-bold">{result.ok ? "ALLOW ENTRY" : "DO NOT ADMIT"}</span>
              </div>
              {"name" in result && result.name && <p className="mt-4 text-2xl font-semibold">{result.name}</p>}
              {result.ok ? <p className="mt-1 text-white/90">{result.college} · {result.code}{result.admitted ? " · admitted from the waitlist" : ""}</p> : <p className="mt-2 text-lg text-white/95">{result.reason}</p>}
              <p className="mt-4 text-xs text-white/75">Tap to clear</p>
            </button>
          )}
        </div>

        <div className="glass p-4">
          <label htmlFor="ci-search" className="flex items-center gap-2 text-sm font-medium"><Search className="h-4 w-4" /> Manual search</label>
          <input id="ci-search" className="field mt-2" placeholder="Name, email, code, USN or phone" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
          <ul className="mt-3 divide-y divide-line">
            {hits.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{h.fullName}</p>
                  <p className="truncate text-xs text-muted">{h.applicationCode} · {h.collegeName}</p>
                  <Badge tone={statusMeta[h.status as Status]?.tone ?? "neutral"} className="mt-1">{statusMeta[h.status as Status]?.label ?? h.status}</Badge>
                </div>
                {ADMITTABLE.has(h.status) ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy || freeSeats === 0}
                    title={freeSeats === 0 ? "No free seats right now" : undefined}
                    onClick={() => window.confirm(`Admit ${h.fullName} into a free seat? They are not confirmed; this uses one of the ${freeSeats} free seat(s).`) && submit({ id: h.id, admit: true })}
                  >
                    Admit (free seat)
                  </Button>
                ) : (
                  <Button size="sm" variant={h.status === "CONFIRMED" ? "success" : "secondary"} disabled={busy} onClick={() => submit({ id: h.id })}>Check in</Button>
                )}
              </li>
            ))}
            {q.trim().length >= 2 && hits.length === 0 && <li className="py-3 text-sm text-muted">No matches.</li>}
          </ul>
        </div>
      </div>
    </div>
  );
}
