"use client";

import { ActionForm, Input } from "@/components/admin/form-shell";
import { setCheckinLoginAction } from "../../actions";

export function CheckinLoginForm({ username }: { username: string | null }) {
  return (
    <ActionForm action={setCheckinLoginAction} submitLabel={username ? "Change login" : "Set up door login"} resetOnSuccess className="grid gap-3 sm:grid-cols-3">
      <Input label="Login ID" name="username" required minLength={3} maxLength={40} defaultValue={username ?? ""} autoComplete="off" autoCapitalize="none" spellCheck={false} />
      <Input label="Password" name="password" type="password" minLength={10} required autoComplete="new-password" hint="At least 10 characters" />
      <Input label="Password again" name="confirm" type="password" minLength={10} required autoComplete="new-password" />
    </ActionForm>
  );
}
