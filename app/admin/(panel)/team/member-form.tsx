"use client";

import type { TeamMember } from "@prisma/client";
import { ActionForm, Check, Input } from "@/components/admin/form-shell";
import { saveTeamMemberAction } from "../../actions";
import { teams, tierLabels } from "@/content/team";

export function MemberForm({ m }: { m?: TeamMember }) {
  return (
    <ActionForm action={saveTeamMemberAction.bind(null, m?.id ?? null)} submitLabel={m ? "Save" : "Add member"} resetOnSuccess={!m} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Input label="Name" name="name" defaultValue={m?.name} required />
        <label className="block text-sm"><span className="font-medium">Team</span>
          <select name="team" defaultValue={m?.team ?? "TECHNICAL"} className="field mt-1">
            <option value="LEADERSHIP">Leadership</option>
            {teams.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
          </select>
        </label>
        <label className="block text-sm"><span className="font-medium">Position</span>
          <select name="tier" defaultValue={m?.tier ?? "MEMBER"} className="field mt-1">
            {Object.entries(tierLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <Input label="Display role" name="title" defaultValue={m?.title} required />
        <label className="block text-sm">
          <span className="font-medium">Photo</span>
          <input name="photoFile" type="file" accept="image/jpeg,image/png,image/webp" className="field mt-1 file:mr-3 file:rounded-full file:border-0 file:bg-brand file:px-3 file:py-1 file:text-ink" />
          <span className="mt-1 block text-xs text-muted">
            JPG, PNG or WebP, up to 4 MB. Cropped to a square around the face. {m?.photo ? "Leave empty to keep the current photo." : ""}
          </span>
        </label>
        <Input
          label="LinkedIn profile"
          name="linkedin"
          inputMode="url"
          placeholder="linkedin.com/in/…"
          defaultValue={m?.linkedin ?? ""}
          hint="Shown as a LinkedIn button on their photo"
        />
        <Input label="GitHub URL" name="github" inputMode="url" placeholder="github.com/…" defaultValue={m?.github ?? ""} />
        {m?.email && <Input label="Public email" name="email" type="email" defaultValue={m.email} hint="Shown on the team page. Clear it to remove." />}
        <Input label="Order" name="order" type="number" min={0} defaultValue={m?.order ?? 0} />
      </div>
      <Check name="vacant" label="Vacant slot (shown as “Open position”)" defaultChecked={m?.vacant} />
      {m?.photo && <Check name="removePhoto" label="Remove the uploaded photo (falls back to the one from Pictures/, if any)" />}
    </ActionForm>
  );
}
