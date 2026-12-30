import type { IsoDate } from "../../core/values/iso-date";

/** What a portfolio spreadsheet holds, once its records passed their checks. */
export interface SheetContents {
  /** The day of each saved statement, oldest first. */
  readonly statements: readonly IsoDate[];
  readonly expenseDays: number;
}

/** Another portfolio spreadsheet in the same Google account. */
export interface OtherSheet {
  readonly workbook: { readonly id: string; readonly url: string };
  /** When Google says it was made, in milliseconds since 1970. Null when only this device knew it. */
  readonly made: number | null;
  /** Null when its records failed their checks: it is shown and never offered. */
  readonly holds: SheetContents | null;
}

/**
 * What a look at the person's Drive showed beside the spreadsheet this device uses. Two can come to exist, because each
 * device remembers the one it found first; they then show different figures and every check still passes.
 */
export interface SheetsFound {
  /** The spreadsheet in use is in the Google Drive trash. Google still opens it there, and deletes it later. */
  readonly inTrash: boolean;
  readonly others: readonly OtherSheet[];
}

/** Whether the person has something to settle. */
export const sheetsToSettle = (found: SheetsFound | undefined): found is SheetsFound =>
  found !== undefined && (found.inTrash || found.others.length > 0);
