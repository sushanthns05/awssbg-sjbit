"use client";

import type { Project } from "@prisma/client";
import { ActionForm, Check, Input } from "@/components/admin/form-shell";
import { saveProjectAction } from "../../actions";
import { projectTags } from "@/content/projects";
import { parseJson } from "@/lib/utils";

export function ProjectForm({ p }: { p?: Project }) {
  const list = (v?: string) => parseJson<string[]>(v, []).join(", ");
  return (
    <ActionForm action={saveProjectAction.bind(null, p?.id ?? null)} submitLabel={p ? "Save" : "Add project"} resetOnSuccess={!p} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="Title" name="title" defaultValue={p?.title} required />
        <Input label="Slug" name="slug" defaultValue={p?.slug} required pattern="[a-z0-9-]+" />
      </div>
      <label className="block text-sm"><span className="font-medium">Description</span>
        <textarea name="description" defaultValue={p?.description} rows={3} className="field mt-1" required />
      </label>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Input label="Tags" name="tags" defaultValue={list(p?.tags)} hint={`Comma separated: ${projectTags.join(", ")}`} />
        <Input label="Tech stack" name="tech" defaultValue={list(p?.tech)} hint="Comma separated" />
        <Input label="Contributors" name="contributors" defaultValue={list(p?.contributors)} hint="Comma separated" />
        <Input label="GitHub URL" name="githubUrl" type="url" defaultValue={p?.githubUrl ?? ""} />
        <Input label="Demo URL" name="demoUrl" type="url" defaultValue={p?.demoUrl ?? ""} />
        <Input label="Order" name="order" type="number" min={0} defaultValue={p?.order ?? 0} />
      </div>
      <div className="flex flex-wrap gap-6">
        <Check name="featured" label="Featured on home page" defaultChecked={p?.featured} />
        <Check name="placeholder" label="Sample (shows a “Sample” label)" defaultChecked={p?.placeholder} />
      </div>
    </ActionForm>
  );
}
