"use client";

import { useEffect, useState } from "react";

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { days: Math.floor(s / 86400), hours: Math.floor((s % 86400) / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60 };
}

export function Countdown({ target, endsAt, compact = false }: { target: string; endsAt: string; compact?: boolean }) {
  const t = new Date(target).getTime();
  const end = new Date(endsAt).getTime();
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (now !== null && now >= t) {
    return (
      <p className="label-mono !text-accent" role="status">
        {now < end ? "● Happening now" : "This event has ended"}
      </p>
    );
  }

  const p = parts(now === null ? 0 : t - now);
  const units: [string, number][] = [
    ["Days", p.days],
    ["Hours", p.hours],
    ["Mins", p.minutes],
    ["Secs", p.seconds],
  ];

  return (
    <div role="timer" aria-label={`Time until the event: ${p.days} days, ${p.hours} hours, ${p.minutes} minutes`}>
      <ol className="flex gap-2 sm:gap-3">
        {units.map(([label, v]) => (
          <li
            key={label}
            className={`glass flex flex-col items-center justify-center ${compact ? "w-16 py-2" : "w-[4.5rem] py-3 sm:w-20"}`}
            aria-hidden
          >
            <span className={`font-display font-semibold tabular-nums ${compact ? "text-2xl" : "text-3xl sm:text-4xl"}`}>
              {now === null ? "--" : String(v).padStart(2, "0")}
            </span>
            <span className="label-mono mt-1 !text-[10px]">{label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
