import type { Metadata } from "next";
import { PageHero, Section } from "@/components/ui/section";
import { getPublicSnapshot } from "@/lib/public-data";
import { ProjectGrid } from "./project-grid";

export const metadata: Metadata = { alternates: { canonical: "/projects/" }, title: "Projects", description: "Open-source projects built by members of AWS SBG SJBIT." };
export const revalidate = 60;

export default async function ProjectsPage() {
  const { projects } = await getPublicSnapshot();
  return (
    <>
      <PageHero
        eyebrow="Projects"
        title={<>Built by students. <span className="text-gradient">Shipped for real.</span></>}
        lead="Everything here was designed, built and deployed by members. Filter by what you're into, then go read the code."
      />
      <Section>
        <ProjectGrid projects={projects} />
      </Section>
    </>
  );
}
