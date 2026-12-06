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
    m.linkedin && { href: m.linkedin, label: `${m.name} on LinkedIn`, brand: true, Icon: LinkedinIcon },
    m.github && { href: m.github, label: `${m.name} on GitHub`, Icon: GithubIcon },
    m.email && { href: `mailto:${m.email}`, label: `Email ${m.name}`, Icon: Mail },
  ].filter(Boolean) as { href: string; label: string; brand?: boolean; Icon: React.ComponentType<{ className?: string }> }[];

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
          // Tablets and up: the links slide in over the photo on hover/focus. Phones get the row under the name instead.
          <div className="absolute inset-x-0 bottom-0 hidden translate-y-full items-center justify-center gap-2 bg-gradient-to-t from-black/60 to-transparent px-3 pb-3 pt-8 opacity-0 transition duration-300 ease-out group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 sm:flex">
            {links.map(({ href, label: l, brand, Icon }) =>
              brand ? (
                // LinkedIn: just the badge, in LinkedIn blue.
                <a
                  key={href}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={l}
                  title="LinkedIn"
                  className="grid h-9 w-9 place-items-center rounded-xl bg-[#0A66C2] text-white shadow-md shadow-black/30 ring-1 ring-white/30 transition duration-300 hover:-translate-y-0.5 hover:scale-105 hover:bg-[#0B74DB] hover:ring-white/60"
                >
                  <Icon className="h-[18px] w-[18px]" />
                </a>
              ) : (
                <a
                  key={href}
                  href={href}
                  target={href.startsWith("mailto:") ? undefined : "_blank"}
                  rel="noopener noreferrer"
                  aria-label={l}
                  className="grid h-9 w-9 place-items-center rounded-full bg-black/45 text-white ring-1 ring-white/25 backdrop-blur-md transition duration-300 hover:-translate-y-0.5 hover:bg-white hover:text-ink"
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
        {links.length > 0 && (
          // Phones: small icons under the name, so nothing sits on the photo.
          <div className="mt-3 flex items-center justify-center gap-1 sm:hidden">
            {links.map(({ href, label: l, brand, Icon }) => (
              <a
                key={href}
                href={href}
                target={href.startsWith("mailto:") ? undefined : "_blank"}
                rel="noopener noreferrer"
                aria-label={l}
                className={cn(
                  "grid h-11 w-11 place-items-center rounded-full transition active:scale-95",
                  brand ? "text-[#0A66C2] dark:text-[#4C9BE8]" : "text-muted hover:text-fg",
                )}
              >
                <span className={cn("grid h-8 w-8 place-items-center rounded-full border", brand ? "border-[#0A66C2]/35 bg-[#0A66C2]/10" : "border-line bg-fg/5")}>
                  <Icon className="h-4 w-4" />
                </span>
              </a>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
