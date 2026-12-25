/**
 * RFC-4180 CSV encoder with spreadsheet formula-injection neutralization.
 * Any value starting (after optional whitespace) with =, +, -, @, \t, or \r
 * is prefixed with a single quote so Excel / Sheets / LibreOffice treat it as text.
 */
export function escapeCsvCell(
  value: string | number | boolean | null | undefined
): string {
  const raw = String(value ?? "");
  const safe = /^[\s]*[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function serializeCsvRow(
  values: ReadonlyArray<string | number | boolean | null | undefined>
): string {
  return values.map((v) => escapeCsvCell(v)).join(",");
}

export function buildCsvDocument(
  headers: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<string | number | boolean | null | undefined>>
): string {
  return [
    serializeCsvRow(headers),
    ...rows.map((row) => serializeCsvRow(row)),
  ].join("\n");
}
