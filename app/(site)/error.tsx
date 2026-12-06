"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** Shown when a public page crashes. Keeps the header and footer, offers a retry. */
export default function SiteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <section className="container flex min-h-[70vh] flex-col items-center justify-center pt-24 text-center" role="alert">
      <p className="label-mono !text-accent">500</p>
      <h1 className="mt-4 text-5xl font-semibold">Something broke on our side.</h1>
      <p className="mt-4 max-w-md text-muted">
        It&apos;s not you. Try again in a moment — if you were registering, your application is only saved once you see the
        confirmation screen.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button onClick={reset}>Try again</Button>
        <Button asChild variant="secondary">
          <Link href="/">Back to home</Link>
        </Button>
      </div>
      {error.digest && <p className="mt-6 font-mono text-xs text-muted">Error reference: {error.digest}</p>}
    </section>
  );
}
