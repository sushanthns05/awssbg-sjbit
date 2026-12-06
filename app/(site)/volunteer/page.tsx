import type { Metadata } from "next";
import { PageHero, Section } from "@/components/ui/section";
import { featuredEvent, getPublicSnapshot } from "@/lib/public-data";
import { formatDate } from "@/lib/format";
import { VolunteerForm } from "./volunteer-form";

export const revalidate = 60;

export const metadata: Metadata = { alternates: { canonical: "/volunteer/" },
  title: "Volunteer",
  description: "Apply to volunteer with AWS Student Builder Group SJBIT: Technical, Corporate or Creatives.",
};

export default async function VolunteerPage() {
  const event = featuredEvent(await getPublicSnapshot());
  return (
    <>
      <PageHero
        eyebrow="Volunteer"
        title="Help us run the show"
        lead="Join the crew behind our events: Technical, Corporate or Creatives. Tell us a little about yourself and we'll get back to you by email."
      />
      <Section className="max-w-3xl">
        <VolunteerForm eventDay={event ? formatDate(event.startsAt) : null} />
      </Section>
    </>
  );
}
