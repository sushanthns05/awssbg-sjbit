import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <section className="container flex min-h-[70vh] flex-col items-center justify-center pt-24 text-center">
      <p className="label-mono !text-accent">404</p>
      <h1 className="mt-4 text-5xl font-semibold">Nothing deployed here.</h1>
      <p className="mt-4 max-w-md text-muted">The page you&apos;re looking for doesn&apos;t exist or has moved.</p>
      <Button asChild className="mt-8"><Link href="/">Back to home</Link></Button>
    </section>
  );
}
