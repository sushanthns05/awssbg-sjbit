"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Clock, MapPin, Mic } from "lucide-react";
import { AGENDA_TYPE_LABELS, isAgendaType } from "@/lib/domain/agenda";
import { cn } from "@/lib/utils";

/** Plain, serialisable agenda slot for the client. */
export type AgendaView = {
  id: string;
  start: string;
  end: string;
  title: string;
  description: string | null;
  type: string;
  location: string | null;
  speaker: { id: string; name: string; organization: string | null } | null;
};

const timeFmt = (iso: string, tz: string) =>
  new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: tz }).format(new Date(iso)).toUpperCase();

const show = (s: string | null) => (s && !s.trim().startsWith("TODO") ? s : null);

/** Re-checks the clock every 30 s so the "happening now" slot moves on during the event. */
function useNow() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/**
 * Vertical timeline of an event's agenda, times in IST. On the event day the current slot is highlighted.
 * `compact` (home page) shows time, type and title only.
 */
export function AgendaTimeline({
  items,
  timezone = "Asia/Kolkata",
  compact = false,
  speakerPage = "",
}: {
  items: AgendaView[];
  timezone?: string;
  compact?: boolean;
  /** Page holding the speaker cards ("" = this page); links go to `${speakerPage}#speaker-<id>`. */
  speakerPage?: string;
}) {
  const now = useNow();
  const current = now === null ? null : items.find((a) => +new Date(a.start) <= now && now < +new Date(a.end))?.id;

  return (
    <ol className="relative space-y-3 before:absolute before:bottom-3 before:left-[11px] before:top-3 before:w-px before:bg-line sm:space-y-4">
      {items.map((a, i) => {
        const live = a.id === current;
        const label = isAgendaType(a.type) ? AGENDA_TYPE_LABELS[a.type] : a.type;
        const quiet = a.type === "BREAK";
        return (
          <motion.li
            key={a.id}
            initial={{ opacity: 0, x: -12 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: "-40px" }}
            transition={{ duration: 0.45, delay: Math.min(i * 0.05, 0.4), ease: [0.22, 1, 0.36, 1] }}
            className="relative pl-10"
            aria-current={live ? "time" : undefined}
          >
            <span
              className={cn(
                "absolute left-0 top-4 grid h-6 w-6 place-items-center rounded-full border-2 bg-bg",
                live ? "border-brand" : quiet ? "border-line" : "border-brand/60",
              )}
              aria-hidden
            >
              <span className={cn("h-2 w-2 rounded-full", live ? "animate-pulse bg-brand" : quiet ? "bg-line" : "bg-brand/60")} />
            </span>
            <div
              className={cn(
                "rounded-2xl border p-4 transition-colors sm:p-5",
                live ? "border-brand bg-brand/10 shadow-[0_0_0_1px_rgba(255,153,0,.25)]" : quiet ? "border-dashed border-line bg-transparent" : "glass",
              )}
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="flex items-center gap-1.5 font-mono text-sm text-accent">
                  <Clock className="h-3.5 w-3.5" aria-hidden />
                  {timeFmt(a.start, timezone)} – {timeFmt(a.end, timezone)}
                  <span className="sr-only"> IST</span>
                </p>
                <span className="rounded-full border border-line px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-muted">{label}</span>
                {live && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-ink">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink" aria-hidden /> Happening now
                  </span>
                )}
              </div>
              <p className={cn("mt-2 font-semibold", compact ? "text-base" : "text-lg")}>{a.title}</p>
              {!compact && show(a.description) && <p className="mt-1.5 text-sm leading-relaxed text-muted">{show(a.description)}</p>}
              {!compact && (a.speaker || show(a.location)) && (
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
                  {a.speaker && (
                    <Link href={`${speakerPage}#speaker-${a.speaker.id}`} className="inline-flex items-center gap-1.5 hover:text-fg">
                      <Mic className="h-3.5 w-3.5 text-accent" aria-hidden />
                      {a.speaker.name}
                      {a.speaker.organization && !a.speaker.organization.startsWith("TODO") ? `, ${a.speaker.organization}` : ""}
                    </Link>
                  )}
                  {show(a.location) && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-accent" aria-hidden />
                      {show(a.location)}
                    </span>
                  )}
                </div>
              )}
            </div>
          </motion.li>
        );
      })}
    </ol>
  );
}
