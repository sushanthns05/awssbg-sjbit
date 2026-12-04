/* eslint-disable @next/next/no-img-element -- small data-URL previews in the admin */
import { requireAdminPage } from "@/lib/auth";
import { listSpeakers } from "@/lib/services/speakers";
import { store } from "@/lib/data";
import { hhmmInZone } from "@/lib/domain/agenda";
import { parseJson } from "@/lib/utils";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/action-button";
import { Badge } from "@/components/ui/badge";
import { SpeakerForm } from "./speaker-form";
import { deleteSpeakerAction, setSpeakerPublishedAction } from "../../actions";

export default async function SpeakersAdmin() {
  await requireAdminPage("SUPERADMIN");
  const [speakers, agenda] = await Promise.all([listSpeakers(), store().listRecords("agenda")]);
  const slotOf = new Map(agenda.filter((a) => a.speakerId).map((a) => [a.speakerId!, a]));
  return (
    <>
      <AdminHeader title="Speakers" description="Shown on the home page and the event page once at least one speaker is published. Link a speaker to a slot in Admin → Agenda." />
      <Panel title="Add a speaker" className="mb-6">
        <SpeakerForm />
      </Panel>
      <Panel title={`Speakers (${speakers.length})`}>
        {speakers.length === 0 ? (
          <p className="text-sm text-muted">No speakers yet.</p>
        ) : (
          <div className="space-y-3">
            {speakers.map((s) => {
              const slot = slotOf.get(s.id);
              return (
                <details key={s.id} className="rounded-xl border border-line p-3">
                  <summary className="flex cursor-pointer flex-wrap items-center gap-3">
                    {s.photo ? <img src={s.photo} alt="" className="h-9 w-9 rounded-lg object-cover" /> : <span className="grid h-9 w-9 place-items-center rounded-lg bg-fg/5 text-xs text-muted">—</span>}
                    <span className="font-medium">{s.name}</span>
                    <span className="text-sm text-muted">{s.role}</span>
                    {slot && <span className="font-mono text-xs text-accent">{hhmmInZone(slot.startTime)} slot</span>}
                    <span className="ml-auto flex gap-2">
                      {s.featured && <Badge tone="brand">Featured</Badge>}
                      {s.published ? <Badge tone="success">Published</Badge> : <Badge>Draft</Badge>}
                    </span>
                  </summary>
                  <div className="mt-4">
                    <SpeakerForm
                      s={{
                        id: s.id,
                        name: s.name,
                        role: s.role,
                        organization: s.organization,
                        bio: s.bio,
                        talkTitle: s.talkTitle,
                        tags: parseJson<string[]>(s.tags, []),
                        linkedin: s.linkedin,
                        github: s.github,
                        featured: s.featured,
                        published: s.published,
                        order: s.order,
                        hasPhoto: Boolean(s.photo),
                      }}
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <ActionButton size="sm" variant="ghost" action={setSpeakerPublishedAction.bind(null, s.id, !s.published)}>
                      {s.published ? "Unpublish" : "Publish"}
                    </ActionButton>
                    <ActionButton size="sm" variant="ghost" confirm={`Remove ${s.name}? They will be unlinked from the agenda.`} action={deleteSpeakerAction.bind(null, s.id)}>
                      Remove
                    </ActionButton>
                  </div>
                </details>
              );
            })}
          </div>
        )}
      </Panel>
    </>
  );
}
