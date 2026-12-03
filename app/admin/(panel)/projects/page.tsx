import { requireAdminPage } from "@/lib/auth";
import { listProjects } from "@/lib/repo/content";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/action-button";
import { Badge } from "@/components/ui/badge";
import { ProjectForm } from "./project-form";
import { deleteProjectAction } from "../../actions";

export default async function ProjectsAdmin() {
  await requireAdminPage("SUPERADMIN");
  const projects = await listProjects();
  return (
    <>
      <AdminHeader title="Projects" description="Shown on /projects and the home page." />
      <Panel title="Add a project" className="mb-6"><ProjectForm /></Panel>
      <div className="space-y-3">
        {projects.map((p) => (
          <details key={p.id} className="glass p-4">
            <summary className="flex cursor-pointer flex-wrap items-center gap-2 font-medium">
              {p.title} {p.featured && <Badge tone="brand">Featured</Badge>} {p.placeholder && <Badge>Sample</Badge>}
            </summary>
            <div className="mt-4"><ProjectForm p={p} /></div>
            <ActionButton size="sm" variant="ghost" className="mt-2" confirm={`Delete ${p.title}?`} action={deleteProjectAction.bind(null, p.id)}>Delete</ActionButton>
          </details>
        ))}
      </div>
    </>
  );
}
