"use client";

import { useState } from "react";
import { Pause, Play, Sparkle } from "lucide-react";
import { useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * Scrolling strip of focus areas. Pauses on hover and while anything inside has keyboard focus,
 * has a pause button (WCAG 2.2.2: moving content needs a way to stop it, also on touch screens),
 * and is a still, wrapped list for people who prefer reduced motion.
 */
export function Ticker({ items }: { items: string[] }) {
  const reduce = useReducedMotion();
  const [paused, setPaused] = useState(false);

  if (reduce) {
    return (
      <div className="border-y border-line/70 bg-card/40 py-5" aria-label="Focus areas">
        <ul className="container flex flex-wrap gap-x-8 gap-y-2">
          {items.map((item) => (
            <li key={item} className="flex items-center gap-3 font-display text-xl font-medium text-fg/80">
              <Sparkle className="h-4 w-4 text-brand" aria-hidden />
              {item}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const row = [...items, ...items];
  return (
    <div className="group relative overflow-hidden border-y border-line/70 bg-card/40 py-5" aria-label="Focus areas">
      <ul className="sr-only">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
      <div
        className={cn(
          "flex w-max animate-marquee gap-10 group-focus-within:[animation-play-state:paused] group-hover:[animation-play-state:paused]",
          paused && "[animation-play-state:paused]",
        )}
        aria-hidden
      >
        {row.map((item, i) => (
          <span key={i} className="flex items-center gap-10 whitespace-nowrap font-display text-2xl font-medium text-fg/80 sm:text-3xl">
            {item}
            <Sparkle className="h-5 w-5 text-brand" />
          </span>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-bg to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-bg to-transparent" />
      <button
        type="button"
        onClick={() => setPaused((p) => !p)}
        aria-pressed={paused}
        aria-label={paused ? "Play the focus-areas ticker" : "Pause the focus-areas ticker"}
        className="absolute right-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-line bg-bg/80 text-muted backdrop-blur transition hover:text-fg"
      >
        {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
      </button>
    </div>
  );
}
