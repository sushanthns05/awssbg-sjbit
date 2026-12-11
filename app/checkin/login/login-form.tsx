"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";

export function DoorLoginForm() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="mt-6 space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const fd = new FormData(e.currentTarget);
        try {
          const res = await fetch("/api/checkin/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username: fd.get("username"), password: fd.get("password") }),
          });
          // Full navigation so the new session cookie is used for the first render.
          if (res.ok) return window.location.assign("/checkin");
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          setError(res.status === 401 ? "Wrong login ID or password." : (body.error ?? "Couldn't sign in. Try again."));
        } catch {
          setError("No connection to the server. Check the internet and try again.");
        }
        setBusy(false);
      }}
    >
      <Field label="Login ID" htmlFor="username">
        <input id="username" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required className="field" />
      </Field>
      <Field label="Password" htmlFor="password">
        <input id="password" name="password" type="password" autoComplete="current-password" required className="field" />
      </Field>
      {error && <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">{error}</p>}
      <Button type="submit" className="w-full" disabled={busy}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} Sign in
      </Button>
    </form>
  );
}
