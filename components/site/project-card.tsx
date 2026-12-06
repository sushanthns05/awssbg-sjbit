import { ExternalLink } from "lucide-react";
import type { Project } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { GithubIcon } from "./brand-icons";
import { parseJson } from "@/lib/utils";

export function ProjectCard({ project }: { project: Project }) {
  const tags = parseJson<string[]>(project.tags, []);
  const tech = parseJson<string[]>(project.tech, []);
  const contributors = parseJson<string[]>(project.contributors, []);
  const realLink = (u: string | null) => (u && !u.includes("TODO") ? u : null);
  const gh = realLink(project.githubUrl);
  const demo = realLink(project.demoUrl);
  return (
    <article className="glass glow-hover group flex h-full flex-col p-6">
      <div className="flex flex-wrap items-center gap-2">
        {tags.map((t) => (
          <Badge key={t} tone="brand">
            {t}
          </Badge>
        ))}
        {project.placeholder && <Badge tone="neutral">Sample</Badge>}
      </div>
      <h3 className="mt-5 text-xl font-semibold">{project.title}</h3>
      <p className="mt-2 flex-1 text-[15px] leading-relaxed text-muted">{project.description.replace(/^TODO: sample project\.\s*/, "")}</p>
      <ul className="mt-5 flex flex-wrap gap-1.5" aria-label="Tech stack">
        {tech.map((t) => (
          <li key={t} className="rounded-md bg-fg/5 px-2 py-1 font-mono text-[11px] text-muted">
            {t}
          </li>
        ))}
      </ul>
      <div className="mt-6 flex items-center justify-between gap-3 border-t border-line/70 pt-4 text-sm">
        <span className="truncate text-muted">{contributors.filter((c) => c !== "TODO").join(", ") || "Contributors coming soon"}</span>
        <span className="flex shrink-0 gap-1">
          {gh && (
            <a href={gh} target="_blank" rel="noopener noreferrer" aria-label={`${project.title} on GitHub`} className="grid h-11 w-11 place-items-center rounded-full border border-line hover:border-brand/60 sm:h-9 sm:w-9">
              <GithubIcon className="h-4 w-4" />
            </a>
          )}
          {demo && (
            <a href={demo} target="_blank" rel="noopener noreferrer" aria-label={`${project.title} live demo`} className="grid h-11 w-11 place-items-center rounded-full border border-line hover:border-brand/60 sm:h-9 sm:w-9">
              <ExternalLink className="h-4 w-4" />
            </a>
          )}
        </span>
      </div>
    </article>
  );
}
