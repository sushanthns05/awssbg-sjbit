import { ClipboardList, CalendarCheck2, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

/** How registration works (details → Meetup → QR ticket), shown on the event page, form and confirmation screens. */
export function TwoStepRule({ current, className }: { current?: 1 | 2 | 3; className?: string }) {
  const steps = [
    { n: 1, icon: ClipboardList, title: "Fill in your details", body: "Apply on this website. The team reviews and approves seats." },
    { n: 2, icon: CalendarCheck2, title: "Join Meetup and RSVP", body: "Join our Meetup group and RSVP to the event, then tell us your Meetup name or email." },
    { n: 3, icon: ShieldCheck, title: "Get your QR ticket", body: "You get a tracking code straight away. Once confirmed, your QR ticket arrives by email. Only Confirmed attendees may enter." },
  ];
  return (
    <ol className={cn("grid gap-3 sm:grid-cols-3", className)} aria-label="How registration works">
      {steps.map(({ n, icon: Icon, title, body }) => (
        <li
          key={n}
          aria-current={current === n ? "step" : undefined}
          className={cn(
            "relative rounded-2xl border p-4 transition",
            current === n ? "border-brand bg-brand/10" : current && n < current ? "border-emerald-500/40 bg-emerald-500/5" : "border-line bg-card/50",
          )}
        >
          <div className="flex items-center gap-3">
            <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold", current === n ? "bg-brand text-ink" : "bg-fg/10")}>
              {n}
            </span>
            <Icon className="h-4 w-4 text-accent" aria-hidden />
          </div>
          <p className="mt-3 font-semibold">{title}</p>
          <p className="mt-1 text-sm text-muted">{body}</p>
        </li>
      ))}
    </ol>
  );
}
