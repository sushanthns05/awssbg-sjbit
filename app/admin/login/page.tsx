import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/auth";
import { LoginForm } from "./login-form";
import { Logo } from "@/components/site/logo";

export const metadata: Metadata = { title: "Admin sign in", robots: { index: false } };

export default async function LoginPage() {
  if (await getAdmin()) redirect("/admin");
  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden px-4">
      <div className="bg-grid mask-fade absolute inset-0" aria-hidden />
      <div className="relative w-full max-w-sm">
        <Logo className="mb-8 justify-center" />
        <div className="glass p-7">
          <h1 className="text-2xl font-semibold">Admin sign in</h1>
          <p className="mt-1 text-sm text-muted">For organisers and check-in volunteers.</p>
          <LoginForm />
        </div>
      </div>
    </main>
  );
}
