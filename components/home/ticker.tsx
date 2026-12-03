import { Sparkle } from "lucide-react";

export function Ticker({ items }: { items: string[] }) {
  const row = [...items, ...items];
  return (
    <div className="relative overflow-hidden border-y border-line/70 bg-card/40 py-5" aria-label="Focus areas">
      <ul className="sr-only">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
      <div className="flex w-max animate-marquee gap-10 hover:[animation-play-state:paused]" aria-hidden>
        {row.map((item, i) => (
          <span key={i} className="flex items-center gap-10 whitespace-nowrap font-display text-2xl font-medium text-fg/80 sm:text-3xl">
            {item}
            <Sparkle className="h-5 w-5 text-brand" />
          </span>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-bg to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-bg to-transparent" />
    </div>
  );
}
