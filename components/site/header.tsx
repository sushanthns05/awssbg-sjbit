"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, X } from "lucide-react";
import { nav } from "@/content/site";
import { launchEvent } from "@/content/launch-event";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";
import { EventCta } from "@/components/events/live-bits";
import { cn } from "@/lib/utils";

export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
  }, [open]);

  const active = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <header className={cn("fixed inset-x-0 top-0 z-50 transition-all duration-300", scrolled || open ? "py-2" : "py-4")}>
      <div
        className={cn(
          "container flex items-center justify-between gap-4 rounded-full transition-all duration-300",
          (scrolled || open) && "max-w-[calc(1240px-2rem)] border border-line/70 bg-bg/75 py-2 shadow-lg shadow-black/10 backdrop-blur-xl",
        )}
      >
        {/* Named by its visible text ("AWS SBG SJBIT · Bengaluru") plus "home", so voice control matches what people see. */}
        <Link href="/" className="rounded-xl">
          <Logo />
          <span className="sr-only">, home</span>
        </Link>

        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {nav.map((n) => (
              <li key={n.href}>
                <Link
                  href={n.href}
                  aria-current={active(n.href) ? "page" : undefined}
                  className={cn(
                    "relative rounded-full px-4 py-2 text-sm font-medium text-muted transition hover:text-fg",
                    active(n.href) && "text-fg",
                  )}
                >
                  {active(n.href) && (
                    <motion.span layoutId="nav-pill" className="absolute inset-0 -z-10 rounded-full bg-fg/[0.07]" transition={{ type: "spring", stiffness: 400, damping: 32 }} />
                  )}
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <EventCta slug={launchEvent.slug} size="sm" className="hidden sm:inline-flex" />
          <button
            type="button"
            className="grid h-11 w-11 place-items-center rounded-full border border-line lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.nav
            id="mobile-nav"
            aria-label="Mobile"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="container mt-2 lg:hidden"
          >
            <ul className="glass space-y-1 p-3">
              {nav.map((n) => (
                <li key={n.href}>
                  <Link
                    href={n.href}
                    aria-current={active(n.href) ? "page" : undefined}
                    className={cn("block rounded-xl px-4 py-3 text-lg font-medium", active(n.href) ? "bg-fg/[0.07]" : "text-muted")}
                  >
                    {n.label}
                  </Link>
                </li>
              ))}
              <li className="pt-2">
                <EventCta slug={launchEvent.slug} long short className="w-full" />
              </li>
            </ul>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
