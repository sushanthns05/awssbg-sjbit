"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/admin/toast";
import { MeetupCleanup } from "@/components/admin/meetup-cleanup";
import { statusMeta, type Status } from "@/lib/domain/status";
import { formatDateTime } from "@/lib/format";
import { bulkApproveFirstNAction, promoteNextAction, bulkMeetupVerifiedAction, bulkStatusAction, deleteRegistrationsAction, meetupVerifiedAction, setStatusAction, type DeletedPerson } from "../../actions";

type Row = {
  id: string;
  code: string;
  name: string;
  email: string;
  college: string;
  year: string;
  category: string;
  status: string;
  meetup: string;
  meetupVerified: boolean;
  createdAt: string;
};

export function RegistrationsTable({ rows, eventId, canEdit, seatsLeft, meetupUrl }: { rows: Row[]; eventId: string; canEdit: boolean; seatsLeft: number; meetupUrl: string }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const [deleted, setDeleted] = useState<DeletedPerson[]>([]);
  const [firstN, setFirstN] = useState(Math.max(1, Math.min(seatsLeft, 10)));
  const toast = useToast();
  const router = useRouter();
  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.id));

  const act = (fn: () => Promise<Parameters<typeof toast>[0]>) =>
    start(async () => {
      const res = await fn();
      toast(res);
      if (res.ok) setSelected(new Set());
      router.refresh();
    });

  const toggle = (id: string) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });

  return (
    <div className="space-y-3">
      <MeetupCleanup people={deleted} meetupUrl={meetupUrl} onClose={() => setDeleted([])} />
      {canEdit && (
        <div className="glass flex flex-wrap items-center gap-2 p-3 text-sm">
          <span className="mr-1 text-muted">{selected.size} selected</span>
          <Button size="sm" disabled={!selected.size || pending} onClick={() => act(() => bulkStatusAction([...selected], "APPROVED"))}>Approve</Button>
          <Button size="sm" variant="secondary" disabled={!selected.size || pending} onClick={() => act(() => bulkMeetupVerifiedAction([...selected]))}>Mark Meetup verified</Button>
          <Button size="sm" variant="secondary" disabled={!selected.size || pending} onClick={() => act(() => bulkStatusAction([...selected], "WAITLISTED"))}>Waitlist</Button>
          <Button size="sm" variant="secondary" disabled={!selected.size || pending} onClick={() => { if (confirm(`Reject ${selected.size} application(s)? They will be emailed.`)) act(() => bulkStatusAction([...selected], "REJECTED")); }}>Reject</Button>
          <Button
            size="sm"
            variant="danger"
            disabled={!selected.size || pending}
            onClick={() => {
              if (!confirm(`Permanently delete ${selected.size} registration(s) and their personal data? Seats are freed. This cannot be undone.`)) return;
              act(async () => {
                const r = await deleteRegistrationsAction([...selected]);
                if (r.ok && r.data) setDeleted(r.data);
                return r;
              });
            }}
          >
            <Trash2 className="h-4 w-4" /> Delete
          </Button>
          <span className="mx-2 hidden h-6 w-px bg-line sm:block" />
          <label className="flex items-center gap-2">
            <span className="text-muted">Approve first</span>
            <input type="number" min={1} value={firstN} onChange={(e) => setFirstN(Number(e.target.value))} className="field !w-20 !py-1.5" aria-label="Number to approve" />
            <span className="text-muted">pending</span>
          </label>
          <Button size="sm" variant="secondary" disabled={pending || firstN < 1} onClick={() => act(() => bulkApproveFirstNAction(eventId, firstN, false))}>Go</Button>
          <span className="mx-2 hidden h-6 w-px bg-line sm:block" />
          <Button
            size="sm"
            variant="secondary"
            disabled={pending || seatsLeft < 1}
            title={seatsLeft < 1 ? "No seats left" : "Approve the person who has waited longest; they are emailed"}
            onClick={() => act(() => promoteNextAction(eventId))}
          >
            Promote next from waitlist
          </Button>
          {pending && <Loader2 className="h-4 w-4 animate-spin text-muted" />}
          <span className="ml-auto text-xs text-muted">{seatsLeft} seats left · approvals stop automatically when full</span>
        </div>
      )}

      <div className="glass overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wider text-muted">
            <tr>
              {canEdit && (
                <th className="w-10 p-3">
                  <input type="checkbox" aria-label="Select all on this page" checked={allChecked} onChange={() => setSelected(allChecked ? new Set() : new Set(rows.map((r) => r.id)))} />
                </th>
              )}
              <th className="p-3">Applicant</th>
              <th className="p-3">College / year</th>
              <th className="p-3">Meetup</th>
              <th className="p-3">Status</th>
              <th className="p-3">Applied</th>
              {canEdit && <th className="p-3 text-right">Quick actions</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const meta = statusMeta[r.status as Status];
              return (
                <tr key={r.id} className="border-b border-line/60 last:border-0 hover:bg-fg/[0.03]">
                  {canEdit && (
                    <td className="p-3"><input type="checkbox" aria-label={`Select ${r.name}`} checked={selected.has(r.id)} onChange={() => toggle(r.id)} /></td>
                  )}
                  <td className="p-3">
                    <Link href={`/admin/registrations/${r.id}`} className="font-medium hover:text-accent hover:underline">{r.name}</Link>
                    <div className="text-xs text-muted">{r.email} · <span className="font-mono">{r.code}</span></div>
                  </td>
                  <td className="p-3">
                    <div className="max-w-[220px] truncate">{r.college}</div>
                    <div className="text-xs text-muted">{r.year} · {r.category === "SJBIT" ? "SJBIT" : "Outside"}</div>
                  </td>
                  <td className="p-3">
                    <div className="max-w-[180px] truncate text-xs">{r.meetup}</div>
                    {r.meetupVerified ? <span className="flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400"><CheckCircle2 className="h-3 w-3" /> Verified</span> : <span className="text-xs text-muted">Not verified</span>}
                  </td>
                  <td className="p-3"><Badge tone={meta?.tone ?? "neutral"}>{meta?.label.replace(" — RSVP on Meetup", "") ?? r.status}</Badge></td>
                  <td className="p-3 text-xs text-muted">{formatDateTime(new Date(r.createdAt))}</td>
                  {canEdit && (
                    <td className="p-3">
                      <div className="flex justify-end gap-1">
                        {(r.status === "PENDING_REVIEW" || r.status === "WAITLISTED") && (
                          <Button size="sm" disabled={pending} onClick={() => act(() => setStatusAction(r.id, "APPROVED"))}>Approve</Button>
                        )}
                        {r.status === "APPROVED" && (
                          <Button size="sm" variant="success" disabled={pending} onClick={() => act(() => meetupVerifiedAction(r.id, true))}>Meetup ✓</Button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr><td colSpan={7} className="p-10 text-center text-muted">No applications match these filters.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
