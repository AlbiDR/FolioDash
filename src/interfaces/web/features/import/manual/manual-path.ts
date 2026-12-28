import type { LedgerState, StatementCadence } from "../../../../../core/portfolio/ledger";
import { isSafeFundName } from "../../../../../core/portfolio/ledger";
import type { StatementUnits } from "../../../../../core/portfolio/share-price";
import { averagePaid } from "../../../../../core/statements/share-moves";
import { applyImport, planImport, statementDateIssue } from "../../../../../core/statements/import-plan";
import { fundIdFor } from "../../../../../core/values/isin";
import { formatDateBrief, formatDayMonth, type IsoDate, parseIsoDate } from "../../../../../core/values/iso-date";
import { type EuroCents, subtractCents } from "../../../../../core/values/money";
import type { ManualSheetBuilder, RecordRequest } from "../../../../../applications/import/import-model";
import { isLateDate } from "../../../presentation/date-field";
import { type Answer, BLANK, build, MISSING_PAID } from "../cash-answers";
import { italianDecimal, plainDecimal } from "../../../presentation/figures/italian-decimal";
import {
  amountOf,
  amountProblem,
  type EntryPart,
  type EntryReading,
  figureProblems,
  happenedTo,
  heldAnswer,
  type HeldDraft,
  type HeldEntry,
  isAmount,
  readHeld,
  type TypedFigures,
  UNTOUCHED,
} from "./held-fund";
import { lastPositions, type ManualRow, manualSource, prepareManualStatement } from "./manual-statement";

/** What is typed for a fund the portfolio does not hold. */
export interface FreshDraft extends TypedFigures {
  readonly id: string;
  readonly name: string;
  readonly isin: string;
  /** Money put in: since the last statement, or so far when this is the first one. */
  readonly paid: string;
}

/** Everything a person has said so far. What an answer rules out is kept, so a change of mind loses nothing. */
export interface ManualDraft {
  readonly date: string;
  /** Whether anything was bought, sold or paid out. Never chosen for the person. */
  readonly moneyMoved: "yes" | "no" | "";
  /** Ticked on the first step: a fund that was not held before. */
  readonly bought: boolean;
  readonly held: Readonly<Record<string, HeldDraft>>;
  readonly fresh: readonly FreshDraft[];
}

export const freshFund = (id: string): FreshDraft => ({
  id,
  name: "",
  isin: "",
  paid: "",
  amount: "",
  shares: "",
  cost: "",
});

/** Whether anything was typed or answered, so leaving would lose it. The date alone is not an entry. */
export function isStarted(draft: ManualDraft): boolean {
  const typed = (...texts: readonly string[]): boolean => texts.some((text) => text.trim() !== "");
  return (
    draft.moneyMoved !== "" ||
    Object.values(draft.held).some((fund) => typed(fund.added, fund.takenOut, fund.amount, fund.shares)) ||
    draft.fresh.some((fund) => typed(fund.name, fund.isin, fund.paid, fund.amount, fund.shares, fund.cost))
  );
}

/** A day in short, with its year only where the day beside it has another. */
export function dayBeside(date: IsoDate, other: IsoDate | undefined): string {
  return other === undefined || date.slice(0, 4) !== other.slice(0, 4) ? formatDateBrief(date) : formatDayMonth(date);
}

export interface FreshEntry extends FreshDraft {
  readonly kind: "fresh";
  /** What its card is called, with a number only where there are several. */
  readonly title: string;
}
export type FundEntry = HeldEntry | FreshEntry;

export interface ManualPath {
  /** No statement comes before this one, so there is nothing to compare with. */
  readonly first: boolean;
  readonly date: IsoDate | null;
  /** What the first step still waits for. */
  readonly waiting: { readonly date?: string; readonly answer?: string; readonly funds?: string };
  /** The date is after today, which the date field says itself. */
  readonly late: boolean;
  readonly entries: readonly FundEntry[];
  readonly readings: Readonly<Record<string, EntryReading>>;
  /** The names of the funds that still miss a figure or have one that cannot be used. */
  readonly unfinished: readonly string[];
  /** The value of the portfolio so far, once every fund has one. */
  readonly total: EuroCents | null;
  readonly outcome: ManualOutcome;
}

export type ManualOutcome =
  | { readonly ok: false; readonly problems: readonly string[] }
  | {
      readonly ok: true;
      readonly request: RecordRequest;
      /** The history as it would stand with this statement, for showing it before anything is saved. */
      readonly state: LedgerState;
      /** Every fund with what was said about it and what that comes to, for telling it back. */
      readonly funds: readonly { readonly entry: FundEntry; readonly reading: EntryReading }[];
    };

function readFresh(
  entry: FreshEntry,
  context: { readonly first: boolean; readonly ledger: LedgerState; readonly taken: ReadonlySet<string> },
): EntryReading {
  const problems: Partial<Record<EntryPart, string>> = {};
  const { first, ledger } = context;
  // Someone who has taken out more than they put in starts below zero.
  const [paid, amount] = [amountOf(entry.paid, first), amountOf(entry.amount)];
  const name = entry.name.trim();
  if (name === "") problems.name = "Enter the name of the fund.";
  else if (!isSafeFundName(name)) problems.name = "Use plain text, up to 160 characters.";
  const isin = fundIdFor(entry.isin, name);
  const before = isin === null ? undefined : ledger.snapshots.at(-1)?.holdings[isin];
  if (isin === null) {
    if (entry.isin.trim() !== "") problems.isin = "This is not a valid ISIN. Check it, or leave it empty.";
  } else if (before?.status === "active")
    problems[entry.isin.trim() === "" ? "name" : "isin"] = "You already hold this fund. Go back and tick it instead.";
  else if (context.taken.has(isin))
    problems[entry.isin.trim() === "" ? "name" : "isin"] = "This fund is already on this page.";
  const missingPaid = amountProblem(paid, first ? MISSING_PAID.first : MISSING_PAID.later);
  if (missingPaid !== undefined) problems.paid = missingPaid;
  const missingAmount = amountProblem(amount, "Enter what it is worth now.");
  if (missingAmount !== undefined) problems.amount = missingAmount;
  if (amount === 0 && before?.status === "closed")
    problems.amount = "You sold this fund before. Enter a value above zero, or remove it.";
  const shares = plainDecimal(entry.shares);
  // What was put in so far is not what the shares cost: some may have been sold since. A fund bought now has no before.
  const worked = first || shares === null || !isAmount(paid) ? null : averagePaid(null, paid, shares);
  const average = worked === null ? null : italianDecimal(worked, 2);
  const { shares: wrongShares, cost: wrongCost } = figureProblems(entry);
  return {
    problems: {
      ...problems,
      ...(wrongShares !== undefined && { shares: wrongShares }),
      ...(shares !== null && wrongCost !== undefined && { cost: wrongCost }),
    },
    result: isAmount(paid) && isAmount(amount) ? subtractCents(amount, paid) : null,
    position: {
      shares: shares === null ? null : entry.shares.trim(),
      cost: shares === null ? null : plainDecimal(entry.cost) === null ? average : entry.cost.trim(),
    },
    average,
    doubt: null,
  };
}

const isSold = (entry: FundEntry): boolean => entry.kind === "held" && happenedTo(entry) === "soldAll";
const isinOf = (entry: FundEntry): string =>
  entry.kind === "held" ? entry.fund.isin : (fundIdFor(entry.isin, entry.name.trim()) ?? entry.id);

/** The statement's own line for a fund that is still held. */
function rowOf(entry: FundEntry): ManualRow {
  return entry.kind === "fresh"
    ? { amount: entry.amount, name: entry.name, isin: entry.isin }
    : {
        amount: entry.amount,
        name: entry.fund.name,
        isin: entry.fund.isin,
        ...(entry.moved ? {} : { last: entry.before }),
      };
}

/** The same answers the review of a bank file asks for, already given on the way here. */
function answerOf(entry: FundEntry): Answer {
  return entry.kind === "held"
    ? heldAnswer(entry)
    : { ...BLANK, opening: entry.paid, moneyIn: entry.paid, reopen: true };
}

/**
 * Reads a statement typed by hand from everything said so far. The path is the same every time: whether anything was bought or sold, what
 * each fund is worth, then the result. It waits only for what is missing or cannot be read, and never judges whether a
 * figure is likely: what the figures mean is shown before they are saved, and the person decides.
 */
export function readManualPath(props: {
  readonly draft: ManualDraft;
  readonly ledger: LedgerState;
  readonly units: readonly StatementUnits[];
  readonly cadence: StatementCadence;
  readonly today: IsoDate;
  readonly buildSheet: ManualSheetBuilder;
}): ManualPath {
  const { draft, ledger, cadence } = props;
  const latest = ledger.snapshots.at(-1);
  const first = latest === undefined;
  const last = lastPositions(ledger, props.units);
  const moved = draft.moneyMoved === "yes";

  const held: HeldEntry[] = ledger.funds.flatMap((fund) => {
    const holding = latest?.holdings[fund.isin];
    if (holding?.status !== "active") return [];
    const said = draft.held[fund.isin] ?? UNTOUCHED;
    return [
      {
        ...said,
        kind: "held",
        id: `held-${fund.isin}`,
        fund,
        moved: moved && said.moved,
        before: holding.value,
        position: last[fund.isin] ?? { shares: null, cost: null },
      },
    ];
  });
  const freshTitle = (place: number): string =>
    draft.fresh.length > 1
      ? `${first ? "Fund" : "New fund"} ${String(place + 1)}`
      : first
        ? "Your first fund"
        : "New fund";
  const fresh: FreshEntry[] =
    first || (moved && draft.bought)
      ? draft.fresh.map((fund, place) => ({ ...fund, kind: "fresh", title: freshTitle(place) }))
      : [];
  const entries: FundEntry[] = [...held, ...fresh];

  const readings: Record<string, EntryReading> = {};
  for (const entry of held) readings[entry.id] = readHeld(entry);
  const taken = new Set<string>();
  for (const entry of fresh) {
    readings[entry.id] = readFresh(entry, { first, ledger, taken });
    const isin = fundIdFor(entry.isin, entry.name.trim());
    if (isin !== null) taken.add(isin);
  }

  const date = parseIsoDate(draft.date);
  const late = isLateDate(draft.date, props.today);
  const dateIssue = date === null ? null : statementDateIssue(date, latest?.date, cadence);
  const waiting = {
    // A date after today is explained by the field itself.
    ...(date === null
      ? { date: "Choose the day your values are from." }
      : dateIssue !== null && !late
        ? { date: dateIssue.message }
        : {}),
    ...(first || draft.moneyMoved !== "" ? {} : { answer: "Choose yes or no." }),
    ...(moved && !draft.bought && !held.some((entry) => entry.moved) ? { funds: "Choose at least one fund." } : {}),
  };

  const unfinished = entries.flatMap((entry) =>
    Object.keys(readings[entry.id]?.problems ?? {}).length === 0
      ? []
      : [entry.kind === "held" ? entry.fund.name : entry.name.trim() || entry.title],
  );
  const rows = entries.filter((entry) => !isSold(entry)).map(rowOf);
  const prepared = prepareManualStatement(rows);
  const ready = Object.keys(waiting).length === 0 && !late && unfinished.length === 0;
  return {
    first,
    date,
    waiting,
    late,
    entries,
    readings,
    unfinished,
    total: unfinished.length === 0 && prepared.ok ? prepared.statement.fundsSubtotal : null,
    outcome:
      ready && date !== null
        ? settle(date)
        : {
            ok: false,
            problems:
              ready || unfinished.length > 0
                ? []
                : [...Object.values(waiting), ...(prepared.ok ? [] : prepared.errors)],
          },
  };

  function settle(on: IsoDate): ManualOutcome {
    if (!prepared.ok) return { ok: false, problems: prepared.errors };
    const answers = Object.fromEntries(entries.map((entry) => [isinOf(entry), answerOf(entry)]));
    const plan = planImport(ledger, prepared.statement);
    const built = build(plan, answers, "yes");
    if (Object.keys(built.errors).length > 0) return { ok: false, problems: Object.values(built.errors) };
    const applied = applyImport(ledger, prepared.statement, on, built.commands, "preview", cadence);
    if (!applied.ok) return { ok: false, problems: applied.issues.map((issue) => issue.message) };
    const funds = entries.flatMap((entry) => {
      const reading = readings[entry.id];
      return reading === undefined ? [] : [{ entry, reading }];
    });
    const positions = Object.fromEntries(funds.map(({ entry, reading }) => [isinOf(entry), reading.position]));
    const source = manualSource(rows, on, props.buildSheet, positions);
    return {
      ok: true,
      request: {
        date: on,
        statement: prepared.statement,
        commands: built.commands,
        ...(source === null ? {} : { source }),
      },
      state: applied.state,
      funds,
    };
  }
}
