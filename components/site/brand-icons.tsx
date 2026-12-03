/** Stroke icons for social brands (lucide-react no longer ships brand icons). */
type P = React.SVGProps<SVGSVGElement>;
const base = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export const InstagramIcon = (p: P) => (
  <svg {...base} {...p} aria-hidden>
    <rect x="2" y="2" width="20" height="20" rx="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
  </svg>
);

export const LinkedinIcon = (p: P) => (
  <svg {...base} {...p} aria-hidden>
    <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
    <rect width="4" height="12" x="2" y="9" />
    <circle cx="4" cy="4" r="2" />
  </svg>
);

export const DiscordIcon = (p: P) => (
  <svg {...base} {...p} aria-hidden>
    <path d="M8.5 4.5C7 4.8 5.6 5.3 4.4 6 2.6 8.7 2 11.3 2.2 13.9c1.4 1.1 2.9 1.8 4.4 2.3l1-1.6" />
    <path d="M15.5 4.5c1.5.3 2.9.8 4.1 1.5 1.8 2.7 2.4 5.3 2.2 7.9-1.4 1.1-2.9 1.8-4.4 2.3l-1-1.6" />
    <path d="M7 15.5c3.3 1.4 6.7 1.4 10 0" />
    <path d="M7.5 7.5c3-1 6-1 9 0" />
    <circle cx="9" cy="12" r="1" />
    <circle cx="15" cy="12" r="1" />
  </svg>
);

export const GithubIcon = (p: P) => (
  <svg {...base} {...p} aria-hidden>
    <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
    <path d="M9 18c-4.51 2-5-2-7-2" />
  </svg>
);
