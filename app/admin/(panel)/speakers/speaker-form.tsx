"use client";

import { ActionForm, Check, Input } from "@/components/admin/form-shell";
import { saveSpeakerAction } from "../../actions";

export type SpeakerFormValue = {
  id: string;
  name: string;
  role: string;
  organization: string | null;
  bio: string | null;
  talkTitle: string | null;
  tags: string[];
  linkedin: string | null;
  github: string | null;
  featured: boolean;
  published: boolean;
  order: number;
  hasPhoto: boolean;
};

export function SpeakerForm({ s }: { s?: SpeakerFormValue }) {
  return (
    <ActionForm action={saveSpeakerAction.bind(null, s?.id ?? null)} submitLabel={s ? "Save" : "Add speaker"} resetOnSuccess={!s} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Input label="Name" name="name" defaultValue={s?.name} required maxLength={100} />
        <Input label="Role" name="role" defaultValue={s?.role} required maxLength={120} placeholder="e.g. Solutions Architect" />
        <Input label="Organisation" name="organization" defaultValue={s?.organization ?? ""} maxLength={120} />
        <div className="sm:col-span-2"><Input label="Talk title" name="talkTitle" defaultValue={s?.talkTitle ?? ""} maxLength={160} /></div>
        <Input label="Order" name="order" type="number" min={0} max={999} defaultValue={s?.order ?? 0} />
        <Input label="Tags" name="tags" defaultValue={s?.tags.join(", ")} hint="Comma separated, up to 8" />
        <Input label="LinkedIn URL" name="linkedin" type="url" defaultValue={s?.linkedin ?? ""} />
        <Input label="GitHub URL" name="github" type="url" defaultValue={s?.github ?? ""} />
      </div>
      <label className="block text-sm">
        <span className="font-medium">Bio</span>
        <textarea name="bio" defaultValue={s?.bio ?? ""} rows={4} maxLength={1200} className="field mt-1" />
      </label>
      <label className="block text-sm">
        <span className="font-medium">Photo {s?.hasPhoto && <span className="font-normal text-muted">(uploaded; choose a file to replace it)</span>}</span>
        <input type="file" name="photoFile" accept="image/jpeg,image/png,image/webp" className="field mt-1 file:mr-3 file:rounded-lg file:border-0 file:bg-fg/10 file:px-3 file:py-1 file:text-sm" />
        <span className="mt-1 block text-xs text-muted">JPG, PNG or WebP, up to 4 MB. It is cropped to a square around the face.</span>
      </label>
      <div className="flex flex-wrap gap-6">
        {s?.hasPhoto && <Check name="removePhoto" label="Remove the current photo" />}
        <Check name="featured" label="Featured (larger card)" defaultChecked={s?.featured} />
        <Check name="published" label="Published" defaultChecked={s?.published ?? false} hint="Don't publish while any field still says TODO." />
      </div>
    </ActionForm>
  );
}
