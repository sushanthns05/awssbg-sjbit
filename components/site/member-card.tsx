import Image from "next/image";
import { Mail, UserPlus } from "lucide-react";
import type { TeamMember } from "@prisma/client";
import { GithubIcon, LinkedinIcon } from "./brand-icons";
import { cn, initials } from "@/lib/utils";

const gradients = [
  "from-brand/80 to-violet-glow/80",
  "from-violet-glow/80 to-cyan-glow/70",
  "from-cyan-glow/70 to-brand/70",
];

/** `label` may be a list to show each part on its own line (e.g. designation, department, college). */
export function MemberCard({ m, size = "md", label }: { m: TeamMember; size?: "lg" | "md"; label: string | string[] }) {
  const lines = Array.isArray(label) ? label : [label];
  if (m.vacant) {
    return (
      <div className="flex h-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-line p-6 text-center">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-fg/5 text-muted">
          <UserPlus className="h-6 w-6" />
        </span>
        <p className="mt-4 font-semibold">Open position</p>
        <p className="mt-1 text-sm text-muted">{lines.join(", ")}</p>
      </div>
    );
  }
  const g = gradients[m.name.length % gradients.length];
  const links = [
    m.linkedin && { href: m.linkedin, label: `${m.name} on LinkedIn`, text: "LinkedIn", Icon: LinkedinIcon },
    m.github && { href: m.github, label: `${m.name} on GitHub`, Icon: GithubIcon },
    m.email && { href: `mailto:${m.email}`, label: `Email ${m.name}`, Icon: Mail },
  ].filter(Boolean) as { href: string; label: string; text?: string; Icon: React.ComponentType<{ className?: string }> }[];

  return (
    <article className={cn("glass glow-hover group relative overflow-hidden", size === "lg" ? "p-7" : "p-5")}>
      <div className={cn("relative mx-auto overflow-hidden rounded-2xl", size === "lg" ? "aspect-square w-full max-w-[220px]" : "aspect-square w-full")}>
        {m.photo ? (
          <Image src={m.photo} alt={m.name} fill sizes="(min-width: 1024px) 220px, 45vw" className="object-cover transition duration-500 group-hover:scale-105" />
        ) : (
          <div className={cn("grid h-full w-full place-items-center bg-gradient-to-br", g)} role="img" aria-label={`Photo coming soon for ${m.name}`}>
            <span className={cn("font-display font-semibold text-white/95", size === "lg" ? "text-6xl" : "text-4xl")}>{initials(m.name)}</span>
          </div>
        )}
        {links.length > 0 && (
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-3 pb-3 pt-10 opacity-100 transition duration-300 ease-out sm:translate-y-full sm:opacity-0 sm:group-focus-within:translate-y-0 sm:group-focus-within:opacity-100 sm:group-hover:translate-y-0 sm:group-hover:opacity-100">
            {links.map(({ href, label: l, text, Icon }) =>
              text ? (
                // LinkedIn: a branded pill with a soft glow.
                <a
                  key={href}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={l}
                  className="group/li relative inline-flex items-center gap-1.5 overflow-hidden rounded-full bg-gradient-to-r from-[#0A66C2] to-[#378FE9] py-1.5 pl-1.5 pr-3.5 text-xs font-semibold text-white shadow-lg shadow-[#0A66C2]/40 ring-1 ring-white/25 transition duration-300 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-[#378FE9]/50"
                >
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-white text-[#0A66C2] transition duration-300 group-hover/li:rotate-[-8deg] group-hover/li:scale-110">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  {text}
                  <span aria-hidden className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-white/30 blur-sm transition-all duration-700 group-hover/li:left-[120%]" />
                </a>
              ) : (
                <a
                  key={href}
                  href={href}
                  target={href.startsWith("mailto:") ? undefined : "_blank"}
                  rel="noopener noreferrer"
                  aria-label={l}
                  className="grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white ring-1 ring-white/30 backdrop-blur-md transition duration-300 hover:-translate-y-0.5 hover:bg-white hover:text-ink"
                >
                  <Icon className="h-4 w-4" />
                </a>
              ),
            )}
          </div>
        )}
      </div>
      <div className={cn("text-center", size === "lg" ? "mt-6" : "mt-4")}>
        <h3 className={cn("font-semibold", size === "lg" ? "text-2xl" : "text-base")}>{m.name}</h3>
        <p className="mt-1 text-sm text-muted">
          {lines.map((l) => (
            <span key={l} className="block">
              {l}
            </span>
          ))}
        </p>
      </div>
    </article>
  );
}
