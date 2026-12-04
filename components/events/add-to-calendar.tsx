"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CalendarPlus, ChevronDown } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * "Add to calendar" menu: a Google Calendar link, and an .ics file for Apple Calendar and Outlook.
 * The .ics text and the Google link are built on the server from the event (lib/ics.ts).
 */
export function AddToCalendar({
  ics,
  google,
  fileName,
  variant = "secondary",
  size = "md",
  className,
  align = "left",
}: {
  ics: string;
  google: string;
  fileName: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const download = () => {
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: fileName });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setOpen(false);
  };

  const item = "flex w-full items-center rounded-lg px-3 py-2 text-left text-sm text-fg transition hover:bg-fg/10 focus-visible:bg-fg/10 focus-visible:outline-none";
  return (
    <div ref={root} className={cn("relative inline-block", className)}>
      <Button ref={button} type="button" variant={variant} size={size} aria-expanded={open} aria-controls={menuId} onClick={() => setOpen((o) => !o)} className="w-full">
        <CalendarPlus className="h-4 w-4" /> Add to calendar <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
      </Button>
      {open && (
        <ul id={menuId} className={cn("absolute z-30 mt-2 w-56 rounded-xl border border-line bg-bg p-1.5 shadow-xl", align === "right" ? "right-0" : "left-0")}>
          <li>
            <a href={google} target="_blank" rel="noopener noreferrer" className={item} onClick={() => setOpen(false)}>
              Google Calendar
            </a>
          </li>
          <li>
            <button type="button" className={item} onClick={download}>
              Apple Calendar (.ics)
            </button>
          </li>
          <li>
            <button type="button" className={item} onClick={download}>
              Outlook (.ics)
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
