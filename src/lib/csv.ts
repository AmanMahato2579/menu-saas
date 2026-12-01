// Shared, client-safe helpers for exporting tabular data as CSV.
// No server or Node-only APIs — everything runs in the browser.

export type CsvCell = string | number | boolean | null | undefined;

function escapeCell(cell: CsvCell): string {
  const value = cell === null || cell === undefined ? "" : String(cell);
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Build a CRLF-delimited CSV string from a header + rows. */
export function toCsv(rows: CsvCell[][]): string {
  return rows.map((row) => row.map(escapeCell).join(",")).join("\r\n");
}

/**
 * Trigger a browser download of the given rows as a CSV file.
 * A UTF-8 BOM is prepended so Excel opens Nepali/Unicode text correctly.
 */
export function downloadCsv(filename: string, rows: CsvCell[][]): void {
  if (typeof window === "undefined") return;
  const csv = "\uFEFF" + toCsv(rows);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/** YYYY-MM-DD stamp for filenames. */
export function todayStamp(): string {
  return new Date().toISOString().slice(0, 10);
}
