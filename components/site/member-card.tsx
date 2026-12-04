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
    m.linkedin && { href: m.linkedin, label: `${m.name} on LinkedIn`, Icon: LinkedinIcon },
    m.github && { href: m.github, label: `${m.name} on GitHub`, Icon: GithubIcon },
    m.email && { href: `mailto:${m.email}`, label: `Email ${m.name}`, Icon: Mail },
  ].filter(Boolean) as { href: string; label: string; Icon: React.ComponentType<{ className?: string }> }[];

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
          <div className="absolute inset-x-0 bottom-0 flex justify-center gap-2 bg-gradient-to-t from-black/70 to-transparent p-3 opacity-100 transition duration-300 sm:translate-y-full sm:opacity-0 sm:group-focus-within:translate-y-0 sm:group-focus-within:opacity-100 sm:group-hover:translate-y-0 sm:group-hover:opacity-100">
            {links.map(({ href, label: l, Icon }) => (
              <a key={href} href={href} target={href.startsWith("mailto:") ? undefined : "_blank"} rel="noopener noreferrer" aria-label={l} className="grid h-9 w-9 place-items-center rounded-full bg-white/90 text-ink transition hover:bg-brand">
                <Icon className="h-4 w-4" />
              </a>
            ))}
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
