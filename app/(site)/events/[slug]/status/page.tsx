import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Section } from "@/components/ui/section";
import { getPublicSnapshot } from "@/lib/public-data";
import { StatusPanel } from "./status-view";

export const metadata: Metadata = { title: "Application status", robots: { index: false, follow: false } };

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return (await getPublicSnapshot()).events.filter((e) => e.hasRegistration).map((e) => ({ slug: e.slug }));
}

export default async function StatusPage({ params }: Props) {
  const { slug } = await params;
  const event = (await getPublicSnapshot()).events.find((e) => e.slug === slug);
  if (!event) notFound();
  return (
    <Section className="max-w-4xl pt-28 sm:pt-36">
      <Link href={`/events/${event.slug}`} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
        <ArrowLeft className="h-4 w-4" /> {event.title}
      </Link>
      <h1 className="mt-6 text-4xl font-semibold sm:text-5xl">Your application</h1>
      <Suspense>
        <StatusPanel />
      </Suspense>
    </Section>
  );
}
