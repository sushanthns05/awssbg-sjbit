/**
 * Site-wide settings. Every value marked TODO is a placeholder — replace it with the real one.
 */
export const site = {
  name: "AWS Student Builder Group",
  shortName: "AWS SBG SJBIT",
  college: "SJB Institute of Technology",
  collegeShort: "SJBIT",
  city: "Bengaluru",
  description:
    "AWS Student Builder Group at SJB Institute of Technology, Bengaluru — a student-run community where we learn cloud by building real things, together.",
  hashtag: "#AWSsbgl",
  /** TODO: set a public contact email for the group. */
  contactEmail: "TODO-contact@example.com",
  /** TODO: confirm the postal address. */
  address: {
    lines: ["SJB Institute of Technology", "BGS Health & Education City, Dr. Vishnuvardhan Road", "Kengeri, Bengaluru, Karnataka 560060"],
    /** Google Maps embed URL (search embed, no API key needed). TODO: confirm pin. */
    mapEmbedUrl: "https://www.google.com/maps?q=SJB+Institute+of+Technology+Bengaluru&output=embed",
    mapLink: "https://maps.google.com/?q=SJB+Institute+of+Technology+Bengaluru",
  },
  meetupUrl: "https://www.meetup.com/aws-sbg-at-sjb-institute-of-technology/",
  socials: {
    instagram: "https://www.instagram.com/awssbg_sjbit/",
    linkedin: "https://www.linkedin.com/company/aws-student-builder-community/",
    meetup: "https://www.meetup.com/aws-sbg-at-sjb-institute-of-technology/",
    github: "https://github.com/TODO-org", // TODO
    whatsapp: "https://chat.whatsapp.com/KWkHcaZJWEB4N4SFykX8J8",
    discord: "https://discord.gg/HJs6j6RK9",
  },
  credit: "Tech Team, AWS SBG SJBIT",
  trademarkNote:
    "AWS Student Builder Groups are student-run communities; AWS and the AWS logo are trademarks of Amazon.com, Inc.",
} as const;

export const nav = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/projects", label: "Projects" },
  { href: "/events", label: "Events" },
  { href: "/team", label: "Team" },
  { href: "/contact", label: "Contact" },
] as const;
