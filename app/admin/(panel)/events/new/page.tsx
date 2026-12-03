import { requireAdminPage } from "@/lib/auth";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { EventForm } from "../event-form";

export default async function NewEvent() {
  await requireAdminPage("SUPERADMIN");
  return (
    <>
      <AdminHeader title="New event" description="Registration settings (capacity, quotas) appear after you create it." />
      <Panel><EventForm /></Panel>
    </>
  );
}
