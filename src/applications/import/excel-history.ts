import type { ImportFile, ImportPreparer, ImportReview, ReviewedSheet } from "./import-model";
import { MAX_HISTORY_STATEMENTS } from "./history-import";
import { type IsoDate, formatDateLong, parseIsoDate } from "../../core/values/iso-date";
import type { LedgerState, StatementCadence } from "../../core/portfolio/ledger";
import { statementDateIssue } from "../../core/statements/import-plan";
import { type DateDoubt, dateDoubt, dateDoubtText } from "../../core/statements/statement-date-doubt";

/** Provisional device-memory bounds, separate from each XLSX reader's limits. */
export const EXCEL_HISTORY_LIMITS = {
  files: 240,
  bytes: 60 * 1024 * 1024,
  sheets: MAX_HISTORY_STATEMENTS,
  cells: 300_000,
} as const;

export interface ExcelHistoryEntry {
  readonly id: string;
  readonly fileName: string;
  readonly sheet: ReviewedSheet;
  readonly date: string;
  readonly selected: boolean;
  /** Why the proposed date needs the person's word. Gone once they give a date. */
  readonly doubt?: DateDoubt | null;
  /** The person gave the day, and not the file. */
  readonly dayGiven?: boolean;
  /** The whole sheet as text, to find a copy of it. */
  readonly content?: string;
  /** The person typed this month: each fund with what it was worth. `sheet` is made from it, as a bank file would be. */
  readonly typed?: readonly TypedFund[];
  /** The person says that this and an identical statement of another day are both right. */
  readonly keptBoth?: boolean;
}

/** One fund of a month typed by hand, as it was typed. Without an ISIN the fund is known by its name. */
export interface TypedFund {
  readonly name: string;
  readonly isin: string;
  readonly amount: string;
}

/** A file or sheet that gives no statement. It never stops the others. */
export interface SetAsideFile {
  readonly id: string;
  readonly fileName: string;
  readonly message: string;
}

export interface ExcelHistoryReview {
  readonly entries: readonly ExcelHistoryEntry[];
  readonly setAside: readonly SetAsideFile[];
  /** Why nothing of the selection was taken. */
  readonly problems: readonly string[];
}

/** The date proposed for one statement of a file. A workbook's own date is never applied to several statements. */
function proposedDate(
  review: Extract<ImportReview, { status: "reviewed" }>,
  sheet: ReviewedSheet,
  fileName: string,
): Pick<ExcelHistoryEntry, "date" | "doubt"> {
  if (sheet.dateCandidate != null) return { date: sheet.dateCandidate, doubt: null };
  const single = (review.workbookSheetCount ?? review.sheets.length) === 1;
  return single && review.dateCandidate !== null
    ? { date: review.dateCandidate.date, doubt: dateDoubt(review.dateCandidate, [fileName, sheet.name]) }
    : { date: "", doubt: null };
}

/** Sequential parsing bounds peak decompression and keeps every failure visible before any write. */
export async function prepareExcelHistory(
  files: readonly ImportFile[],
  prepare: ImportPreparer,
  /** Keeps the ids of files added to a list apart from those already in it. */
  round = 0,
): Promise<ExcelHistoryReview> {
  const refused = (problem: string): ExcelHistoryReview => ({ entries: [], setAside: [], problems: [problem] });
  if (
    files.length === 0 ||
    files.length > EXCEL_HISTORY_LIMITS.files ||
    files.reduce((sum, file) => sum + file.size, 0) > EXCEL_HISTORY_LIMITS.bytes
  )
    return refused("Choose up to 240 Excel files totalling no more than 60 MiB.");
  const entries: ExcelHistoryEntry[] = [];
  const setAside: SetAsideFile[] = [];
  let cells = 0;
  for (const [fileIndex, file] of files.entries()) {
    const id = `${String(round)}-${String(fileIndex)}`;
    const aside = (message: string): void => {
      setAside.push({ id: `${id}-aside-${String(setAside.length)}`, fileName: file.name, message });
    };
    try {
      const review = await prepare(file);
      if (review.status === "unreadable-file") {
        aside(review.message);
        continue;
      }
      if (review.sheets.length === 0) {
        aside("This is not a Fideuram list of holdings.");
        continue;
      }
      for (const name of review.ignoredSheets ?? [])
        aside(`The sheet "${name}" is not a Fideuram list of holdings. The other sheets of this file are used.`);
      for (const [sheetIndex, sheet] of review.sheets.entries()) {
        cells += sheet.raw.rows.reduce((count, row) => count + row.length, 0);
        if (entries.length >= EXCEL_HISTORY_LIMITS.sheets || cells > EXCEL_HISTORY_LIMITS.cells)
          return refused("This selection exceeds 240 statements or 300,000 cells. Choose a smaller group of files.");
        entries.push({
          id: `${id}-${String(sheetIndex)}`,
          fileName: file.name,
          sheet,
          ...proposedDate(review, sheet, file.name),
          selected: true,
          content: JSON.stringify(sheet.raw),
        });
      }
    } catch {
      aside("This file could not be read. Download it from the bank again.");
    }
  }
  return { entries: inDateOrder(entries), setAside, problems: [] };
}

/** A number no statement of the list was given yet, for the next files that join it. */
export function nextRound(entries: readonly ExcelHistoryEntry[]): number {
  return 1 + Math.max(0, ...entries.map(({ id }) => Number.parseInt(id, 10) || 0));
}

/** Oldest first, and what has no date yet at the end. */
export function inDateOrder(entries: readonly ExcelHistoryEntry[]): readonly ExcelHistoryEntry[] {
  const key = (entry: ExcelHistoryEntry): string => entry.doubt?.suggested ?? (entry.date === "" ? "9999" : entry.date);
  return entries.toSorted((one, other) => key(one).localeCompare(key(other)));
}

export type HistoryRowState =
  | { readonly state: "ready"; readonly date: IsoDate }
  /** `date`: only the person can say the day. `sheet`: the file itself is wrong. `clash`: two statements get in each other's way. */
  | {
      readonly state: "needs";
      readonly why: "date" | "sheet" | "clash" | "copy";
      /** The other statement of the same day or month. */
      readonly other?: ExcelHistoryEntry;
      readonly title: string;
      readonly message: string;
    }
  | { readonly state: "out"; readonly why: "person" | "copy" | "saved"; readonly message: string };

export type HistoryRow = { readonly entry: ExcelHistoryEntry } & HistoryRowState;

/** Whether a statement of this day goes before one that is saved, which takes its place in the list of the history. */
export function isOlderDay(date: IsoDate, ledger: LedgerState): boolean {
  const latest = ledger.snapshots.at(-1)?.date;
  return latest !== undefined && date < latest;
}

/** Why a statement of this day cannot be added. Null when it can: any day that no saved statement has (FD-041). */
export function savedDayText(date: IsoDate, ledger: LedgerState, cadence: StatementCadence): string | null {
  const latest = ledger.snapshots.at(-1)?.date;
  if (latest === undefined || statementDateIssue(date, latest, cadence) === null) return null;
  const month = cadence === "monthly";
  const known = ledger.snapshots.some((snapshot) =>
    month ? snapshot.date.slice(0, 7) === date.slice(0, 7) : snapshot.date === date,
  );
  return known
    ? `You already have a statement for this ${month ? "month" : "day"}. To correct it, press "Edit" under Saved statements.`
    : month
      ? `It is older than your latest statement, of ${formatDateLong(latest)}. Connect your Google Sheet to add older ones.`
      : null;
}

const labelOf = (entry: ExcelHistoryEntry): string => (entry.typed === undefined ? entry.fileName : "what you typed");

/**
 * Where every statement of the list stands, before any question about money. What is certain is settled here and said:
 * an identical copy of the same day, and a day that is already saved or older. What is not certain is asked.
 */
export function historyRows(
  entries: readonly ExcelHistoryEntry[],
  ledger: LedgerState,
  cadence: StatementCadence = "monthly",
  /** Today on the person's device. A statement records values already known, so none is dated after it. */
  today?: IsoDate,
): readonly HistoryRow[] {
  const dated: { readonly entry: ExcelHistoryEntry; readonly date: IsoDate }[] = [];
  const settle = (entry: ExcelHistoryEntry): HistoryRowState => {
    if (!entry.selected) return { state: "out", why: "person", message: "You left it out." };
    if (!entry.sheet.outcome.ok)
      return {
        state: "needs",
        why: "sheet",
        title: "This file cannot be used as it is",
        message: "The file was probably changed after the bank made it.",
      };
    const date = parseIsoDate(entry.date);
    const ask = (message: string): HistoryRowState => ({
      state: "needs",
      why: "date",
      title: "Which day is this statement from?",
      message,
    });
    if (date === null) return ask("The file does not say. Choose the day its values are from.");
    if (entry.doubt != null) return ask(dateDoubtText(entry.doubt, date));
    if (today !== undefined && date > today) return ask(`${formatDateLong(date)} is after today.`);
    const saved = savedDayText(date, ledger, cadence);
    if (saved !== null) return { state: "out", why: "saved", message: saved };
    const copyOf = dated.find((other) => entry.content !== undefined && other.entry.content === entry.content);
    if (copyOf !== undefined && copyOf.date === date)
      return { state: "out", why: "copy", message: `The same statement as ${labelOf(copyOf.entry)}.` };
    dated.push({ entry, date });
    // Nothing moves over a weekend, so equal figures are only in doubt when a day was given and not read from the file.
    const given = entry.dayGiven === true || copyOf?.entry.dayGiven === true;
    if (copyOf !== undefined && given && entry.keptBoth !== true)
      return {
        state: "needs",
        why: "copy",
        title: "Two days with exactly the same figures",
        message: `It is identical to ${labelOf(copyOf.entry)}, of ${formatDateLong(copyOf.date)}. That is right only if nothing changed between the two days.`,
      };
    return { state: "ready", date };
  };
  const rows = entries.map((entry): HistoryRow => ({ entry, ...settle(entry) }));
  const placeOf = (date: IsoDate): string => (cadence === "monthly" ? date.slice(0, 7) : date);
  return rows.map((row): HistoryRow => {
    if (row.state !== "ready") return row;
    const other = dated.find(({ entry, date }) => entry.id !== row.entry.id && placeOf(date) === placeOf(row.date));
    if (other === undefined) return row;
    return {
      entry: row.entry,
      state: "needs",
      why: "clash",
      other: other.entry,
      title: other.date === row.date ? "Two versions of this day" : "Two statements for one month",
      message:
        other.date === row.date
          ? `There is also ${labelOf(other.entry)}. Choose which one to use, or change its date.`
          : `${other.entry.typed === undefined ? other.entry.fileName : "What you typed"} is of ${formatDateLong(other.date)}. Leave one out, or change its date.`,
    };
  });
}

export type ExcelHistoryPlan =
  | { readonly ok: true; readonly entries: readonly (ExcelHistoryEntry & { readonly date: IsoDate })[] }
  | { readonly ok: false; readonly waiting: number };

/** The statements to go on with, oldest first: only once none waits for the person. No financial state is changed here. */
export function planExcelHistory(rows: readonly HistoryRow[]): ExcelHistoryPlan {
  const waiting = rows.filter((row) => row.state === "needs").length;
  const ready = rows.flatMap((row) => (row.state === "ready" ? [{ ...row.entry, date: row.date }] : []));
  return waiting > 0 || ready.length === 0
    ? { ok: false, waiting }
    : { ok: true, entries: ready.toSorted((one, other) => one.date.localeCompare(other.date)) };
}
