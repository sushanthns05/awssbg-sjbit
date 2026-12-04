import { requireAdminPage } from "@/lib/auth";
import { listTeamMembers } from "@/lib/repo/content";
import { teams, tierLabels, type Tier } from "@/content/team";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/action-button";
import { MemberForm } from "./member-form";
import { teamPhotoFor } from "@/lib/team-photos";
import { deleteTeamMemberAction } from "../../actions";

export default async function TeamAdmin() {
  await requireAdminPage("SUPERADMIN");
  const members = await listTeamMembers();
  const groups = [{ key: "LEADERSHIP", name: "Leadership" }, ...teams];
  return (
    <>
      <AdminHeader title="Team" description="Saved changes appear on the public team page within about 5 minutes." />
      <Panel title="Add a member" className="mb-6"><MemberForm /></Panel>
      <div className="space-y-6">
        {groups.map((g) => {
          const list = members.filter((m) => m.team === g.key);
          if (!list.length) return null;
          return (
            <Panel key={g.key} title={`${g.name} (${list.filter((m) => !m.vacant).length})`}>
              <div className="space-y-3">
                {list.map((m) => (
                  <details key={m.id} className="rounded-xl border border-line p-3">
                    <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">{m.vacant ? "Open position" : m.name} <span className="text-sm font-normal text-muted">· {tierLabels[m.tier as Tier]}</span></span>
                      <span className="text-xs text-muted">{m.photo ? (m.photo.startsWith("data:") ? "photo ✓ (uploaded)" : "photo ✓") : !m.vacant && teamPhotoFor(m.name) ? "photo ✓ (Pictures folder)" : "no photo"}</span>
                    </summary>
                    <div className="mt-4"><MemberForm m={m} /></div>
                    <ActionButton size="sm" variant="ghost" className="mt-2" confirm={`Remove ${m.name}?`} action={deleteTeamMemberAction.bind(null, m.id)}>Remove</ActionButton>
                  </details>
                ))}
              </div>
            </Panel>
          );
        })}
      </div>
    </>
  );
}
