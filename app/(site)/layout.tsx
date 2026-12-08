import { Header } from "@/components/site/header";
import { Footer } from "@/components/site/footer";
import { CursorEffects } from "@/components/site/cursor-effects";
import { UtmTracker } from "@/components/site/utm-tracker";
import { LiveProvider, type LiveData } from "@/components/site/live-data";
import { getPublicSnapshot } from "@/lib/public-data";
import { publicSeatInfo } from "@/lib/domain/event";

/** On the full server, refresh at least every minute. (Ignored in the static Firebase build.) */
export const revalidate = 60;

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const snapshot = await getPublicSnapshot();
  const initial: LiveData = {
    showMeetup: snapshot.showMeetup,
    volunteerOpen: snapshot.volunteerOpen,
    events: Object.fromEntries(snapshot.events.filter((e) => e.hasRegistration).map((e) => [e.slug, publicSeatInfo(e)])),
    forms: snapshot.forms,
  };
  return (
    <LiveProvider initial={initial}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-brand focus:px-4 focus:py-2 focus:text-ink">
        Skip to content
      </a>
      <div className="print:hidden">
        <Header />
      </div>
      <main id="main" className="relative">
        {children}
      </main>
      <div className="print:hidden">
        <Footer />
        <CursorEffects />
      </div>
      <UtmTracker />
    </LiveProvider>
  );
}
