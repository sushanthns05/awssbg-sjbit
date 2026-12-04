import Link from "next/link";
import { requireAdminPage } from "@/lib/auth";
import { isVolunteeringOpen } from "@/lib/services/volunteers";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/action-button";
import { Badge } from "@/components/ui/badge";
import { setVolunteeringOpenAction } from "../../actions";

export default async function SettingsAdmin() {
  await requireAdminPage("SUPERADMIN");
  const open = await isVolunteeringOpen();
  return (
    <>
      <AdminHeader title="Settings" description="Site-wide switches. Changes show on the public site within a minute." />
      <Panel title="Volunteer applications">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 font-medium">
              The volunteer form is <Badge tone={open ? "success" : "neutral"}>{open ? "Open" : "Closed"}</Badge>
            </p>
            <p className="mt-1 text-sm text-muted">
              When closed, /volunteer shows a “closed” notice instead of the form. Applications so far stay in{" "}
              <Link href="/admin/volunteers" className="text-accent underline">Volunteers</Link>.
            </p>
          </div>
          <ActionButton variant={open ? "secondary" : "primary"} action={setVolunteeringOpenAction.bind(null, !open)} confirm={open ? "Close volunteer applications?" : undefined}>
            {open ? "Close applications" : "Open applications"}
          </ActionButton>
        </div>
      </Panel>
    </>
  );
}
