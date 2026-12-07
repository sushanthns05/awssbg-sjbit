"use client";

import { useEffect, useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { motion } from "framer-motion";
import type { TeamMember } from "@prisma/client";
import { MemberCard } from "./member-card";
import { CLUB_ROLES, facultyAdvisor, teams, tierLabels, type Tier } from "@/content/team";
import { cn } from "@/lib/utils";
import { teamPhotoFor } from "@/lib/team-photos";

const TIER_ORDER: Tier[] = ["LEAD", "CO_LEAD", "MEMBER"];

const advisorCard = {
  id: "faculty-advisor",
  name: facultyAdvisor.name,
  title: facultyAdvisor.title,
  photo: teamPhotoFor(facultyAdvisor.name),
  linkedin: null,
  github: null,
  email: null,
  vacant: false,
} as unknown as TeamMember;

type Section = { value: string; label: string };

/** What each club role does, in short (from the final roster). */
const CLUB_ROLE_TEXT: Record<string, string> = {
  STUDENT_CO_LEAD:
    "Backs up the Student Leader and runs meetings when they're away, coordinates the team leads and tracks progress, co-plans events and looks after member onboarding.",
  SECRETARY:
    "Schedules meetings and keeps the minutes, attendance and club records, and prepares official letters, permissions and event reports for the college.",
};

export function TeamSections({ members }: { members: TeamMember[] }) {
  const leaders = members.filter((m) => m.tier === "LEADER");
  // Student Co-Lead, then Secretary. They also sit on a team, which their card mentions.
  const clubRoles = CLUB_ROLES.flatMap((tier) => members.filter((m) => m.team === "LEADERSHIP" && m.tier === tier && !m.vacant));
  const alsoOn = (m: TeamMember) => {
    const other = members.find((x) => x.team !== "LEADERSHIP" && x.name.trim().toLowerCase() === m.name.trim().toLowerCase());
    const team = other && teams.find((t) => t.key === other.team);
    return other && team ? `${tierLabels[other.tier as Tier]}, ${team.name}` : null;
  };
  const teamSections = teams
    .map((t) => ({ team: t, people: members.filter((m) => m.team === t.key) }))
    .filter((s) => s.people.length > 0);

  const sections: Section[] = [
    { value: "faculty", label: "Faculty Advisor" },
    ...(leaders.length > 0 ? [{ value: "leader", label: clubRoles.length > 0 ? "Club Leadership" : "Student Leader" }] : []),
    ...teamSections.map(({ team }) => ({ value: team.key.toLowerCase(), label: team.short })),
  ];

  const [active, setActive] = useState(sections[0]!.value);

  // Open the section named in the URL (/team#technical) and keep the URL in step with the tabs.
  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.slice(1);
      if (sections.some((s) => s.value === h)) setActive(h);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const select = (value: string) => {
    setActive(value);
    history.replaceState(null, "", `#${value}`);
  };

  return (
    <Tabs.Root value={active} onValueChange={select}>
      <Tabs.List aria-label="Team sections" className="-mx-2 -mt-2 flex gap-2 overflow-x-auto p-2">
        {sections.map((s) => (
          <Tabs.Trigger
            key={s.value}
            value={s.value}
            className={cn(
              "min-h-11 shrink-0 rounded-full border border-line px-4 py-2 text-sm font-medium text-muted transition",
              "hover:border-fg/30 hover:text-fg data-[state=active]:border-brand data-[state=active]:bg-brand data-[state=active]:text-ink",
            )}
          >
            {s.label}
          </Tabs.Trigger>
        ))}
      </Tabs.List>

      <div className="mt-10">
        <Tabs.Content value="faculty" className="focus-visible:outline-none">
          <Panel>
            <Feature
              eyebrow="Faculty Advisor"
              card={<MemberCard m={advisorCard} size="lg" label={facultyAdvisor.titleLines} />}
              title="Faculty Advisor, AWS SBG SJBIT"
              text="Advises the AWS Student Builder Group on behalf of SJB Institute of Technology."
            />
          </Panel>
        </Tabs.Content>

        {leaders.length > 0 && (
          <Tabs.Content value="leader" className="focus-visible:outline-none">
            <Panel>
              <Feature
                eyebrow="Student Leader"
                card={leaders.map((m) => (
                  <MemberCard key={m.id} m={m} size="lg" label={m.title} />
                ))}
                title="Leading AWS SBG at SJBIT"
                text="Sets the direction for the group, works with all five teams and represents SJBIT in the AWS Student Builder Group programme."
              />
              {clubRoles.map((m) => {
                const also = alsoOn(m);
                const role = tierLabels[m.tier as Tier];
                return (
                  <div key={m.id} className="mt-14 border-t border-line pt-12">
                    <Feature
                      eyebrow={role}
                      card={<MemberCard m={m} size="lg" label={also ? [role, also] : role} />}
                      title={`${role}, AWS SBG SJBIT`}
                      text={`${CLUB_ROLE_TEXT[m.tier] ?? ""}${also ? ` Also ${also.replace(/^Member,/, "a member of the").replace(/^Co-Lead,/, "Co-Lead of the").replace(/^Lead,/, "Lead of the")}.` : ""}`}
                    />
                  </div>
                );
              })}
            </Panel>
          </Tabs.Content>
        )}

        {teamSections.map(({ team: t, people }) => {
          const groups = TIER_ORDER.map((tier) => ({ tier, list: people.filter((m) => m.tier === tier) })).filter((g) => g.list.length > 0);
          return (
            <Tabs.Content key={t.key} value={t.key.toLowerCase()} className="focus-visible:outline-none">
              <Panel>
                <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <h2 className="text-3xl font-semibold sm:text-4xl">{t.name}</h2>
                    <p className="mt-2 max-w-xl text-muted">{t.blurb}</p>
                  </div>
                  <ul className="flex flex-wrap gap-2">
                    {t.responsibilities.map((r) => (
                      <li key={r} className="rounded-full border border-line px-3 py-1 text-xs text-muted">{r}</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-8">
                  {groups.map(({ tier, list }) => (
                    <div key={tier}>
                      <p className="label-mono mb-4">{tier === "MEMBER" ? "Members" : tierLabels[tier]}</p>
                      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                        {list.map((m) => (
                          <MemberCard key={m.id} m={m} label={m.vacant ? t.name : tierLabels[tier]} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </Panel>
            </Tabs.Content>
          );
        })}
      </div>
    </Tabs.Root>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </motion.div>
  );
}

function Feature({ eyebrow, card, title, text }: { eyebrow: string; card: React.ReactNode; title: string; text: string }) {
  return (
    <>
      <p className="label-mono mb-6 !text-accent">{eyebrow}</p>
      <div className="grid gap-6 sm:grid-cols-[minmax(0,320px)_1fr] sm:items-center">
        {card}
        <div className="max-w-md">
          <h2 className="text-3xl font-semibold">{title}</h2>
          <p className="mt-3 text-muted">{text}</p>
        </div>
      </div>
    </>
  );
}
