import { cn } from "@/lib/utils";
import type { Tone } from "@/lib/domain/status";

const tones: Record<Tone | "brand" | "violet", string> = {
  neutral: "border-line bg-fg/5 text-muted",
  info: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  warn: "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  success: "border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
  danger: "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300",
  brand: "border-brand/40 bg-brand/10 text-accent",
  violet: "border-violet-glow/40 bg-violet-glow/10 text-violet-700 dark:text-violet-300",
};

export function Badge({ tone = "neutral", className, ...props }: React.HTMLAttributes<HTMLSpanElement> & { tone?: keyof typeof tones }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium", tones[tone], className)}
      {...props}
    />
  );
}
