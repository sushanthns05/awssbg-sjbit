import { requireAdminPage } from "@/lib/auth";
import { listAudit } from "@/lib/repo/audit";
import { formatDateTime } from "@/lib/format";
import { AdminHeader } from "@/components/admin/ui";

export default async function AuditPage() {
  await requireAdminPage("SUPERADMIN");
  const logs = await listAudit(300);
  return (
    <>
      <AdminHeader title="Audit log" description="Latest 300 admin and system actions." />
      <div className="glass overflow-x-auto">
        <table className="w-full min-w-[700px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wider text-muted">
            <tr><th className="p-3">When</th><th className="p-3">Who</th><th className="p-3">Action</th><th className="p-3">Target</th><th className="p-3">Details</th></tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id} className="border-b border-line/60 align-top last:border-0">
                <td className="whitespace-nowrap p-3 text-xs text-muted">{formatDateTime(l.createdAt)}</td>
                <td className="p-3">{l.actorEmail}</td>
                <td className="p-3 font-mono text-xs">{l.action}</td>
                <td className="p-3 text-xs">{l.entity}{l.entityId ? ` · ${l.entityId.slice(0, 12)}` : ""}</td>
                <td className="max-w-md truncate p-3 font-mono text-xs text-muted" title={l.details ?? ""}>{l.details}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
