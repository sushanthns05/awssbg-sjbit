import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireAdminPage } from "@/lib/auth";
import { findRegistration } from "@/lib/repo/registrations";
import { prisma } from "@/lib/db";
import { statusMeta, TRANSITIONS, type Status } from "@/lib/domain/status";
import { EXPERIENCE_LABELS, YEAR_LABELS } from "@/lib/validation";
import { formatDateTime } from "@/lib/format";
import { parseJson } from "@/lib/utils";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { RegistrationActions } from "./actions-panel";
import { site } from "@/content/site";

export default async function RegistrationDetail({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminPage();
  const reg = await findRegistration((await params).id);
  if (!reg) notFound();
  const status = reg.status as Status;
  const history = await prisma.auditLog.findMany({ where: { entity: "Registration", entityId: reg.id }, orderBy: { createdAt: "desc" }, take: 50 });

  const rows: [string, React.ReactNode][] = [
    ["Email", reg.email],
    ["Phone / WhatsApp", reg.phone],
    ["USN", reg.usn ?? "—"],
    ["College", reg.collegeName],
    ["Seat category", reg.seatCategory === "SJBIT" ? "SJBIT student" : "Outside college"],
    ["Department", reg.department],
    ["Year", YEAR_LABELS[reg.yearOfStudy as keyof typeof YEAR_LABELS] ?? reg.yearOfStudy],
    ["Heard from", reg.heardFrom],
    ["AWS experience", EXPERIENCE_LABELS[reg.awsExperience as keyof typeof EXPERIENCE_LABELS] ?? reg.awsExperience],
    ["Interests", parseJson<string[]>(reg.interests, []).join(", ")],
    ["Meetup identifier", reg.meetupIdentifier],
    ["Meetup verified", reg.meetupVerifiedAt ? `${formatDateTime(reg.meetupVerifiedAt)} by ${reg.meetupVerifiedBy}` : "No"],
    ["Dietary / accessibility", reg.accessibilityNeeds ?? "—"],
    ["Applied", formatDateTime(reg.createdAt)],
    ["Approved", reg.approvedAt ? formatDateTime(reg.approvedAt) : "—"],
    ["Confirmed", reg.confirmedAt ? formatDateTime(reg.confirmedAt) : "—"],
    ["Checked in", reg.checkedInAt ? `${formatDateTime(reg.checkedInAt)} by ${reg.checkedInBy}` : "—"],
    ["Consent given", formatDateTime(reg.consentAt)],
  ];

  return (
    <>
      <Link href={`/admin/registrations?event=${reg.eventId}`} className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-fg"><ArrowLeft className="h-4 w-4" /> Applications</Link>
      <AdminHeader title={reg.fullName} description={`${reg.applicationCode} · ${reg.event.title}`}>
        <Badge tone={statusMeta[status].tone} className="px-3 py-1 text-sm">{statusMeta[status].label}</Badge>
      </AdminHeader>
      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <Panel title="Details">
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[180px_1fr]">
            {rows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted">{k}</dt>
                <dd className="break-words">{v}</dd>
              </div>
            ))}
          </dl>
          {reg.statusReason && <p className="mt-4 rounded-lg bg-fg/5 p-3 text-sm">Last reason: {reg.statusReason}</p>}
        </Panel>
        <div className="space-y-6">
          {admin.role === "SUPERADMIN" ? (
            <RegistrationActions id={reg.id} status={status} allowed={[...TRANSITIONS[status]]} meetupVerified={!!reg.meetupVerifiedAt} notes={reg.notes ?? ""} eventId={reg.eventId} meetupUrl={reg.event.meetupUrl ?? site.meetupUrl} meetupIdentifier={reg.meetupIdentifier} />
          ) : (
            <Panel><p className="text-sm text-muted">Volunteers can view applications. Ask a superadmin to change statuses.</p></Panel>
          )}
          <Panel title="History">
            {history.length === 0 ? <p className="text-sm text-muted">No admin actions yet.</p> : (
              <ol className="space-y-2 text-sm">
                {history.map((h) => (
                  <li key={h.id} className="flex justify-between gap-3 border-b border-line/50 pb-2 last:border-0">
                    <span><span className="font-medium">{h.action.replace("registration.", "")}</span> <span className="text-muted">by {h.actorEmail}</span></span>
                    <span className="shrink-0 text-xs text-muted">{formatDateTime(h.createdAt)}</span>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
