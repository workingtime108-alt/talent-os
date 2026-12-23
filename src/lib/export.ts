export type Row = Record<string, string | number | null | undefined>;

export function saveBlob(blob: Blob, filename: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export const saveText = (text: string, filename: string, type: string) => saveBlob(new Blob([text], { type }), filename);

// Resume text is untrusted, and spreadsheets run cells that start like a formula.
const safe = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

export function toCsv(rows: Row[]): string {
  const cols = Object.keys(rows[0]);
  const cell = (v: Row[string]) => { const s = typeof v === "number" ? String(v) : safe(v ?? ""); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return `\ufeff${[cols, ...rows.map((r) => cols.map((c) => r[c]))].map((line) => line.map(cell).join(",")).join("\r\n")}`;
}

export async function exportRows(name: string, rows: Row[], format: "csv" | "xlsx") {
  if (!rows.length) throw new Error("There is nothing to export yet");
  const file = `${name.replace(/[^\w-]+/g, "-").toLowerCase()}-${new Date().toLocaleDateString("en-CA")}.${format}`;
  if (format === "csv") return saveText(toCsv(rows), file, "text/csv;charset=utf-8");
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  const cols = Object.keys(rows[0]);
  const data = [
    cols.map((c) => ({ value: c, fontWeight: "bold" as const })),
    ...rows.map((r) => cols.map((c) => { const v = r[c]; return v === null || v === undefined || v === "" ? null : typeof v === "number" ? { value: v, type: Number } : { value: v.slice(0, 32_000), type: String }; })),
  ];
  const columns = cols.map((c) => ({ width: Math.min(60, Math.max(c.length, ...rows.map((r) => String(r[c] ?? "").length)) + 3) }));
  saveBlob(await writeExcelFile(data, { columns, stickyRowsCount: 1 }).toBlob(), file);
}
