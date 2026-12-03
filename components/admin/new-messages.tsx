import Link from "next/link";
import { Inbox } from "lucide-react";
import { listContactMessages } from "@/lib/repo/content";
import { formatDateTime } from "@/lib/format";

/** Unread contact-form messages, shown at the top of the admin overview. Renders nothing when all are read. */
export async function NewMessages() {
  const unread = (await listContactMessages()).filter((m) => !m.read);
  if (unread.length === 0) return null;
  return (
    <section className="mb-6 rounded-2xl border-2 border-brand/50 bg-brand/10 p-5" aria-labelledby="new-messages">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="new-messages" className="flex items-center gap-2 text-lg font-semibold">
          <Inbox className="h-5 w-5 text-accent" /> {unread.length} new contact message{unread.length === 1 ? "" : "s"}
        </h2>
        <Link href="/admin/messages" className="text-sm font-medium text-accent hover:underline">Open inbox →</Link>
      </div>
      <ul className="mt-3 space-y-2">
        {unread.slice(0, 3).map((m) => (
          <li key={m.id} className="rounded-xl bg-bg/60 p-3 text-sm">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="font-medium">{m.name} <span className="font-normal text-muted">· {m.email}</span></span>
              <span className="text-xs text-muted">{formatDateTime(m.createdAt)}</span>
            </div>
            <p className="mt-1 line-clamp-2 text-muted">{m.message}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
