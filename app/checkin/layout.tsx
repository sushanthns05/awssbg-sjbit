import type { Metadata } from "next";

export const metadata: Metadata = { title: { default: "Door check-in", template: "%s · Door check-in" }, robots: { index: false, follow: false } };

/** The door check-in page for ticket scanners: its own login, separate from the admin dashboard. */
export default function CheckinLayout({ children }: { children: React.ReactNode }) {
  return children;
}
