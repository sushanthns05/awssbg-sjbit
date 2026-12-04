import type { AgendaType } from "@/lib/domain/agenda";

/**
 * Draft agenda skeleton for the Launch Event (14 Dec 2026, 1:30–4:30 PM IST).
 * Seeded once, UNPUBLISHED, so nothing shows on the site until you edit and publish each slot
 * in Admin → Agenda. Times are IST ("HH:MM"). Do not publish a slot that still says TODO.
 */
export type AgendaSeed = { start: string; end: string; type: AgendaType; title: string; description?: string };

export const launchAgendaSkeleton: AgendaSeed[] = [
  { start: "13:30", end: "13:50", type: "CHECK_IN", title: "Check-in and welcome", description: "TODO: confirm check-in process (show your QR ticket and college ID)." },
  { start: "13:50", end: "14:05", type: "TALK", title: "TODO: Opening", description: "TODO: who opens the event and what they cover." },
  { start: "14:05", end: "14:50", type: "TALK", title: "TODO: Session 1 title", description: "TODO: session details." },
  { start: "14:50", end: "15:05", type: "BREAK", title: "Break" },
  { start: "15:05", end: "15:50", type: "WORKSHOP", title: "TODO: Session 2 title", description: "TODO: session details." },
  { start: "15:50", end: "16:10", type: "NETWORKING", title: "Networking", description: "TODO: confirm format." },
  { start: "16:10", end: "16:25", type: "QA", title: "Q&A" },
  { start: "16:25", end: "16:30", type: "TALK", title: "TODO: Closing" },
];
