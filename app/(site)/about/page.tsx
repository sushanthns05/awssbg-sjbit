import type { Metadata } from "next";
import Link from "next/link";
import { Target, Telescope, Users2, ArrowRight } from "lucide-react";
import { PageHero, Section, SectionHeading } from "@/components/ui/section";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { Button } from "@/components/ui/button";
import { about } from "@/content/about";
import { site } from "@/content/site";
import { isMeetupVisible } from "@/lib/repo/events";

export const metadata: Metadata = {
  title: "About",
  description: `What the AWS Student Builder Group at ${site.college}, ${site.city} is, what we do and what members get.`,
};

export const revalidate = 60;

export default async function AboutPage() {
  const showMeetup = await isMeetupVisible();
  return (
    <>
      <PageHero
        eyebrow="About us"
        title={<>A builder community at <span className="text-gradient">SJBIT, Bengaluru</span></>}
        lead={about.whatIsSbg}
      />

      <Section>
        <Stagger className="grid gap-4 md:grid-cols-3">
          {[
            { icon: Target, title: "Mission", body: about.mission },
            { icon: Users2, title: "What we do", body: about.whatWeDo },
            { icon: Telescope, title: "Vision", body: about.vision },
          ].map(({ icon: Icon, title, body }) => (
            <StaggerItem key={title} className="glass glow-hover p-7">
              <Icon className="h-6 w-6 text-accent" />
              <h2 className="mt-5 text-2xl font-semibold">{title}</h2>
              <p className="mt-3 leading-relaxed text-muted">{body}</p>
            </StaggerItem>
          ))}
        </Stagger>
      </Section>

      <Section className="pt-0 sm:pt-0">
        <SectionHeading eyebrow="What we value" title="How we work" />
        <Stagger className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2">
          {about.values.map((v, i) => (
            <StaggerItem key={v.title} className="bg-bg p-8">
              <p className="font-mono text-sm text-accent">0{i + 1}</p>
              <h3 className="mt-3 text-xl font-semibold">{v.title}</h3>
              <p className="mt-2 text-muted">{v.body}</p>
            </StaggerItem>
          ))}
        </Stagger>
      </Section>

      <Section className="pt-0 sm:pt-0">
        <SectionHeading eyebrow="Membership" title="What members get" lead="Membership is free and open to students. Here's what you can expect." />
        <Stagger className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {about.benefits.map((b) => (
            <StaggerItem key={b.title} className="glass p-6">
              <h3 className="text-lg font-semibold">{b.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{b.body.replace(/\s*TODO:.*$/, "")}</p>
            </StaggerItem>
          ))}
        </Stagger>
        <Reveal className="mt-12 flex flex-wrap gap-3">
          <Button asChild><Link href="/team">Meet the team <ArrowRight className="h-4 w-4" /></Link></Button>
          {showMeetup ? (
            <Button asChild variant="secondary"><a href={site.meetupUrl} target="_blank" rel="noopener noreferrer">Join on Meetup</a></Button>
          ) : (
            <Button asChild variant="secondary"><Link href="/events">See events</Link></Button>
          )}
        </Reveal>
        <p className="mt-10 text-xs text-muted">{site.trademarkNote} This group is student-run and is not an official AWS entity.</p>
      </Section>
    </>
  );
}
