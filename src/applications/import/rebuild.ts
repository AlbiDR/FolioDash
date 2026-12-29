import type { SourceRecord } from "./statement-source";
import { canonicalJson } from "../../core/integrity/canonical-json";
import { type FundCommand, type StatementInput, applyImport, asDecided } from "../../core/statements/import-plan";
import type { IsoDate } from "../../core/values/iso-date";
import { EMPTY_LEDGER, type LedgerState, type Snapshot, type StatementCadence } from "../../core/portfolio/ledger";
import { type RawSheet, parseStoredSheet } from "../../core/statements/raw-sheet";
import type { StatementUnits } from "../../core/portfolio/share-price";

/** Reads a bank statement sheet into what the ledger needs. The bank adapter provides it; this layer does not know the bank. */
export type InterpretStatement = (sheet: RawSheet) =>
  | {
      readonly ok: true;
      readonly statement: StatementInput;
      /** Units each fund holds, by ISIN, as exact decimal text (FD-034). Read for the value per share only. */
      readonly units?: Readonly<Record<string, string>>;
      /** What one unit cost on average, by ISIN, where the statement gives it in euros. */
      readonly costs?: Readonly<Record<string, string>>;
      /** The price of one unit by ISIN, in the currency the statement gives it in. Compared with published prices only. */
      readonly prices?: Readonly<Record<string, { readonly price: string; readonly currency: string }>>;
    }
  | { readonly ok: false; readonly message: string };

/**
 * The units on each retained bank statement (FD-034), read with today's reader. A statement that cannot be read, or
 * lists no units, is left out, so its date shows no price rather than a guessed one.
 */
export function statementUnits(sources: readonly SourceRecord[], interpret: InterpretStatement): StatementUnits[] {
  return sources.flatMap((source) => {
    const sheet = parseStoredSheet(source.sheet);
    const read = sheet === null ? null : interpret(sheet);
    if (read?.ok !== true) return [];
    const listed = Object.fromEntries(
      source.commands.flatMap(({ isin, listedAs }) => (listedAs === undefined ? [] : [[listedAs, isin]])),
    );
    const joined = Object.keys(listed).length > 0;
    if (read.units === undefined && !joined) return [];
    const known = (figures: Readonly<Record<string, string>>): Record<string, string> =>
      Object.fromEntries(Object.entries(figures).map(([isin, figure]) => [listed[isin] ?? isin, figure]));
    return [
      {
        date: source.date,
        units: known(read.units ?? {}),
        ...(read.costs === undefined ? {} : { costs: known(read.costs) }),
        ...(joined ? { listed } : {}),
      },
    ];
  });
}

export interface RebuildReport {
  /** Months in the saved ledger. */
  readonly months: number;
  /** Months whose stored bank statement replayed to exactly the saved figures. */
  readonly matching: number;
  /** Months with no bank source (manual entry, older records or device-copy restoration); these cannot be replayed from a bank document. */
  readonly withoutStatement: number;
  /** Months whose stored statement replays to different figures than the ledger holds. */
  readonly differing: readonly IsoDate[];
  /** Months whose stored statement could not be read or replayed at all. */
  readonly unreadable: readonly IsoDate[];
}

/** What the ledger looked like just before a given month, taken from the saved ledger itself. */
export function before(ledger: LedgerState, index: number): LedgerState {
  if (index === 0) return EMPTY_LEDGER;
  const previous = ledger.snapshots[index - 1];
  return {
    revision: "",
    funds: ledger.funds.filter((fund) => previous !== undefined && fund.firstDate <= previous.date),
    snapshots: ledger.snapshots.slice(0, index),
  };
}

/**
 * The month that a statement and its decisions produce, replayed from the saved
 * month before it with today's rules. Undefined when the rules refuse it.
 */
export function replayedMonth(
  ledger: LedgerState,
  index: number,
  statement: StatementInput,
  date: IsoDate,
  commands: readonly FundCommand[],
  cadence: StatementCadence = "monthly",
): Snapshot | undefined {
  const decided = asDecided(statement, commands);
  const replayed = applyImport(before(ledger, index), decided.statement, date, decided.commands, "replay", cadence);
  return replayed.ok ? replayed.state.snapshots[index] : undefined;
}

/**
 * Checks, month by month, that the saved ledger is exactly what its stored bank
 * statements and decisions produce under today's rules. Each month is replayed
 * from the saved month before it, so one missing statement does not hide the rest.
 */
export function verifyRebuild(
  ledger: LedgerState,
  sources: readonly SourceRecord[],
  interpret: InterpretStatement,
  cadence: StatementCadence = "monthly",
): RebuildReport {
  const byDate = new Map<IsoDate, SourceRecord | null>();
  for (const source of sources) byDate.set(source.date, byDate.has(source.date) ? null : source);
  let matching = 0;
  let withoutStatement = 0;
  const differing: IsoDate[] = [];
  const unreadable: IsoDate[] = [];
  ledger.snapshots.forEach((saved, index) => {
    const source = byDate.get(saved.date);
    if (source === undefined) {
      withoutStatement++;
      return;
    }
    if (source === null) {
      unreadable.push(saved.date);
      return;
    }
    const sheet = parseStoredSheet(source.sheet);
    const read = sheet === null ? null : interpret(sheet);
    if (read === null || !read.ok) {
      unreadable.push(saved.date);
      return;
    }
    const rebuilt = replayedMonth(ledger, index, read.statement, saved.date, source.commands, cadence);
    if (rebuilt === undefined) {
      unreadable.push(saved.date);
      return;
    }
    if (canonicalJson(rebuilt) === canonicalJson(saved)) matching++;
    else differing.push(saved.date);
  });
  return { months: ledger.snapshots.length, matching, withoutStatement, differing, unreadable };
}

export type RebuildResult =
  | { readonly status: "rebuilt"; readonly ledger: LedgerState }
  | { readonly status: "failed"; readonly date: IsoDate; readonly message: string };

/**
 * Re-creates the whole ledger from nothing but the stored bank statements and
 * decisions, in order. This is the proof that the sheet is complete.
 */
export function rebuildLedger(
  sources: readonly SourceRecord[],
  interpret: InterpretStatement,
  newRevision: () => string,
  cadence: StatementCadence = "monthly",
): RebuildResult {
  let state = EMPTY_LEDGER;
  for (const source of sources.toSorted((left, right) => left.date.localeCompare(right.date))) {
    const sheet = parseStoredSheet(source.sheet);
    if (sheet === null)
      return { status: "failed", date: source.date, message: "The stored statement could not be read." };
    const read = interpret(sheet);
    if (!read.ok) return { status: "failed", date: source.date, message: read.message };
    const decided = asDecided(read.statement, source.commands);
    const applied = applyImport(state, decided.statement, source.date, decided.commands, newRevision(), cadence);
    if (!applied.ok)
      return { status: "failed", date: source.date, message: applied.issues[0]?.message ?? "A rule was not met." };
    state = applied.state;
  }
  return { status: "rebuilt", ledger: state };
}
