"use client";

import { useEffect, useState } from "react";
import { RegisterButton, SeatsLeftText, isTakingApplications, useRegistration } from "./live-bits";
import { cn } from "@/lib/utils";

/**
 * Register bar pinned to the bottom of the screen on phones and tablets, shown only while the event
 * takes applications, after the page's own Register button has scrolled out of view, and out of
 * the way once the footer comes into view.
 */
export function StickyRegisterBar({ slug, watchId }: { slug: string; watchId: string }) {
  const { phase } = useRegistration(slug);
  const [pastButton, setPastButton] = useState(false);
  const [atFooter, setAtFooter] = useState(false);
  const show = pastButton && !atFooter;

  useEffect(() => {
    const el = document.getElementById(watchId);
    const footer = document.querySelector("footer");
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.target === el) setPastButton(!e.isIntersecting && e.boundingClientRect.top < 0);
        else setAtFooter(e.isIntersecting);
      }
    });
    if (el) io.observe(el);
    else setPastButton(true);
    if (footer) io.observe(footer);
    return () => io.disconnect();
  }, [watchId]);

  if (!isTakingApplications(phase)) return null;
  return (
    <div
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/90 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-lg transition-transform duration-300 lg:hidden print:hidden",
        show ? "translate-y-0" : "pointer-events-none translate-y-full",
      )}
      aria-hidden={!show}
    >
      <div className="container flex items-center justify-between gap-4 px-0">
        <p className="text-sm font-medium">
          <SeatsLeftText slug={slug} withTotal />
        </p>
        <RegisterButton slug={slug} labels={{ register: "Register", waitlist: "Join waitlist" }} tabIndex={show ? 0 : -1} />
      </div>
    </div>
  );
}
