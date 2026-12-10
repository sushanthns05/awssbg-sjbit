import type { Metadata } from "next";
import { PageHero, Section } from "@/components/ui/section";
import { TeamSections } from "@/components/site/team-sections";
import { VolunteerCta } from "@/components/site/volunteer-cta";
import { getPublicSnapshot } from "@/lib/public-data";

export const metadata: Metadata = { alternates: { canonical: "/team/" }, title: "Team", description: "Meet the students who run AWS SBG SJBIT." };
export const revalidate = 60;

export default async function TeamPage() {
  const all = (await getPublicSnapshot()).team;

  return (
    <>
      <PageHero
        eyebrow="Team"
        title={<>The people <span className="text-gradient">behind the builds</span></>}
        lead="Two faculty advisors, a student leader and five teams who plan, build, design and run everything you see here."
      />
      <Section className="pt-10 sm:pt-14">
        <TeamSections members={all} />
        <VolunteerCta className="mt-16" title="Not on the team yet?" lead="Help out at our events as a volunteer: Technical, Corporate or Creatives." />
      </Section>
    </>
  );
}
