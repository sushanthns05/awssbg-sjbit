"use client";

import Link from "next/link";
import { ArrowRight, HandHeart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLive } from "@/components/site/live-data";
import { cn } from "@/lib/utils";

/** "Volunteer with us" band, shown only while volunteer applications are open (Admin → Settings). */
export function VolunteerCta({ title = "Want to help run our events?", lead, className }: { title?: string; lead?: string; className?: string }) {
  if (!useLive().volunteerOpen) return null;
  return (
    <div className={cn("glass flex flex-col items-start gap-5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8", className)}>
      <div className="flex items-start gap-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand/15 text-accent">
          <HandHeart className="h-5 w-5" aria-hidden />
        </span>
        <div>
          <h2 className="text-xl font-semibold sm:text-2xl">{title}</h2>
          <p className="mt-1 text-muted">{lead ?? "Volunteer with the Technical, Corporate or Creatives crew. Applications are open."}</p>
        </div>
      </div>
      <Button asChild variant="secondary" className="shrink-0">
        <Link href="/volunteer">
          Volunteer <ArrowRight className="h-4 w-4" />
        </Link>
      </Button>
    </div>
  );
}
