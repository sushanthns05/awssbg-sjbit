"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { Clock, X } from "lucide-react";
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

  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {speakers.map((s, i) => (
          <motion.li
            key={s.id}
            id={`speaker-${s.id}`}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-40px" }}
            transition={{ duration: 0.45, delay: Math.min(i * 0.06, 0.3), ease: [0.22, 1, 0.36, 1] }}
            className={cn("scroll-mt-28", s.featured && "sm:col-span-2")}
          >
            <button
              type="button"
              onClick={() => openFor(s)}
              aria-haspopup="dialog"
              className={cn(
                "glass group flex h-full w-full gap-4 p-4 text-left transition hover:border-brand/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:p-5",
                s.featured ? "flex-col sm:flex-row sm:items-center sm:gap-6" : "flex-col",
              )}
            >
              <Photo s={s} size={s.featured ? 240 : 160} className={cn("rounded-2xl", s.featured ? "w-full sm:w-48" : "w-full")} />
              <div className="min-w-0">
                {s.featured && <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-accent">Featured speaker</p>}
                <p className={cn("font-semibold", s.featured ? "text-2xl" : "text-lg")}>{s.name}</p>
                {affiliation(s) && <p className="mt-0.5 text-sm text-muted">{affiliation(s)}</p>}
                {show(s.talkTitle) && <p className="mt-3 text-sm font-medium">“{show(s.talkTitle)}”</p>}
                {s.slot && (
                  <p className="mt-2 flex items-center gap-1.5 font-mono text-xs text-accent">
                    <Clock className="h-3.5 w-3.5" aria-hidden /> {timeFmt(s.slot.start, timezone)} IST
                  </p>
                )}
                <span className="mt-3 inline-block text-xs text-muted underline-offset-4 group-hover:underline">Read bio</span>
              </div>
            </button>
          </motion.li>
        ))}
      </ul>

      <dialog
        ref={dialog}
        onClose={() => setOpen(null)}
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        aria-labelledby="speaker-dialog-title"
        className="m-auto w-[min(92vw,40rem)] rounded-3xl border border-line bg-bg p-0 text-fg backdrop:bg-black/70 backdrop:backdrop-blur-sm"
      >
        {open && (
          <div className="max-h-[85vh] overflow-y-auto p-5 sm:p-7">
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
