import type { Metadata } from "next";
import type { TeamMember } from "@prisma/client";
import { PageHero, Section } from "@/components/ui/section";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { MemberCard } from "@/components/site/member-card";
import { teams, tierLabels, type Tier } from "@/content/team";
import { getPublicSnapshot } from "@/lib/public-data";

export const metadata: Metadata = { title: "Team", description: "Meet the students who run AWS SBG SJBIT." };
export const revalidate = 60;

const TIER_ORDER: Tier[] = ["LEAD", "CO_LEAD", "MEMBER"];

export default async function TeamPage() {
  const all = (await getPublicSnapshot()).team;
  const leaders = all.filter((m) => m.tier === "LEADER");

  return (
    <>
      <PageHero
        eyebrow="Team"
        title={<>The people <span className="text-gradient">behind the builds</span></>}
        lead="A student leader and five teams who plan, build, design and run everything you see here."
      />

      {leaders.length > 0 && (
        <Section className="pb-0 sm:pb-0">
          <Reveal>
            <p className="label-mono mb-6 !text-accent">Student Leader</p>
            <div className="grid gap-6 sm:grid-cols-[minmax(0,320px)_1fr] sm:items-center">
              {leaders.map((m) => (
                <MemberCard key={m.id} m={m} size="lg" label={m.title} />
              ))}
              <div className="max-w-md">
                <h2 className="text-3xl font-semibold">Leading AWS SBG at SJBIT</h2>
                <p className="mt-3 text-muted">
                  Sets the direction for the group, works with all five teams and represents SJBIT in the AWS Student Builder Group programme.
                </p>
              </div>
            </div>
          </Reveal>
        </Section>
      )}

      {teams.map((t, idx) => {
        const people = all.filter((m) => m.team === t.key);
        if (people.length === 0) return null;
        const groups = TIER_ORDER.map((tier) => ({ tier, list: people.filter((m) => m.tier === tier) })).filter((g) => g.list.length > 0);
        return (
          <Section key={t.key} id={t.key.toLowerCase()} className="pb-0 sm:pb-0" aria-labelledby={`${t.key}-title`}>
            <Reveal className="mb-8 flex flex-col gap-4 border-t border-line/70 pt-10 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="font-mono text-sm text-accent">0{idx + 1}</p>
                <h2 id={`${t.key}-title`} className="mt-2 text-3xl font-semibold sm:text-4xl">{t.name}</h2>
                <p className="mt-2 max-w-xl text-muted">{t.blurb}</p>
              </div>
              <ul className="flex flex-wrap gap-2">
                {t.responsibilities.map((r) => (
                  <li key={r} className="rounded-full border border-line px-3 py-1 text-xs text-muted">{r}</li>
                ))}
              </ul>
            </Reveal>
            <div className="space-y-8">
              {groups.map(({ tier, list }) => (
                <div key={tier}>
                  <p className="label-mono mb-4">{tier === "MEMBER" ? "Members" : tierLabels[tier]}</p>
                  <Stagger className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                    {list.map((m: TeamMember) => (
                      <StaggerItem key={m.id}>
                        <MemberCard m={m} label={m.vacant ? t.name : tierLabels[tier]} />
                      </StaggerItem>
                    ))}
                  </Stagger>
                </div>
              ))}
            </div>
          </Section>
        );
      })}
      <div className="h-8" />
    </>
  );
}
