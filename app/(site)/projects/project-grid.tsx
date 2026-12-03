"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Project } from "@prisma/client";
import { ProjectCard } from "@/components/site/project-card";
import { projectTags } from "@/content/projects";
import { parseJson, cn } from "@/lib/utils";

export function ProjectGrid({ projects }: { projects: Project[] }) {
  const [tag, setTag] = useState<string>("All");
  const shown = tag === "All" ? projects : projects.filter((p) => parseJson<string[]>(p.tags, []).includes(tag));
  return (
    <>
      <div role="group" aria-label="Filter projects by tag" className="mb-10 flex flex-wrap gap-2">
        {["All", ...projectTags].map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tag === t}
            onClick={() => setTag(t)}
            className={cn(
              "rounded-full border px-4 py-2 text-sm font-medium transition",
              tag === t ? "border-brand bg-brand text-ink" : "border-line text-muted hover:border-brand/50 hover:text-fg",
            )}
          >
            {t}
          </button>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">{shown.length} projects shown</p>
      <motion.div layout className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <AnimatePresence mode="popLayout">
          {shown.map((p) => (
            <motion.div key={p.id} layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.25 }}>
              <ProjectCard project={p} />
            </motion.div>
          ))}
        </AnimatePresence>
      </motion.div>
      {shown.length === 0 && <p className="glass p-10 text-center text-muted">No projects with this tag yet. Want to start one?</p>}
    </>
  );
}
