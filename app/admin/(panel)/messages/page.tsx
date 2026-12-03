import { requireAdminPage } from "@/lib/auth";
import { listContactMessages } from "@/lib/repo/content";
import { formatDateTime } from "@/lib/format";
import { AdminHeader } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/action-button";
import { Badge } from "@/components/ui/badge";
import { deleteMessageAction, messageReadAction } from "../../actions";

export default async function MessagesPage() {
  await requireAdminPage("SUPERADMIN");
  const messages = await listContactMessages();
  return (
    <>
      <AdminHeader title="Messages" description="From the contact form." />
      <div className="space-y-3">
        {messages.map((m) => (
          <article key={m.id} className={`glass p-5 ${m.read ? "opacity-75" : "border-brand/40"}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-medium">{m.name} {!m.read && <Badge tone="brand" className="ml-2">New</Badge>}</p>
                <a href={`mailto:${m.email}`} className="text-sm text-accent hover:underline">{m.email}</a>
              </div>
              <span className="text-xs text-muted">{formatDateTime(m.createdAt)}</span>
            </div>
            <p className="mt-3 whitespace-pre-wrap text-sm">{m.message}</p>
            <div className="mt-4 flex gap-2">
              <ActionButton size="sm" variant="secondary" action={messageReadAction.bind(null, m.id, !m.read)}>{m.read ? "Mark unread" : "Mark read"}</ActionButton>
              <ActionButton size="sm" variant="ghost" confirm="Delete this message?" action={deleteMessageAction.bind(null, m.id)}>Delete</ActionButton>
            </div>
          </article>
        ))}
        {messages.length === 0 && <p className="glass p-10 text-center text-muted">No messages yet.</p>}
      </div>
    </>
  );
}
