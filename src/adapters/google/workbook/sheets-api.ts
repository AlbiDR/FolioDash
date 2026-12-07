import type { RestResult } from "../rest";

export const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
export const DRIVE = "https://www.googleapis.com/drive/v3/files";

export function fail<T>(failure: Extract<RestResult<T>, { ok: false }>["failure"]): RestResult<T> {
  return { ok: false, failure };
}

export function openUrl(id: string): string {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/edit`;
}

/** A tab, or a range on it, quoted so any tab title is safe in A1 notation. */
export function quotedRange(title: string, cells = ""): string {
  const tab = `'${title.replaceAll("'", "''")}'`;
  return cells === "" ? tab : `${tab}!${cells}`;
}

/** The values endpoint for one range: `read` returns raw values, `append` adds rows after the last one. */
export function valuesUrl(id: string, range: string, mode: "read" | "append"): string {
  const base = `${SHEETS}/${encodeURIComponent(id)}/values/${encodeURIComponent(range)}`;
  return mode === "read"
    ? `${base}?valueRenderOption=UNFORMATTED_VALUE`
    : `${base}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
}
