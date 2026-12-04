import type { Metadata } from "next";
import { PageHero, Section } from "@/components/ui/section";
import { TeamSections } from "@/components/site/team-sections";
import { getPublicSnapshot } from "@/lib/public-data";

export const metadata: Metadata = { title: "Team", description: "Meet the students who run AWS SBG SJBIT." };
export const revalidate = 60;

export default async function TeamPage() {
  const all = (await getPublicSnapshot()).team;

  return (
    <>
      <PageHero
        eyebrow="Team"
        title={<>The people <span className="text-gradient">behind the builds</span></>}
        lead="A faculty advisor, a student leader and five teams who plan, build, design and run everything you see here."
      />
      <Section className="pt-10 sm:pt-14">
        <TeamSections members={all} />
      </Section>
    </>
  );
}
