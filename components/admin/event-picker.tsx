"use client";

import { usePathname, useRouter } from "next/navigation";

export function EventPicker({ events, value }: { events: { id: string; title: string }[]; value: string }) {
  const router = useRouter();
  const pathname = usePathname();
  if (events.length <= 1) return null;
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted">Event</span>
      <select className="field !w-auto !py-1.5" value={value} onChange={(e) => router.push(`${pathname}?event=${e.target.value}`)}>
        {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
      </select>
    </label>
  );
}
