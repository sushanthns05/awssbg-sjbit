import Link from "next/link";
import { ArrowUpRight, CalendarClock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Reveal } from "@/components/motion/reveal";
import {
  PLANNED_FORMAT_LABELS,
  PLANNED_TYPE_LABELS,
  type PlannedEvent,
} from "@/content/planned-events";

/** The tentative roadmap: numbered cards, in the order set in Admin → Planned events. */
export function PlannedEvents({ plans }: { plans: PlannedEvent[] }) {
  return (
    <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {plans.map((p, i) => {
        const external = p.link.startsWith("http");
        return (
          <li key={p.id}>
            <Reveal delay={Math.min(i, 5) * 0.04} className="h-full">
              <div className="glass glow-hover relative flex h-full flex-col p-6">
                <div className="flex items-start justify-between gap-3">
                  <span
                    className="font-display text-4xl font-semibold leading-none text-fg/25 tabular-nums"
                    aria-hidden
                  >
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  {p.confirmed ? (
                    <Badge tone="success">Confirmed</Badge>
                  ) : (
                    <Badge tone="warn">Tentative</Badge>
                  )}
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  <Badge tone="brand">{PLANNED_TYPE_LABELS[p.type]}</Badge>
                  {p.format && (
                    <Badge tone={p.format === "ONLINE" ? "info" : "violet"}>
                      {PLANNED_FORMAT_LABELS[p.format]}
                    </Badge>
                  )}
                </div>
                <h3 className="mt-3 text-xl font-semibold">
                  {p.link ? (
                    <Link
                      href={p.link}
                      {...(external
                        ? { target: "_blank", rel: "noopener noreferrer" }
                        : {})}
                      className="after:absolute after:inset-0 hover:text-accent"
                    >
                      {p.title}
                      <ArrowUpRight
                        className="ml-1 inline h-4 w-4 align-baseline"
                        aria-hidden
                      />
                    </Link>
                  ) : (
                    p.title
                  )}
                </h3>
                {p.description && (
                  <p className="mt-2 text-sm text-muted">{p.description}</p>
                )}
                <p className="mt-auto flex items-center gap-1.5 pt-4 text-sm text-muted">
                  <CalendarClock className="h-4 w-4 shrink-0" aria-hidden />
                  {p.when || "Date to be announced"}
                </p>
              </div>
            </Reveal>
          </li>
        );
      })}
    </ol>
  );
}
