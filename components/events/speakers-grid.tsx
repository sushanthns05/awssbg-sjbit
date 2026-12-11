"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, Clock, Sparkles, X } from "lucide-react";
import { GithubIcon, LinkedinIcon } from "@/components/site/brand-icons";
import { cn } from "@/lib/utils";

/** Plain, serialisable speaker for the client. */
export type SpeakerView = {
  id: string;
  name: string;
  role: string;
  organization: string | null;
  photo: string | null;
  bio: string | null;
  talkTitle: string | null;
  tags: string[];
  linkedin: string | null;
  github: string | null;
  featured: boolean;
  /** The agenda slot this speaker is linked to, if it is published. */
  slot: { start: string; end: string; title: string } | null;
};

const show = (s: string | null) => (s && !s.trim().startsWith("TODO") ? s : null);
const timeFmt = (iso: string, tz: string) =>
  new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: tz }).format(new Date(iso)).toUpperCase();
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

function Photo({ s, size, className }: { s: SpeakerView; size: number; className?: string }) {
  return s.photo ? (
    <Image src={s.photo} alt="" width={size} height={size} className={cn("aspect-square object-cover", className)} unoptimized={s.photo.startsWith("data:")} />
  ) : (
    <div className={cn("grid aspect-square place-items-center bg-brand/10 font-display text-3xl font-bold text-accent", className)} aria-hidden>
      {initials(s.name)}
    </div>
  );
}

/**
 * Speaker cards; the featured (keynote) speaker gets a larger card. Each card opens a dialog with the
 * bio, links and the speaker's agenda slot. Cards carry id="speaker-<id>" so agenda items can link to them.
 */
export function SpeakersGrid({ speakers, timezone = "Asia/Kolkata", agendaHref = "#agenda" }: { speakers: SpeakerView[]; timezone?: string; agendaHref?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<SpeakerView | null>(null);
  const openFor = (s: SpeakerView) => {
    setOpen(s);
    dialog.current?.showModal();
  };
  const affiliation = (s: SpeakerView) => [show(s.role), show(s.organization)].filter(Boolean).join(", ");

  // A short list sits centred instead of leaving an empty column at the end of the row.
  const cols = speakers.length + speakers.filter((s) => s.featured).length;
  const gridCols = cols <= 1 ? "max-w-md" : cols === 2 ? "max-w-4xl sm:grid-cols-2" : cols === 4 ? "max-w-5xl sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3";

  return (
    <>
      <ul className={cn("mx-auto grid gap-6", gridCols)}>
        {speakers.map((s, i) => (
          <motion.li
            key={s.id}
            id={`speaker-${s.id}`}
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-40px" }}
            transition={{ duration: 0.55, delay: Math.min(i * 0.1, 0.4), ease: [0.22, 1, 0.36, 1] }}
            className={cn("scroll-mt-28", s.featured && cols > 2 && "sm:col-span-2")}
          >
            {/* Gradient frame: a 1px border that lights up on hover. */}
            <div className="group relative h-full rounded-[1.75rem] bg-gradient-to-br from-brand/60 via-line/60 to-violet-glow/50 p-px transition duration-500 hover:from-brand hover:via-violet-glow/70 hover:to-cyan-glow hover:shadow-[0_24px_70px_-24px_rgba(255,153,0,0.45)]">
              <button
                type="button"
                onClick={() => openFor(s)}
                aria-haspopup="dialog"
                className={cn(
                  "noise relative flex h-full w-full gap-5 overflow-hidden rounded-[calc(1.75rem-1px)] bg-card p-5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand sm:p-6",
                  s.featured ? "flex-col sm:flex-row sm:items-center sm:gap-8" : "flex-col",
                )}
              >
                {/* Decoration */}
                <span className="pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-brand/20 blur-3xl transition duration-500 group-hover:bg-brand/30" aria-hidden />
                <span className="pointer-events-none absolute -bottom-20 -left-12 h-44 w-44 rounded-full bg-violet-glow/15 blur-3xl" aria-hidden />
                <span className="bg-grid pointer-events-none absolute inset-0 opacity-60 [mask-image:linear-gradient(to_bottom,#000,transparent_55%)]" aria-hidden />

                <div className={cn("relative shrink-0", s.featured ? "w-full sm:w-56" : "w-full")}>
                  {/* Photo with a glowing gradient ring and a soft fade at the bottom. */}
                  <div className="absolute -inset-1 rounded-[1.4rem] bg-gradient-to-tr from-brand via-violet-glow to-cyan-glow opacity-40 blur-md transition duration-500 group-hover:opacity-80" aria-hidden />
                  <div className="relative overflow-hidden rounded-[1.25rem] ring-1 ring-white/10">
                    <Photo s={s} size={s.featured ? 320 : 400} className="w-full transition duration-700 ease-out group-hover:scale-[1.04]" />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-ink/70 to-transparent" aria-hidden />
                    {show(s.organization) && (
                      <span className="absolute bottom-3 left-3 rounded-full border border-white/20 bg-ink/60 px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-white backdrop-blur-md">
                        {show(s.organization)}
                      </span>
                    )}
                  </div>
                  <span className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full border border-white/20 bg-ink/60 font-mono text-[11px] font-semibold text-brand backdrop-blur-md" aria-hidden>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                </div>

                <div className="relative min-w-0 flex-1">
                  {s.featured && (
                    <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-brand/15 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-accent">
                      <Sparkles className="h-3 w-3" aria-hidden /> Featured speaker
                    </p>
                  )}
                  <p className={cn("font-display font-semibold leading-tight", s.featured ? "text-3xl" : "text-2xl")}>{s.name}</p>
                  <span className="mt-3 block h-0.5 w-10 rounded-full bg-gradient-to-r from-brand to-violet-glow transition-all duration-500 group-hover:w-20" aria-hidden />
                  {show(s.role) && <p className="mt-3 text-[15px] leading-snug text-muted">{show(s.role)}</p>}
                  {show(s.talkTitle) && (
                    <p className="mt-4 border-l-2 border-brand/60 pl-3 text-sm font-medium italic leading-relaxed">“{show(s.talkTitle)}”</p>
                  )}
                  {s.tags.length > 0 && (
                    <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Topics">
                      {s.tags.slice(0, 3).map((t) => (
                        <li key={t} className="rounded-full border border-line bg-bg/40 px-2.5 py-0.5 text-[11px] text-muted">{t}</li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                    {s.slot ? (
                      <p className="flex items-center gap-1.5 font-mono text-xs text-accent">
                        <Clock className="h-3.5 w-3.5" aria-hidden /> {timeFmt(s.slot.start, timezone)} IST
                      </p>
                    ) : (
                      <span />
                    )}
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-xs font-medium text-fg transition group-hover:border-brand/60 group-hover:bg-brand/10">
                      Read bio <ArrowUpRight className="h-3.5 w-3.5 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
                    </span>
                  </div>
                </div>
              </button>
            </div>
          </motion.li>
        ))}
      </ul>

      <dialog
        ref={dialog}
        onClose={() => setOpen(null)}
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        aria-labelledby="speaker-dialog-title"
        className="m-auto w-[min(92vw,40rem)] overflow-hidden rounded-3xl border border-line bg-bg p-0 text-fg backdrop:bg-black/70 backdrop:backdrop-blur-sm"
      >
        {/* Decoration sits outside the scrolling area so it never adds scrollbars. */}
        <span className="pointer-events-none absolute inset-x-0 top-0 z-10 h-1 bg-gradient-to-r from-brand via-violet-glow to-cyan-glow" aria-hidden />
        <span className="pointer-events-none absolute -right-20 -top-20 h-52 w-52 rounded-full bg-brand/15 blur-3xl" aria-hidden />
        {open && (
          <div className="relative max-h-[85vh] overflow-y-auto p-5 pt-6 sm:p-7 sm:pt-8">
            <div className="flex items-start gap-4">
              <Photo s={open} size={112} className="w-20 shrink-0 rounded-2xl sm:w-28" />
              <div className="min-w-0 flex-1">
                <h3 id="speaker-dialog-title" className="text-xl font-semibold sm:text-2xl">{open.name}</h3>
                {affiliation(open) && <p className="mt-1 text-sm text-muted">{affiliation(open)}</p>}
              </div>
              <button type="button" onClick={() => dialog.current?.close()} className="rounded-full p-2 text-muted hover:bg-fg/10 hover:text-fg" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            {show(open.talkTitle) && <p className="mt-5 font-medium">“{show(open.talkTitle)}”</p>}
            {open.slot && (
              <Link href={agendaHref} onClick={() => dialog.current?.close()} className="mt-2 inline-flex items-center gap-1.5 font-mono text-sm text-accent hover:underline">
                <Clock className="h-4 w-4" aria-hidden />
                {timeFmt(open.slot.start, timezone)} – {timeFmt(open.slot.end, timezone)} IST · {open.slot.title}
              </Link>
            )}
            {show(open.bio) && <p className="mt-4 whitespace-pre-line leading-relaxed text-muted">{show(open.bio)}</p>}
            {open.tags.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2" aria-label="Topics">
                {open.tags.map((t) => (
                  <li key={t} className="rounded-full border border-line px-2.5 py-0.5 text-xs text-muted">{t}</li>
                ))}
              </ul>
            )}
            {(open.linkedin || open.github) && (
              <div className="mt-5 flex gap-2">
                {open.linkedin && (
                  <a href={open.linkedin} target="_blank" rel="noopener noreferrer" className="rounded-full border border-line p-2 text-muted hover:text-fg" aria-label={`${open.name} on LinkedIn`}>
                    <LinkedinIcon className="h-4 w-4" />
                  </a>
                )}
                {open.github && (
                  <a href={open.github} target="_blank" rel="noopener noreferrer" className="rounded-full border border-line p-2 text-muted hover:text-fg" aria-label={`${open.name} on GitHub`}>
                    <GithubIcon className="h-4 w-4" />
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
