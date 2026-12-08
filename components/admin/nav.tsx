"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { LayoutDashboard, CalendarCog, Users, FileUp, ScanLine, Download, Inbox, UserRound, FolderGit2, ScrollText, KeyRound, LogOut, ExternalLink, ListOrdered, Mic, HelpCircle, HandHeart, Settings, Mail, Route, Hourglass, ClipboardList } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, superOnly: false },
  { href: "/admin/registrations", label: "Applications", icon: Users, superOnly: false },
  { href: "/admin/checkin", label: "Check-in", icon: ScanLine, superOnly: false },
  { href: "/admin/waitlist", label: "Waitlist", icon: Hourglass, superOnly: true },
  { href: "/admin/events", label: "Events & seats", icon: CalendarCog, superOnly: true },
  { href: "/admin/planned-events", label: "Planned events", icon: Route, superOnly: true },
  { href: "/admin/agenda", label: "Agenda", icon: ListOrdered, superOnly: true },
  { href: "/admin/speakers", label: "Speakers", icon: Mic, superOnly: true },
  { href: "/admin/faq", label: "FAQ", icon: HelpCircle, superOnly: true },
  { href: "/admin/volunteers", label: "Volunteers", icon: HandHeart, superOnly: true },
  { href: "/admin/forms", label: "Forms", icon: ClipboardList, superOnly: true },
  { href: "/admin/meetup", label: "Meetup import", icon: FileUp, superOnly: true },
  { href: "/admin/export", label: "Export", icon: Download, superOnly: true },
  { href: "/admin/messages", label: "Messages", icon: Inbox, superOnly: true },
  { href: "/admin/emails", label: "Emails", icon: Mail, superOnly: true },
  { href: "/admin/team", label: "Team", icon: UserRound, superOnly: true },
  { href: "/admin/projects", label: "Projects", icon: FolderGit2, superOnly: true },
  { href: "/admin/audit", label: "Audit log", icon: ScrollText, superOnly: true },
  { href: "/admin/users", label: "Admin accounts", icon: KeyRound, superOnly: true },
  { href: "/admin/settings", label: "Settings", icon: Settings, superOnly: true },
];

export function AdminNav({ role, unread }: { role: "SUPERADMIN" | "VOLUNTEER"; unread: number }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="flex flex-col gap-1">
      {items
        .filter((i) => !i.superOnly || role === "SUPERADMIN")
        .map(({ href, label, icon: Icon }) => {
          const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn("flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition", active ? "bg-brand/15 text-fg" : "text-muted hover:bg-fg/5 hover:text-fg")}
            >
              <Icon className={cn("h-4 w-4", active && "text-accent")} />
              {label}
              {href === "/admin/messages" && unread > 0 && <span className="ml-auto rounded-full bg-brand px-2 text-xs font-bold text-ink">{unread}</span>}
            </Link>
          );
        })}
      <hr className="my-3 border-line" />
      <Link href="/" className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted hover:bg-fg/5 hover:text-fg">
        <ExternalLink className="h-4 w-4" /> View site
      </Link>
      <button type="button" onClick={() => signOut({ callbackUrl: "/admin/login" })} className="flex items-center gap-3 rounded-xl px-3 py-2 text-left text-sm text-muted hover:bg-fg/5 hover:text-fg">
        <LogOut className="h-4 w-4" /> Sign out
      </button>
    </nav>
  );
}
