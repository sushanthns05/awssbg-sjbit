/**
 * Seed projects (real projects only). After the first seed, manage them from /admin/projects.
 */
export const projectTags = ["AI/ML", "Cloud", "DevOps", "Open Source", "Web"] as const;
export type ProjectTag = (typeof projectTags)[number];

export const projects: {
  slug: string;
  title: string;
  description: string;
  tags: ProjectTag[];
  tech: string[];
  githubUrl?: string;
  demoUrl?: string;
  contributors: string[];
  featured?: boolean;
  placeholder?: boolean;
}[] = [
  {
    slug: "sbg-website",
    title: "AWS SBG SJBIT Website",
    description:
      "This site: event registration with admin-controlled seats, Meetup RSVP verification, QR tickets and venue check-in.",
    tags: ["Web", "Open Source"],
    tech: ["Next.js", "TypeScript", "Prisma", "Tailwind CSS"],
    githubUrl: "https://github.com/sushanthns05/awssbg-sjbit",
    contributors: ["Tech Team"],
    featured: true,
  },
  // Add the group's real projects here or from Admin → Projects.
];
