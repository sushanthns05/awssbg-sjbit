/**
 * Seed projects. Entries with `placeholder: true` are SAMPLES (TODO: replace with real projects) and
 * are shown with a "Sample" label on the site. Edit later from /admin/projects.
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
    githubUrl: "https://github.com/TODO-org/aws-sbg-sjbit", // TODO
    contributors: ["Tech Team"],
    featured: true,
  },
  {
    slug: "serverless-attendance",
    title: "Serverless Attendance Tracker",
    description: "TODO: sample project. QR-based attendance for college events on AWS Lambda and DynamoDB.",
    tags: ["Cloud", "Web"],
    tech: ["AWS Lambda", "DynamoDB", "API Gateway"],
    contributors: ["TODO"],
    featured: true,
    placeholder: true,
  },
  {
    slug: "notes-summariser",
    title: "Lecture Notes Summariser",
    description: "TODO: sample project. Upload lecture notes and get key points and quiz questions.",
    tags: ["AI/ML", "Cloud"],
    tech: ["Amazon Bedrock", "S3", "Python"],
    contributors: ["TODO"],
    featured: true,
    placeholder: true,
  },
  {
    slug: "ci-starter",
    title: "Student CI/CD Starter Kit",
    description: "TODO: sample project. A template repo with tests, linting and automatic deploys for student projects.",
    tags: ["DevOps", "Open Source"],
    tech: ["GitHub Actions", "Docker", "AWS App Runner"],
    contributors: ["TODO"],
    placeholder: true,
  },
];
