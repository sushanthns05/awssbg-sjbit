/** Small dependency-free charts for the dashboard (server-rendered SVG/CSS). */

export function BarList({ data, max = 8, label }: { data: { label: string; value: number }[]; max?: number; label: string }) {
  const rows = data.slice(0, max);
  const top = Math.max(1, ...rows.map((r) => r.value));
  if (rows.length === 0) return <p className="text-sm text-muted">No data yet.</p>;
  return (
    <ul className="space-y-2" aria-label={label}>
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-sm">
          <div className="relative overflow-hidden rounded-lg bg-fg/5 px-3 py-1.5">
            <div className="absolute inset-y-0 left-0 rounded-lg bg-gradient-to-r from-brand/40 to-violet-glow/40" style={{ width: `${(r.value / top) * 100}%` }} aria-hidden />
            <span className="relative block truncate">{r.label}</span>
          </div>
          <span className="w-8 text-right font-mono tabular-nums">{r.value}</span>
        </li>
      ))}
    </ul>
  );
}

/** Applications per day for the last `days` days (IST). */
export function DailyChart({ dates, days = 21 }: { dates: Date[]; days?: number }) {
  const key = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
  const counts = new Map<string, number>();
  for (const d of dates) counts.set(key(d), (counts.get(key(d)) ?? 0) + 1);
  const today = Date.now();
  const series = Array.from({ length: days }, (_, i) => {
    const d = new Date(today - (days - 1 - i) * 86_400_000);
    return { day: key(d), value: counts.get(key(d)) ?? 0 };
  });
  const top = Math.max(1, ...series.map((s) => s.value));
  const W = 600;
  const H = 140;
  const bw = W / days;
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H + 18}`} className="w-full" role="img" aria-label={`Applications per day, last ${days} days. Total ${series.reduce((a, s) => a + s.value, 0)}.`}>
        {series.map((s, i) => {
          const h = (s.value / top) * H;
          return (
            <g key={s.day}>
              <rect x={i * bw + 3} y={H - h} width={bw - 6} height={Math.max(h, 1)} rx={3} className="fill-[#FF9900]" opacity={s.value ? 0.9 : 0.2}>
                <title>{`${s.day}: ${s.value}`}</title>
              </rect>
              {(i === 0 || i === days - 1 || i % 7 === 0) && (
                <text x={i * bw + bw / 2} y={H + 14} textAnchor="middle" className="fill-current text-[10px] opacity-60">{s.day.slice(5)}</text>
              )}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
