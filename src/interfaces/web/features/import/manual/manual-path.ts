import type { Fund, LedgerState, StatementCadence } from "../../../../../core/portfolio/ledger";
import { isSafeFundName } from "../../../../../core/portfolio/ledger";
import type { StatementUnits } from "../../../../../core/portfolio/share-price";
import { stepResult, valueAtSamePrice } from "../../../../../core/statements/statement-step";
import { applyImport, type PlanRow, planImport, statementDateIssue } from "../../../../../core/statements/import-plan";
import { fundIdFor } from "../../../../../core/values/isin";
import { formatDateBrief, formatDayMonth, type IsoDate, parseIsoDate } from "../../../../../core/values/iso-date";
import { type EuroCents, parseItalianAmount, subtractCents, ZERO_CENTS } from "../../../../../core/values/money";
import type { ManualSheetBuilder, RecordRequest } from "../../../../../applications/import/import-model";
import { isLateDate } from "../../../presentation/date-field";
import { type Answer, BLANK, build, MISSING_PAID } from "../cash-answers";
import { isUnreadableFigure } from "../shares/italian-decimal";
import {
  type SharePosition,
  type SharePositions,
  type ShareReview,
  settleShares,
  sharesToAsk,
} from "../shares/share-answers";
import {
  lastPositions,
  type ManualRow,
  manualSource,
  prepareManualStatement,
  typedPositions,
} from "./manual-statement";

/** What is typed for one fund, whichever kind. */
interface TypedFigures {
  /** What the fund is worth on the statement's date. */
  readonly amount: string;
  readonly shares: string;
  readonly cost: string;
}

/** What is typed for a fund the portfolio already holds. */
export interface HeldDraft extends TypedFigures {
  /** Ticked on the first step: money went in or out of this fund. */
  readonly moved: boolean;
  /** All of it was sold, so `takenOut` is everything received and it is worth nothing any more. */
  readonly sold: boolean;
  readonly added: string;
  readonly takenOut: string;
}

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
  /** Whether money was added or taken out. Never chosen for the person. */
  readonly moneyMoved: "yes" | "no" | "";
  /** Ticked on the first step: a fund that was not held before. */
  readonly bought: boolean;
  readonly held: Readonly<Record<string, HeldDraft>>;
  readonly fresh: readonly FreshDraft[];
}

export const UNTOUCHED: HeldDraft = {
  moved: false,
  sold: false,
  added: "",
  takenOut: "",
  amount: "",
  shares: "",
  cost: "",
};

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
    Object.values(draft.held).some((fund) => typed(fund.added, fund.takenOut, fund.amount, fund.shares, fund.cost)) ||
    draft.fresh.some((fund) => typed(fund.name, fund.isin, fund.paid, fund.amount, fund.shares, fund.cost))
  );
}

/** A day in short, with its year only where the day beside it has another. */
export function dayBeside(date: IsoDate, other: IsoDate | undefined): string {
  return other === undefined || date.slice(0, 4) !== other.slice(0, 4) ? formatDateBrief(date) : formatDayMonth(date);
}

/** One fund of the last statement and what is said about it now. */
export interface HeldEntry extends HeldDraft {
  readonly kind: "held";
  readonly id: string;
  readonly fund: Fund;
  /** Its value, shares and cost on the last statement. */
  readonly before: EuroCents;
  readonly position: SharePosition;
}
export interface FreshEntry extends FreshDraft {
  readonly kind: "fresh";
  /** What its card is called, with a number only where there are several. */
  readonly title: string;
}
export type FundEntry = HeldEntry | FreshEntry;

/** The part of a card that something is wrong with or missing from. */
export type EntryPart = "name" | "isin" | "added" | "takenOut" | "paid" | "amount" | "shares" | "cost";

/** What the figures typed for one fund come to. */
export interface EntryReading {
  readonly problems: Readonly<Partial<Record<EntryPart, string>>>;
  /** The value the fund would have had its price stayed the same, once money moved. */
  readonly samePrice: EuroCents | null;
  /** What the fund gained or lost itself. Null while a figure is missing. */
  readonly result: EuroCents | null;
  /** The figures of the last statement that the money moved, so they are asked for again. */
  readonly asks: ReturnType<typeof sharesToAsk>;
}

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
      readonly rows: readonly PlanRow[];
      /** The share counts and costs that stay as the last statement listed them. */
      readonly kept: SharePositions;
    };

const AMOUNT = "Use a comma for cents, for example 1.000,50.";

/** An amount as typed: nothing, unreadable, or a figure. */
function amountOf(text: string, belowZero = false): EuroCents | "none" | "unreadable" {
  if (text.trim() === "") return "none";
  const cents = parseItalianAmount(text);
  return cents === null || (cents < 0 && !belowZero) ? "unreadable" : cents;
}
const NOT_ASKED = { shares: false, cost: false };
const isAmount = (read: EuroCents | "none" | "unreadable"): read is EuroCents => typeof read === "number";

function figureProblems(entry: TypedFigures): Partial<Record<EntryPart, string>> {
  return {
    ...(isUnreadableFigure(entry.shares) && { shares: "Enter a number above zero, for example 12,5." }),
    ...(isUnreadableFigure(entry.cost) && { cost: "Enter an amount above zero, for example 45,67." }),
  };
}

function readHeld(entry: HeldEntry): EntryReading {
  const problems: Partial<Record<EntryPart, string>> = {};
  const [added, takenOut, amount] = [amountOf(entry.added), amountOf(entry.takenOut), amountOf(entry.amount)];
  if (entry.moved && entry.sold) {
    if (takenOut === "none") problems.takenOut = "Enter how much you received. Enter 0 if it was nothing.";
    if (takenOut === "unreadable") problems.takenOut = AMOUNT;
    return {
      problems,
      samePrice: null,
      result: isAmount(takenOut)
        ? stepResult({ before: entry.before, moneyIn: ZERO_CENTS, moneyOut: takenOut, now: ZERO_CENTS })
        : null,
      asks: NOT_ASKED,
    };
  }
  let [moneyIn, moneyOut]: [EuroCents | null, EuroCents | null] = [ZERO_CENTS, ZERO_CENTS];
  if (entry.moved) {
    if (added === "unreadable") problems.added = AMOUNT;
    if (takenOut === "unreadable") problems.takenOut = AMOUNT;
    const said = added !== "none" || takenOut !== "none";
    if (!said) problems.added = "Enter how much you added or took out.";
    moneyIn = isAmount(added) ? added : added === "none" && said ? ZERO_CENTS : null;
    moneyOut = isAmount(takenOut) ? takenOut : takenOut === "none" && said ? ZERO_CENTS : null;
  }
  // Only a fund no money moved in may keep its value unsaid: it is then the same as on the last statement.
  if (amount === "none" && entry.moved) problems.amount = "Enter what this fund is worth.";
  if (amount === "unreadable") problems.amount = AMOUNT;
  const now = amount === "none" && !entry.moved ? entry.before : isAmount(amount) ? amount : null;
  const moved = moneyIn !== null && moneyOut !== null && moneyIn + moneyOut > 0 ? { moneyIn, moneyOut } : null;
  return {
    problems: { ...problems, ...figureProblems(entry) },
    samePrice: moved === null ? null : valueAtSamePrice({ before: entry.before, ...moved }),
    result:
      now === null || moneyIn === null || moneyOut === null
        ? null
        : stepResult({ before: entry.before, moneyIn, moneyOut, now }),
    asks: sharesToAsk({ typed: {}, last: { [entry.fund.isin]: entry.position } }, entry.fund.isin, {
      bought: (moneyIn ?? 0) > 0,
      sold: (moneyOut ?? 0) > 0,
    }),
  };
}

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
  if (paid === "none") problems.paid = first ? MISSING_PAID.first : MISSING_PAID.later;
  if (paid === "unreadable") problems.paid = AMOUNT;
  if (amount === "none") problems.amount = "Enter what this fund is worth.";
  if (amount === "unreadable") problems.amount = AMOUNT;
  if (amount === 0 && before?.status === "closed")
    problems.amount = "You sold this fund before. Enter a value above zero, or remove it.";
  return {
    problems: { ...problems, ...figureProblems(entry) },
    samePrice: null,
    result: isAmount(paid) && isAmount(amount) ? subtractCents(amount, paid) : null,
    asks: NOT_ASKED,
  };
}

const isSold = (entry: FundEntry): boolean => entry.kind === "held" && entry.moved && entry.sold;

/** The statement's own line for a fund that is still held. */
function rowOf(entry: FundEntry): ManualRow {
  const figures = { amount: entry.amount, shares: entry.shares, cost: entry.cost };
  return entry.kind === "fresh"
    ? { ...figures, name: entry.name, isin: entry.isin }
    : {
        ...figures,
        name: entry.fund.name,
        isin: entry.fund.isin,
        ...(entry.moved ? {} : { last: entry.before }),
      };
}

/** The same answers the review of a bank file asks for, already given on the way here. */
function answerOf(entry: FundEntry): Answer {
  if (entry.kind === "fresh")
    return { ...BLANK, opening: entry.paid, moneyIn: entry.paid, reopen: true, shares: entry.shares, cost: entry.cost };
  // Not ticked as a fund where money moved: that is the answer.
  if (!entry.moved) return { ...BLANK, moneyIn: "0", moneyOut: "0" };
  return {
    ...BLANK,
    sold: entry.sold ? "yes" : "",
    moneyIn: entry.sold ? "" : entry.added,
    moneyOut: entry.takenOut,
    shares: entry.shares,
    cost: entry.cost,
  };
}

/**
 * Reads a statement typed by hand from everything said so far. The path is the same every time: whether money moved, what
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
    ...(first || draft.moneyMoved !== "" ? {} : { answer: "Choose yes or no to continue." }),
    ...(moved && !draft.bought && !held.some((entry) => entry.moved)
      ? { funds: "Choose at least one fund to continue." }
      : {}),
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
    const shares: ShareReview = {
      typed: typedPositions(rows),
      last,
      source: (settled) => manualSource(rows, on, props.buildSheet, settled),
    };
    const answers = Object.fromEntries(
      entries.map((entry) => [
        entry.kind === "held" ? entry.fund.isin : (fundIdFor(entry.isin, entry.name.trim()) ?? entry.id),
        answerOf(entry),
      ]),
    );
    const plan = planImport(ledger, prepared.statement);
    const built = build(plan, answers, "yes", shares);
    if (Object.keys(built.errors).length > 0) return { ok: false, problems: Object.values(built.errors) };
    const applied = applyImport(ledger, prepared.statement, on, built.commands, "preview", cadence);
    if (!applied.ok) return { ok: false, problems: applied.issues.map((issue) => issue.message) };
    const { settled, kept } = settleShares(shares, built.commands, answers);
    const source = shares.source(settled);
    return {
      ok: true,
      request: {
        date: on,
        statement: prepared.statement,
        commands: built.commands,
        ...(source === null ? {} : { source }),
      },
      state: applied.state,
      rows: plan,
      kept,
    };
  }
}
