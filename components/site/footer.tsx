import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { nav, site } from "@/content/site";
import { Logo } from "./logo";
import { DiscordIcon, GithubIcon, InstagramIcon, LinkedinIcon } from "./brand-icons";

export const socialLinks = [
  { href: site.socials.instagram, label: "Instagram", Icon: InstagramIcon },
  { href: site.socials.linkedin, label: "LinkedIn", Icon: LinkedinIcon },
  { href: site.socials.github, label: "GitHub", Icon: GithubIcon },
  { href: site.socials.whatsapp, label: "WhatsApp community", Icon: MessageCircle },
  { href: site.socials.discord, label: "Discord", Icon: DiscordIcon },
];

/** Social icons. Placeholder (TODO) links are hidden. Meetup is only linked from the registration flow. */
export function SocialLinks({ className = "" }: { className?: string }) {
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`}>
      {socialLinks.filter((s) => !s.href.includes("TODO")).map(({ href, label, Icon }) => {
        return (
        <li key={label}>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={label}
            className="grid h-11 w-11 place-items-center rounded-full border border-line text-muted transition hover:-translate-y-0.5 hover:border-brand/60 hover:text-fg"
          >
            <Icon className="h-[18px] w-[18px]" />
          </a>
        </li>
        );
      })}
    </ul>
  );
}

export function Footer() {
  return (
    <footer className="relative mt-24 border-t border-line/70">
      <div className="container grid gap-12 py-16 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="space-y-5">
          <Logo />
          <p className="max-w-sm text-sm leading-relaxed text-muted">{site.description}</p>
          <SocialLinks />
        </div>
        <div>
          <p className="label-mono mb-4">Explore</p>
          <ul className="text-sm sm:space-y-2.5">
            {nav.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className="inline-flex min-h-11 items-center text-muted transition hover:text-fg sm:min-h-0">
                  {n.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/volunteer" className="inline-flex min-h-11 items-center text-muted transition hover:text-fg sm:min-h-0">
                Volunteer
              </Link>
            </li>
            <li>
              <Link href="/faq" className="inline-flex min-h-11 items-center text-muted transition hover:text-fg sm:min-h-0">
                FAQ
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="inline-flex min-h-11 items-center text-muted transition hover:text-fg sm:min-h-0">
                Privacy Policy
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="label-mono mb-4">Find us</p>
          <address className="space-y-1 text-sm not-italic text-muted">
            {site.address.lines.map((l) => (
              <span key={l} className="block">
                {l}
              </span>
            ))}
          </address>
        </div>
      </div>
      <div className="border-t border-line/70">
        <div className="container flex flex-col gap-3 py-6 text-xs text-muted md:flex-row md:items-center md:justify-between">
          <p>© 2026 {site.name}, {site.collegeShort}. Built by {site.credit}.</p>
          <p className="max-w-xl md:text-right">{site.trademarkNote}</p>
        </div>
      </div>
    </footer>
  );
}
