import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export const FORM_STEPS = ["Your details", "Join Meetup", "Your tracking code"] as const;

/** Progress bar for the registration form: 1 details → 2 Meetup → 3 tracking code. */
export function FormSteps({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="Registration steps">
      {FORM_STEPS.map((label, i) => {
        const n = i + 1;
        const done = n < current;
        const active = n === current;
        return (
          <li key={label} aria-current={active ? "step" : undefined} className="min-w-0">
            <div className={cn("h-1.5 rounded-full transition-colors duration-500", done ? "bg-emerald-500" : active ? "bg-brand" : "bg-fg/10")} />
            <div className="mt-3 flex items-center gap-2">
              <span
                className={cn(
                  "grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold transition-colors",
                  done ? "bg-emerald-500 text-white" : active ? "bg-brand text-ink" : "bg-fg/10 text-muted",
                )}
              >
                {done ? <Check className="h-4 w-4" aria-hidden /> : n}
              </span>
              <span className={cn("truncate text-sm font-medium", active ? "text-fg" : "text-muted")}>
                <span className="sr-only">Step {n}: </span>
                {label}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
