"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "./toast";
import type { ActionResult } from "@/app/admin/actions";

/** A plain <form> whose submit runs a server action with its FormData and shows a toast. */
export function ActionForm<T>({
  action,
  children,
  submitLabel = "Save",
  onSuccess,
  className,
  resetOnSuccess,
}: {
  action: (fd: FormData) => Promise<ActionResult<T>>;
  children: React.ReactNode;
  submitLabel?: string;
  onSuccess?: (r: ActionResult<T>) => void;
  className?: string;
  resetOnSuccess?: boolean;
}) {
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        start(async () => {
          const r = await action(fd);
          toast(r);
          if (r.ok) {
            if (resetOnSuccess) form.reset();
            onSuccess?.(r);
          }
          router.refresh();
        });
      }}
    >
      {children}
      <Button type="submit" disabled={pending} className="mt-5">
        {pending && <Loader2 className="h-4 w-4 animate-spin" />} {submitLabel}
      </Button>
    </form>
  );
}

export function Check({ name, label, defaultChecked, hint }: { name: string; label: string; defaultChecked?: boolean; hint?: string }) {
  return (
    <label className="flex items-start gap-3 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 h-5 w-5 accent-[#FF9900]" />
      <span>
        {label}
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  );
}

export function Input({ label, hint, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className="block text-sm">
      <span className="font-medium">{label}</span>
      <input className="field mt-1" {...props} />
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}
