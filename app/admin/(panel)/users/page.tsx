import { requireAdminPage, roleFor } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/action-button";
import { Badge } from "@/components/ui/badge";
import { UserForm } from "./user-form";
import { setAdminActiveAction } from "../../actions";

export default async function UsersPage() {
  const me = await requireAdminPage("SUPERADMIN");
  const users = await prisma.adminUser.findMany({ orderBy: { createdAt: "asc" } });
  return (
    <>
      <AdminHeader title="Admin accounts" description="Emails listed in the ADMIN_EMAILS environment variable are superadmins; everyone else is a volunteer (check-in and view only)." />
      <Panel title="Add or reset an account" className="mb-6"><UserForm /></Panel>
      <div className="glass divide-y divide-line">
        {users.map((u) => (
          <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-medium">{u.name} <span className="text-sm font-normal text-muted">{u.email}</span></p>
              <p className="text-xs text-muted">Last login: {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : "never"}</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={roleFor(u.email) === "SUPERADMIN" ? "brand" : "info"}>{roleFor(u.email) === "SUPERADMIN" ? "Superadmin" : "Volunteer"}</Badge>
              {!u.active && <Badge tone="danger">Inactive</Badge>}
              {u.email !== me.email && (
                <ActionButton size="sm" variant="secondary" action={setAdminActiveAction.bind(null, u.email, !u.active)}>{u.active ? "Deactivate" : "Activate"}</ActionButton>
              )}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
