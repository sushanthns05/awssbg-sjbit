/** One CSV cell: quoted when needed, and with spreadsheet formula injection neutralised. */
export const csvCell = (v: unknown) => {
  let s = v == null ? "" : v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV text with a BOM (so Excel reads UTF-8) and CRLF line endings. */
export const toCsv = (header: string[], rows: unknown[][]) => "﻿" + [header.join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\r\n");
