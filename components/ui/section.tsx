import { cn } from "@/lib/utils";
import { Reveal } from "@/components/motion/reveal";

export function Section({ className, children, id, ...props }: React.HTMLAttributes<HTMLElement>) {
  return (
    <section id={id} className={cn("container py-20 sm:py-28", className)} {...props}>
      {children}
    </section>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  lead,
  align = "left",
  className,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  lead?: React.ReactNode;
  align?: "left" | "center";
  className?: string;
}) {
  return (
    <Reveal className={cn("mb-12 max-w-2xl", align === "center" && "mx-auto text-center", className)}>
      {eyebrow && <p className="label-mono mb-4 !text-accent">{eyebrow}</p>}
      <h2 className="text-3xl font-semibold leading-[1.1] sm:text-5xl">{title}</h2>
      {lead && <p className="mt-5 text-lg leading-relaxed text-muted">{lead}</p>}
    </Reveal>
  );
}

export function PageHero({ eyebrow, title, lead, children }: { eyebrow: string; title: React.ReactNode; lead?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="relative overflow-hidden border-b border-line/60">
      <div className="bg-grid mask-fade pointer-events-none absolute inset-0" aria-hidden />
      <div className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[60rem] -translate-x-1/2 rounded-full bg-gradient-to-r from-brand/20 via-violet-glow/20 to-cyan-glow/20 blur-3xl" aria-hidden />
      <div className="container relative pb-16 pt-32 sm:pb-20 sm:pt-40">
        <Reveal>
          <p className="label-mono mb-5 !text-accent">{eyebrow}</p>
          <h1 className="max-w-4xl text-4xl font-semibold leading-[1.05] sm:text-6xl">{title}</h1>
          {lead && <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted">{lead}</p>}
          {children}
        </Reveal>
      </div>
    </div>
  );
}
