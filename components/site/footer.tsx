import Link from "next/link";
import { CalendarDays, MessageCircle } from "lucide-react";
import { nav, site } from "@/content/site";
import { Logo } from "./logo";
import { DiscordIcon, GithubIcon, InstagramIcon, LinkedinIcon } from "./brand-icons";
import { MeetupOnly } from "./live-data";

export const socialLinks = [
  { href: site.socials.instagram, label: "Instagram", Icon: InstagramIcon },
  { href: site.socials.linkedin, label: "LinkedIn", Icon: LinkedinIcon },
  { href: site.socials.meetup, label: "Meetup", Icon: CalendarDays },
  { href: site.socials.github, label: "GitHub", Icon: GithubIcon },
  { href: site.socials.whatsapp, label: "WhatsApp community", Icon: MessageCircle },
  { href: site.socials.discord, label: "Discord", Icon: DiscordIcon },
];

/** Social icons. Placeholder (TODO) links are hidden; Meetup only shows while registration is open. */
export function SocialLinks({ className = "" }: { className?: string }) {
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`}>
      {socialLinks.filter((s) => !s.href.includes("TODO")).map(({ href, label, Icon }) => {
        const item = (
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
        return label === "Meetup" ? <MeetupOnly key={label}>{item}</MeetupOnly> : item;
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
          <ul className="space-y-2.5 text-sm">
            {nav.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className="text-muted transition hover:text-fg">
                  {n.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/privacy" className="text-muted transition hover:text-fg">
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
          <MeetupOnly>
            <a href={site.meetupUrl} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block text-sm font-medium text-accent hover:underline">
              Join us on Meetup →
            </a>
          </MeetupOnly>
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
