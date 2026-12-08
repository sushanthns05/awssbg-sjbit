"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { RegistrationState } from "@/lib/domain/event";
import { apiUrl } from "@/lib/utils";
import { emptyFormConfigs, type FormConfigs } from "@/lib/forms/config";

export type SeatInfo = { capacity: number; seatsLeft: number; state: RegistrationState };
export type LiveData = { showMeetup: boolean; volunteerOpen: boolean; events: Record<string, SeatInfo>; forms: FormConfigs };

const Ctx = createContext<LiveData>({ showMeetup: false, volunteerOpen: true, events: {}, forms: emptyFormConfigs() });

/**
 * Holds values that change minute to minute. Pages render with the server/build-time values, then
 * this refreshes them from the backend (/api/public/live) on load, every 30 s and on tab focus.
 */
export function LiveProvider({ initial, children }: { initial: LiveData; children: React.ReactNode }) {
  const [data, setData] = useState(initial);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch(apiUrl("/api/public/live"), { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: Partial<LiveData> | null) =>
          alive &&
          d &&
          setData((prev) => {
            const next = { ...prev, ...d };
            // Keep the same object while the forms are unchanged, so open forms don't re-render every poll.
            if (d.forms && JSON.stringify(d.forms) === JSON.stringify(prev.forms)) next.forms = prev.forms;
            return next;
          }),
        )
        .catch(() => undefined);
    load();
    const id = setInterval(load, 30_000);
    window.addEventListener("focus", load);
    return () => {
      alive = false;
      clearInterval(id);
      window.removeEventListener("focus", load);
    };
  }, []);
  return <Ctx.Provider value={data}>{children}</Ctx.Provider>;
}

export const useLive = () => useContext(Ctx);
export const useSeat = (slug: string): SeatInfo | undefined => useContext(Ctx).events[slug];
/** The current wording and extra questions of a public form (Admin → Forms). */
export const useFormConfig = (kind: keyof FormConfigs) => useContext(Ctx).forms[kind];

/** Renders children only while Meetup links should be public (registration open somewhere). */
export function MeetupOnly({ children, fallback = null }: { children: React.ReactNode; fallback?: React.ReactNode }) {
  return <>{useLive().showMeetup ? children : fallback}</>;
}
