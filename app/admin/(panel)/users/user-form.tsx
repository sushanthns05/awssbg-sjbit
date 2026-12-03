"use client";

import { ActionForm, Input } from "@/components/admin/form-shell";
import { saveAdminUserAction } from "../../actions";

export function UserForm() {
  return (
    <ActionForm action={saveAdminUserAction} submitLabel="Save account" resetOnSuccess className="grid gap-3 sm:grid-cols-3">
      <Input label="Email" name="email" type="email" required autoComplete="off" />
      <Input label="Name" name="name" required autoComplete="off" />
      <Input label="Password" name="password" type="password" minLength={10} required autoComplete="new-password" hint="At least 10 characters; share it privately" />
    </ActionForm>
  );
}
