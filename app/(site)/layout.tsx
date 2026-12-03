import { Header } from "@/components/site/header";
import { Footer } from "@/components/site/footer";
import { CursorEffects } from "@/components/site/cursor-effects";
import { isMeetupVisible } from "@/lib/repo/events";

/** Refresh at least every minute so registration-dependent UI (e.g. Meetup links) stays current. */
export const revalidate = 60;

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const showMeetup = await isMeetupVisible();
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-brand focus:px-4 focus:py-2 focus:text-ink">
        Skip to content
      </a>
      <Header />
      <main id="main" className="relative">
        {children}
      </main>
      <Footer showMeetup={showMeetup} />
      <CursorEffects />
    </>
  );
}
