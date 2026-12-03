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
        <Input label="Photo" name="photo" defaultValue={m?.photo ?? ""} placeholder="/team/name.jpg" hint="Put the file in /public/team" />
        <Input label="LinkedIn URL" name="linkedin" type="url" defaultValue={m?.linkedin ?? ""} />
        <Input label="GitHub URL" name="github" type="url" defaultValue={m?.github ?? ""} />
        <Input label="Public email (optional)" name="email" type="email" defaultValue={m?.email ?? ""} hint="Shown on the team page" />
        <Input label="Order" name="order" type="number" min={0} defaultValue={m?.order ?? 0} />
      </div>
      <Check name="vacant" label="Vacant slot (shown as “Open position”)" defaultChecked={m?.vacant} />
    </ActionForm>
  );
}
