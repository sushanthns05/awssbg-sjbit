import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/auth";
import { countUnreadMessages } from "@/lib/repo/content";
import { drainInBackground } from "@/lib/email/outbox";
import { AdminNav } from "@/components/admin/nav";
import { ToastProvider } from "@/components/admin/toast";
import { Logo } from "@/components/site/logo";
import { ThemeToggle } from "@/components/site/theme-toggle";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdminPage();
  // GitHub's hourly schedule is unreliable, so admin visits also send queued email retries.
  drainInBackground();
  const unread = admin.role === "SUPERADMIN" ? await countUnreadMessages() : 0;
  return (
    <ToastProvider>
      <div className="min-h-screen lg:grid lg:grid-cols-[240px_1fr]">
        <aside className="border-b border-line bg-card/40 p-4 lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between lg:block">
            <Logo />
            <div className="lg:hidden"><ThemeToggle /></div>
          </div>
          <div className="mt-5 rounded-xl border border-line p-3 text-xs">
            <p className="truncate font-medium">{admin.name}</p>
            <p className="truncate text-muted">{admin.email}</p>
            <Badge tone={admin.role === "SUPERADMIN" ? "brand" : "info"} className="mt-2">{admin.role === "SUPERADMIN" ? "Superadmin" : "Volunteer"}</Badge>
          </div>
          <details className="mt-4 lg:hidden">
            <summary className="cursor-pointer rounded-xl border border-line px-3 py-2 text-sm font-medium">Menu</summary>
            <div className="mt-2"><AdminNav role={admin.role} unread={unread} /></div>
          </details>
          <div className="mt-5 hidden lg:block"><AdminNav role={admin.role} unread={unread} /></div>
          <div className="mt-6 hidden lg:block"><ThemeToggle /></div>
        </aside>
        <main className="min-w-0 p-4 sm:p-8">{children}</main>
      </div>
    </ToastProvider>
  );
}
