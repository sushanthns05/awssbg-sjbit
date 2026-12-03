"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Mail, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/admin/ui";
import { useToast } from "@/components/admin/toast";
import { MeetupCleanup } from "@/components/admin/meetup-cleanup";
import { statusMeta, type Status } from "@/lib/domain/status";
import { deleteRegistrationsAction, meetupVerifiedAction, notesAction, resendEmailAction, setStatusAction, type DeletedPerson } from "../../../actions";

const VERB: Partial<Record<Status, string>> = {
  APPROVED: "Approve (hold a seat)",
  CONFIRMED: "Confirm",
  WAITLISTED: "Move to waitlist",
  REJECTED: "Reject",
  CANCELLED: "Cancel",
  PENDING_REVIEW: "Back to pending review",
  CHECKED_IN: "Check in",
  NO_SHOW: "Mark no-show",
};

export function RegistrationActions({ id, status, allowed, meetupVerified, notes, eventId, meetupUrl, meetupIdentifier }: { id: string; status: Status; allowed: Status[]; meetupVerified: boolean; notes: string; eventId: string; meetupUrl: string; meetupIdentifier: string }) {
  const [pending, start] = useTransition();
  const [text, setText] = useState(notes);
  const [reason, setReason] = useState("");
  const [deleted, setDeleted] = useState<DeletedPerson[] | null>(null);
  const toast = useToast();
  const router = useRouter();
  const act = (fn: () => ReturnType<typeof notesAction>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      toast(r);
      if (r.ok) after?.();
      router.refresh();
    });

  if (deleted) {
    return (
      <Panel title="Deleted">
        <MeetupCleanup people={deleted} meetupUrl={meetupUrl} onClose={() => router.push(`/admin/registrations?event=${eventId}`)} />
        <Button asChild size="sm" variant="secondary" className="mt-4"><Link href={`/admin/registrations?event=${eventId}`}>Back to applications</Link></Button>
      </Panel>
    );
  }

  // Confirmation goes through the Meetup checkbox, check-in through the scanner.
  const buttons = allowed.filter((s) => s !== "CONFIRMED" && s !== "CHECKED_IN" && !(status === "CONFIRMED" && s === "APPROVED"));

  return (
    <>
      <Panel title="Status">
        <label className="flex items-start gap-3 rounded-xl border border-line p-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 h-5 w-5 accent-[#FF9900]"
            checked={meetupVerified}
            disabled={pending || status === "CHECKED_IN"}
            onChange={(e) => act(() => meetupVerifiedAction(id, e.target.checked))}
          />
          <span>
            <strong>Meetup RSVP verified</strong>
            <span className="block text-muted">
              {status === "APPROVED" ? "Ticking this confirms the attendee and emails their QR ticket." : status === "PENDING_REVIEW" || status === "WAITLISTED" ? "Stored now; they'll be confirmed automatically on approval." : status === "CONFIRMED" ? "Unticking moves them back to Approved and revokes the ticket." : ""}
            </span>
          </span>
        </label>
        <label className="mt-4 block text-sm">
          <span className="text-muted">Reason (optional, shown to the applicant for cancellations)</span>
          <input className="field mt-1" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
        </label>
        <div className="mt-4 flex flex-wrap gap-2">
          {buttons.map((s) => (
            <Button
              key={s}
              size="sm"
              variant={s === "APPROVED" ? "primary" : s === "REJECTED" || s === "CANCELLED" ? "danger" : "secondary"}
              disabled={pending}
              onClick={() => act(() => setStatusAction(id, s, reason || undefined))}
            >
              {VERB[s] ?? statusMeta[s].label}
            </Button>
          ))}
          {pending && <Loader2 className="h-4 w-4 animate-spin self-center" />}
        </div>
        <Button size="sm" variant="ghost" className="mt-3" disabled={pending} onClick={() => act(() => resendEmailAction(id))}>
          <Mail className="h-4 w-4" /> Resend status email
        </Button>
      </Panel>

      <Panel title="Internal notes">
        <textarea className="field min-h-24" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} aria-label="Internal notes" />
        <Button size="sm" variant="secondary" className="mt-3" disabled={pending} onClick={() => act(() => notesAction(id, text))}>Save notes</Button>
      </Panel>

      <Panel title="Privacy">
        <p className="text-sm text-muted">
          Permanently delete this person&apos;s registration and personal data (for example on request). Frees their seat. This cannot be undone.
          It does not remove their Meetup RSVP: after deleting, remove <strong className="text-fg">{meetupIdentifier}</strong> from the event&apos;s attendees on Meetup.
        </p>
        <Button
          size="sm"
          variant="danger"
          className="mt-3"
          disabled={pending}
          onClick={() => {
            if (!confirm("Permanently delete this registration and all personal data? This cannot be undone.")) return;
            start(async () => {
              const r = await deleteRegistrationsAction([id]);
              toast(r);
              if (r.ok && r.data) setDeleted(r.data);
            });
          }}
        >
          <Trash2 className="h-4 w-4" /> Delete personal data
        </Button>
      </Panel>
    </>
  );
}
