import Link from "next/link";
import { requireAdminPage } from "@/lib/auth";
import { resolveAdminEvent } from "@/lib/admin-event";
import { distinctFilters, queryRegistrations } from "@/lib/repo/registrations";
import { STATUSES, statusMeta } from "@/lib/domain/status";
import { seatsLeft } from "@/lib/domain/event";
import { YEAR_LABELS } from "@/lib/validation";
import { AdminHeader } from "@/components/admin/ui";
import { EventPicker } from "@/components/admin/event-picker";
import { Button } from "@/components/ui/button";
import { site } from "@/content/site";
import { RegistrationsTable } from "./table";

type SP = { event?: string; q?: string; status?: string; college?: string; year?: string; sort?: string; page?: string };

export default async function RegistrationsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const admin = await requireAdminPage();
  const sp = await searchParams;
  const { event, events } = await resolveAdminEvent(sp.event);
  if (!event) return <AdminHeader title="Applications" description="No events with registration yet." />;
  const sort = sp.sort === "name" || sp.sort === "oldest" ? sp.sort : "newest";
  const [result, filters] = await Promise.all([
    queryRegistrations({ eventId: event.id, q: sp.q, status: sp.status, college: sp.college, year: sp.year, sort, page: Number(sp.page) || 1, pageSize: 25 }),
    distinctFilters(event.id),
  ]);
  const qs = (patch: Partial<SP>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, event: event.id, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `?${p.toString()}`;
  };

  return (
    <>
      <AdminHeader title="Applications" description={`${event.title} · ${event.seatsTaken}/${event.capacity} seats taken · ${seatsLeft(event)} left`}>
        <EventPicker events={events} value={event.id} />
      </AdminHeader>

      <form className="glass mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[2fr_repeat(4,1fr)_auto]" role="search">
        <input type="hidden" name="event" value={event.id} />
        <label className="sr-only" htmlFor="q">Search</label>
        <input id="q" name="q" defaultValue={sp.q} placeholder="Search name, email, code, USN, phone, Meetup…" className="field" />
        <select name="status" defaultValue={sp.status ?? ""} className="field" aria-label="Status">
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{statusMeta[s].label}</option>)}
        </select>
        <select name="college" defaultValue={sp.college ?? ""} className="field" aria-label="College">
          <option value="">All colleges</option>
          {filters.colleges.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select name="year" defaultValue={sp.year ?? ""} className="field" aria-label="Year">
          <option value="">All years</option>
          {filters.years.map((y) => <option key={y} value={y}>{YEAR_LABELS[y as keyof typeof YEAR_LABELS] ?? y}</option>)}
        </select>
        <select name="sort" defaultValue={sort} className="field" aria-label="Sort">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="name">Name A–Z</option>
        </select>
        <Button type="submit" variant="secondary">Apply</Button>
      </form>

      <RegistrationsTable
        rows={result.rows.map((r) => ({
          id: r.id,
          code: r.applicationCode,
          name: r.fullName,
          email: r.email,
          college: r.collegeName,
          year: YEAR_LABELS[r.yearOfStudy as keyof typeof YEAR_LABELS] ?? r.yearOfStudy,
          category: r.seatCategory,
          status: r.status,
          meetup: r.meetupIdentifier,
          meetupVerified: !!r.meetupVerifiedAt,
          createdAt: r.createdAt.toISOString(),
        }))}
        eventId={event.id}
        canEdit={admin.role === "SUPERADMIN"}
        seatsLeft={seatsLeft(event)}
        meetupUrl={event.meetupUrl ?? site.meetupUrl}
      />

      <nav aria-label="Pagination" className="mt-4 flex items-center justify-between text-sm text-muted">
        <span>{result.total} result{result.total === 1 ? "" : "s"} · page {result.page} of {result.pages}</span>
        <span className="flex gap-2">
          {result.page > 1 && <Link className="rounded-lg border border-line px-3 py-1.5 hover:text-fg" href={qs({ page: String(result.page - 1) })}>← Previous</Link>}
          {result.page < result.pages && <Link className="rounded-lg border border-line px-3 py-1.5 hover:text-fg" href={qs({ page: String(result.page + 1) })}>Next →</Link>}
        </span>
      </nav>
    </>
  );
}
