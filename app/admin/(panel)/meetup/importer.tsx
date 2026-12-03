"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/admin/ui";
import { useToast } from "@/components/admin/toast";
import { meetupImportAction } from "../../actions";
import type { VerificationReport } from "@/lib/meetup/verifier";

export function MeetupImporter({ eventId }: { eventId: string }) {
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("");
  const [report, setReport] = useState<VerificationReport | null>(null);
  const [applied, setApplied] = useState(false);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();

  const run = (apply: boolean) =>
    start(async () => {
      const r = await meetupImportAction(eventId, csv, apply);
      if (!r.ok) return toast(r);
      setReport(r.data!);
      setApplied(apply);
      if (apply) toast({ ok: true, message: `Confirmed ${r.data!.confirmed}, stored ${r.data!.storedForLater} for later` });
      router.refresh();
    });

  return (
    <div className="space-y-6">
      <Panel>
        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line p-8 text-center hover:border-brand/60">
          <Upload className="h-6 w-6 text-accent" />
          <span className="font-medium">{fileName || "Choose Meetup attendee CSV"}</span>
          <span className="text-xs text-muted">Columns like Name, Email, RSVP are detected automatically</span>
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setFileName(f.name);
              setCsv(await f.text());
              setReport(null);
            }}
          />
        </label>
        <div className="mt-4 flex gap-3">
          <Button variant="secondary" disabled={!csv || pending} onClick={() => run(false)}>{pending && <Loader2 className="h-4 w-4 animate-spin" />} Preview matches</Button>
          <Button disabled={!csv || pending || !report || applied} onClick={() => run(true)}>Apply verification</Button>
        </div>
      </Panel>

      {report && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            {[
              ["Matched", report.matched.length],
              ["Unmatched", report.unmatched.length],
              ["Ambiguous", report.ambiguous.length],
              ["Not going", report.skippedNotGoing.length],
              [applied ? "Confirmed now" : "Will confirm", applied ? report.confirmed : report.matched.filter((m) => m.applicant.status === "APPROVED").length],
            ].map(([l, v]) => (
              <div key={l as string} className="glass p-4"><p className="label-mono">{l}</p><p className="mt-1 text-2xl font-semibold">{v}</p></div>
            ))}
          </div>
          {report.parseErrors.length > 0 && <p className="text-sm text-amber-700 dark:text-amber-300">CSV warnings: {report.parseErrors.join("; ")}</p>}
          <Panel title={`Matched (${report.matched.length})`}>
            <Table head={["Meetup row", "Applicant", "Matched by", "Current status"]} rows={report.matched.map((m) => [m.row.name + (m.row.email ? ` · ${m.row.email}` : ""), <Link key="a" className="hover:underline" href={`/admin/registrations/${m.applicant.id}`}>{m.applicant.fullName}</Link>, m.by, m.applicant.status])} />
          </Panel>
          <Panel title={`Unmatched (${report.unmatched.length}) — resolve manually`}>
            <Table head={["Meetup name", "Email", "RSVP"]} rows={report.unmatched.map((r) => [r.name, r.email ?? "—", r.rsvp ?? "—"])} />
          </Panel>
          {report.ambiguous.length > 0 && (
            <Panel title={`Ambiguous (${report.ambiguous.length}) — several applicants share this name`}>
              <Table head={["Meetup name", "Candidates"]} rows={report.ambiguous.map((a) => [a.row.name, a.candidates.map((c) => `${c.fullName} (${c.email})`).join(", ")])} />
            </Panel>
          )}
        </>
      )}
    </div>
  );
}

function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  if (rows.length === 0) return <p className="text-sm text-muted">None.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs uppercase tracking-wider text-muted"><tr>{head.map((h) => <th key={h} className="p-2">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-line/60">{r.map((c, j) => <td key={j} className="p-2">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
