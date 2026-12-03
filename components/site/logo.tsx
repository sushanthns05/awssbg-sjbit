import { cn } from "@/lib/utils";

/** The group's chip mark, drawn on a 9×9 grid so it stays pixel-crisp at any size. */
export function LogoMark({ className, title = "AWS SBG SJBIT logo" }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 9 9" className={cn("h-8 w-8", className)} role="img" aria-label={title} shapeRendering="crispEdges">
      <path
        fill="#AC49FC"
        d="M2 0h1v1h1V0h1v1h1V0h1v2H2zM2 7h5v2H6V8H5v1H4V8H3v1H2zM0 2h2v5H0V6h1V5H0V4h1V3H0zM7 2h2v1H8v1h1v1H8v1h1v1H7z"
      />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-black ring-1 ring-white/10">
        <LogoMark className="h-6 w-6" title="" />
      </span>
      <span className="leading-none">
        <span className="block font-display text-[15px] font-semibold tracking-tight">AWS SBG</span>
        <span className="label-mono mt-1 block !text-[10px] !tracking-[0.2em]">SJBIT · Bengaluru</span>
      </span>
    </span>
  );
}
