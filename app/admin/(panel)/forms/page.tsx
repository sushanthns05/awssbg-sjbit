import { requireAdminPage } from "@/lib/auth";
import { getFormConfigs } from "@/lib/services/forms";
import { listEventsWithRegistration } from "@/lib/repo/events";
import { FORM_KINDS, FORM_TITLES } from "@/lib/forms/config";
import { siteUrl } from "@/lib/utils";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { FormEditor } from "./form-editor";

export default async function FormsAdmin() {
  await requireAdminPage("SUPERADMIN");
  const [configs, events] = await Promise.all([getFormConfigs(), listEventsWithRegistration()]);
  const now = new Date();
  const event = events.filter((e) => e.published).sort((a, b) => Number(b.endsAt > now) - Number(a.endsAt > now) || +a.startsAt - +b.startsAt)[0];
  const preview = { registration: event ? siteUrl(`/events/${event.slug}/register/`) : null, volunteer: siteUrl("/volunteer/") };
  return (
    <>
      <AdminHeader
        title="Forms"
        description="Reword the questions on the public registration and volunteer forms, change the choices, delete questions you don't need or add your own. Every change saves on its own. Submitted answers are viewed and corrected on each application."
      />
      <div className="space-y-6">
        {FORM_KINDS.map((kind) => (
          <Panel key={kind} title={FORM_TITLES[kind]}>
            <FormEditor kind={kind} config={configs[kind]} previewUrl={preview[kind]} />
          </Panel>
        ))}
      </div>
    </>
  );
}
