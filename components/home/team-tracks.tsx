"use client";

import * as Tabs from "@radix-ui/react-tabs";
import { AnimatePresence, motion } from "framer-motion";
import { Code2, CalendarCheck, Palette, Megaphone, Boxes, Check } from "lucide-react";
import { teams } from "@/content/team";
import { cn } from "@/lib/utils";

const icons = { TECHNICAL: Code2, EVENTS_PR: CalendarCheck, CREATIVE: Palette, SOCIAL: Megaphone, OPERATIONS: Boxes } as const;

export function TeamTracks({ counts }: { counts: Record<string, number> }) {
  return (
    <Tabs.Root defaultValue={teams[0]!.key} className="grid gap-6 lg:grid-cols-[320px_1fr]">
      <Tabs.List aria-label="Teams" className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
        {teams.map((t) => {
          const Icon = icons[t.key as keyof typeof icons];
          return (
            <Tabs.Trigger
              key={t.key}
              value={t.key}
              className={cn(
                "group flex shrink-0 items-center gap-3 rounded-2xl border border-transparent px-4 py-3 text-left text-sm font-medium text-muted transition",
                "hover:text-fg data-[state=active]:border-line data-[state=active]:bg-card data-[state=active]:text-fg data-[state=active]:shadow-sm",
              )}
            >
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-fg/5 transition group-data-[state=active]:bg-brand group-data-[state=active]:text-ink">
                <Icon className="h-[18px] w-[18px]" />
              </span>
              <span>{t.short}</span>
            </Tabs.Trigger>
          );
        })}
      </Tabs.List>
      {teams.map((t) => {
        const Icon = icons[t.key as keyof typeof icons];
        return (
          <Tabs.Content key={t.key} value={t.key} className="focus-visible:outline-none">
            <AnimatePresence mode="wait">
              <motion.div
                key={t.key}
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.35 }}
                className="glass noise relative h-full overflow-hidden p-8 sm:p-10"
              >
                <Icon className="absolute -right-6 -top-6 h-48 w-48 text-fg/[0.04]" aria-hidden />
                <p className="label-mono">{counts[t.key] ?? 0} builders</p>
                <h3 className="mt-3 text-3xl font-semibold">{t.name}</h3>
                <p className="mt-4 max-w-xl text-lg text-muted">{t.blurb}</p>
                <ul className="mt-8 grid gap-3 sm:grid-cols-3">
                  {t.responsibilities.map((r) => (
                    <li key={r} className="flex items-start gap-2 rounded-xl border border-line/70 bg-bg/40 p-4 text-sm">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                      {r}
                    </li>
                  ))}
                </ul>
              </motion.div>
            </AnimatePresence>
          </Tabs.Content>
        );
      })}
    </Tabs.Root>
  );
}
