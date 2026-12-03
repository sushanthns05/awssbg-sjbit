"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";
import { Camera, CameraOff, CheckCircle2, Loader2, Search, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { statusMeta, type Status } from "@/lib/domain/status";
import type { CheckInResult } from "@/lib/services/registrations";

type Hit = { id: string; fullName: string; applicationCode: string; collegeName: string; status: string };
type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };

export function CheckInConsole({ eventId }: { eventId: string }) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const busyRef = useRef(false);
  const lastRef = useRef<{ v: string; t: number }>({ v: "", t: 0 });
  const [camera, setCamera] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [result, setResult] = useState<CheckInResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);

  const submit = useCallback(
    async (payload: { token?: string; id?: string }) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      try {
        const res = await fetch("/api/admin/checkin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ eventId, ...payload }) });
        const body = await res.json();
        setResult(res.ok ? body : { ok: false, reason: body.error ?? "Check-in failed" });
        if (navigator.vibrate) navigator.vibrate(res.ok && body.ok ? 80 : [60, 60, 60]);
        router.refresh();
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [eventId, router],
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
            const now = Date.now();
            if (value && !(value === lastRef.current.v && now - lastRef.current.t < 4000)) {
              lastRef.current = { v: value, t: now };
              await submit({ token: value });
            }
          }
          raf = requestAnimationFrame(scan);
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
      const res = await fetch(`/api/admin/checkin/search?event=${eventId}&q=${encodeURIComponent(q)}`);
      if (res.ok) setHits((await res.json()).results);
    }, 250);
    return () => clearTimeout(id);
  }, [q, eventId, result]);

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
          {result && (
            <button type="button" onClick={() => setResult(null)} className={`w-full rounded-3xl p-8 text-left text-white shadow-xl transition ${result.ok ? "bg-emerald-600" : "bg-red-600"}`}>
              <div className="flex items-center gap-3">
                {result.ok ? <CheckCircle2 className="h-12 w-12" /> : <XCircle className="h-12 w-12" />}
                <span className="text-3xl font-bold">{result.ok ? "ALLOW ENTRY" : "DO NOT ADMIT"}</span>
              </div>
              {"name" in result && result.name && <p className="mt-4 text-2xl font-semibold">{result.name}</p>}
              {result.ok ? <p className="mt-1 text-white/90">{result.college} · {result.code}</p> : <p className="mt-2 text-lg text-white/95">{result.reason}</p>}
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
                <Button size="sm" variant={h.status === "CONFIRMED" ? "success" : "secondary"} disabled={busy} onClick={() => submit({ id: h.id })}>Check in</Button>
              </li>
            ))}
            {q.trim().length >= 2 && hits.length === 0 && <li className="py-3 text-sm text-muted">No matches.</li>}
          </ul>
        </div>
      </div>
    </div>
  );
}
