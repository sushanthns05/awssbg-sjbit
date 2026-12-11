import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDoorSession } from "@/lib/checkin-session";
import { Logo } from "@/components/site/logo";
import { DoorLoginForm } from "./login-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in" };

export default async function DoorLoginPage() {
  if (await getDoorSession()) redirect("/checkin");
  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden px-4">
      <div className="bg-grid mask-fade absolute inset-0" aria-hidden />
      <div className="relative w-full max-w-sm">
        <Logo className="mb-8 justify-center" />
        <div className="glass p-7">
          <h1 className="text-2xl font-semibold">Door check-in</h1>
          <p className="mt-1 text-sm text-muted">For the team scanning tickets at the entrance. This login only opens the ticket scanner.</p>
          <DoorLoginForm />
        </div>
      </div>
    </main>
  );
}
