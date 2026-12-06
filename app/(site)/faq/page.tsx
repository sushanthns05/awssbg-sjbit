import type { Metadata } from "next";
import Link from "next/link";
import { PageHero, Section } from "@/components/ui/section";
import { FaqJsonLd, FaqList } from "@/components/site/faq-list";
import { faqsFor, getPublicSnapshot } from "@/lib/public-data";

export const revalidate = 60;

export const metadata: Metadata = { alternates: { canonical: "/faq/" },
  title: "FAQ",
  description: "Answers about our events, registration and volunteering at AWS Student Builder Group SJBIT.",
};

export default async function FaqPage() {
  const faqs = faqsFor(await getPublicSnapshot());
  return (
    <>
      {faqs.length > 0 && <FaqJsonLd faqs={faqs} />}
      <PageHero eyebrow="FAQ" title="Frequently asked questions" lead="Events, registration and volunteering. Can't find your answer? Ask us." />
      <Section className="max-w-3xl">
        {faqs.length > 0 ? <FaqList faqs={faqs} grouped /> : <p className="text-muted">No questions have been published yet.</p>}
        <p className="mt-10 text-muted">
          Still have a question?{" "}
          <Link href="/contact" className="text-accent underline underline-offset-4">
            Contact us
          </Link>
          .
        </p>
      </Section>
    </>
  );
}
