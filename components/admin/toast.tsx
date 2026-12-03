"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import type { ActionResult } from "@/app/admin/actions";

type Toast = { id: number; ok: boolean; text: string };
const Ctx = createContext<(r: ActionResult<unknown>) => void>(() => undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((r: ActionResult<unknown>) => {
    const text = r.ok ? r.message : r.error;
    if (!text) return;
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, ok: r.ok, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), r.ok ? 3500 : 7000);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div aria-live="polite" className="fixed bottom-4 right-4 z-[100] flex max-w-sm flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} role={t.ok ? "status" : "alert"} className={`flex items-start gap-2 rounded-xl border p-3 text-sm shadow-lg backdrop-blur ${t.ok ? "border-emerald-500/40 bg-card" : "border-red-500/50 bg-card"}`}>
            {t.ok ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" /> : <XCircle className="h-4 w-4 shrink-0 text-red-500" />}
            {t.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
